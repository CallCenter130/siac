/**
 * Firestore: leer una evaluación de calidad, su historial de ediciones y guardar una edición
 * (actualización + historial en el mismo lote). Colección `ccMonitoreoCalidad/{id}/historial/{version}`.
 */
import { collection, doc, getDoc, getDocs, orderBy, query, runTransaction } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { mapMonitoreoCalidadCc, type MonitoreoCalidadCc } from './monitoreoCalidadCc'
import {
  prepararEdicionQaCc,
  type CambiosEdicionQa,
  type HistorialEdicionQa,
} from '../lib/edicionMonitoreoCc'

const COL = 'ccMonitoreoCalidad'

export type EvaluacionEditableQa = MonitoreoCalidadCc & {
  versionEdicion?: number
  editadoPor?: string
  editadoEn?: string
}

export async function leerEvaluacionQaCc(id: string): Promise<EvaluacionEditableQa | null> {
  const snap = await getDoc(doc(getSiacFirestore(), COL, id))
  if (!snap.exists()) return null
  const d = snap.data() as Partial<EvaluacionEditableQa>
  return {
    ...mapMonitoreoCalidadCc(id, d),
    versionEdicion: Number(d.versionEdicion) || 0,
    editadoPor: d.editadoPor || undefined,
    editadoEn: d.editadoEn || undefined,
  }
}

export async function listarHistorialEdicionQaCc(id: string): Promise<HistorialEdicionQa[]> {
  const snap = await getDocs(
    query(collection(getSiacFirestore(), COL, id, 'historial'), orderBy('version', 'desc'))
  )
  return snap.docs.map((d) => ({ ...(d.data() as Omit<HistorialEdicionQa, 'id'>), id: d.id }))
}

export async function editarEvaluacionQaCc(opts: {
  id: string
  cambios: CambiosEdicionQa
  motivo: string
  editorEmail: string
  editorNombre?: string
}): Promise<EvaluacionEditableQa> {
  const ref = doc(getSiacFirestore(), COL, opts.id)
  await runTransaction(getSiacFirestore(), async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('La evaluación ya no existe.')
    const d = snap.data() as Partial<EvaluacionEditableQa>
    const actual: EvaluacionEditableQa = {
      ...mapMonitoreoCalidadCc(opts.id, d),
      versionEdicion: Number(d.versionEdicion) || 0,
    }
    const p = prepararEdicionQaCc({
      actual,
      cambios: opts.cambios,
      motivo: opts.motivo,
      editorEmail: opts.editorEmail,
      editorNombre: opts.editorNombre,
    })
    tx.update(ref, p.actualizacion)
    tx.set(doc(getSiacFirestore(), COL, opts.id, 'historial', String(p.version)), p.historial)
  })
  const nuevo = await leerEvaluacionQaCc(opts.id)
  if (!nuevo) throw new Error('No se pudo releer la evaluación.')
  return nuevo
}
