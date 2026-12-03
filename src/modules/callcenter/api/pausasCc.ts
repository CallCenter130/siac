/**
 * Persistencia y tiempo real de pausas / estados de calificación — Call Center 130.
 *
 * Usa `ccLlamadasDia` con discriminador `registroTipo: 'PAUSA_CC'` para reutilizar
 * las reglas e índices ya desplegados en `mtpssv` (E2/E4) sin permisos faltantes.
 */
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
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  calcularExcedidoSeg,
  esTipoPausaCcValido,
  getDefinicionPausaCc,
  puedeIniciarPausaCc,
  type PausaRegistroCc,
  type TipoPausaCc,
} from '../lib/pausasCc'

const COL = 'ccLlamadasDia'

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48)
}

function mapPausaDoc(
  id: string,
  x: Record<string, unknown>,
  fechaFallback: string
): PausaRegistroCc {
  const rawTipo = String(x.pausaTipo || 'DESCANSO')
  const tipo: TipoPausaCc = esTipoPausaCcValido(rawTipo) ? rawTipo : 'DESCANSO'
  const def = getDefinicionPausaCc(tipo)
  const limiteMin =
    typeof x.limiteMin === 'number'
      ? x.limiteMin
      : x.limiteMin === null
        ? null
        : def.duracionMaxMin
  const maxPorDia =
    typeof x.maxPorDia === 'number'
      ? x.maxPorDia
      : x.maxPorDia === null
        ? null
        : def.maxPorDia

  return {
    id,
    fecha: String(x.fecha || fechaFallback),
    agenteEmail: String(x.agenteEmail || '').trim().toLowerCase(),
    tipo,
    label: String(x.pausaLabel || def.label),
    categoria:
      x.pausaCategoria === 'CALIFICACION' || x.pausaCategoria === 'PAUSA'
        ? x.pausaCategoria
        : def.categoria,
    modoFormulario:
      x.modoFormulario === 'EN_CORREO' ||
      x.modoFormulario === 'EN_BUZON' ||
      x.modoFormulario === 'BLOQUEA'
        ? x.modoFormulario
        : def.modoFormulario,
    bloqueaFormulario:
      typeof x.bloqueaFormulario === 'boolean' ? x.bloqueaFormulario : def.bloqueaFormulario,
    estadoAgenteActivo: String(x.estadoAgenteActivo || def.estadoAgenteActivo),
    detalle: x.pausaDetalle ? String(x.pausaDetalle) : undefined,
    startedAt: String(x.startedAt || ''),
    endedAt: x.endedAt ? String(x.endedAt) : undefined,
    duracionSeg: typeof x.duracionSeg === 'number' ? x.duracionSeg : undefined,
    limiteMin,
    maxPorDia,
    excedidoSeg: typeof x.excedidoSeg === 'number' ? x.excedidoSeg : undefined,
    cerradoPorEmail: x.cerradoPorEmail ? String(x.cerradoPorEmail) : undefined,
  }
}

export async function fetchPausasDiaAgenteCc(
  agenteEmail: string,
  fecha = fechaSvHoy(),
  max = 80
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const email = agenteEmail.trim().toLowerCase()
  if (!email) return []
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('agenteEmail', '==', email),
    orderBy('startedAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo === 'PAUSA_CC')
    .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
}

export async function finalizarPausaCc(opts: {
  pausaId: string
  cerradoPorEmail?: string
}): Promise<PausaRegistroCc | null> {
  if (!hasFirebaseConfig() || !opts.pausaId) return null
  const ref = doc(db(), COL, opts.pausaId)
  const snap = await getDoc(ref)
  if (!snap.exists()) return null
  const raw = snap.data() as Record<string, unknown>
  if (raw.endedAt) {
    return mapPausaDoc(snap.id, raw, fechaSvHoy())
  }
  const startedMs = Date.parse(String(raw.startedAt || ''))
  const endedMs = Date.now()
  const duracionSeg =
    Number.isFinite(startedMs) && startedMs > 0
      ? Math.max(0, Math.round((endedMs - startedMs) / 1000))
      : 0
  const def = getDefinicionPausaCc(String(raw.pausaTipo || ''))
  const limiteMin =
    typeof raw.limiteMin === 'number'
      ? raw.limiteMin
      : raw.limiteMin === null
        ? null
        : def.duracionMaxMin
  const excedidoSeg = calcularExcedidoSeg(duracionSeg, limiteMin)
  const endedAt = new Date(endedMs).toISOString()
  const patch = {
    endedAt,
    duracionSeg,
    excedidoSeg,
    ...(opts.cerradoPorEmail
      ? { cerradoPorEmail: opts.cerradoPorEmail.trim().toLowerCase() }
      : {}),
    actualizadoEn: endedAt,
  }
  await updateDoc(ref, patch)
  return mapPausaDoc(snap.id, { ...raw, ...patch }, fechaSvHoy())
}

export async function finalizarPausasAbiertasAgenteCc(opts: {
  agenteEmail: string
  cerradoPorEmail?: string
  fecha?: string
}): Promise<number> {
  if (!hasFirebaseConfig()) return 0
  const rows = await fetchPausasDiaAgenteCc(opts.agenteEmail, opts.fecha || fechaSvHoy(), 80)
  const abiertas = rows.filter((r) => !r.endedAt)
  let n = 0
  for (const r of abiertas) {
    await finalizarPausaCc({
      pausaId: r.id,
      cerradoPorEmail: opts.cerradoPorEmail,
    })
    n += 1
  }
  return n
}

export async function iniciarPausaCc(input: {
  agenteEmail: string
  tipo: TipoPausaCc
  detalle?: string
  startedAtMs?: number
}): Promise<PausaRegistroCc> {
  if (!hasFirebaseConfig()) {
    throw new Error('Firebase no está configurado para registrar pausas.')
  }
  const email = input.agenteEmail.trim().toLowerCase()
  if (!email) throw new Error('Falta el correo del colaborador.')

  const def = getDefinicionPausaCc(input.tipo)
  const detalle = String(input.detalle || '').trim()
  if (def.requiereDetalle && !detalle) {
    throw new Error(
      input.tipo === 'CAPACITACION'
        ? 'Ingresa el tema de la capacitación antes de activar la pausa.'
        : 'Ingresa la descripción de la misión oficial antes de activar la pausa.'
    )
  }

  const fecha = fechaSvHoy()
  const hoyRows = await fetchPausasDiaAgenteCc(email, fecha, 100)
  const check = puedeIniciarPausaCc(hoyRows, input.tipo)
  if (!check.ok) {
    throw new Error(check.motivo || 'Límite diario alcanzado para esta pausa.')
  }

  // Cerrar cualquier pausa o calificación abierta previa del mismo agente.
  for (const abierta of hoyRows.filter((r) => !r.endedAt)) {
    await finalizarPausaCc({ pausaId: abierta.id, cerradoPorEmail: email }).catch(() => undefined)
  }

  const startedAtMs = input.startedAtMs || Date.now()
  const startedAt = new Date(startedAtMs).toISOString()
  const id = `${fecha}_pausa_${emailKey(email)}_${input.tipo.toLowerCase()}_${startedAtMs}`
  const payload = {
    fecha,
    agenteEmail: email,
    telefono: `PAUSA:${input.tipo}`,
    callId: '',
    extension: '',
    startedAt,
    endedAt: null,
    duracionSeg: null,
    excedidoSeg: null,
    estadoLlamada: 'CONTESTADA',
    origen: 'PAUSA_CC',
    registroTipo: 'PAUSA_CC',
    pausaTipo: def.codigo,
    pausaLabel: def.label,
    pausaCategoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    pausaDetalle: detalle || null,
    limiteMin: def.duracionMaxMin,
    maxPorDia: def.maxPorDia,
    actualizadoEn: startedAt,
  }

  await setDoc(doc(db(), COL, id), payload)
  return mapPausaDoc(id, payload, fecha)
}

export function subscribePausasDiaAgenteCc(
  agenteEmail: string,
  onData: (rows: PausaRegistroCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): Unsubscribe {
  if (!hasFirebaseConfig()) {
    onData([])
    return () => undefined
  }
  const email = agenteEmail.trim().toLowerCase()
  if (!email) {
    onData([])
    return () => undefined
  }
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('agenteEmail', '==', email),
    orderBy('startedAt', 'desc'),
    limit(100)
  )
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => d.data().registroTipo === 'PAUSA_CC')
        .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

export function subscribePausasAbiertasEquipoCc(
  onData: (rows: PausaRegistroCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): Unsubscribe {
  if (!hasFirebaseConfig()) {
    onData([])
    return () => undefined
  }
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('endedAt', '==', null),
    limit(160)
  )
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => d.data().registroTipo === 'PAUSA_CC')
        .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
        .filter((p) => !p.endedAt)
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

export async function fetchPausasDiaEquipoCc(
  fecha = fechaSvHoy(),
  max = 500
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    orderBy('startedAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo === 'PAUSA_CC')
    .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
}

export async function fetchPausasRangoEquipoCc(
  fechas: string[],
  maxPorDia = 500
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const lists = await Promise.all(fechas.map((f) => fetchPausasDiaEquipoCc(f, maxPorDia)))
  return lists
    .flat()
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
}
