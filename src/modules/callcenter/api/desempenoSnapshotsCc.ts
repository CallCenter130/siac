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
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  SLOTS_DESEMPENO_CC,
  horaSvAhora,
  minutoSvAhora,
  parseDesempenoHtmlCc,
  slotActivoAhora,
  slotParaCapturaManual,
  slotPendienteParaCapturarAhora,
  type MetricasDesempenoCc,
  type SlotDesempenoId,
} from '../lib/desempenoPlantaCc'

export {
  SLOTS_DESEMPENO_CC,
  horaSvAhora,
  minutoSvAhora,
  slotActivoAhora,
  slotParaCapturaManual,
  slotPendienteParaCapturarAhora,
  type SlotDesempenoId,
}

const COL = 'ccDesempenoSnapshots'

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
  let rangoDatos = String(input.rangoDatos || '').trim()
  if (!metricas && input.html) {
    const parsed = parseDesempenoHtmlCc(input.html)
    if (!parsed) throw new Error('No se pudieron leer métricas del HTML de planta')
    metricas = parsed.metricas
    if (!rangoDatos && parsed.rangoDatos) rangoDatos = String(parsed.rangoDatos).trim()
  }
  if (!metricas) throw new Error('Faltan métricas de desempeño')

  const urlFuente = String(input.urlFuente || '').trim() || 'bridge:cmstat'
  const snapshot: DesempenoSnapshotCc = {
    id,
    fecha,
    slot: input.slot,
    slotLabel: input.slotLabel || slotMeta?.label || input.slot,
    capturadoEn: new Date().toISOString(),
    capturadoPor: input.capturadoPor.trim().toLowerCase(),
    fuente: input.fuente,
    urlFuente,
    ...(rangoDatos ? { rangoDatos } : {}),
    metricas,
  }

  if (input.soloSiNuevo !== false) {
    // Escritor único: si otra sesión de jefatura creó el corte mientras tanto, no se pisa.
    const res = await runTransaction(db(), async (tx) => {
      const prev = await tx.get(ref)
      if (prev.exists()) {
        return { created: false, snapshot: { ...(prev.data() as DesempenoSnapshotCc), id } }
      }
      tx.set(ref, snapshot)
      return { created: true, snapshot }
    })
    return { id, ...res }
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
