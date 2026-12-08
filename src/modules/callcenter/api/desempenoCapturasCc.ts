/**
 * Capturas de planta (cmstat) cada 15 min + resumen diario (último acumulado del día).
 *
 * - `ccDesempenoCapturas/{fecha}_{HHMM}`: una captura por bucket de 15 min.
 *   Escritor único: antes de consultar la planta, la sesión reserva el bucket con una
 *   transacción (`estado: 'reservado'`). Las demás sesiones ven la reserva y no consultan.
 *   La reserva vence a los 3 min (si la sesión se cerró, otra puede tomarla).
 * - `ccDesempenoDia/{fecha}`: último acumulado del día (lo usan «Tu meta de hoy», el KPI
 *   y el informe sin leer todas las capturas).
 *
 * Solo ROOT / ADMIN / JEFE_CC / SUPERVISOR_CC escriben (reglas de Firestore).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type { MetricasDesempenoCc } from '../lib/desempenoPlantaCc'
import type { CapturaPlantaCc, PlantaDiaCc } from '../lib/kpiPlantaRealCc'

const COL = 'ccDesempenoCapturas'
const COL_DIA = 'ccDesempenoDia'
export const LEASE_CAPTURA_MS = 3 * 60_000

export type CapturaDesempenoDocCc = {
  id: string
  fecha: string
  bucket: string
  hora: string
  estado: 'reservado' | 'ok'
  capturadoPor: string
  sesionId?: string
  reservadoEn?: Timestamp | null
  capturadoEn?: string
  fuente?: string
  urlFuente?: string
  rangoDatos?: string
  metricas?: MetricasDesempenoCc
}

export type ResumenPlantaDiaDocCc = {
  fecha: string
  hora: string
  bucket: string
  metricas: MetricasDesempenoCc
  rangoDatos?: string
  capturadoPor: string
  actualizadoEn: string
}

function db() {
  return getSiacFirestore()
}

export function idCapturaDesempenoCc(fecha: string, bucket: string): string {
  return `${fecha}_${bucket}`
}

export type ResultadoReservaCc = 'reservada' | 'ya-capturada' | 'en-curso'

/**
 * Reserva el bucket para esta sesión (transacción). Solo si devuelve 'reservada'
 * la sesión debe consultar la planta.
 */
export async function reservarCapturaDesempenoCc(input: {
  fecha: string
  bucket: string
  hora: string
  email: string
  sesionId: string
}): Promise<ResultadoReservaCc> {
  const email = input.email.trim().toLowerCase()
  const ref = doc(db(), COL, idCapturaDesempenoCc(input.fecha, input.bucket))
  return runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref)
    if (snap.exists()) {
      const d = snap.data() as Partial<CapturaDesempenoDocCc>
      if (d.estado === 'ok') return 'ya-capturada' as const
      const reservadoMs =
        d.reservadoEn && typeof d.reservadoEn.toMillis === 'function' ? d.reservadoEn.toMillis() : 0
      const vigente = reservadoMs > 0 && Date.now() - reservadoMs < LEASE_CAPTURA_MS
      const propia = d.sesionId === input.sesionId && d.capturadoPor === email
      if (vigente && !propia) return 'en-curso' as const
    }
    tx.set(ref, {
      fecha: input.fecha,
      bucket: input.bucket,
      hora: input.hora,
      estado: 'reservado',
      capturadoPor: email,
      sesionId: input.sesionId,
      reservadoEn: serverTimestamp(),
    })
    return 'reservada' as const
  })
}

/** Completa la captura reservada y actualiza el resumen del día. */
export async function completarCapturaDesempenoCc(input: {
  fecha: string
  bucket: string
  hora: string
  email: string
  sesionId: string
  metricas: MetricasDesempenoCc
  rangoDatos?: string
  fuente: string
  urlFuente: string
}): Promise<void> {
  const email = input.email.trim().toLowerCase()
  const ref = doc(db(), COL, idCapturaDesempenoCc(input.fecha, input.bucket))
  await updateDoc(ref, {
    estado: 'ok',
    capturadoPor: email,
    sesionId: input.sesionId,
    capturadoEn: new Date().toISOString(),
    fuente: input.fuente,
    urlFuente: input.urlFuente,
    ...(input.rangoDatos ? { rangoDatos: input.rangoDatos } : {}),
    metricas: input.metricas,
  })
  await actualizarResumenPlantaDiaCc({
    fecha: input.fecha,
    bucket: input.bucket,
    hora: input.hora,
    email,
    metricas: input.metricas,
    rangoDatos: input.rangoDatos,
  }).catch(() => undefined)
}

/** Guarda el último acumulado del día solo si es más reciente / mayor que el guardado. */
export async function actualizarResumenPlantaDiaCc(input: {
  fecha: string
  bucket: string
  hora: string
  email: string
  metricas: MetricasDesempenoCc
  rangoDatos?: string
}): Promise<boolean> {
  const ref = doc(db(), COL_DIA, input.fecha)
  return runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref)
    if (snap.exists()) {
      const prev = snap.data() as ResumenPlantaDiaDocCc
      const prevTot = Number(prev.metricas?.totalLlamadas) || 0
      const tot = Number(input.metricas.totalLlamadas) || 0
      if (String(prev.bucket || '') >= input.bucket && prevTot >= tot) return false
    }
    const data: ResumenPlantaDiaDocCc = {
      fecha: input.fecha,
      hora: input.hora,
      bucket: input.bucket,
      metricas: input.metricas,
      ...(input.rangoDatos ? { rangoDatos: input.rangoDatos } : {}),
      capturadoPor: input.email.trim().toLowerCase(),
      actualizadoEn: new Date().toISOString(),
    }
    tx.set(ref, data)
    return true
  })
}

/** Capturas completadas de un rango (una sola consulta por campo `fecha`). */
export async function listarCapturasDesempenoRangoCc(
  desde: string,
  hasta: string
): Promise<CapturaPlantaCc[]> {
  const q = query(collection(db(), COL), where('fecha', '>=', desde), where('fecha', '<=', hasta))
  const snap = await getDocs(q)
  const out: CapturaPlantaCc[] = []
  for (const d of snap.docs) {
    const x = d.data() as Partial<CapturaDesempenoDocCc>
    if (x.estado !== 'ok' || !x.metricas || !x.fecha || !x.bucket) continue
    out.push({ fecha: x.fecha, bucket: x.bucket, metricas: x.metricas })
  }
  return out.sort((a, b) => (a.fecha + a.bucket).localeCompare(b.fecha + b.bucket))
}

/** Resumen diario (último acumulado) por fecha; null si ese día no hubo capturas 15 min. */
export async function listarResumenPlantaDiasCc(
  fechas: readonly string[]
): Promise<Record<string, PlantaDiaCc | null>> {
  const out: Record<string, PlantaDiaCc | null> = {}
  await Promise.all(
    fechas.map(async (f) => {
      try {
        const s = await getDoc(doc(db(), COL_DIA, f))
        if (!s.exists()) {
          out[f] = null
          return
        }
        const d = s.data() as ResumenPlantaDiaDocCc
        out[f] = d.metricas ? { fecha: f, hora: d.hora || '', metricas: d.metricas } : null
      } catch {
        out[f] = null
      }
    })
  )
  return out
}
