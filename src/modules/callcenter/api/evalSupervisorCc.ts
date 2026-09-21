/**
 * Evaluación de desempeño del supervisor CC (SUP-EVA-002).
 * Colección `ccEvalSupervisor`.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'

const COL = 'ccEvalSupervisor'

export const DIMENSIONES_EVA_SUP = [
  { id: 'operativos', label: 'Resultados operativos del equipo', peso: 30 },
  { id: 'calidad', label: 'Calidad y desarrollo', peso: 20 },
  { id: 'normativo', label: 'Cumplimiento normativo y documentación', peso: 20 },
  { id: 'liderazgo', label: 'Liderazgo y personas', peso: 15 },
  { id: 'admin', label: 'Administración y escalamiento', peso: 15 },
] as const

export type DimEvaId = (typeof DIMENSIONES_EVA_SUP)[number]['id']

export type EvalSupervisorCc = {
  id: string
  periodo: string
  supervisorEvaluado: string
  evaluadorEmail: string
  scores: Record<DimEvaId, number>
  total: number
  fortalezas: string
  oportunidades: string
  compromisos: string
  creadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 3
  return Math.min(5, Math.max(1, Math.round(n)))
}

export function calcularTotalEva(scores: Record<string, number>): number {
  let sum = 0
  let pesos = 0
  for (const d of DIMENSIONES_EVA_SUP) {
    const s = clampScore(Number(scores[d.id] ?? 3))
    sum += s * d.peso
    pesos += d.peso
  }
  return Math.round((sum / pesos) * 100) / 100
}

export function clasificacionEva(total: number): string {
  if (total >= 4.5) return 'Excede'
  if (total >= 3.5) return 'Cumple'
  if (total >= 2.5) return 'Cumple con reservas'
  return 'No cumple'
}

export async function guardarEvalSupervisorCc(input: {
  periodo: string
  supervisorEvaluado: string
  evaluadorEmail: string
  scores: Record<string, number>
  fortalezas?: string
  oportunidades?: string
  compromisos?: string
}): Promise<EvalSupervisorCc> {
  const supervisorEvaluado = input.supervisorEvaluado.trim().toLowerCase()
  const evaluadorEmail = input.evaluadorEmail.trim().toLowerCase()
  const periodo = input.periodo.trim()
  if (!supervisorEvaluado || !evaluadorEmail || !periodo) {
    throw new Error('Periodo, supervisor evaluado y evaluador son obligatorios')
  }
  const scores = Object.fromEntries(
    DIMENSIONES_EVA_SUP.map((d) => [d.id, clampScore(Number(input.scores[d.id] ?? 3))])
  ) as Record<DimEvaId, number>
  const total = calcularTotalEva(scores)
  const creadoEn = new Date().toISOString()
  const id = `${periodo}_${emailKey(supervisorEvaluado)}_${Date.now()}`
  const docRow: EvalSupervisorCc = {
    id,
    periodo,
    supervisorEvaluado,
    evaluadorEmail,
    scores,
    total,
    fortalezas: String(input.fortalezas || '').trim().slice(0, 2000),
    oportunidades: String(input.oportunidades || '').trim().slice(0, 2000),
    compromisos: String(input.compromisos || '').trim().slice(0, 2000),
    creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function listarEvalSupervisorCc(opts: {
  max?: number
}): Promise<EvalSupervisorCc[]> {
  const q = query(
    collection(db(), COL),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(80, opts.max || 30))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ ...(d.data() as Omit<EvalSupervisorCc, 'id'>), id: d.id }))
}

/** Periodo sugerido YYYY-Qn */
export function periodoTrimestreSv(d = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value || String(d.getFullYear())
  const m = Number(parts.find((p) => p.type === 'month')?.value || '1')
  const q = Math.ceil(m / 3)
  return `${y}-Q${q}`
}

export { fechaSvHoy }
