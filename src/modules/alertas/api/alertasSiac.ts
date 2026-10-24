import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { escrituraAuditada, getSiacFirestore, ROLES_AUDIENCE_MENSAJE_CC, upsertAuditado } from '@/core'
import { fechaIso } from '@/core/fechaLegible'
import { exigirTicketMotivo } from '@/core/ticketMotivo'
import { datosAlertaParaBitacora } from '../lib/bitacoraAlerta'
import { MOTIVOS_ALERTA } from '../lib/motivosAlerta'
import { validarAlertaEntrada } from '../lib/validarAlerta'
import { clavesAcuseLectura } from '../lib/cintilloAlertas'
import type { SiacUserProfile } from '@/types/siac'
import {
  ACCION_CONFIRMAR_LECTURA,
  type SiacAlertaEvento,
  type SiacAlertaManual,
  type SiacAudienceMode,
  type SiacAudienceSnapshotRow,
  type SiacEstadoPublicacion,
} from '../types'

function db(): Firestore {
  return getSiacFirestore()
}

function asStrArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String).filter(Boolean) : []
}

function mapAudienceSnapshot(raw: unknown): SiacAudienceSnapshotRow[] | undefined {
  if (!Array.isArray(raw)) return undefined
  return raw
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const r = row as Record<string, unknown>
      const uid = String(r.uid || '').trim()
      if (!uid) return null
      return {
        uid,
        email: String(r.email || ''),
        nombre: String(r.nombre || ''),
      }
    })
    .filter((x): x is SiacAudienceSnapshotRow => Boolean(x))
}

function mapEstado(v: unknown): SiacEstadoPublicacion | undefined {
  const s = String(v || '')
  if (
    s === 'borrador' ||
    s === 'pendiente_aprobacion' ||
    s === 'publicado' ||
    s === 'rechazado'
  ) {
    return s
  }
  return undefined
}

function mapAudienceMode(v: unknown): SiacAudienceMode | undefined {
  return v === 'uids' ? 'uids' : v === 'todos' ? 'todos' : undefined
}

function mapDoc(id: string, data: Record<string, unknown>): SiacAlertaManual {
  return {
    alertaId: String(data.alertaId || id),
    titulo: String(data.titulo || ''),
    mensaje: String(data.mensaje || ''),
    seccion: String(data.seccion || 'SISTEMA'),
    linkTo: String(data.linkTo || ''),
    activa: data.activa !== false,
    mostrarCintillo: data.mostrarCintillo === true,
    rolesAudience: asStrArr(data.rolesAudience),
    sedeIds: asStrArr(data.sedeIds),
    direccionIds: asStrArr(data.direccionIds),
    jefaturaIds: asStrArr(data.jefaturaIds),
    prioridad: typeof data.prioridad === 'number' ? data.prioridad : 100,
    createdAt: data.createdAt ? String(data.createdAt) : undefined,
    updatedAt: fechaIso(data.updatedAt) || undefined,
    createdBy: data.createdBy ? String(data.createdBy) : undefined,
    createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
    requireAck: data.requireAck === true,
    audienceMode: mapAudienceMode(data.audienceMode),
    audienceUids: asStrArr(data.audienceUids),
    estadoPublicacion: mapEstado(data.estadoPublicacion),
    aprobadoPor: data.aprobadoPor ? String(data.aprobadoPor) : undefined,
    aprobadoAt: data.aprobadoAt ? String(data.aprobadoAt) : undefined,
    rechazoMotivo: data.rechazoMotivo ? String(data.rechazoMotivo) : undefined,
    audienceSnapshot: mapAudienceSnapshot(data.audienceSnapshot),
    audienceSnapshotCount:
      typeof data.audienceSnapshotCount === 'number' ? data.audienceSnapshotCount : undefined,
  }
}

/** Destinatarios activos CC para congelar al publicar. Si `uids` tiene valores, solo esos. */
export function buildAudienceSnapshotCc(
  users: SiacUserProfile[],
  uids?: string[] | null
): SiacAudienceSnapshotRow[] {
  const roles = new Set<string>(ROLES_AUDIENCE_MENSAJE_CC)
  const uidFilter = uids?.length ? new Set(uids) : null
  return users
    .filter((u) => {
      if (u.activo === false) return false
      if (!(u.roles || []).some((r) => roles.has(r))) return false
      if (uidFilter && !uidFilter.has(u.uid)) return false
      return true
    })
    .map((u) => {
      const nombre = [u.nombres, u.apellidos].filter(Boolean).join(' ').trim()
      return {
        uid: u.uid,
        email: (u.email || '').toLowerCase(),
        nombre: nombre || u.email || u.uid,
      }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre) || a.email.localeCompare(b.email))
}

/** Usuarios CC activos (para selector de destinatarios). */
export function listUsuariosCcActivos(users: SiacUserProfile[]): SiacAudienceSnapshotRow[] {
  return buildAudienceSnapshotCc(users)
}

export async function fetchAlertasManuales(): Promise<SiacAlertaManual[]> {
  const snap = await getDocs(collection(db(), 'alertasSiac'))
  return snap.docs
    .map((d) => mapDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => a.prioridad - b.prioridad || a.titulo.localeCompare(b.titulo))
}

/** Solo alertas activas (runtime staff). */
export function subscribeAlertasManualesActivas(
  onData: (rows: SiacAlertaManual[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db(), 'alertasSiac'),
    (snap) => {
      const rows = snap.docs
        .map((d) => mapDoc(d.id, d.data() as Record<string, unknown>))
        .filter((a) => a.activa)
        .sort((a, b) => a.prioridad - b.prioridad || a.titulo.localeCompare(b.titulo))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

export type UpsertAlertaInput = {
  alertaId?: string
  titulo: string
  mensaje: string
  seccion: string
  linkTo?: string
  activa: boolean
  mostrarCintillo: boolean
  rolesAudience?: string[]
  sedeIds?: string[]
  direccionIds?: string[]
  jefaturaIds?: string[]
  prioridad?: number
  requireAck?: boolean
  audienceMode?: SiacAudienceMode
  audienceUids?: string[]
  estadoPublicacion?: SiacEstadoPublicacion
  createdByUid?: string
  aprobadoPor?: string | null
  aprobadoAt?: string | null
  rechazoMotivo?: string | null
  audienceSnapshot?: SiacAudienceSnapshotRow[] | null
}

export async function upsertAlertaManual(
  input: UpsertAlertaInput,
  actorEmail?: string
): Promise<string> {
  validarAlertaEntrada(input)
  const { ticket, motivo } = exigirTicketMotivo(MOTIVOS_ALERTA)
  const id =
    input.alertaId?.trim() ||
    `alerta_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const now = new Date().toISOString()
  const ref = doc(db(), 'alertasSiac', id)
  const existing = await getDoc(ref)
  const prev = existing.exists() ? (existing.data() as Record<string, unknown>) : {}
  const createdAt = existing.exists() ? String(prev.createdAt || now) : now
  const createdByUid =
    input.createdByUid ||
    (existing.exists() && prev.createdByUid ? String(prev.createdByUid) : undefined)

  const payload: Record<string, unknown> = {
    alertaId: id,
    titulo: input.titulo.trim(),
    mensaje: input.mensaje.trim(),
    seccion: input.seccion || 'SISTEMA',
    linkTo: (input.linkTo || '').trim(),
    activa: input.activa !== false,
    mostrarCintillo: input.mostrarCintillo === true,
    rolesAudience: input.rolesAudience || [],
    sedeIds: input.sedeIds || [],
    direccionIds: input.direccionIds || [],
    jefaturaIds: input.jefaturaIds || [],
    prioridad: input.prioridad ?? 100,
    updatedAt: now,
    createdAt,
    createdBy: actorEmail || (existing.exists() ? prev.createdBy || null : null),
    requireAck: input.requireAck === true,
  }

  if (createdByUid) payload.createdByUid = createdByUid
  if (input.audienceMode) payload.audienceMode = input.audienceMode
  if (input.audienceUids !== undefined) payload.audienceUids = input.audienceUids
  if (input.estadoPublicacion) payload.estadoPublicacion = input.estadoPublicacion
  if (input.aprobadoPor !== undefined) payload.aprobadoPor = input.aprobadoPor
  if (input.aprobadoAt !== undefined) payload.aprobadoAt = input.aprobadoAt
  if (input.rechazoMotivo !== undefined) payload.rechazoMotivo = input.rechazoMotivo
  if (input.audienceSnapshot !== undefined) {
    payload.audienceSnapshot = input.audienceSnapshot
  }

  const preparado = datosAlertaParaBitacora(payload)
  await upsertAuditado({
    ref,
    data: preparado.data,
    motivo,
    ticket,
    quitarClaves: preparado.quitarClaves,
  })
  return id
}

export async function deleteAlertaManual(alertaId: string): Promise<void> {
  const id = alertaId.trim()
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error('Identificador de alerta inválido.')
  const { ticket, motivo } = exigirTicketMotivo(MOTIVOS_ALERTA)
  await escrituraAuditada({
    ref: doc(db(), 'alertasSiac', id),
    data: null,
    accion: 'eliminar',
    motivo,
    ticket,
    quitarClaves: ['audienceSnapshot'],
  })
}

function mapEvento(id: string, data: Record<string, unknown>): SiacAlertaEvento {
  return {
    eventoId: id,
    alertaKey: String(data.alertaKey || ''),
    tipo: data.tipo === 'atendido' ? 'atendido' : 'visto',
    uid: String(data.uid || ''),
    email: String(data.email || ''),
    at: String(data.at || ''),
    accion: data.accion ? String(data.accion) : undefined,
    detalle: data.detalle ? String(data.detalle) : undefined,
  }
}

/** Registra visto/atendido en Firestore (historial no volátil). */
export async function registrarAlertaEvento(input: {
  alertaKey: string
  tipo: 'visto' | 'atendido'
  uid: string
  email: string
  accion?: string
  detalle?: string
}): Promise<void> {
  if (!input.alertaKey || !input.uid) return
  const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  await setDoc(doc(db(), 'alertaEventos', id), {
    eventoId: id,
    alertaKey: input.alertaKey,
    tipo: input.tipo,
    uid: input.uid,
    email: (input.email || '').toLowerCase(),
    at: new Date().toISOString(),
    accion: input.accion || null,
    detalle: input.detalle || null,
  })
}

export async function fetchAlertasEventos(opts?: {
  alertaKey?: string
  max?: number
}): Promise<SiacAlertaEvento[]> {
  const max = opts?.max ?? 80
  const col = collection(db(), 'alertaEventos')
  // Solo orderBy: evita índice compuesto; filtro alertaKey en cliente.
  // Esta ventana global NO sirve para saber si un usuario ya confirmó:
  // un acuse viejo se cae del tope. Usar fetchAcusesLecturaDelUsuario.
  const snap = await getDocs(query(col, orderBy('at', 'desc'), limit(Math.max(max, 200))))
  let rows = snap.docs.map((d) => mapEvento(d.id, d.data() as Record<string, unknown>))
  if (opts?.alertaKey) {
    rows = rows.filter((e) => e.alertaKey === opts.alertaKey)
  }
  return rows.slice(0, max)
}

/**
 * Acuses de lectura de un uid. Igualdad en `uid` (índice automático);
 * no recorta por fecha, así el acuse sigue valiendo en otro equipo.
 */
export async function fetchAcusesLecturaDelUsuario(uid: string): Promise<Set<string>> {
  const u = uid.trim()
  if (!u) return new Set()
  const snap = await getDocs(
    query(collection(db(), 'alertaEventos'), where('uid', '==', u))
  )
  const eventos = snap.docs.map((d) => mapEvento(d.id, d.data() as Record<string, unknown>))
  return new Set(clavesAcuseLectura(eventos))
}

/** UIDs que ya confirmaron lectura de las alertas dadas. */
export function uidsConAcuseLectura(
  eventos: SiacAlertaEvento[],
  alertaKeys: string[]
): Map<string, Set<string>> {
  const keys = new Set(alertaKeys)
  const map = new Map<string, Set<string>>()
  for (const e of eventos) {
    if (!keys.has(e.alertaKey)) continue
    if (e.tipo !== 'atendido' || e.accion !== ACCION_CONFIRMAR_LECTURA) continue
    if (!e.uid) continue
    let set = map.get(e.alertaKey)
    if (!set) {
      set = new Set()
      map.set(e.alertaKey, set)
    }
    set.add(e.uid)
  }
  return map
}

export { ACCION_CONFIRMAR_LECTURA }
