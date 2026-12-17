/**
 * Lógica pura del Informe Semanal — Call Center 130.
 * Agrega:
 *  1) Sección 1: Información según Planta Telefónica (Sheet tbl_transacciones / Snapshots / Manual)
 *  2) Sección 2: Información según Captura de Datos (gestiones + ciudadanos)
 *  3) Sección 3: Estadístico de Pausas (ccPausas)
 *  4) Sección 4: Comentarios del Informe (ccIncidentes)
 */
import {
  resumirPausasCc,
  type PausaRegistroCc,
  type ResumenGeneralPausasCc,
} from './pausasCc'
import { foldDeptNombre, parseLabelGeoLegacy } from './regionIsoSv'
import { diasEfectivosPeriodoCc, rangoSemanaJueMieCerrada } from './kpiSemanalCc'
import type { IncidenteCc } from '../api/incidentesCc'
import type { ChecklistTurnoCc } from '../api/checklistTurnoCc'
import type { HuddleCc } from '../api/huddleCc'
import type { FlashTurnoCc } from '../api/flashTurnoCc'
import { quejasRevisadasParaInformeCc, resumirQuejasInformeSemanalCc, type ResumenQuejasSemanalCc } from './quejasInformeSemanalCc'
import type { RevisionQueja } from './quejasRevisionCc'

/** Último corte Jue–Mié cerrado. Definido en kpiSemanalCc para compartir la regla con el KPI. */
export { rangoSemanaJueMieCerrada }

const LABEL_TIPO_INCIDENTE_PURE: Record<string, string> = {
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
  OTRO: 'Otro',
}

const ITEMS_APERTURA_PURE = [
  { id: 'cierre_anterior', label: 'Cierre / pendientes del turno anterior' },
  { id: 'asistencia', label: 'Cobertura vs programación' },
  { id: 'telefonia', label: 'Telefonía / planta DMS' },
  { id: 'siac_crm', label: 'SIAC escritorio + Bridge ANI' },
  { id: 'grabacion', label: 'Announcement / grabación planta' },
  { id: 'logueo', label: 'Agentes logueados (Tablero / Agente activo)' },
] as const

const ITEMS_CIERRE_PURE = [
  { id: 'casos_pendientes', label: 'Casos / gestiones pendientes' },
  { id: 'deslogueo', label: 'Sin llamadas abiertas en SIAC' },
  { id: 'reporte', label: 'Métricas del turno (SLA / volumen)' },
  { id: 'coaching_reg', label: 'Coachings e incidentes del día' },
  { id: 'handover', label: 'Handover al siguiente turno' },
  { id: 'clean_desk', label: 'Clean desk / sin papeles con PII' },
] as const

function normalizarEstadoCheckPure(v: unknown): '' | 'ok' | 'falla' {
  if (v === 'ok' || v === true) return 'ok'
  if (v === 'falla' || v === false) return 'falla'
  return ''
}

export function numeroSemanaIso(fechaYmd: string): number {
  const m = String(fechaYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return 0
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export const DEPARTAMENTOS_SV_CANONICOS = [
  { iso: 'SV-SS', nombre: 'SAN SALVADOR', label: 'San Salvador' },
  { iso: 'SV-LI', nombre: 'LA LIBERTAD', label: 'La Libertad' },
  { iso: 'SV-SA', nombre: 'SANTA ANA', label: 'Santa Ana' },
  { iso: 'SV-SM', nombre: 'SAN MIGUEL', label: 'San Miguel' },
  { iso: 'SV-SO', nombre: 'SONSONATE', label: 'Sonsonate' },
  { iso: 'SV-US', nombre: 'USULUTÁN', label: 'Usulután' },
  { iso: 'SV-PA', nombre: 'LA PAZ', label: 'La Paz' },
  { iso: 'SV-AH', nombre: 'AHUACHAPÁN', label: 'Ahuachapán' },
  { iso: 'SV-CU', nombre: 'CUSCATLÁN', label: 'Cuscatlán' },
  { iso: 'SV-CH', nombre: 'CHALATENANGO', label: 'Chalatenango' },
  { iso: 'SV-UN', nombre: 'LA UNIÓN', label: 'La Unión' },
  { iso: 'SV-SV', nombre: 'SAN VICENTE', label: 'San Vicente' },
  { iso: 'SV-CA', nombre: 'CABAÑAS', label: 'Cabañas' },
  { iso: 'SV-MO', nombre: 'MORAZÁN', label: 'Morazán' },
] as const

export type DeptShapeSv = {
  iso: string
  corto: string
  points: ReadonlyArray<readonly [number, number]>
  path: string
  cx: number
  cy: number
}

const RAW_DEPT_SHAPES_SV: ReadonlyArray<{
  iso: string
  corto: string
  points: ReadonlyArray<readonly [number, number]>
  cx: number
  cy: number
}> = [
  {
    iso: 'SV-AH',
    corto: 'AH',
    points: [[22, 126], [68, 104], [94, 132], [86, 184], [46, 192], [16, 162]],
    cx: 56,
    cy: 150,
  },
  {
    iso: 'SV-SA',
    corto: 'SA',
    points: [[68, 104], [118, 46], [178, 54], [170, 118], [138, 142], [94, 132]],
    cx: 132,
    cy: 96,
  },
  {
    iso: 'SV-SO',
    corto: 'SO',
    points: [[86, 184], [94, 132], [138, 142], [148, 194], [114, 210], [66, 204]],
    cx: 114,
    cy: 174,
  },
  {
    iso: 'SV-CH',
    corto: 'CH',
    points: [[178, 54], [258, 42], [318, 74], [302, 122], [236, 124], [170, 118]],
    cx: 245,
    cy: 86,
  },
  {
    iso: 'SV-LI',
    corto: 'LI',
    points: [[138, 142], [170, 118], [210, 136], [216, 214], [164, 218], [148, 194]],
    cx: 180,
    cy: 174,
  },
  {
    iso: 'SV-SS',
    corto: 'SS',
    points: [[210, 136], [236, 124], [258, 144], [256, 198], [216, 214]],
    cx: 234,
    cy: 168,
  },
  {
    iso: 'SV-CU',
    corto: 'CU',
    points: [[258, 144], [286, 124], [308, 146], [296, 184], [256, 184]],
    cx: 282,
    cy: 154,
  },
  {
    iso: 'SV-CA',
    corto: 'CA',
    points: [[302, 122], [318, 74], [378, 94], [382, 144], [308, 146], [286, 124]],
    cx: 344,
    cy: 114,
  },
  {
    iso: 'SV-PA',
    corto: 'PA',
    points: [[216, 214], [256, 198], [256, 184], [296, 184], [318, 228], [260, 242], [214, 230]],
    cx: 266,
    cy: 214,
  },
  {
    iso: 'SV-SV',
    corto: 'SV',
    points: [[296, 184], [308, 146], [368, 144], [364, 216], [318, 228]],
    cx: 336,
    cy: 184,
  },
  {
    iso: 'SV-US',
    corto: 'US',
    points: [[364, 216], [368, 162], [434, 174], [444, 248], [382, 256], [348, 236]],
    cx: 400,
    cy: 214,
  },
  {
    iso: 'SV-SM',
    corto: 'SM',
    points: [[368, 144], [382, 94], [444, 106], [478, 158], [468, 242], [444, 248], [434, 174], [368, 162]],
    cx: 428,
    cy: 160,
  },
  {
    iso: 'SV-MO',
    corto: 'MO',
    points: [[444, 106], [502, 76], [538, 118], [512, 164], [478, 158]],
    cx: 496,
    cy: 122,
  },
  {
    iso: 'SV-UN',
    corto: 'UN',
    points: [[538, 118], [584, 132], [598, 196], [566, 262], [502, 268], [468, 242], [478, 158], [512, 164]],
    cx: 534,
    cy: 200,
  },
]

export const DEPT_SHAPES_SV: ReadonlyArray<DeptShapeSv> = RAW_DEPT_SHAPES_SV.map(
  (d) => ({
    ...d,
    path: `M ${d.points.map(([x, y]) => `${x},${y}`).join(' L ')} Z`,
  })
)

const DEPT_BY_FOLD: Record<string, { iso: string; nombre: string; label: string }> =
  Object.fromEntries(
    DEPARTAMENTOS_SV_CANONICOS.map((d) => [foldDeptNombre(d.nombre), d])
  )

const DEPT_BY_ISO: Record<string, { iso: string; nombre: string; label: string }> =
  Object.fromEntries(DEPARTAMENTOS_SV_CANONICOS.map((d) => [d.iso, d]))

export type FilaCapturaSemanalCc = {
  gestionId?: string
  fechaSv: string
  horaSv: number | null
  registradoEn?: string
  canal: string
  tipoServicio: string
  tipoLlamada?: string
  motivos?: string[]
  sexo: 'HOMBRE' | 'MUJER' | ''
  departamento: string
  regionIso?: string
  agenteEmail: string
  agenteNombre: string
  anonimo?: boolean
  /** Ticket del caso (`casoId`), para el detalle de quejas. */
  casoId?: string
  /** Buzón de quejas: «Dirección denunciada» (`seccionServicio.quejas.direccion`). */
  quejaDireccion?: string
  /** Buzón de quejas: sede / oficina denunciada. */
  quejaSede?: string
  /** Comentario del usuario (completo; sin datos personales en el detalle de quejas). */
  comentarioUsuario?: string
  /** Comentario / respuesta del colaborador (completo; sin datos personales en el detalle de quejas). */
  respuestaColaborador?: string
  /** Nombres anteriores o alternativos del comentario del agente (quejas antiguas). */
  comentarioAgente?: string
  respuestaAgente?: string
  respuestaColaboradorAnidada?: string
  /** Última edición de la gestión (ISO): permite avisar si se editó después de la revisión. */
  actualizadoEn?: string
  /** Trazabilidad del asistente de calidad (Gem); undefined = gestión anterior a la mejora. */
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
}

export type PlantaPorDiaCc = {
  fecha: string
  label: string
  completadas: number
  abandonadas: number
  total: number
}

export type PlantaPorHoraCc = {
  hora: number
  label: string
  completadas: number
  abandonadas: number
  total: number
}

export type FuentePlantaSemanal =
  | 'manual'
  | 'gas_sheet'
  | 'snapshots'
  | 'sin_datos'

export type DatosPlantaSemanalCc = {
  fuente: FuentePlantaSemanal
  detalleFuente?: string
  contestadas: number
  noContestadas: number
  totalLlamadas: number
  duracionPromedioSeg: number
  totalOperacionHoras: number
  nivelServicioPct: number
  completadaPct: number
  abandonadaPct: number
  porDia: PlantaPorDiaCc[]
  porHora: PlantaPorHoraCc[]
}

export type ConteoEtiquetaPct = {
  key: string
  label: string
  count: number
  pct: number
}

export type ConteoZonaSv = {
  iso: string
  nombre: string
  label: string
  count: number
  pct: number
}

export type FilaColaboradorMatrizCc = {
  email: string
  nombre: string
  porDia: Record<string, number>
  total: number
}

export type ResumenCapturaSemanalCc = {
  kpis: {
    hombresAtendidos: number
    mujeresAtendidas: number
    sinDatoSexo: number
    noContestan: number
    usuariosAtendidos: number
    asesorias: number
    denuncias: number
    quejas: number
    otras: number
  }
  porZona: ConteoZonaSv[]
  fueraSv: number
  sinZona: number
  porDia: Array<{ fecha: string; label: string; count: number; pct: number }>
  porHora: Array<{ hora: number; label: string; count: number; pct: number }>
  porTipoServicio: ConteoEtiquetaPct[]
  topMotivosAsesoria: ConteoEtiquetaPct[]
  porSexo: ConteoEtiquetaPct[]
  porCanal: ConteoEtiquetaPct[]
  porColaborador: {
    fechas: string[]
    filas: FilaColaboradorMatrizCc[]
    totalesDia: Record<string, number>
    totalGeneral: number
  }
}

export type ComentarioInformeSemanalCc = {
  id: string
  origen: 'Incidentes' | 'Piso'
  folio: string
  fecha: string
  semanaNum: number
  supervisor: string
  categoria: string
  prioridad: string
  turno: string
  kpiAfectado: string
  agentes: string
  descripcion: string
  accion: string
  impactoMetricas: string
  requiereEscalamiento: string
  estado: string
  agentesInvolucradosEmails: string[]
  aplicaTodosAgentes: boolean
}

export type InformeSemanalCc = {
  desde: string
  hasta: string
  fechas: string[]
  semanaNum: number
  colaboradorFiltro: string
  colaboradoresDisponibles: Array<{ email: string; nombre: string }>
  planta: DatosPlantaSemanalCc
  captura: ResumenCapturaSemanalCc
  pausas: ResumenGeneralPausasCc
  pausasRegistros: PausaRegistroCc[]
  comentarios: IncidenteCc[]
  comentariosUnificados: ComentarioInformeSemanalCc[]
  /** Sección final «5. Quejas». */
  quejas: ResumenQuejasSemanalCc
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function nombreDepartamentoSv(
  rawDepartamento?: string | null,
  rawIso?: string | null,
  rawLugarContacto?: string | null,
  troncalIntl?: boolean
): { iso: string; nombre: string; label: string } {
  const isoNorm = String(rawIso || '')
    .trim()
    .toUpperCase()
  if (isoNorm && DEPT_BY_ISO[isoNorm]) {
    return DEPT_BY_ISO[isoNorm]
  }
  const candidatos = [String(rawDepartamento || '').trim()]
  const parsedLegacy = parseLabelGeoLegacy(rawLugarContacto)
  if (parsedLegacy?.departamento) candidatos.push(parsedLegacy.departamento)
  if (rawLugarContacto) candidatos.push(String(rawLugarContacto).trim())

  for (const cand of candidatos) {
    if (!cand) continue
    const k = foldDeptNombre(cand)
    if (DEPT_BY_FOLD[k]) return DEPT_BY_FOLD[k]
    for (const [foldedKey, meta] of Object.entries(DEPT_BY_FOLD)) {
      if (k.includes(foldedKey)) return meta
    }
    if (k.includes('extranjer') || k.includes('internacional') || k.includes('eeuu') || k.includes('usa')) {
      return { iso: 'EXTRANJERO', nombre: 'EXTRANJERO', label: 'Extranjero' }
    }
  }
  if (troncalIntl) {
    return { iso: 'EXTRANJERO', nombre: 'EXTRANJERO', label: 'Extranjero' }
  }
  return { iso: 'SIN_DATO', nombre: 'SIN DATO', label: 'Sin especificar' }
}

/** Extrae hora (0–23) en zona America/El_Salvador desde ISO o timestamp. */
export function extraerHoraSv(registradoEn?: string | null): number | null {
  const raw = String(registradoEn || '').trim()
  if (!raw) return null
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/El_Salvador',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(d)
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 'NaN')
    if (!Number.isFinite(h)) return null
    return h === 24 ? 0 : h
  } catch {
    return null
  }
}

export function etiquetaDiaCorto(fechaYmd: string): string {
  const m = String(fechaYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return fechaYmd
  const meses = [
    '',
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ]
  return `${Number(m[3])} ${meses[Number(m[2])] || m[2]}`
}

export function etiquetaDiaCompleto(fechaYmd: string): string {
  const m = String(fechaYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return fechaYmd
  const meses = [
    '',
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ]
  return `${m[3]} ${meses[Number(m[2])] || m[2]} ${m[1]}`
}

function restarDiasUtc(fechaYmd: string, dias: number): string {
  const d = new Date(`${fechaYmd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/** Ventana Jueves→hoy de la semana operativa en curso. */
export function rangoSemanaJueMieActual(hoyYmd: string): { desde: string; hasta: string } {
  const d = new Date(`${hoyYmd}T12:00:00Z`)
  const day = d.getUTCDay()
  const diasDesdeJueves = (day - 4 + 7) % 7
  return {
    desde: restarDiasUtc(hoyYmd, diasDesdeJueves),
    hasta: hoyYmd,
  }
}

/** Desplaza N semanas (en múltiplos de 7 días) respecto a la última semana Jue→Mié cerrada. */
export function rangoSemanaJueMieOffset(
  hoyYmd: string,
  semanasAtras: number
): { desde: string; hasta: string } {
  const base = rangoSemanaJueMieCerrada(hoyYmd)
  const shift = Math.max(0, Math.round(semanasAtras)) * 7
  return {
    desde: restarDiasUtc(base.desde, shift),
    hasta: restarDiasUtc(base.hasta, shift),
  }
}

function esNoContesta(fila: FilaCapturaSemanalCc): boolean {
  const t = fold(fila.tipoServicio)
  const tl = fold(fila.tipoLlamada || '')
  if (tl.includes('NO CONTEST')) return true
  if (t === 'CONMUTADOR' && (!tl || tl.includes('NO CONTEST') || tl.includes('COLG'))) {
    return true
  }
  return false
}

function categoriaServicioSemanal(
  tipoServicio: string
): 'asesorias' | 'denuncias' | 'quejas' | 'otras' {
  const t = fold(tipoServicio)
  if (t === 'ASESORIA' || t === 'SOLICITUD DE TRAMITE') return 'asesorias'
  if (t.includes('INSPECCION')) return 'denuncias'
  if (t.includes('QUEJA')) return 'quejas'
  return 'otras'
}

function labelTipoServicioLegible(tipoServicio: string): string {
  const t = fold(tipoServicio)
  if (!t) return 'SIN TIPO'
  if (t === 'ASESORIA') return 'Asesoría'
  if (t === 'SOLICITUD DE TRAMITE') return 'Solicitud de trámite'
  if (t === 'SOLICITUD DE INSPECCION') return 'Solicitud de inspección (Denuncia)'
  if (t === 'CONMUTADOR') return 'Conmutador'
  if (t === 'BUZON DE QUEJAS') return 'Buzón de quejas'
  if (t === 'CENTROS DE RECREACION') return 'Centros de recreación'
  if (t === 'ALCALDIA MUNICIPAL') return 'Alcaldía municipal'
  if (t === 'TRAMITE EN OFICINA') return 'Trámite en oficina'
  return tipoServicio.trim()
}

function labelCanalLegible(canal: string): string {
  const c = fold(canal)
  if (!c) return 'Sin canal'
  if (c === 'LLAMADA ENTRANTE') return 'Llamada entrante'
  if (c === 'LLAMADA SALIENTE') return 'Llamada saliente'
  if (c === 'CORREOS' || c === 'CORREO') return 'Correos'
  if (c === 'CORREO DE VOZ' || c.includes('VOICEMAIL') || c.includes('GRABACION')) {
    return 'Correo de voz'
  }
  if (c === 'REDES SOCIALES') return 'Redes sociales'
  return canal.trim()
}

function toConteoPctList(
  map: Map<string, { label: string; count: number }>,
  total: number
): ConteoEtiquetaPct[] {
  const denom = total > 0 ? total : 1
  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      label: v.label,
      count: v.count,
      pct: Math.round((v.count / denom) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
}

/** Hora de la última consulta, en zona America/El_Salvador. */
export function formatearHoraActualizacionSv(ts: Date): string {
  const texto = ts.toLocaleString('es-SV', {
    timeZone: 'America/El_Salvador',
    dateStyle: 'short',
    timeStyle: 'medium',
  })
  return `${texto} (hora de El Salvador)`
}

export function plantaVacia(
  fuente: FuentePlantaSemanal = 'sin_datos',
  detalleFuente?: string
): DatosPlantaSemanalCc {
  return {
    fuente,
    detalleFuente,
    contestadas: 0,
    noContestadas: 0,
    totalLlamadas: 0,
    duracionPromedioSeg: 0,
    totalOperacionHoras: 0,
    nivelServicioPct: 0,
    completadaPct: 0,
    abandonadaPct: 0,
    porDia: [],
    porHora: [],
  }
}

export function normalizarPlantaSemanal(
  raw: Partial<DatosPlantaSemanalCc> & {
    fuente?: FuentePlantaSemanal
  }
): DatosPlantaSemanalCc {
  const contestadas = Math.max(0, Number(raw.contestadas) || 0)
  const noContestadas = Math.max(0, Number(raw.noContestadas) || 0)
  const totalLlamadas =
    Math.max(0, Number(raw.totalLlamadas) || 0) || contestadas + noContestadas
  const denom = totalLlamadas > 0 ? totalLlamadas : 1
  const completadaPct =
    raw.completadaPct != null
      ? Number(raw.completadaPct) || 0
      : Math.round((contestadas / denom) * 1000) / 10
  const abandonadaPct =
    raw.abandonadaPct != null
      ? Number(raw.abandonadaPct) || 0
      : Math.round((noContestadas / denom) * 1000) / 10
  return {
    fuente: raw.fuente || 'sin_datos',
    detalleFuente: raw.detalleFuente,
    contestadas,
    noContestadas,
    totalLlamadas,
    duracionPromedioSeg: Math.round((Number(raw.duracionPromedioSeg) || 0) * 100) / 100,
    totalOperacionHoras: Math.round((Number(raw.totalOperacionHoras) || 0) * 100) / 100,
    nivelServicioPct: Math.round((Number(raw.nivelServicioPct) || 0) * 100) / 100,
    completadaPct: totalLlamadas > 0 ? completadaPct : 0,
    abandonadaPct: totalLlamadas > 0 ? abandonadaPct : 0,
    porDia: Array.isArray(raw.porDia) ? raw.porDia : [],
    porHora: Array.isArray(raw.porHora) ? raw.porHora : [],
  }
}

export function agregarCapturaSemanalCc(
  filas: FilaCapturaSemanalCc[],
  fechas: string[]
): ResumenCapturaSemanalCc {
  let hombres = 0
  let mujeres = 0
  let sinDatoSexo = 0
  let noContestan = 0
  let asesorias = 0
  let denuncias = 0
  let quejas = 0
  let otras = 0

  const zonaCount = new Map<string, number>()
  for (const d of DEPARTAMENTOS_SV_CANONICOS) zonaCount.set(d.iso, 0)
  let fueraSv = 0
  let sinZona = 0

  const diaMap = new Map<string, number>()
  for (const f of fechas) diaMap.set(f, 0)

  const horaMap = new Map<number, number>()
  const tipoMap = new Map<string, { label: string; count: number }>()
  const motivoMap = new Map<string, { label: string; count: number }>()
  const canalMap = new Map<string, { label: string; count: number }>()

  const colabMap = new Map<
    string,
    { nombre: string; porDia: Record<string, number>; total: number }
  >()
  const totalesDia: Record<string, number> = {}
  for (const f of fechas) totalesDia[f] = 0

  for (const row of filas) {
    if (row.sexo === 'HOMBRE') hombres++
    else if (row.sexo === 'MUJER') mujeres++
    else sinDatoSexo++

    if (esNoContesta(row)) noContestan++

    const cat = categoriaServicioSemanal(row.tipoServicio)
    if (cat === 'asesorias') asesorias++
    else if (cat === 'denuncias') denuncias++
    else if (cat === 'quejas') quejas++
    else otras++

    // Zona geográfica
    const depMeta = nombreDepartamentoSv(row.departamento, row.regionIso)
    if (zonaCount.has(depMeta.iso)) {
      zonaCount.set(depMeta.iso, (zonaCount.get(depMeta.iso) || 0) + 1)
    } else if (depMeta.iso === 'EXTRANJERO') {
      fueraSv++
    } else {
      sinZona++
    }

    // Por día
    if (row.fechaSv) {
      diaMap.set(row.fechaSv, (diaMap.get(row.fechaSv) || 0) + 1)
    }

    // Por hora
    if (row.horaSv != null && row.horaSv >= 0 && row.horaSv <= 23) {
      horaMap.set(row.horaSv, (horaMap.get(row.horaSv) || 0) + 1)
    }

    // Por tipo servicio
    const tipoKey = fold(row.tipoServicio) || 'SIN_TIPO'
    const tipoPrev = tipoMap.get(tipoKey)
    tipoMap.set(tipoKey, {
      label: labelTipoServicioLegible(row.tipoServicio),
      count: (tipoPrev?.count || 0) + 1,
    })

    // Top motivos de asesoría
    if (cat === 'asesorias' && Array.isArray(row.motivos)) {
      const seenMot = new Set<string>()
      for (const m of row.motivos) {
        const clean = String(m || '').trim()
        if (!clean) continue
        const mk = fold(clean)
        if (seenMot.has(mk)) continue
        seenMot.add(mk)
        const prev = motivoMap.get(mk)
        motivoMap.set(mk, { label: clean, count: (prev?.count || 0) + 1 })
      }
    }

    // Por canal
    const canalKey = fold(row.canal) || 'SIN_CANAL'
    const canalPrev = canalMap.get(canalKey)
    canalMap.set(canalKey, {
      label: labelCanalLegible(row.canal),
      count: (canalPrev?.count || 0) + 1,
    })

    // Por colaborador × día
    const email = (row.agenteEmail || '').trim().toLowerCase() || 'sin-agente'
    const nombre =
      (row.agenteNombre || '').trim() ||
      email.split('@')[0]?.replace(/\./g, ' ').toUpperCase() ||
      email
    let col = colabMap.get(email)
    if (!col) {
      const initDia: Record<string, number> = {}
      for (const f of fechas) initDia[f] = 0
      col = { nombre, porDia: initDia, total: 0 }
      colabMap.set(email, col)
    }
    if (row.fechaSv) {
      col.porDia[row.fechaSv] = (col.porDia[row.fechaSv] || 0) + 1
      totalesDia[row.fechaSv] = (totalesDia[row.fechaSv] || 0) + 1
    }
    col.total++
  }

  const total = filas.length
  const denom = total > 0 ? total : 1

  const porZona: ConteoZonaSv[] = DEPARTAMENTOS_SV_CANONICOS.map((d) => {
    const count = zonaCount.get(d.iso) || 0
    return {
      iso: d.iso,
      nombre: d.nombre,
      label: d.label,
      count,
      pct: Math.round((count / denom) * 1000) / 10,
    }
  }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))

  const porDia = fechas.map((fecha) => {
    const count = diaMap.get(fecha) || 0
    return {
      fecha,
      label: etiquetaDiaCorto(fecha),
      count,
      pct: Math.round((count / denom) * 1000) / 10,
    }
  })

  const porHora = Array.from(horaMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hora, count]) => ({
      hora,
      label: `${String(hora).padStart(2, '0')}:00`,
      count,
      pct: Math.round((count / denom) * 1000) / 10,
    }))

  const porSexo: ConteoEtiquetaPct[] = [
    {
      key: 'MUJER',
      label: 'Mujer',
      count: mujeres,
      pct: Math.round((mujeres / denom) * 1000) / 10,
    },
    {
      key: 'HOMBRE',
      label: 'Hombre',
      count: hombres,
      pct: Math.round((hombres / denom) * 1000) / 10,
    },
    ...(sinDatoSexo > 0
      ? [
          {
            key: 'SIN_DATO',
            label: 'Sin dato',
            count: sinDatoSexo,
            pct: Math.round((sinDatoSexo / denom) * 1000) / 10,
          },
        ]
      : []),
  ]

  const filasColab: FilaColaboradorMatrizCc[] = Array.from(colabMap.entries())
    .map(([email, v]) => ({
      email,
      nombre: v.nombre,
      porDia: v.porDia,
      total: v.total,
    }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))

  return {
    kpis: {
      hombresAtendidos: hombres,
      mujeresAtendidas: mujeres,
      sinDatoSexo,
      noContestan,
      usuariosAtendidos: total,
      asesorias,
      denuncias,
      quejas,
      otras,
    },
    porZona,
    fueraSv,
    sinZona,
    porDia,
    porHora,
    porTipoServicio: toConteoPctList(tipoMap, total),
    topMotivosAsesoria: toConteoPctList(motivoMap, total).slice(0, 10),
    porSexo,
    porCanal: toConteoPctList(canalMap, total),
    porColaborador: {
      fechas,
      filas: filasColab,
      totalesDia,
      totalGeneral: total,
    },
  }
}

export function unificarComentariosInformeSemanalCc(opts: {
  incidentes?: IncidenteCc[]
  checklists?: ChecklistTurnoCc[]
  huddles?: HuddleCc[]
  flashes?: FlashTurnoCc[]
}): ComentarioInformeSemanalCc[] {
  const out: ComentarioInformeSemanalCc[] = []

  for (const inc of opts.incidentes || []) {
    if (inc.incluirEnInformeSemanal === false) continue
    const tipoDesc = LABEL_TIPO_INCIDENTE_PURE[inc.tipo] || inc.tipo
    const catLabel = inc.categoriaCodigo
      ? `${inc.categoriaCodigo} · ${tipoDesc}`
      : tipoDesc
    out.push({
      id: `inc_${inc.id}`,
      origen: 'Incidentes',
      folio: inc.folio,
      fecha: inc.fecha,
      semanaNum: inc.semanaNum || numeroSemanaIso(inc.fecha),
      supervisor: inc.supervisorNombre || inc.registradoPor,
      categoria: catLabel,
      prioridad: `P${inc.severidad}`,
      turno: inc.turno || '—',
      kpiAfectado: inc.kpiAfectado || '—',
      agentes: inc.agentesTodos
        ? 'TODOS LOS AGENTES'
        : (inc.agentesAfectados || []).join(', ') || 'Institucional',
      descripcion: inc.descripcion,
      accion: inc.solucion || inc.accionInmediata || '—',
      impactoMetricas: inc.impactoMetricas || inc.afectacion || '—',
      requiereEscalamiento:
        inc.requiereEscalamiento || (inc.escaladoA ? 'Si' : 'No'),
      estado: inc.estado,
      agentesInvolucradosEmails: (inc.agentesAfectados || []).map((e) =>
        e.trim().toLowerCase()
      ),
      aplicaTodosAgentes: inc.agentesTodos === true || !(inc.agentesAfectados || []).length,
    })
  }

  for (const chk of opts.checklists || []) {
    const fallasA = ITEMS_APERTURA_PURE.filter(
      (it) => normalizarEstadoCheckPure(chk.itemsApertura?.[it.id]) === 'falla'
    ).map((it) => it.label)
    const fallasC = ITEMS_CIERRE_PURE.filter(
      (it) => normalizarEstadoCheckPure(chk.itemsCierre?.[it.id]) === 'falla'
    ).map((it) => it.label)
    const todasFallas = [...fallasA, ...fallasC]
    const tieneTexto =
      Boolean(chk.incidentesResumen?.trim()) ||
      Boolean(chk.pendientesHandover?.trim()) ||
      todasFallas.length > 0
    if (!tieneTexto) continue

    const partesDesc: string[] = []
    if (chk.incidentesResumen?.trim()) partesDesc.push(chk.incidentesResumen.trim())
    if (todasFallas.length) {
      partesDesc.push(`Ítems con falla en checklist: ${todasFallas.join('; ')}`)
    }
    if (!partesDesc.length && chk.focoHuddle?.trim()) {
      partesDesc.push(`Foco turno: ${chk.focoHuddle.trim()}`)
    }
    out.push({
      id: `chk_${chk.id}`,
      origen: 'Piso',
      folio: `PISO-CHK-${chk.turno.toUpperCase()}`,
      fecha: chk.fecha,
      semanaNum: numeroSemanaIso(chk.fecha),
      supervisor: chk.supervisorEmail,
      categoria: `Checklist (${chk.fase})`,
      prioridad: todasFallas.length > 0 ? 'P2' : 'P3',
      turno: chk.turno,
      kpiAfectado: 'kpi6',
      agentes: `Prog ${chk.programados} · Pres ${chk.presentes} · Aus ${chk.ausentes}`,
      descripcion: partesDesc.join(' | ') || 'Novedades de cierre de turno',
      accion: chk.pendientesHandover?.trim() || '—',
      impactoMetricas: todasFallas.length
        ? `${todasFallas.length} ítem(s) en falla`
        : 'Continuidad operativa',
      requiereEscalamiento: todasFallas.length > 0 ? 'Si' : 'No',
      estado: chk.fase,
      agentesInvolucradosEmails: [],
      aplicaTodosAgentes: true,
    })
  }

  for (const fl of opts.flashes || []) {
    if (!fl.causa?.trim() && !fl.acciones?.trim() && fl.estado === 'verde') {
      continue
    }
    out.push({
      id: `flash_${fl.id}`,
      origen: 'Piso',
      folio: `PISO-FLASH-${fl.estado.toUpperCase()}`,
      fecha: fl.fecha,
      semanaNum: numeroSemanaIso(fl.fecha),
      supervisor: fl.supervisorEmail,
      categoria: `Flash intradía (${fl.estado})`,
      prioridad:
        fl.estado === 'rojo' ? 'P1' : fl.estado === 'naranja' ? 'P2' : 'P3',
      turno: fl.turno,
      kpiAfectado: 'kpi2',
      agentes: fl.agentesEnLinea || 'Turno completo',
      descripcion: fl.causa?.trim() || `Semáforo ${fl.estado}`,
      accion: fl.acciones?.trim() || '—',
      impactoMetricas: fl.slaActual ? `SLA ${fl.slaActual}` : `Estado ${fl.estado}`,
      requiereEscalamiento:
        fl.estado === 'rojo' || fl.estado === 'naranja' ? 'Si' : 'No',
      estado: fl.estado,
      agentesInvolucradosEmails: [],
      aplicaTodosAgentes: true,
    })
  }

  for (const hud of opts.huddles || []) {
    if (!hud.comunicados?.trim() && !hud.resultadoAyer?.trim()) continue
    out.push({
      id: `hud_${hud.id}`,
      origen: 'Piso',
      folio: `PISO-HUD-${hud.turno.toUpperCase()}`,
      fecha: hud.fecha,
      semanaNum: numeroSemanaIso(hud.fecha),
      supervisor: hud.supervisorEmail,
      categoria: 'Huddle diario',
      prioridad: 'P4',
      turno: hud.turno,
      kpiAfectado: 'kpi3',
      agentes: hud.asistenciaNota || 'Equipo en turno',
      descripcion: [
        hud.focoDia ? `Foco: ${hud.focoDia}` : '',
        hud.comunicados ? `Comunicados: ${hud.comunicados}` : '',
      ]
        .filter(Boolean)
        .join(' | '),
      accion: hud.resultadoAyer || hud.reconocimiento || '—',
      impactoMetricas: 'Alineación operativa',
      requiereEscalamiento: 'No',
      estado: 'registrado',
      agentesInvolucradosEmails: [],
      aplicaTodosAgentes: true,
    })
  }

  return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.folio.localeCompare(b.folio))
}

/**
 * Construye el Informe Semanal completo (Planta + Captura + Pausas + Comentarios),
 * aplicando opcionalmente filtro de colaborador a Captura, Pausas y Comentarios.
 */
export function construirInformeSemanalCc(opts: {
  desde: string
  hasta: string
  fechas: string[]
  filasCaptura: FilaCapturaSemanalCc[]
  pausas: PausaRegistroCc[]
  comentarios: IncidenteCc[]
  checklistsPiso?: ChecklistTurnoCc[]
  huddlesPiso?: HuddleCc[]
  flashesPiso?: FlashTurnoCc[]
  planta: DatosPlantaSemanalCc
  colaboradorEmail?: string
  nowMs?: number
  /** Revisión de calidad de las quejas por gestionId; null/undefined = no disponible. */
  revisionesQuejas?: Record<string, RevisionQueja> | null
}): InformeSemanalCc {
  const filtro = (opts.colaboradorEmail || 'TODOS').trim().toLowerCase()
  const esTodos = !filtro || filtro === 'todos'

  // Lista única de colaboradores desde gestiones y pausas
  const colabDisponiblesMap = new Map<string, string>()
  for (const f of opts.filasCaptura) {
    const em = (f.agenteEmail || '').trim().toLowerCase()
    if (!em) continue
    if (!colabDisponiblesMap.has(em) || (f.agenteNombre && f.agenteNombre !== em)) {
      colabDisponiblesMap.set(
        em,
        f.agenteNombre || em.split('@')[0]?.replace(/\./g, ' ').toUpperCase() || em
      )
    }
  }
  for (const p of opts.pausas) {
    const em = (p.agenteEmail || '').trim().toLowerCase()
    if (!em) continue
    if (!colabDisponiblesMap.has(em)) {
      colabDisponiblesMap.set(
        em,
        em.split('@')[0]?.replace(/\./g, ' ').toUpperCase() || em
      )
    }
  }
  const colaboradoresDisponibles = Array.from(colabDisponiblesMap.entries())
    .map(([email, nombre]) => ({ email, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  const capturaFiltrada = esTodos
    ? opts.filasCaptura
    : opts.filasCaptura.filter((f) => f.agenteEmail.trim().toLowerCase() === filtro)

  const pausasFiltradas = esTodos
    ? opts.pausas
    : opts.pausas.filter((p) => p.agenteEmail.trim().toLowerCase() === filtro)

  const comentariosFiltrados = esTodos
    ? opts.comentarios
    : opts.comentarios.filter(
        (c) =>
          c.agentesTodos ||
          (c.agentesAfectados || []).some((e) => e.trim().toLowerCase() === filtro)
      )

  const unificadosTodos = unificarComentariosInformeSemanalCc({
    incidentes: opts.comentarios,
    checklists: opts.checklistsPiso,
    huddles: opts.huddlesPiso,
    flashes: opts.flashesPiso,
  })
  const comentariosUnificados = esTodos
    ? unificadosTodos
    : unificadosTodos.filter(
        (c) =>
          c.aplicaTodosAgentes ||
          c.agentesInvolucradosEmails.includes(filtro)
      )

  return {
    desde: opts.desde,
    hasta: opts.hasta,
    fechas: opts.fechas,
    semanaNum: numeroSemanaIso(opts.hasta),
    colaboradorFiltro: esTodos ? 'TODOS' : filtro,
    colaboradoresDisponibles,
    planta: normalizarPlantaSemanal(opts.planta),
    captura: agregarCapturaSemanalCc(capturaFiltrada, opts.fechas),
    pausas: resumirPausasCc(pausasFiltradas, opts.nowMs ?? Date.now()),
    pausasRegistros: pausasFiltradas,
    comentarios: comentariosFiltrados,
    comentariosUnificados,
    quejas: quejasRevisadasParaInformeCc(resumirQuejasInformeSemanalCc(capturaFiltrada, opts.revisionesQuejas)),
  }
}

export type PromedioColaboradorCc = {
  email: string
  nombre: string
  total: number
  diasActivos: number
  promedioDiario: number
}

export type ResumenPromediosColaboradorCc = {
  diasPeriodo: number
  diasCalendario: number
  diasHabiles: number
  soloDiasHabiles: boolean
  totalEquipo: number
  promedioEquipoDiarioTotal: number
  promedioEquipo: number
  masAlto: PromedioColaboradorCc | null
  masBajo: PromedioColaboradorCc | null
  ranking: PromedioColaboradorCc[]
  excluidosResiduales: number
}

export function resumirPromediosColaboradorCc(
  filas: FilaColaboradorMatrizCc[],
  fechas: string[],
  opts?: {
    soloDiasHabiles?: boolean
    excluirMaxGestiones?: number
  }
): ResumenPromediosColaboradorCc {
  const soloDiasHabiles = opts?.soloDiasHabiles ?? true
  const umbralExcl = Math.max(0, opts?.excluirMaxGestiones ?? 0)
  const { diasEfectivos, diasCalendario, diasHabiles } = diasEfectivosPeriodoCc(
    fechas,
    soloDiasHabiles
  )
  const reales = filas.filter((f) => f.email !== 'sin-agente' && f.total > 0)
  const todosValidos = reales.length > 0 ? reales : filas.filter((f) => f.total > 0)
  const filtrados =
    umbralExcl > 0
      ? todosValidos.filter((f) => f.total > umbralExcl)
      : todosValidos
  const base = filtrados.length > 0 ? filtrados : todosValidos
  const excluidosResiduales = Math.max(0, todosValidos.length - base.length)

  const ranking: PromedioColaboradorCc[] = base
    .map((f) => {
      const diasActivos = fechas.reduce(
        (acc, d) => acc + ((f.porDia[d] || 0) > 0 ? 1 : 0),
        0
      )
      return {
        email: f.email,
        nombre: f.nombre,
        total: f.total,
        diasActivos,
        promedioDiario: Math.round((f.total / diasEfectivos) * 100) / 100,
      }
    })
    .sort(
      (a, b) =>
        b.promedioDiario - a.promedioDiario ||
        b.total - a.total ||
        a.nombre.localeCompare(b.nombre, 'es')
    )

  if (ranking.length === 0) {
    return {
      diasPeriodo: diasEfectivos,
      diasCalendario,
      diasHabiles,
      soloDiasHabiles,
      totalEquipo: 0,
      promedioEquipoDiarioTotal: 0,
      promedioEquipo: 0,
      masAlto: null,
      masBajo: null,
      ranking: [],
      excluidosResiduales: 0,
    }
  }

  const totalEquipo = ranking.reduce((s, r) => s + r.total, 0)
  const promedioEquipoDiarioTotal = Math.round((totalEquipo / diasEfectivos) * 100) / 100
  const promedioEquipo =
    Math.round((totalEquipo / diasEfectivos / ranking.length) * 100) / 100
  return {
    diasPeriodo: diasEfectivos,
    diasCalendario,
    diasHabiles,
    soloDiasHabiles,
    totalEquipo,
    promedioEquipoDiarioTotal,
    promedioEquipo,
    masAlto: ranking[0],
    masBajo: ranking[ranking.length - 1],
    ranking,
    excluidosResiduales,
  }
}
