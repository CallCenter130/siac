/**
 * Lecturas de Firestore para el reporte «Atención al Usuario» (solo lectura).
 * El acceso lo deciden las reglas: ADMIN_SEDE solo ve su sede; SUPERVISOR, ADMIN y ROOT leen todo.
 * Nunca se registran en consola gestiones ni fichas.
 */

import { collection, doc, getDoc, getDocs, orderBy, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  mapMetricsDaily,
  metricsDailyRef,
} from '@/modules/presencial/api/metricsDaily'
import {
  REPORTE_MAX_FICHAS,
  esGestionAtus,
  fechasDelRango,
  limitesRangoSvUtc,
  type FichaReporte,
  type GestionReporte,
  type RangoReporte,
} from '@/modules/atus/lib/reporteAtencionUsuario'
import type { MetricsDaily } from '@/types/turnos'

const LOTE_FICHAS = 25

function texto(v: unknown): string | undefined {
  const s = typeof v === 'string' ? v.trim() : ''
  return s || undefined
}

export async function fetchGestionesAtusRango(
  sedeId: string,
  rango: RangoReporte
): Promise<GestionReporte[]> {
  if (!sedeId) return []
  const { desdeIso, hastaIso } = limitesRangoSvUtc(rango)
  const q = query(
    collection(getSiacFirestore(), 'gestiones'),
    where('sedeId', '==', sedeId),
    where('registradoEn', '>=', desdeIso),
    where('registradoEn', '<', hastaIso),
    orderBy('registradoEn', 'asc')
  )
  const snap = await getDocs(q)
  return snap.docs
    .map((d): GestionReporte => {
      const x = d.data()
      return {
        keyAtus: String(x.keyAtus || ''),
        tramiteCod: String(x.tramiteCod || ''),
        tramiteNombre: String(x.tramiteNombre || ''),
        oficinaNombre: texto(x.oficinaNombre),
        proviene: texto(x.proviene),
        tipoAudienciaNombre: texto(x.tipoAudienciaNombre),
        tipoCorrespondenciaNombre: texto(x.tipoCorrespondenciaNombre),
        valorExtra: texto(x.valorExtra),
        agenteEmail: String(x.agenteEmail || ''),
        sedeId: texto(x.sedeId),
        registradoEn: String(x.registradoEn || ''),
        origen: texto(x.origen),
      }
    })
    .filter(esGestionAtus)
}

/** Lee solo los campos de clasificación de cada ficha; el resto se descarta al instante. */
export async function fetchFichasDeGestiones(
  gestiones: GestionReporte[]
): Promise<{ fichas: Map<string, FichaReporte>; truncado: boolean }> {
  const unicas = Array.from(new Set(gestiones.map((g) => g.keyAtus).map((k) => k.trim().toUpperCase()).filter(Boolean)))
  const truncado = unicas.length > REPORTE_MAX_FICHAS
  const lista = unicas.slice(0, REPORTE_MAX_FICHAS)
  const fichas = new Map<string, FichaReporte>()
  const db = getSiacFirestore()
  for (let i = 0; i < lista.length; i += LOTE_FICHAS) {
    const lote = lista.slice(i, i + LOTE_FICHAS)
    const snaps = await Promise.all(
      lote.map((k) => getDoc(doc(db, 'ciudadanos', k)).catch(() => null))
    )
    snaps.forEach((s, j) => {
      if (!s?.exists()) return
      const x = s.data()
      fichas.set(lote[j], {
        tipoDoc: texto(x.tipoDoc),
        sexo: texto(x.sexo),
        caracteristica: texto(x.caracteristica),
        paisId: texto(x.paisId),
        creadoEn: texto(x.creadoEn),
        origen: texto(x.origen),
      })
    })
  }
  return { fichas, truncado }
}

/** Un documento por día (`metricsDaily`) para la cola de Registro de Usuario. */
export async function fetchMetricsDiasSede(
  sedeId: string,
  rango: RangoReporte
): Promise<MetricsDaily[]> {
  if (!sedeId) return []
  const fechas = fechasDelRango(rango.desde, rango.hasta)
  const snaps = await Promise.all(
    fechas.map((f) => getDoc(metricsDailyRef(sedeId, f)).catch(() => null))
  )
  const out: MetricsDaily[] = []
  snaps.forEach((s, i) => {
    if (!s?.exists()) return
    const m = mapMetricsDaily(s.data() as Record<string, unknown>)
    if (m.fecha === fechas[i]) out.push(m)
  })
  return out
}
