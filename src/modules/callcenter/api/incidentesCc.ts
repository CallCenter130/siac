/**
 * Incidentes operativos CC — ciclo SUP-LOG-004 / SUP-LOG-005 V2.
 * Colección `ccIncidentes`.
 */
import {
  collection,
  doc,
  getDoc,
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

const COL = 'ccIncidentes'

export const TIPOS_INCIDENTE_CC = [
  'TEC',
  'TEL',
  'SIAC',
  'CON',
  'SEG',
  'PII',
  'OPS',
  'PER',
  'INF',
  'ELE',
  'USU',
  'NOR',
  'FM',
  'COR',
  'GRB',
] as const
export type TipoIncidenteCc = (typeof TIPOS_INCIDENTE_CC)[number]

/** P1 crítico … P4 bajo (también se aceptan 1–4 legacy). */
export const SEVERIDADES_CC = [1, 2, 3, 4] as const
export type SeveridadIncidenteCc = (typeof SEVERIDADES_CC)[number]

export const ESTADOS_INCIDENTE_CC = [
  'detectado',
  'registrado',
  'clasificado',
  'contenido',
  'escalado',
  'en_investigacion',
  'resuelto',
  'validado',
  'cerrado',
] as const
export type EstadoIncidenteCc = (typeof ESTADOS_INCIDENTE_CC)[number]

/** Alcance: agente(s) o institucional. El turno va en campo aparte. */
export const ALCANCES_INCIDENTE = ['agente', 'institucional'] as const
export type AlcanceIncidente = (typeof ALCANCES_INCIDENTE)[number]

export const AFECTACIONES_INCIDENTE = [
  'Sin servicio / caída total',
  'Degradación de calidad',
  'Retrasos / cola alta',
  'Agentes sin herramientas',
  'Riesgo datos / seguridad',
  'Afectación a ciudadanos',
  'Otro',
] as const

export type EventoTimelineInc = {
  ts: string
  evento: string
  por: string
}

export type IncidenteCc = {
  id: string
  folio: string
  fecha: string
  horaDetectado: string
  tipo: TipoIncidenteCc
  severidad: SeveridadIncidenteCc
  descripcion: string
  afectacion: string
  accionInmediata: string
  escaladoA: string
  estado: EstadoIncidenteCc | 'abierto' | 'cerrado'
  alcance: AlcanceIncidente | ''
  turno: string
  agentesAfectados: string[]
  agentesTodos: boolean
  usuariosAfectados: string
  serviciosAfectados: string[]
  registradoPor: string
  causaProbable: string
  causaRaiz: string
  solucion: string
  accionPreventiva: string
  timeline: EventoTimelineInc[]
  creadoEn: string
  actualizadoEn: string
}

function db() {
  return getSiacFirestore()
}

/** Catálogo unificado: el selector «Servicios afectados» usa estos códigos. */
export const LABEL_TIPO_INCIDENTE: Record<TipoIncidenteCc, string> = {
  TEL: 'Telefonía / planta',
  SIAC: 'SIAC / Bridge',
  CON: 'Internet / LAN',
  COR: 'Correo institucional',
  GRB: 'Grabación / announcement',
  ELE: 'Electricidad',
  TEC: 'Tecnológico (otro)',
  SEG: 'Seguridad de información',
  PII: 'Protección de datos personales',
  OPS: 'Operativo / piso',
  PER: 'Personal',
  INF: 'Infraestructura',
  USU: 'Usuario / ciudadano',
  NOR: 'Normativo',
  FM: 'Fuerza mayor',
}

/** Orden de presentación en el picker de servicios. */
export const SERVICIOS_INCIDENTE_UI: TipoIncidenteCc[] = [
  'TEL',
  'SIAC',
  'CON',
  'COR',
  'GRB',
  'ELE',
  'SEG',
  'PII',
  'OPS',
  'INF',
  'TEC',
  'USU',
  'NOR',
  'FM',
  'PER',
]

export const LABEL_SEVERIDAD: Record<SeveridadIncidenteCc, string> = {
  1: 'P1 — Crítico (interrupción generalizada o riesgo datos/seguridad)',
  2: 'P2 — Alto (afectación importante de servicio o grupo)',
  3: 'P3 — Moderado',
  4: 'P4 — Bajo',
}

export async function guardarIncidenteCc(input: {
  fecha?: string
  horaDetectado?: string
  tipo: TipoIncidenteCc
  severidad: SeveridadIncidenteCc
  descripcion: string
  afectacion?: string
  accionInmediata?: string
  escaladoA?: string
  alcance?: AlcanceIncidente | ''
  turno?: string
  agentesAfectados?: string[]
  agentesTodos?: boolean
  usuariosAfectados?: string
  serviciosAfectados?: string[]
  registradoPor: string
  causaProbable?: string
  causaRaiz?: string
  solucion?: string
  accionPreventiva?: string
}): Promise<IncidenteCc> {
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const registradoPor = input.registradoPor.trim().toLowerCase()
  if (!registradoPor) throw new Error('Registrado por obligatorio')
  const descripcion = String(input.descripcion || '').trim()
  if (!descripcion) throw new Error('Descripción objetiva obligatoria')
  const creadoEn = new Date().toISOString()
  const id = `${fecha}_${input.tipo}_${Date.now()}`
  const folio = folioCc('INC', fecha)
  const sev = input.severidad
  const estado: EstadoIncidenteCc =
    sev <= 2 && String(input.escaladoA || '').trim() ? 'escalado' : 'registrado'
  const timeline: EventoTimelineInc[] = [
    { ts: creadoEn, evento: 'Detectado / registrado', por: registradoPor },
  ]
  if (estado === 'escalado') {
    timeline.push({
      ts: creadoEn,
      evento: `Escalado a ${input.escaladoA}`,
      por: registradoPor,
    })
  }
  const servicioLabel = LABEL_TIPO_INCIDENTE[input.tipo] || input.tipo
  const docRow: IncidenteCc = {
    id,
    folio,
    fecha,
    horaDetectado: String(input.horaDetectado || '').trim() || creadoEn.slice(11, 16),
    tipo: input.tipo,
    severidad: sev,
    descripcion: descripcion.slice(0, 2000),
    afectacion: String(input.afectacion || '').trim().slice(0, 1000),
    accionInmediata: String(input.accionInmediata || '').trim().slice(0, 1000),
    escaladoA: String(input.escaladoA || '').trim().slice(0, 200),
    estado,
    alcance: input.alcance || '',
    turno: String(input.turno || '').trim().slice(0, 40),
    agentesAfectados: (input.agentesAfectados || [])
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 80),
    agentesTodos: input.agentesTodos === true,
    usuariosAfectados: String(input.usuariosAfectados || '').trim().slice(0, 40),
    serviciosAfectados: (input.serviciosAfectados || [servicioLabel]).slice(0, 12),
    registradoPor,
    causaProbable: String(input.causaProbable || '').trim().slice(0, 1000),
    causaRaiz: String(input.causaRaiz || '').trim().slice(0, 1000),
    solucion: String(input.solucion || '').trim().slice(0, 1000),
    accionPreventiva: String(input.accionPreventiva || '').trim().slice(0, 1000),
    timeline,
    creadoEn,
    actualizadoEn: creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function actualizarEstadoIncidenteCc(input: {
  id: string
  estado: EstadoIncidenteCc
  por: string
  nota?: string
  causaRaiz?: string
  solucion?: string
  accionPreventiva?: string
}): Promise<void> {
  const ref = doc(db(), COL, input.id)
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('Incidente no encontrado')
  const prev = snap.data() as IncidenteCc
  const ahora = new Date().toISOString()
  const timeline = [...(prev.timeline || [])]
  timeline.push({
    ts: ahora,
    evento: input.nota || `Estado → ${input.estado}`,
    por: input.por.trim().toLowerCase(),
  })
  await setDoc(
    ref,
    {
      ...prev,
      id: input.id,
      estado: input.estado,
      causaRaiz: input.causaRaiz ?? prev.causaRaiz,
      solucion: input.solucion ?? prev.solucion,
      accionPreventiva: input.accionPreventiva ?? prev.accionPreventiva,
      timeline,
      actualizadoEn: ahora,
    },
    { merge: true }
  )
}

export async function listarIncidentesCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<IncidenteCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(150, opts.max || 60))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data() as IncidenteCc
    return {
      ...data,
      id: d.id,
      folio: data.folio || d.id,
      timeline: data.timeline || [],
      serviciosAfectados: data.serviciosAfectados || [],
      agentesAfectados: data.agentesAfectados || [],
      agentesTodos: data.agentesTodos === true,
      turno: data.turno || '',
    }
  })
}
