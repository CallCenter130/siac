/**
 * Registro de coaching / retroalimentación CC (CC-PCD-RET-001 + formulario formal).
 * Colección `ccCoaching`.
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

const COL = 'ccCoaching'

export const MOTIVOS_COACHING_CC = [
  'qa',
  'kpi',
  'incumplimiento',
  'error_informacion',
  'error_procedimiento',
  'comunicacion',
  'registro',
  'queja_ciudadana',
  'reincidencia',
  'otro',
] as const

export type MotivoCoachingCc = (typeof MOTIVOS_COACHING_CC)[number]

export const RESULTADOS_SEGUIMIENTO_COACHING = [
  'mejoro',
  'parcial',
  'no_mejoro',
  'nueva_intervencion',
  'pendiente',
] as const

export type ResultadoSeguimientoCoaching =
  (typeof RESULTADOS_SEGUIMIENTO_COACHING)[number]

export type CoachingCc = {
  id: string
  folio: string
  fechaSesion: string
  agenteEmail: string
  coachEmail: string
  periodoDesde: string
  periodoHasta: string
  /** formal = sesión programada; informal = feedback inmediato */
  tipo: 'formal' | 'informal'
  origen: string
  motivos: MotivoCoachingCc[]
  motivoObjetivo: string
  brecha: string
  comportamientoEsperado: string
  fortalezas: string
  mejoras: string
  planAccion: string
  compromisoAgente: string
  proximoSeguimiento: string
  resultadoSeguimiento: ResultadoSeguimientoCoaching
  estado: 'abierto' | 'en_seguimiento' | 'cerrado'
  /** IDs / folios de evaluaciones QA referenciadas */
  monitoreoIds: string[]
  qaFolios: string[]
  /** Criterios QA en foco (ids ITEMS_MONITOREO) */
  criteriosFoco: string[]
  creadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

export async function guardarCoachingCc(input: {
  fechaSesion?: string
  agenteEmail: string
  coachEmail: string
  periodoDesde: string
  periodoHasta: string
  tipo?: 'formal' | 'informal'
  origen?: string
  motivos?: MotivoCoachingCc[]
  motivoObjetivo?: string
  brecha?: string
  comportamientoEsperado?: string
  fortalezas?: string
  mejoras?: string
  planAccion?: string
  compromisoAgente?: string
  proximoSeguimiento?: string
  resultadoSeguimiento?: ResultadoSeguimientoCoaching
  estado?: 'abierto' | 'en_seguimiento' | 'cerrado'
  monitoreoIds?: string[]
  qaFolios?: string[]
  criteriosFoco?: string[]
}): Promise<CoachingCc> {
  const fechaSesion = (input.fechaSesion || fechaSvHoy()).trim()
  const agenteEmail = input.agenteEmail.trim().toLowerCase()
  const coachEmail = input.coachEmail.trim().toLowerCase()
  if (!agenteEmail || !coachEmail) throw new Error('Agente y coach son obligatorios')
  const periodoDesde = input.periodoDesde.trim() || fechaSesion
  const periodoHasta = input.periodoHasta.trim() || fechaSesion
  const monitoreoIds = (input.monitoreoIds || [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 20)

  const creadoEn = new Date().toISOString()
  const id = `${fechaSesion}_${emailKey(agenteEmail)}_${Date.now()}`
  const folio = folioCc('COA', fechaSesion)
  const motivos = (input.motivos || []).filter((m) =>
    (MOTIVOS_COACHING_CC as readonly string[]).includes(m)
  ) as MotivoCoachingCc[]
  const docRow: CoachingCc = {
    id,
    folio,
    fechaSesion,
    agenteEmail,
    coachEmail,
    periodoDesde,
    periodoHasta,
    tipo: input.tipo === 'informal' ? 'informal' : 'formal',
    origen: String(input.origen || 'monitoreo').trim().slice(0, 80),
    motivos,
    motivoObjetivo: String(input.motivoObjetivo || '').trim().slice(0, 2000),
    brecha: String(input.brecha || '').trim().slice(0, 2000),
    comportamientoEsperado: String(input.comportamientoEsperado || '').trim().slice(0, 2000),
    fortalezas: String(input.fortalezas || '').trim().slice(0, 2000),
    mejoras: String(input.mejoras || '').trim().slice(0, 2000),
    planAccion: String(input.planAccion || '').trim().slice(0, 2000),
    compromisoAgente: String(input.compromisoAgente || '').trim().slice(0, 2000),
    proximoSeguimiento: String(input.proximoSeguimiento || '').trim(),
    resultadoSeguimiento: (RESULTADOS_SEGUIMIENTO_COACHING as readonly string[]).includes(
      input.resultadoSeguimiento || ''
    )
      ? (input.resultadoSeguimiento as ResultadoSeguimientoCoaching)
      : 'pendiente',
    estado: input.estado || 'abierto',
    monitoreoIds,
    qaFolios: (input.qaFolios || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20),
    criteriosFoco: (input.criteriosFoco || [])
      .map((x) => String(x).trim())
      .filter(Boolean)
      .slice(0, 12),
    creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function listarCoachingCc(opts: {
  desde: string
  hasta: string
  agenteEmail?: string
  max?: number
}): Promise<CoachingCc[]> {
  const desde = opts.desde.trim()
  const hasta = opts.hasta.trim()
  const max = Math.min(200, opts.max || 80)
  const q = query(
    collection(db(), COL),
    where('fechaSesion', '>=', desde),
    where('fechaSesion', '<=', hasta),
    orderBy('fechaSesion', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  let rows = snap.docs.map((d) => {
    const data = d.data() as Partial<CoachingCc>
    return {
      id: d.id,
      folio: data.folio || d.id,
      fechaSesion: data.fechaSesion || '',
      agenteEmail: data.agenteEmail || '',
      coachEmail: data.coachEmail || '',
      periodoDesde: data.periodoDesde || '',
      periodoHasta: data.periodoHasta || '',
      tipo: data.tipo === 'informal' ? 'informal' : 'formal',
      origen: data.origen || '',
      motivos: (data.motivos || []) as MotivoCoachingCc[],
      motivoObjetivo: data.motivoObjetivo || '',
      brecha: data.brecha || '',
      comportamientoEsperado: data.comportamientoEsperado || '',
      fortalezas: data.fortalezas || '',
      mejoras: data.mejoras || '',
      planAccion: data.planAccion || '',
      compromisoAgente: data.compromisoAgente || '',
      proximoSeguimiento: data.proximoSeguimiento || '',
      resultadoSeguimiento: (data.resultadoSeguimiento || 'pendiente') as ResultadoSeguimientoCoaching,
      estado: data.estado || 'abierto',
      monitoreoIds: data.monitoreoIds || [],
      qaFolios: data.qaFolios || [],
      criteriosFoco: data.criteriosFoco || [],
      creadoEn: data.creadoEn || '',
    } satisfies CoachingCc
  })
  const agente = opts.agenteEmail?.trim().toLowerCase()
  if (agente) rows = rows.filter((r) => r.agenteEmail === agente)
  return rows
}
