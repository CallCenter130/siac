/**
 * Diario de llamadas del agente (día vivo) — colección `ccLlamadasDia`.
 * Clasificación aproximada sin CDR de planta (INICIO/FIN del bridge).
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
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'

const COL = 'ccLlamadasDia'

export type EstadoLlamadaDiaCc = 'CONTESTADA' | 'NO_CONTESTADA' | 'PERDIDA'

export type LlamadaDiaCc = {
  id: string
  fecha: string
  agenteEmail: string
  telefono: string
  callId: string
  extension: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  estadoLlamada: EstadoLlamadaDiaCc
  origen: string
  atendidaUi?: boolean
  gestionId?: string
}

export type ResumenLlamadasDiaCc = {
  contestadas: number
  noContestadas: number
  perdidas: number
  total: number
}

function db() {
  return getSiacFirestore()
}

export function fechaSvHoy(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48)
}

/** Id estable por día + agente + callId (o timestamp). */
export function idLlamadaDiaCc(opts: {
  fecha: string
  agenteEmail: string
  callId?: string
  startedAtMs: number
}): string {
  const call = String(opts.callId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40)
  const suffix = call || `t${opts.startedAtMs}`
  return `${opts.fecha}_${emailKey(opts.agenteEmail)}_${suffix}`
}

/**
 * Contestó: ≥10 s o el agente marcó «Atendiendo».
 * No contestó: hubo ANI pero colgó rápido sin atender.
 * Perdida: muy corta (&lt;3 s) sin atender (abandono / no alcanzó).
 */
export function clasificarLlamadaCc(opts: {
  duracionSeg: number
  atendidaUi: boolean
}): EstadoLlamadaDiaCc {
  if (opts.atendidaUi || opts.duracionSeg >= 10) return 'CONTESTADA'
  if (opts.duracionSeg < 3) return 'PERDIDA'
  return 'NO_CONTESTADA'
}

export async function registrarInicioLlamadaCc(input: {
  agenteEmail: string
  telefono: string
  callId?: string
  extension?: string
  origen?: string
  startedAtMs?: number
}): Promise<string> {
  const email = input.agenteEmail.trim().toLowerCase()
  if (!email) throw new Error('Falta agente')
  const fecha = fechaSvHoy()
  const startedAtMs = input.startedAtMs || Date.now()
  const id = idLlamadaDiaCc({
    fecha,
    agenteEmail: email,
    callId: input.callId,
    startedAtMs,
  })
  let idFinal = id
  const refPrev = doc(db(), COL, id)
  const prev = await getDoc(refPrev)
  // No reabrir un doc ya cerrado (mismo callId): nuevo sufijo.
  if (prev.exists() && prev.data()?.endedAt) {
    idFinal = `${id}_r${startedAtMs}`
  }
  // Cerrar abiertas previas del mismo agente (evita acumulación «en llamada»).
  await cerrarLlamadasAbiertasAgenteCc({
    agenteEmail: email,
    exceptoId: idFinal,
    atendidaUi: false,
  }).catch(() => 0)

  const ref = doc(db(), COL, idFinal)
  await setDoc(
    ref,
    {
      fecha,
      agenteEmail: email,
      telefono: String(input.telefono || '').trim(),
      callId: String(input.callId || '').trim(),
      extension: String(input.extension || '').trim(),
      startedAt: new Date(startedAtMs).toISOString(),
      endedAt: null,
      duracionSeg: null,
      estadoLlamada: 'NO_CONTESTADA',
      origen: String(input.origen || 'DESCONOCIDO'),
      atendidaUi: false,
      gestionId: null,
      actualizadoEn: new Date().toISOString(),
    },
    { merge: true }
  )
  return idFinal
}

export async function marcarLlamadaAtendidaCc(llamadaId: string): Promise<void> {
  if (!llamadaId) return
  await updateDoc(doc(db(), COL, llamadaId), {
    atendidaUi: true,
    actualizadoEn: new Date().toISOString(),
  })
}

export async function cerrarLlamadaDiaCc(opts: {
  llamadaId: string
  atendidaUi?: boolean
  gestionId?: string
}): Promise<EstadoLlamadaDiaCc | null> {
  if (!opts.llamadaId) return null
  const ref = doc(db(), COL, opts.llamadaId)
  const snap = await getDoc(ref)
  if (!snap.exists()) return null
  const data = snap.data() as Record<string, unknown>
  if (data.endedAt) {
    return String(data.estadoLlamada || 'NO_CONTESTADA') as EstadoLlamadaDiaCc
  }
  const started = Date.parse(String(data.startedAt || ''))
  const endedMs = Date.now()
  const duracionSeg =
    Number.isFinite(started) && started > 0
      ? Math.max(0, Math.round((endedMs - started) / 1000))
      : 0
  const atendidaUi = opts.atendidaUi === true || data.atendidaUi === true
  const estado = clasificarLlamadaCc({ duracionSeg, atendidaUi })
  await updateDoc(ref, {
    endedAt: new Date(endedMs).toISOString(),
    duracionSeg,
    estadoLlamada: estado,
    atendidaUi,
    ...(opts.gestionId ? { gestionId: opts.gestionId } : {}),
    actualizadoEn: new Date().toISOString(),
  })
  return estado
}

/** Abiertas del agente hoy (endedAt null). */
export async function listarLlamadasAbiertasAgenteCc(
  agenteEmail: string,
  fecha = fechaSvHoy()
): Promise<LlamadaDiaCc[]> {
  const email = agenteEmail.trim().toLowerCase()
  if (!email) return []
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('agenteEmail', '==', email),
    orderBy('startedAt', 'desc'),
    limit(40)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
    .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
    .filter((l) => !l.endedAt)
}

/**
 * Cierra abiertas del agente (huérfanas / al abrir otra / al registrar gestión).
 * `exceptoId` deja viva la llamada actual; `soloStaleMs` solo cierra las más viejas.
 */
export async function cerrarLlamadasAbiertasAgenteCc(opts: {
  agenteEmail: string
  exceptoId?: string
  atendidaUi?: boolean
  gestionId?: string
  soloStaleMs?: number
}): Promise<number> {
  const abiertas = await listarLlamadasAbiertasAgenteCc(opts.agenteEmail)
  const now = Date.now()
  let n = 0
  for (const l of abiertas) {
    if (opts.exceptoId && l.id === opts.exceptoId) continue
    if (opts.soloStaleMs != null && !esLlamadaAbiertaStale(l.startedAt, now, opts.soloStaleMs)) {
      continue
    }
    await cerrarLlamadaDiaCc({
      llamadaId: l.id,
      atendidaUi: opts.atendidaUi,
      gestionId: opts.gestionId,
    })
    n += 1
  }
  return n
}

export async function vincularGestionALlamadaCc(
  llamadaId: string,
  gestionId: string
): Promise<void> {
  if (!llamadaId || !gestionId) return
  await updateDoc(doc(db(), COL, llamadaId), {
    gestionId,
    atendidaUi: true,
    estadoLlamada: 'CONTESTADA',
    actualizadoEn: new Date().toISOString(),
  })
}

export async function fetchLlamadasDiaAgente(
  agenteEmail: string,
  fecha = fechaSvHoy(),
  max = 80
): Promise<LlamadaDiaCc[]> {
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
    .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
    .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
}

/** Diario de llamadas del agente en vivo (mismo índice que `fetchLlamadasDiaAgente`). */
export function subscribeLlamadasDiaAgenteCc(
  agenteEmail: string,
  onData: (rows: LlamadaDiaCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy(),
  max = 100
): () => void {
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
    limit(max)
  )
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
          .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
      )
    },
    (err) => onError?.(err)
  )
}

function mapLlamadaDia(
  id: string,
  x: Record<string, unknown>,
  fechaFallback: string
): LlamadaDiaCc {
  return {
    id,
    fecha: String(x.fecha || fechaFallback),
    agenteEmail: String(x.agenteEmail || ''),
    telefono: String(x.telefono || ''),
    callId: String(x.callId || ''),
    extension: String(x.extension || ''),
    startedAt: String(x.startedAt || ''),
    endedAt: x.endedAt ? String(x.endedAt) : undefined,
    duracionSeg: typeof x.duracionSeg === 'number' ? x.duracionSeg : undefined,
    estadoLlamada: String(x.estadoLlamada || 'NO_CONTESTADA') as EstadoLlamadaDiaCc,
    origen: String(x.origen || ''),
    atendidaUi: x.atendidaUi === true,
    gestionId: x.gestionId ? String(x.gestionId) : undefined,
  }
}

/** Todas las llamadas del día (equipo CC) — supervisión / reportes. */
export function subscribeLlamadasDiaEquipoCc(
  onData: (rows: LlamadaDiaCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): () => void {
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    orderBy('startedAt', 'desc'),
    limit(500)
  )
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
          .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
      )
    },
    (err) => onError?.(err)
  )
}

/**
 * Solo abiertas del día (endedAt == null) — panel Agente activo.
 * Evita re-descargar cientos de cerradas en cada write del equipo.
 */
export function subscribeLlamadasAbiertasEquipoCc(
  onData: (rows: LlamadaDiaCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): () => void {
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('endedAt', '==', null),
    limit(120)
  )
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
        .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
        .filter((l) => !l.endedAt)
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

/** Default y límites del umbral de cierre automático (minutos). */
export const MAX_LLAMADA_ABIERTA_MS = 45 * 60 * 1000
export const STALE_MIN_DEFAULT = 45
export const STALE_MIN_MIN = 5
export const STALE_MIN_MAX = 240
const LS_STALE_MIN = 'siac.cc.llamadaStaleMin'

export function minutosStaleLlamadaCc(): number {
  if (typeof window === 'undefined') return STALE_MIN_DEFAULT
  const n = Number(window.localStorage.getItem(LS_STALE_MIN))
  if (!Number.isFinite(n)) return STALE_MIN_DEFAULT
  return Math.min(STALE_MIN_MAX, Math.max(STALE_MIN_MIN, Math.round(n)))
}

export function setMinutosStaleLlamadaCc(min: number): number {
  const v = Math.min(STALE_MIN_MAX, Math.max(STALE_MIN_MIN, Math.round(min) || STALE_MIN_DEFAULT))
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LS_STALE_MIN, String(v))
  }
  return v
}

export function msStaleLlamadaCc(): number {
  return minutosStaleLlamadaCc() * 60 * 1000
}

export function esLlamadaAbiertaStale(
  startedAt: string,
  nowMs = Date.now(),
  maxMs = msStaleLlamadaCc()
): boolean {
  const t = Date.parse(startedAt)
  if (!Number.isFinite(t) || t <= 0) return false
  return nowMs - t > maxMs
}

export async function fetchLlamadasDiaEquipoCc(
  fecha = fechaSvHoy(),
  max = 500
): Promise<LlamadaDiaCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    orderBy('startedAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo !== 'PAUSA_CC')
    .map((d) => mapLlamadaDia(d.id, d.data() as Record<string, unknown>, fecha))
}

/** Llamadas del equipo en un rango de fechas (una query por día). */
export async function fetchLlamadasRangoEquipoCc(
  fechas: string[],
  maxPorDia = 500
): Promise<LlamadaDiaCc[]> {
  const out: LlamadaDiaCc[] = []
  for (const fecha of fechas) {
    const rows = await fetchLlamadasDiaEquipoCc(fecha, maxPorDia)
    out.push(...rows)
  }
  return out
}

export function resumirLlamadasDia(items: LlamadaDiaCc[]): ResumenLlamadasDiaCc {
  let contestadas = 0
  let noContestadas = 0
  let perdidas = 0
  for (const it of items) {
    // Solo cerradas cuentan en el resumen; abiertas en curso se omiten
    if (!it.endedAt) continue
    if (it.estadoLlamada === 'CONTESTADA') contestadas++
    else if (it.estadoLlamada === 'PERDIDA') perdidas++
    else noContestadas++
  }
  return {
    contestadas,
    noContestadas,
    perdidas,
    total: contestadas + noContestadas + perdidas,
  }
}
