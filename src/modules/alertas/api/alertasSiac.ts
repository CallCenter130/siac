import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSiacFirestore, logAdminAction } from '@/core'
import type { SiacAlertaEvento, SiacAlertaManual } from '../types'

function db(): Firestore {
  return getSiacFirestore()
}

function asStrArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String).filter(Boolean) : []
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
    updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
    createdBy: data.createdBy ? String(data.createdBy) : undefined,
  }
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
}

export async function upsertAlertaManual(
  input: UpsertAlertaInput,
  actorEmail?: string
): Promise<string> {
  const id =
    input.alertaId?.trim() ||
    `alerta_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const now = new Date().toISOString()
  const ref = doc(db(), 'alertasSiac', id)
  const existing = await getDoc(ref)
  const createdAt = existing.exists()
    ? String((existing.data() as { createdAt?: string }).createdAt || now)
    : now

  await setDoc(
    ref,
    {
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
      createdBy: actorEmail || null,
    },
    { merge: true }
  )
  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'alertas',
      accion: existing.exists() ? 'actualizar' : 'crear',
      entidad: 'alertaSiac',
      entidadId: id,
      detalle: input.titulo,
    })
  }
  return id
}

export async function deleteAlertaManual(alertaId: string, actorEmail?: string): Promise<void> {
  await deleteDoc(doc(db(), 'alertasSiac', alertaId))
  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'alertas',
      accion: 'eliminar',
      entidad: 'alertaSiac',
      entidadId: alertaId,
    })
  }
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
  const snap = await getDocs(query(col, orderBy('at', 'desc'), limit(Math.max(max, 200))))
  let rows = snap.docs.map((d) => mapEvento(d.id, d.data() as Record<string, unknown>))
  if (opts?.alertaKey) {
    rows = rows.filter((e) => e.alertaKey === opts.alertaKey)
  }
  return rows.slice(0, max)
}
