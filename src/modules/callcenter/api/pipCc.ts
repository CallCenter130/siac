/**
 * Plan de mejora PIP agente CC (RH-PIP-008).
 * Flujo: QA → Coaching → Cumplimiento → PIP.
 * Colección `ccPip`.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import { folioCc } from './calidadCcConfig'
import { ITEMS_MONITOREO_CC } from './monitoreoCalidadCc'

const COL = 'ccPip'

export type PipObjetivoCc = {
  texto: string
  lineaBase: string
  meta: string
  fuente: string
  /** Criterio QA asociado (opcional). */
  criterioId: string
}

export type PipCc = {
  id: string
  folio: string
  agenteEmail: string
  supervisorEmail: string
  fechaInicio: string
  fechaFin: string
  /** @deprecated texto libre; usar coachingIds */
  coachingsPrevios: string
  coachingIds: string[]
  coachingFolios: string[]
  qaIds: string[]
  qaFolios: string[]
  cumplimientoIds: string[]
  criteriosFoco: string[]
  diagnostico: string
  objetivos: PipObjetivoCc[]
  apoyoEmpresa: string
  estado: 'activo' | 'cumplio' | 'parcial' | 'no_cumplio' | 'cancelado'
  resultadoNotas: string
  decision: string
  creadoEn: string
  actualizadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

function addDays(fecha: string, days: number): string {
  const d = new Date(`${fecha}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function objetivoDesdeCriterio(criterioId: string): PipObjetivoCc {
  const c = ITEMS_MONITOREO_CC.find((i) => i.id === criterioId)
  return {
    texto: c ? `Mejorar: ${c.label}` : '',
    lineaBase: '',
    meta: '',
    fuente: 'QA / Coaching',
    criterioId: criterioId || '',
  }
}

export async function guardarPipCc(input: {
  agenteEmail: string
  supervisorEmail: string
  fechaInicio?: string
  dias?: number
  diagnostico?: string
  objetivos: PipObjetivoCc[]
  apoyoEmpresa?: string
  coachingIds?: string[]
  coachingFolios?: string[]
  qaIds?: string[]
  qaFolios?: string[]
  cumplimientoIds?: string[]
  criteriosFoco?: string[]
}): Promise<PipCc> {
  const agenteEmail = input.agenteEmail.trim().toLowerCase()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  if (!agenteEmail || !supervisorEmail) throw new Error('Agente y supervisor obligatorios')

  const coachingIds = (input.coachingIds || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20)
  if (!coachingIds.length) {
    throw new Error('Seleccione al menos un coaching previo (flujo QA → Coaching → PIP)')
  }

  const criteriosFoco = (input.criteriosFoco || [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 8)
  if (!criteriosFoco.length) {
    throw new Error('Seleccione al menos un criterio QA en foco')
  }

  const objetivos = (input.objetivos || [])
    .filter((o) => String(o.texto || '').trim())
    .slice(0, 3)
    .map((o) => ({
      texto: String(o.texto).trim().slice(0, 500),
      lineaBase: String(o.lineaBase || '').trim().slice(0, 120),
      meta: String(o.meta || '').trim().slice(0, 120),
      fuente: String(o.fuente || '').trim().slice(0, 120),
      criterioId: String(o.criterioId || '').trim().slice(0, 40),
    }))
  if (!objetivos.length) throw new Error('Al menos un objetivo medible (máx. 3)')

  const fechaInicio = (input.fechaInicio || fechaSvHoy()).trim()
  const dias = Math.min(45, Math.max(15, input.dias || 30))
  const fechaFin = addDays(fechaInicio, dias)
  const ahora = new Date().toISOString()
  const folio = folioCc('PIP', fechaInicio)
  const id = `${fechaInicio}_${emailKey(agenteEmail)}_${Date.now()}`
  const coachingFolios = (input.coachingFolios || []).map((x) => String(x).trim()).filter(Boolean)

  const docRow: PipCc = {
    id,
    folio,
    agenteEmail,
    supervisorEmail,
    fechaInicio,
    fechaFin,
    coachingsPrevios: coachingFolios.join(', ') || coachingIds.join(', '),
    coachingIds,
    coachingFolios,
    qaIds: (input.qaIds || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20),
    qaFolios: (input.qaFolios || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20),
    cumplimientoIds: (input.cumplimientoIds || [])
      .map((x) => String(x).trim())
      .filter(Boolean)
      .slice(0, 20),
    criteriosFoco,
    diagnostico: String(input.diagnostico || '').trim().slice(0, 2000),
    objetivos,
    apoyoEmpresa: String(input.apoyoEmpresa || '').trim().slice(0, 2000),
    estado: 'activo',
    resultadoNotas: '',
    decision: '',
    creadoEn: ahora,
    actualizadoEn: ahora,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function cerrarPipCc(input: {
  id: string
  cerradoPor: string
  estado: 'cumplio' | 'parcial' | 'no_cumplio' | 'cancelado'
  resultadoNotas?: string
  decision?: string
}): Promise<void> {
  const ahora = new Date().toISOString()
  await setDoc(
    doc(db(), COL, input.id),
    {
      estado: input.estado,
      resultadoNotas: String(input.resultadoNotas || '').trim().slice(0, 2000),
      decision: String(input.decision || '').trim().slice(0, 1000),
      cerradoPor: input.cerradoPor.trim().toLowerCase(),
      actualizadoEn: ahora,
    },
    { merge: true }
  )
}

export async function listarPipCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<PipCc[]> {
  const q = query(
    collection(db(), COL),
    where('fechaInicio', '>=', opts.desde.trim()),
    where('fechaInicio', '<=', opts.hasta.trim()),
    orderBy('fechaInicio', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(100, opts.max || 40))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data() as PipCc
    return {
      ...data,
      id: d.id,
      folio: data.folio || d.id,
      coachingIds: data.coachingIds || [],
      coachingFolios: data.coachingFolios || [],
      qaIds: data.qaIds || [],
      qaFolios: data.qaFolios || [],
      cumplimientoIds: data.cumplimientoIds || [],
      criteriosFoco: data.criteriosFoco || [],
      objetivos: (data.objetivos || []).map((o) => ({
        ...o,
        criterioId: o.criterioId || '',
      })),
    }
  })
}
