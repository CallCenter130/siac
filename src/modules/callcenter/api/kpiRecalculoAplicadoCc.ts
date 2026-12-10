/** Lectura y escritura de `ccKpiRecalculoAplicado` (valores del KPI aplicados a los colaboradores). */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  writeBatch,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  COL_KPI_RECALCULO_APLICADO,
  DOC_KPI_RECALCULO_ACTUAL,
  SUB_KPI_RECALCULO_HISTORIAL,
  mismosValoresKpiRecalculoCc,
  validarValoresKpiRecalculoCc,
  type HistorialKpiRecalculoCc,
  type KpiRecalculoAplicadoCc,
  type ValoresKpiRecalculoCc,
} from '../lib/kpiRecalculoAplicadoCc'

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function mapear(x: Record<string, unknown>): KpiRecalculoAplicadoCc {
  return {
    colaboradoresEvaluados: num(x.colaboradoresEvaluados, 6),
    pisoGestionesDia: num(x.pisoGestionesDia, 35),
    cicloDesde: String(x.cicloDesde || ''),
    cicloHasta: String(x.cicloHasta || ''),
    aplicadoPorEmail: String(x.aplicadoPorEmail || '').toLowerCase(),
    aplicadoEn: String(x.aplicadoEn || ''),
  }
}

function valoresDe(x: unknown): ValoresKpiRecalculoCc | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  return {
    colaboradoresEvaluados: num(o.colaboradoresEvaluados, 6),
    pisoGestionesDia: num(o.pisoGestionesDia, 35),
    cicloDesde: String(o.cicloDesde || ''),
    cicloHasta: String(o.cicloHasta || ''),
  }
}

/** Valores aplicados vigentes, o null si nunca se aplicó un recálculo. */
export async function leerKpiRecalculoAplicadoCc(): Promise<KpiRecalculoAplicadoCc | null> {
  const snap = await getDoc(doc(getSiacFirestore(), COL_KPI_RECALCULO_APLICADO, DOC_KPI_RECALCULO_ACTUAL))
  return snap.exists() ? mapear(snap.data() as Record<string, unknown>) : null
}

export async function listarHistorialKpiRecalculoCc(max = 10): Promise<HistorialKpiRecalculoCc[]> {
  const snap = await getDocs(
    query(
      collection(getSiacFirestore(), COL_KPI_RECALCULO_APLICADO, DOC_KPI_RECALCULO_ACTUAL, SUB_KPI_RECALCULO_HISTORIAL),
      orderBy('aplicadoEn', 'desc'),
      limit(max)
    )
  )
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return { ...mapear(x), id: d.id, anterior: valoresDe(x.anterior) }
  })
}

/**
 * Aplica el recálculo: escribe el doc `actual` y una entrada de historial (anterior vs nuevo) en un solo lote.
 * Idempotente: si los valores y el ciclo ya son los aplicados, no escribe nada.
 */
export async function aplicarKpiRecalculoCc(
  valores: ValoresKpiRecalculoCc,
  actorEmail: string
): Promise<{ aplicado: boolean; anterior: KpiRecalculoAplicadoCc | null }> {
  const err = validarValoresKpiRecalculoCc(valores)
  if (err) throw new Error(err)
  const anterior = await leerKpiRecalculoAplicadoCc()
  if (mismosValoresKpiRecalculoCc(anterior, valores)) return { aplicado: false, anterior }

  const db = getSiacFirestore()
  const aplicadoEn = new Date().toISOString()
  const nuevo: KpiRecalculoAplicadoCc = {
    colaboradoresEvaluados: valores.colaboradoresEvaluados,
    pisoGestionesDia: valores.pisoGestionesDia,
    cicloDesde: valores.cicloDesde,
    cicloHasta: valores.cicloHasta,
    aplicadoPorEmail: actorEmail.trim().toLowerCase(),
    aplicadoEn,
  }
  const batch = writeBatch(db)
  batch.set(doc(db, COL_KPI_RECALCULO_APLICADO, DOC_KPI_RECALCULO_ACTUAL), nuevo)
  const histRef = doc(collection(db, COL_KPI_RECALCULO_APLICADO, DOC_KPI_RECALCULO_ACTUAL, SUB_KPI_RECALCULO_HISTORIAL))
  batch.set(histRef, {
    ...nuevo,
    anterior: anterior
      ? {
          colaboradoresEvaluados: anterior.colaboradoresEvaluados,
          pisoGestionesDia: anterior.pisoGestionesDia,
          cicloDesde: anterior.cicloDesde,
          cicloHasta: anterior.cicloHasta,
        }
      : null,
  })
  await batch.commit()
  return { aplicado: true, anterior }
}
