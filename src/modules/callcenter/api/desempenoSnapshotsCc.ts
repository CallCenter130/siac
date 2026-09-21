/**
 * Snapshots de desempeño planta (cmstat) a horas fijas SV.
 * Colección `ccDesempenoSnapshots` — un doc por día+slot.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  parseDesempenoHtmlCc,
  type MetricasDesempenoCc,
} from '../lib/desempenoPlantaCc'

const COL = 'ccDesempenoSnapshots'

/** Slots oficiales (hora America/El_Salvador). */
export const SLOTS_DESEMPENO_CC = [
  { id: '06', hour: 6, label: '06:00' },
  { id: '09', hour: 9, label: '09:00' },
  { id: '13', hour: 13, label: '13:00' },
  { id: '15', hour: 15, label: '15:00' },
  { id: '18', hour: 18, label: '18:00' },
] as const

export type SlotDesempenoId = (typeof SLOTS_DESEMPENO_CC)[number]['id']

export type FuenteDesempenoCc = 'bridge' | 'fetch' | 'manual'

export type DesempenoSnapshotCc = {
  id: string
  fecha: string
  slot: SlotDesempenoId
  slotLabel: string
  capturadoEn: string
  capturadoPor: string
  fuente: FuenteDesempenoCc
  urlFuente: string
  rangoDatos?: string
  metricas: MetricasDesempenoCc
}

function db() {
  return getSiacFirestore()
}

export function idSnapshotDesempenoCc(fecha: string, slot: SlotDesempenoId): string {
  return `${fecha}_${slot}`
}

/** Hora actual en El Salvador (0–23). */
export function horaSvAhora(d = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(d)
  return Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
}

export function minutoSvAhora(d = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    minute: 'numeric',
  }).formatToParts(d)
  return Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
}

/**
 * Slot activo si estamos en esa hora y dentro de los primeros `ventanaMin` minutos
 * (evita reintentos inútiles todo el día).
 */
export function slotActivoAhora(
  ventanaMin = 12,
  d = new Date()
): (typeof SLOTS_DESEMPENO_CC)[number] | null {
  const h = horaSvAhora(d)
  const m = minutoSvAhora(d)
  if (m >= ventanaMin) return null
  return SLOTS_DESEMPENO_CC.find((s) => s.hour === h) ?? null
}

export async function existeSnapshotDesempenoCc(
  fecha: string,
  slot: SlotDesempenoId
): Promise<boolean> {
  const snap = await getDoc(doc(db(), COL, idSnapshotDesempenoCc(fecha, slot)))
  return snap.exists()
}

export async function guardarSnapshotDesempenoCc(input: {
  fecha?: string
  slot: SlotDesempenoId
  slotLabel?: string
  capturadoPor: string
  fuente: FuenteDesempenoCc
  urlFuente: string
  html?: string
  metricas?: MetricasDesempenoCc
  rangoDatos?: string
  /** Si true, no pisa un snapshot ya guardado. */
  soloSiNuevo?: boolean
}): Promise<{ id: string; created: boolean; snapshot: DesempenoSnapshotCc }> {
  const fecha = input.fecha || fechaSvHoy()
  const slotMeta = SLOTS_DESEMPENO_CC.find((s) => s.id === input.slot)
  const id = idSnapshotDesempenoCc(fecha, input.slot)
  const ref = doc(db(), COL, id)

  if (input.soloSiNuevo !== false) {
    const prev = await getDoc(ref)
    if (prev.exists()) {
      const data = prev.data() as DesempenoSnapshotCc
      return { id, created: false, snapshot: { ...data, id } }
    }
  }

  let metricas = input.metricas
  let rangoDatos = input.rangoDatos
  if (!metricas && input.html) {
    const parsed = parseDesempenoHtmlCc(input.html)
    if (!parsed) throw new Error('No se pudieron leer métricas del HTML de planta')
    metricas = parsed.metricas
    rangoDatos = parsed.rangoDatos
  }
  if (!metricas) throw new Error('Faltan métricas de desempeño')

  const snapshot: DesempenoSnapshotCc = {
    id,
    fecha,
    slot: input.slot,
    slotLabel: input.slotLabel || slotMeta?.label || input.slot,
    capturadoEn: new Date().toISOString(),
    capturadoPor: input.capturadoPor.trim().toLowerCase(),
    fuente: input.fuente,
    urlFuente: input.urlFuente,
    rangoDatos: rangoDatos || undefined,
    metricas,
  }

  await setDoc(ref, snapshot)
  return { id, created: true, snapshot }
}

export async function listarSnapshotsDesempenoDiaCc(
  fecha = fechaSvHoy()
): Promise<DesempenoSnapshotCc[]> {
  const q = query(collection(db(), COL), where('fecha', '==', fecha))
  const snap = await getDocs(q)
  const rows = snap.docs.map((d) => {
    const data = d.data() as Omit<DesempenoSnapshotCc, 'id'>
    return { ...data, id: d.id }
  })
  const order = new Map(SLOTS_DESEMPENO_CC.map((s, i) => [s.id, i]))
  return rows.sort(
    (a, b) => (order.get(a.slot) ?? 99) - (order.get(b.slot) ?? 99)
  )
}
