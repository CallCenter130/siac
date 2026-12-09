/**
 * Evaluación semanal del supervisor por la jefatura (`ccEvaluacionesJefeSup/{periodo}_{correo}`).
 * Un documento por supervisor y ciclo jueves–miércoles evaluado. Solo ROOT, ADMIN y JEFE_CC
 * leen y escriben (el supervisor no ve esta evaluación en SIAC; la jefatura se la comunica).
 */
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'

const COL = 'ccEvaluacionesJefeSup'

export const ACCIONES_EVAL_JEFE_SUP = [
  { id: 'reconocimiento', label: 'Reconocimiento' },
  { id: 'retroalimentacion', label: 'Retroalimentación' },
  { id: 'plan_mejora', label: 'Plan de mejora' },
  { id: 'escalamiento', label: 'Escalamiento' },
] as const
export type AccionEvalJefeSup = (typeof ACCIONES_EVAL_JEFE_SUP)[number]['id']

export const MAX_TEXTO_EVAL_JEFE = 1000

export type EvaluacionJefeSup = {
  /** Jueves en que inicia el ciclo evaluado (YYYY-MM-DD). */
  periodo: string
  supervisorEmail: string
  jefeEmail: string
  accion: AccionEvalJefeSup
  comentario: string
  compromiso: string
  /** La jefatura dejó constancia de que se lo comunicó al supervisor. */
  comunicado: boolean
  actualizadoEn: string
}

const emailKey = (e: string) => e.trim().toLowerCase().replace(/[.@]/g, '_')

export function idEvaluacionJefeSup(periodo: string, supervisorEmail: string): string {
  return `${periodo}_${emailKey(supervisorEmail)}`
}

export async function listarEvaluacionesJefeSup(periodo: string): Promise<EvaluacionJefeSup[]> {
  const snap = await getDocs(query(collection(getSiacFirestore(), COL), where('periodo', '==', periodo)))
  return snap.docs.map((d) => {
    const x = d.data() as Partial<EvaluacionJefeSup>
    return {
      periodo: String(x.periodo || ''),
      supervisorEmail: String(x.supervisorEmail || '').toLowerCase(),
      jefeEmail: String(x.jefeEmail || '').toLowerCase(),
      accion: (ACCIONES_EVAL_JEFE_SUP.some((a) => a.id === x.accion) ? x.accion : 'retroalimentacion') as AccionEvalJefeSup,
      comentario: String(x.comentario || ''),
      compromiso: String(x.compromiso || ''),
      comunicado: x.comunicado === true,
      actualizadoEn: String(x.actualizadoEn || ''),
    }
  })
}

export async function guardarEvaluacionJefeSup(input: {
  periodo: string
  supervisorEmail: string
  jefeEmail: string
  accion: AccionEvalJefeSup
  comentario: string
  compromiso: string
  comunicado: boolean
}): Promise<EvaluacionJefeSup> {
  const row: EvaluacionJefeSup = {
    periodo: input.periodo,
    supervisorEmail: input.supervisorEmail.trim().toLowerCase(),
    jefeEmail: input.jefeEmail.trim().toLowerCase(),
    accion: input.accion,
    comentario: input.comentario.trim().slice(0, MAX_TEXTO_EVAL_JEFE),
    compromiso: input.compromiso.trim().slice(0, MAX_TEXTO_EVAL_JEFE),
    comunicado: input.comunicado === true,
    actualizadoEn: new Date().toISOString(),
  }
  await setDoc(doc(getSiacFirestore(), COL, idEvaluacionJefeSup(row.periodo, row.supervisorEmail)), row)
  return row
}
