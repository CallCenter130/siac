/**
 * Gestión de supervisión CC 130 — lógica pura (sin Firebase).
 *
 * Mide el trabajo del supervisor con lo que SIAC YA registra (nada se inventa):
 * - Pausas (`ccLlamadasDia`): solicitadoEn → autorizadoEn + autorizadoPorEmail.
 * - QA (`ccMonitoreoCalidad`): evaluadorEmail, score, coachingRequerido.
 * - Coaching (`ccCoaching`): coachEmail, fechaSesion, monitoreoIds / qaFolios.
 * - PIP (`ccPip`): supervisorEmail, fechaFin, estado.
 * - Piso (`ccChecklistTurno`, `ccHuddle`, `ccFlashTurno`): supervisorEmail.
 * - Incidentes (`ccIncidentes`): registradoPor, estado, timeline.
 * - Capturas de planta (`ccDesempenoCapturas`): capturadoPor + no contestadas por franja.
 *
 * Un componente sin datos en el rango queda «Sin datos» y NO entra al índice (los pesos se
 * reparten entre los componentes con datos). El informe semanal no se registra en SIAC:
 * se muestra como «No disponible».
 */
import { nombreDesdeUsuarioColaborador } from '../../../core/colaboradores/nombreColaboradorRegistrado'

// ── Metas (configOperativo/siac → metasSupervisionCc) ──────────────────────

export type MetasSupervisionCc = {
  /** Monitoreos QA por supervisor en la mañana de cada día hábil. Default 3. */
  qaMananaPorDia: number
  /** Monitoreos QA por supervisor en la tarde de cada día hábil. Default 3. */
  qaTardePorDia: number
  /** Hora SV «HH:MM» que separa mañana y tarde. Default '12:00'. */
  horaCorteManana: string
  /** Hora SV «HH:MM» de fin de jornada (desde ahí cuenta la tarde de hoy). Default '18:00'. */
  horaFinJornada: string
  /** Monitoreos mínimos que debe recibir cada colaborador por día hábil. Default 1. */
  minQaPorColaboradorDia: number
  /** Colaboradores del equipo; se usa si un día no tiene registro de actividad. Default 6. */
  colaboradoresPorSupervisor: number
  /** Minutos máximos para responder una solicitud de pausa. Default 5. */
  respuestaPausaMaxMin: number
  /** Sesiones de coaching por supervisor a la semana. Default 3. */
  coachingSemana: number
  /** Horas máximas para cerrar un incidente. Default 72. */
  incidenteCierreHorasMax: number
  /** Llamadas no contestadas en una franja de 15 min que cuentan como alerta. Default 3. */
  alertaPerdidasFranja: number
  /** Minutos para reaccionar (flash o incidente) ante una alerta de planta. Default 30. */
  reaccionAlertaMin: number
  /** Índice desde el cual el semáforo es verde. Default 85. */
  indiceVerdeMin: number
  /** Índice desde el cual el semáforo es amarillo (debajo: rojo). Default 70. */
  indiceAmarilloMin: number
  /** Mismo hallazgo de calidad en N evaluaciones del ciclo jueves–miércoles = sugerir coaching. Default 3; 0 = no. */
  hallazgoRepetidoCiclo: number
  /** Mismo hallazgo de calidad en N evaluaciones del mes calendario = sugerir coaching. Default 5; 0 = no. */
  hallazgoRepetidoMes: number
}

export const METAS_SUPERVISION_DEFAULTS: MetasSupervisionCc = {
  qaMananaPorDia: 3,
  qaTardePorDia: 3,
  horaCorteManana: '12:00',
  horaFinJornada: '18:00',
  minQaPorColaboradorDia: 1,
  colaboradoresPorSupervisor: 6,
  respuestaPausaMaxMin: 5,
  coachingSemana: 3,
  incidenteCierreHorasMax: 72,
  alertaPerdidasFranja: 3,
  reaccionAlertaMin: 30,
  indiceVerdeMin: 85,
  indiceAmarilloMin: 70,
  hallazgoRepetidoCiclo: 3,
  hallazgoRepetidoMes: 5,
}

export const ETIQUETAS_METAS_SUPERVISION: Record<keyof MetasSupervisionCc, string> = {
  qaMananaPorDia: 'Monitoreos QA en la mañana / día hábil',
  qaTardePorDia: 'Monitoreos QA en la tarde / día hábil',
  horaCorteManana: 'Hora de corte mañana / tarde',
  horaFinJornada: 'Fin de jornada (cuenta la tarde de hoy)',
  minQaPorColaboradorDia: 'Mínimo de QA por colaborador / día hábil',
  colaboradoresPorSupervisor: 'Colaboradores del equipo (si no hay actividad)',
  respuestaPausaMaxMin: 'Respuesta máx. a solicitud de pausa (min)',
  coachingSemana: 'Sesiones de coaching / semana',
  incidenteCierreHorasMax: 'Cierre máx. de incidente (horas)',
  alertaPerdidasFranja: 'Alerta planta: no contestadas por franja 15 min',
  reaccionAlertaMin: 'Reacción máx. ante alerta (min)',
  indiceVerdeMin: 'Índice verde desde',
  indiceAmarilloMin: 'Índice amarillo desde',
  hallazgoRepetidoCiclo: 'Hallazgo repetido: veces en el ciclo Jue–Mié (0 = no)',
  hallazgoRepetidoMes: 'Hallazgo repetido: veces en el mes (0 = no)',
}

/** Normaliza «H:MM» / «HH:MM» a «HH:MM»; si no es válida, devuelve el valor por defecto. */
export function normalizarHoraHhMm(raw: unknown, fallback: string): string {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(raw ?? ''))
  if (!m) return fallback
  const h = Number(m[1])
  const mi = Number(m[2])
  if (h > 23 || mi > 59) return fallback
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

function numEn(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10))
}

export function normalizeMetasSupervisionCc(raw: unknown): MetasSupervisionCc {
  const d = METAS_SUPERVISION_DEFAULTS
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const verde = numEn(o.indiceVerdeMin, d.indiceVerdeMin, 1, 100)
  const amarillo = Math.min(verde, numEn(o.indiceAmarilloMin, d.indiceAmarilloMin, 0, 100))
  const corte = normalizarHoraHhMm(o.horaCorteManana, d.horaCorteManana)
  let fin = normalizarHoraHhMm(o.horaFinJornada, d.horaFinJornada)
  if (fin <= corte) fin = d.horaFinJornada > corte ? d.horaFinJornada : '23:59'
  return {
    qaMananaPorDia: numEn(o.qaMananaPorDia, d.qaMananaPorDia, 0, 50),
    qaTardePorDia: numEn(o.qaTardePorDia, d.qaTardePorDia, 0, 50),
    horaCorteManana: corte,
    horaFinJornada: fin,
    minQaPorColaboradorDia: numEn(o.minQaPorColaboradorDia, d.minQaPorColaboradorDia, 1, 20),
    colaboradoresPorSupervisor: numEn(o.colaboradoresPorSupervisor, d.colaboradoresPorSupervisor, 1, 200),
    respuestaPausaMaxMin: numEn(o.respuestaPausaMaxMin, d.respuestaPausaMaxMin, 1, 120),
    coachingSemana: numEn(o.coachingSemana, d.coachingSemana, 0, 50),
    incidenteCierreHorasMax: numEn(o.incidenteCierreHorasMax, d.incidenteCierreHorasMax, 1, 720),
    alertaPerdidasFranja: numEn(o.alertaPerdidasFranja, d.alertaPerdidasFranja, 1, 500),
    reaccionAlertaMin: numEn(o.reaccionAlertaMin, d.reaccionAlertaMin, 5, 240),
    indiceVerdeMin: verde,
    indiceAmarilloMin: amarillo,
    hallazgoRepetidoCiclo: numEn(o.hallazgoRepetidoCiclo, d.hallazgoRepetidoCiclo, 0, 50),
    hallazgoRepetidoMes: numEn(o.hallazgoRepetidoMes, d.hallazgoRepetidoMes, 0, 100),
  }
}

// ── Pesos del índice ───────────────────────────────────────────────────────

export type ComponenteSupId = 'pausas' | 'qa' | 'coaching' | 'piso' | 'pip' | 'incidentes' | 'alertas'

export const PESOS_INDICE_SUPERVISION: Record<ComponenteSupId, number> = {
  pausas: 25,
  qa: 30,
  coaching: 15,
  piso: 15,
  pip: 5,
  incidentes: 5,
  alertas: 5,
}

export const ETIQUETAS_COMPONENTE_SUP: Record<ComponenteSupId, string> = {
  pausas: 'Atención de pausas',
  qa: 'Monitoreo de calidad (QA)',
  coaching: 'Coaching y retroalimentación',
  piso: 'Control de piso (checklist)',
  pip: 'Planes de mejora (PIP)',
  incidentes: 'Incidentes',
  alertas: 'Reacción ante alertas de planta',
}

export const ORDEN_COMPONENTES_SUP: ComponenteSupId[] = [
  'pausas',
  'qa',
  'coaching',
  'piso',
  'pip',
  'incidentes',
  'alertas',
]

// ── Entradas mínimas (Pick de los tipos de cada colección) ─────────────────

export type PausaSupIn = {
  id?: string
  fecha: string
  agenteEmail: string
  tipo?: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  limiteMin?: number | null
  excedidoSeg?: number
  /** Superó la cantidad diaria del tipo y el tipo marca exceso. */
  excedeCantidad?: boolean
  authEstado?: string
  solicitadoEn?: string
  autorizadoPorEmail?: string
  autorizadoEn?: string
  cierreForzado?: boolean
  cerradoPorEmail?: string
}

export type QaSupIn = {
  id: string
  folio: string
  fecha: string
  fechaEvento?: string
  agenteEmail: string
  evaluadorEmail: string
  score: number
  clasificacion?: string
  aprobado?: boolean
  incumplimientoCritico?: boolean
  coachingRequerido?: boolean
  hechoObservado?: string
  comentario?: string
  recomendacion?: string
  creadoEn?: string
}

export type CoachingSupIn = {
  id: string
  folio: string
  fechaSesion: string
  agenteEmail: string
  coachEmail: string
  tipo?: 'formal' | 'informal'
  compromisoAgente?: string
  planAccion?: string
  monitoreoIds?: string[]
  qaFolios?: string[]
}

export type PipSupIn = {
  folio: string
  agenteEmail: string
  supervisorEmail: string
  fechaInicio: string
  fechaFin: string
  estado: string
}

export type ChecklistSupIn = { fecha: string; turno?: string; supervisorEmail: string; fase: string }
export type HuddleSupIn = { fecha: string; supervisorEmail: string }
export type FlashSupIn = { fecha: string; supervisorEmail: string; creadoEn: string; estado?: string }
export type IncidenteSupIn = {
  folio: string
  fecha: string
  registradoPor: string
  estado: string
  creadoEn: string
  actualizadoEn?: string
  timeline?: { ts: string; evento: string; por: string }[]
}
export type CumplimientoSupIn = { fecha: string; supervisorEmail?: string; responsable?: string }
export type CapturaSupIn = {
  fecha: string
  /** HHMM hora SV */
  bucket: string
  capturadoPor?: string
  noContestadas: number
}

export type PersonaSup = { email: string; nombre: string }

export type DatosGestionSupervisionCc = {
  pausas: PausaSupIn[]
  qa: QaSupIn[]
  coaching: CoachingSupIn[]
  pip: PipSupIn[]
  checklists: ChecklistSupIn[]
  huddles: HuddleSupIn[]
  flashes: FlashSupIn[]
  incidentes: IncidenteSupIn[]
  cumplimientos: CumplimientoSupIn[]
  capturas: CapturaSupIn[]
  /** Colaborador-día con gestiones o llamadas en SIAC (para saber quién estuvo activo). */
  actividad: ActividadDiaColaboradorSup[]
}

// ── Utilidades de fechas ───────────────────────────────────────────────────

const RE_YMD = /^\d{4}-\d{2}-\d{2}$/

export function fechasRangoSup(desde: string, hasta: string): string[] {
  if (!RE_YMD.test(desde) || !RE_YMD.test(hasta) || desde > hasta) return []
  const out: string[] = []
  const d = new Date(`${desde}T12:00:00Z`)
  for (let i = 0; i < 400; i++) {
    const ymd = d.toISOString().slice(0, 10)
    if (ymd > hasta) break
    out.push(ymd)
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

export function esDiaHabilSup(ymd: string): boolean {
  const day = new Date(`${ymd}T12:00:00Z`).getUTCDay()
  return day >= 1 && day <= 5
}

/** Días hábiles (L–V) del rango que ya transcurrieron (≤ hoy). */
export function diasHabilesTranscurridos(desde: string, hasta: string, hoy: string): string[] {
  const tope = hasta < hoy ? hasta : hoy
  return fechasRangoSup(desde, tope).filter(esDiaHabilSup)
}

/** Semanas equivalentes del rango (días hábiles transcurridos ÷ 5). */
export function semanasEquivalentes(desde: string, hasta: string, hoy: string): number {
  return diasHabilesTranscurridos(desde, hasta, hoy).length / 5
}

/** Epoch ms del bucket HHMM en hora SV (UTC-6 fijo). */
export function instanteBucketSup(fecha: string, bucket: string): number {
  const b = String(bucket || '').replace(':', '')
  return Date.parse(`${fecha}T${b.slice(0, 2)}:${b.slice(2, 4) || '00'}:00-06:00`)
}

/** YYYY-MM-DD en hora SV de un ISO. */
export function fechaSvDeIso(iso: string | undefined): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return ''
  return new Date(ms - 6 * 3600_000).toISOString().slice(0, 10)
}

function low(s: string | undefined | null): string {
  return String(s || '').trim().toLowerCase()
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0
  return Math.max(0, Math.min(1, x))
}

function r1(x: number): number {
  return Math.round(x * 10) / 10
}

export function nombreDesdeEmailSup(email: string): string {
  // Formato único «NOMBRES APELLIDOS»: último recurso = usuario del correo en mayúsculas.
  return nombreDesdeUsuarioColaborador(email)
}

// ── Pausas ─────────────────────────────────────────────────────────────────

/** Segundos que una pausa se pasó de su límite (0 si no tiene límite o no se pasó). */
export function excesoPausaSup(p: PausaSupIn, nowMs: number): number {
  if (typeof p.excedidoSeg === 'number' && p.excedidoSeg > 0) return p.excedidoSeg
  if (p.limiteMin == null || !(p.limiteMin > 0)) return 0
  const ini = Date.parse(p.startedAt)
  if (!Number.isFinite(ini)) return 0
  let dur = typeof p.duracionSeg === 'number' && p.endedAt ? p.duracionSeg : NaN
  if (!Number.isFinite(dur)) {
    const fin = p.endedAt ? Date.parse(p.endedAt) : nowMs
    dur = Math.max(0, Math.round((fin - ini) / 1000))
  }
  return Math.max(0, Math.round(dur - p.limiteMin * 60))
}

/** Excedida por tiempo (más de su límite) o por cantidad diaria (el tipo marca exceso). */
export function esPausaExcedidaSup(p: PausaSupIn, nowMs: number): boolean {
  return p.excedeCantidad === true || excesoPausaSup(p, nowMs) > 0
}

/** Solicitud resuelta por OTRA persona (excluye la autoautorización del propio supervisor). */
export function esPausaAtendidaPor(p: PausaSupIn, sup: string): boolean {
  const s = low(sup)
  if (!s || low(p.autorizadoPorEmail) !== s) return false
  if (low(p.agenteEmail) === s) return false
  if (p.authEstado !== 'AUTORIZADA' && p.authEstado !== 'RECHAZADA') return false
  return Boolean(p.solicitadoEn && p.autorizadoEn)
}

export function segundosRespuestaPausa(p: Pick<PausaSupIn, 'solicitadoEn' | 'autorizadoEn'>): number | null {
  const a = Date.parse(String(p.solicitadoEn || ''))
  const b = Date.parse(String(p.autorizadoEn || ''))
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return Math.max(0, Math.round((b - a) / 1000))
}

export type ResumenPausasSup = {
  atendidas: number
  autorizadas: number
  rechazadas: number
  enTiempo: number
  respuestaPromSeg: number | null
  respuestaMaxSeg: number | null
  excedidas: number
  excedidasSinGestionar: number
  score: number | null
  dias: Set<string>
}

export function resumirPausasSup(
  pausas: PausaSupIn[],
  sup: string,
  metas: MetasSupervisionCc,
  nowMs: number
): ResumenPausasSup {
  const mias = pausas.filter((p) => esPausaAtendidaPor(p, sup))
  const tiempos = mias.map(segundosRespuestaPausa).filter((x): x is number => x != null)
  const limite = metas.respuestaPausaMaxMin * 60
  const autorizadas = mias.filter((p) => p.authEstado === 'AUTORIZADA')
  const excedidas = autorizadas.filter((p) => esPausaExcedidaSup(p, nowMs))
  const sinGestionar = excedidas.filter((p) => {
    if (p.cierreForzado) return false
    const cerr = low(p.cerradoPorEmail)
    return !cerr || cerr === low(p.agenteEmail)
  })
  const enTiempo = tiempos.filter((t) => t <= limite).length
  return {
    atendidas: mias.length,
    autorizadas: autorizadas.length,
    rechazadas: mias.filter((p) => p.authEstado === 'RECHAZADA').length,
    enTiempo,
    respuestaPromSeg: tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : null,
    respuestaMaxSeg: tiempos.length ? Math.max(...tiempos) : null,
    excedidas: excedidas.length,
    excedidasSinGestionar: sinGestionar.length,
    score: tiempos.length ? r1((enTiempo / tiempos.length) * 100) : null,
    dias: new Set(mias.map((p) => fechaSvDeIso(p.autorizadoEn) || p.fecha)),
  }
}

// ── QA + coaching (retroalimentación) ──────────────────────────────────────

export type EstadoRetroQa = 'hecha' | 'pendiente' | 'no_requerida'

export type RetroQa = {
  estado: EstadoRetroQa
  coachingFolio?: string
  coachingFecha?: string
  compromiso?: string
}

/**
 * Retroalimentación de un QA: coaching del mismo colaborador vinculado al QA (id o folio) o,
 * si no hay vínculo, el primer coaching del colaborador desde la fecha del QA.
 */
export function retroDeQa(qa: QaSupIn, coachings: CoachingSupIn[]): RetroQa {
  const ag = low(qa.agenteEmail)
  const delAgente = coachings
    .filter((c) => low(c.agenteEmail) === ag)
    .sort((a, b) => a.fechaSesion.localeCompare(b.fechaSesion))
  const vinculado = delAgente.find(
    (c) => (c.monitoreoIds || []).includes(qa.id) || (c.qaFolios || []).includes(qa.folio)
  )
  const posterior = vinculado || delAgente.find((c) => c.fechaSesion >= qa.fecha)
  if (posterior) {
    return {
      estado: 'hecha',
      coachingFolio: posterior.folio,
      coachingFecha: posterior.fechaSesion,
      compromiso: (posterior.compromisoAgente || posterior.planAccion || '').trim(),
    }
  }
  const requiere = qa.coachingRequerido === true || qa.aprobado === false || qa.incumplimientoCritico === true
  return { estado: requiere ? 'pendiente' : 'no_requerida' }
}

export type ActividadDiaColaboradorSup = { fecha: string; agenteEmail: string }

export type EstadoMitadQa = 'cumplido' | 'parcial' | 'incumplido' | 'en_curso' | 'sin_meta'

/** Estado de cobertura diaria de un colaborador. */
export type EstadoCoberturaDia = 'ok' | 'pendiente' | 'no_activo' | 'en_curso'

export type DiaQaSup = {
  fecha: string
  manana: number
  tarde: number
  /** La mitad ya terminó (se evalúa). Si no, está «en curso» y no cuenta en el puntaje. */
  mananaCerrada: boolean
  tardeCerrada: boolean
  estadoManana: EstadoMitadQa
  estadoTarde: EstadoMitadQa
  /** Colaboradores activos ese día (con gestiones o llamadas en SIAC). */
  activos: number
  /** Si los activos salen del registro de actividad o del valor configurado. */
  fuenteActivos: 'actividad' | 'config'
  /** Activos con ≥ minQaPorColaboradorDia QA del supervisor. */
  cubiertosSupervisor: number
  /** Activos con ≥ minQaPorColaboradorDia QA de cualquier supervisor. */
  cubiertosEquipo: number
  coberturaSupervisorPct: number | null
  coberturaEquipoPct: number | null
  /** Meta diaria = max(mañana + tarde, activos × mínimo por colaborador). */
  metaDia: number
  /** Total de QA del supervisor ese día. */
  total: number
}

function minutosDeHora(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Minutos transcurridos del día SV para un epoch ms. */
function minutosSv(ms: number): number {
  const d = new Date(ms - 6 * 3600_000)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** Hora SV «HH:MM» en que se registró el QA (creadoEn) o null si no hay hora. */
export function horaRegistroQa(q: Pick<QaSupIn, 'creadoEn'>): string | null {
  const ms = Date.parse(String(q.creadoEn || ''))
  if (!Number.isFinite(ms)) return null
  const m = minutosSv(ms)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function estadoMitad(n: number, meta: number, cerrada: boolean): EstadoMitadQa {
  if (meta <= 0) return 'sin_meta'
  if (n >= meta) return 'cumplido'
  if (!cerrada) return 'en_curso'
  return n > 0 ? 'parcial' : 'incumplido'
}

export type ResumenQaSup = {
  realizados: number
  /** Suma de las metas diarias del período. */
  meta: number
  colaboradoresCubiertos: number
  /** Promedio de la cobertura diaria del supervisor (%). */
  coberturaPct: number
  /** Promedio de la cobertura diaria del equipo, cualquier supervisor (%). */
  coberturaEquipoPct: number
  cumplimientoMitadesPct: number | null
  promedioScore: number | null
  aprobados: number
  criticos: number
  /** QA sin hora de registro que no se pueden ubicar en mañana o tarde. */
  sinHora: number
  dias: DiaQaSup[]
  score: number | null
  diasActividad: Set<string>
}

export function resumirQaSup(
  qa: QaSupIn[],
  sup: string,
  metas: MetasSupervisionCc,
  ctx: {
    desde: string
    hasta: string
    hoy: string
    nowMs: number
    /** Actividad por colaborador y día (gestiones / llamadas). */
    actividad: ActividadDiaColaboradorSup[]
    /** Padrón de colaboradores (respaldo si un día no tiene actividad). */
    agentes: PersonaSup[]
  }
): ResumenQaSup {
  const s = low(sup)
  const corte = minutosDeHora(metas.horaCorteManana)
  const finJ = minutosDeHora(metas.horaFinJornada)
  const ahoraMin = minutosSv(ctx.nowMs)
  const habiles = diasHabilesTranscurridos(ctx.desde, ctx.hasta, ctx.hoy)
  const padron = new Set(ctx.agentes.map((a) => low(a.email)).filter(Boolean))

  const activosPorDia = new Map<string, Set<string>>()
  for (const a of ctx.actividad) {
    const e = low(a.agenteEmail)
    if (!e || !a.fecha) continue
    if (padron.size && !padron.has(e)) continue
    if (!activosPorDia.has(a.fecha)) activosPorDia.set(a.fecha, new Set())
    activosPorDia.get(a.fecha)!.add(e)
  }

  const mias = qa.filter((q) => low(q.evaluadorEmail) === s)
  let sinHora = 0
  const mananaSup = new Map<string, number>()
  const tardeSup = new Map<string, number>()
  const totalSup = new Map<string, number>()
  const qaSupColDia = new Map<string, number>()
  const qaEqColDia = new Map<string, number>()
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) || 0) + 1)

  for (const q of qa) {
    inc(qaEqColDia, `${q.fecha}|${low(q.agenteEmail)}`)
  }
  for (const q of mias) {
    inc(totalSup, q.fecha)
    inc(qaSupColDia, `${q.fecha}|${low(q.agenteEmail)}`)
    const h = horaRegistroQa(q)
    if (h == null) {
      sinHora++
      continue
    }
    if (minutosDeHora(h) < corte) inc(mananaSup, q.fecha)
    else inc(tardeSup, q.fecha)
  }

  const minCol = Math.max(1, metas.minQaPorColaboradorDia)
  const dias: DiaQaSup[] = habiles.map((fecha) => {
    const esHoy = fecha === ctx.hoy
    const mananaCerrada = !esHoy || ahoraMin >= corte
    const tardeCerrada = !esHoy || ahoraMin >= finJ
    const act = activosPorDia.get(fecha)
    const activosSet = act && act.size ? act : padron
    const fuenteActivos: DiaQaSup['fuenteActivos'] = act && act.size ? 'actividad' : 'config'
    const activos = activosSet.size || metas.colaboradoresPorSupervisor
    const cub = (m: Map<string, number>) =>
      activosSet.size
        ? [...activosSet].filter((e) => (m.get(`${fecha}|${e}`) || 0) >= minCol).length
        : 0
    const cubSup = cub(qaSupColDia)
    const cubEq = cub(qaEqColDia)
    const manana = mananaSup.get(fecha) || 0
    const tarde = tardeSup.get(fecha) || 0
    return {
      fecha,
      manana,
      tarde,
      mananaCerrada,
      tardeCerrada,
      estadoManana: estadoMitad(manana, metas.qaMananaPorDia, mananaCerrada),
      estadoTarde: estadoMitad(tarde, metas.qaTardePorDia, tardeCerrada),
      activos,
      fuenteActivos,
      cubiertosSupervisor: cubSup,
      cubiertosEquipo: cubEq,
      coberturaSupervisorPct: activosSet.size ? r1((cubSup / activosSet.size) * 100) : null,
      coberturaEquipoPct: activosSet.size ? r1((cubEq / activosSet.size) * 100) : null,
      metaDia: Math.max(metas.qaMananaPorDia + metas.qaTardePorDia, activos * minCol),
      total: totalSup.get(fecha) || 0,
    }
  })

  // Cumplimiento mañana/tarde: promedio de las mitades ya terminadas.
  const mitades: number[] = []
  for (const d of dias) {
    if (metas.qaMananaPorDia > 0 && d.mananaCerrada) mitades.push(Math.min(d.manana, metas.qaMananaPorDia) / metas.qaMananaPorDia)
    if (metas.qaTardePorDia > 0 && d.tardeCerrada) mitades.push(Math.min(d.tarde, metas.qaTardePorDia) / metas.qaTardePorDia)
  }
  const cumplimiento = mitades.length ? mitades.reduce((a, b) => a + b, 0) / mitades.length : null

  // Cobertura diaria: días cuya jornada ya terminó; si hoy aún no termina y ya cubrió todo, también suma.
  const cobDias = dias.filter((d) => {
    if (d.coberturaSupervisorPct == null) return false
    const cerrada = d.fecha < ctx.hoy || (d.fecha === ctx.hoy && d.tardeCerrada)
    return cerrada || (d.coberturaSupervisorPct >= 100)
  })
  const cobertura = cobDias.length
    ? cobDias.reduce((a, d) => a + (d.coberturaSupervisorPct || 0), 0) / cobDias.length
    : null
  const cobEqDias = dias.filter((d) => d.coberturaEquipoPct != null && (d.fecha < ctx.hoy || d.tardeCerrada))
  const coberturaEq = cobEqDias.length
    ? cobEqDias.reduce((a, d) => a + (d.coberturaEquipoPct || 0), 0) / cobEqDias.length
    : null

  let score: number | null
  if (cumplimiento != null && cobertura != null) score = r1(0.5 * cumplimiento * 100 + 0.5 * cobertura)
  else if (cumplimiento != null) score = r1(cumplimiento * 100)
  else if (cobertura != null) score = r1(cobertura)
  else score = null

  return {
    realizados: mias.length,
    meta: dias.reduce((a, d) => a + d.metaDia, 0),
    colaboradoresCubiertos: new Set(mias.map((q) => low(q.agenteEmail))).size,
    coberturaPct: cobertura != null ? r1(cobertura) : 0,
    coberturaEquipoPct: coberturaEq != null ? r1(coberturaEq) : 0,
    cumplimientoMitadesPct: cumplimiento != null ? r1(cumplimiento * 100) : null,
    promedioScore: mias.length ? r1(mias.reduce((a, q) => a + (Number(q.score) || 0), 0) / mias.length) : null,
    aprobados: mias.filter((q) => q.aprobado === true).length,
    criticos: mias.filter((q) => q.incumplimientoCritico === true).length,
    sinHora,
    dias,
    score,
    diasActividad: new Set(mias.map((q) => q.fecha)),
  }
}

/** Cuadrícula colaborador × día hábil: ✓ si recibió ≥ mínimo de QA ese día. */
/** Antepone la hora del QA al hecho observado cuando la hora de registro coincide con el día del evento. */
export function observacionesConHoraQa(q: Pick<QaSupIn, 'fecha' | 'fechaEvento' | 'creadoEn'>, texto: string): string {
  const hora = horaRegistroQa(q)
  if (!hora || (q.fechaEvento && q.fechaEvento !== q.fecha)) return texto
  return texto ? `Registrado a las ${hora} · ${texto}` : `Registrado a las ${hora}`
}

export type CeldaCoberturaColaborador = {
  fecha: string
  qa: number
  estado: EstadoCoberturaDia
}

export type FilaCoberturaColaborador = {
  colaboradorEmail: string
  colaborador: string
  celdas: CeldaCoberturaColaborador[]
  diasOk: number
  diasActivo: number
}

export function cuadriculaCoberturaColaboradorDia(opts: {
  qa: QaSupIn[]
  actividad: ActividadDiaColaboradorSup[]
  agentes: PersonaSup[]
  desde: string
  hasta: string
  hoy: string
  nowMs: number
  metas: MetasSupervisionCc
  /** Solo QA de este evaluador (vacío = cualquiera). */
  evaluador?: string
}): { fechas: string[]; filas: FilaCoberturaColaborador[]; pendientesHoy: PersonaSup[] } {
  const fechas = diasHabilesTranscurridos(opts.desde, opts.hasta, opts.hoy)
  const nombres = new Map(opts.agentes.map((a) => [low(a.email), a.nombre]))
  const padron = new Set(opts.agentes.map((a) => low(a.email)).filter(Boolean))
  const activosPorDia = new Map<string, Set<string>>()
  for (const a of opts.actividad) {
    const e = low(a.agenteEmail)
    if (!e || (padron.size && !padron.has(e))) continue
    if (!activosPorDia.has(a.fecha)) activosPorDia.set(a.fecha, new Set())
    activosPorDia.get(a.fecha)!.add(e)
  }
  // Colaboradores: padrón + cualquiera evaluado que no esté en el padrón.
  for (const q of opts.qa) {
    const e = low(q.agenteEmail)
    if (e && !padron.size) nombres.set(e, nombres.get(e) || nombreDesdeEmailSup(e))
  }
  const ev = low(opts.evaluador)
  const cuenta = new Map<string, number>()
  for (const q of opts.qa) {
    if (ev && low(q.evaluadorEmail) !== ev) continue
    const k = `${q.fecha}|${low(q.agenteEmail)}`
    cuenta.set(k, (cuenta.get(k) || 0) + 1)
  }
  const hoyCerrado = minutosSv(opts.nowMs) >= minutosDeHora(opts.metas.horaFinJornada)
  const minCol = Math.max(1, opts.metas.minQaPorColaboradorDia)
  const filas: FilaCoberturaColaborador[] = [...padron]
    .map((email) => {
      let diasOk = 0
      let diasActivo = 0
      const celdas = fechas.map((fecha) => {
        const act = activosPorDia.get(fecha)
        const activo = act && act.size ? act.has(email) : true
        const n = cuenta.get(`${fecha}|${email}`) || 0
        let estado: EstadoCoberturaDia
        if (!activo) estado = 'no_activo'
        else if (n >= minCol) estado = 'ok'
        else if (fecha === opts.hoy && !hoyCerrado) estado = 'en_curso'
        else estado = 'pendiente'
        if (activo) {
          diasActivo++
          if (estado === 'ok') diasOk++
        }
        return { fecha, qa: n, estado }
      })
      return {
        colaboradorEmail: email,
        colaborador: nombres.get(email) || nombreDesdeEmailSup(email),
        celdas,
        diasOk,
        diasActivo,
      }
    })
    .sort((a, b) => a.colaborador.localeCompare(b.colaborador, 'es'))
  const pendientesHoy: PersonaSup[] = []
  if (fechas.includes(opts.hoy)) {
    for (const f of filas) {
      const c = f.celdas.find((x) => x.fecha === opts.hoy)
      if (c && c.estado !== 'ok' && c.estado !== 'no_activo') {
        pendientesHoy.push({ email: f.colaboradorEmail, nombre: f.colaborador })
      }
    }
  }
  return { fechas, filas, pendientesHoy }
}

export type ResumenCoachingSup = {
  sesiones: number
  formales: number
  informales: number
  meta: number
  retroRequeridas: number
  retroHechas: number
  score: number | null
  dias: Set<string>
}

/**
 * `coachingRango`: sesiones dentro del rango (cuentan para la meta).
 * `coachingHastaHoy`: sesiones desde el inicio del rango hasta hoy (para ver si la retro de un
 * QA del rango ya se hizo, aunque haya sido después).
 */
export function resumirCoachingSup(
  coachingRango: CoachingSupIn[],
  coachingHastaHoy: CoachingSupIn[],
  qaRango: QaSupIn[],
  sup: string,
  metas: MetasSupervisionCc,
  semanas: number
): ResumenCoachingSup {
  const s = low(sup)
  const mias = coachingRango.filter((c) => low(c.coachEmail) === s)
  const meta = metas.coachingSemana > 0 ? Math.max(1, Math.round(metas.coachingSemana * semanas)) : 0
  const qaMios = qaRango.filter((q) => low(q.evaluadorEmail) === s)
  const retros = qaMios.map((q) => retroDeQa(q, coachingHastaHoy))
  const requeridas = retros.filter((r) => r.estado !== 'no_requerida')
  const hechas = requeridas.filter((r) => r.estado === 'hecha').length
  let score: number | null = null
  if (meta > 0 || requeridas.length > 0) {
    const pSes = meta > 0 ? clamp01(mias.length / meta) : 1
    const pRetro = requeridas.length > 0 ? hechas / requeridas.length : 1
    score = r1((0.6 * pSes + 0.4 * pRetro) * 100)
  }
  return {
    sesiones: mias.length,
    formales: mias.filter((c) => c.tipo !== 'informal').length,
    informales: mias.filter((c) => c.tipo === 'informal').length,
    meta,
    retroRequeridas: requeridas.length,
    retroHechas: hechas,
    score,
    dias: new Set(mias.map((c) => c.fechaSesion)),
  }
}

// ── PIP ────────────────────────────────────────────────────────────────────

export type ResumenPipSup = {
  activosAlDia: number
  vencidos: number
  cerrados: number
  score: number | null
}

/** PIP del supervisor que tocan el rango. Vencido = sigue «activo» con fecha fin < hoy. */
export function resumirPipSup(
  pips: PipSupIn[],
  sup: string,
  desde: string,
  hasta: string,
  hoy: string
): ResumenPipSup {
  const mios = pips.filter(
    (p) =>
      low(p.supervisorEmail) === low(sup) &&
      p.fechaInicio <= hasta &&
      (p.estado === 'activo' || p.fechaFin >= desde)
  )
  const activos = mios.filter((p) => p.estado === 'activo')
  const vencidos = activos.filter((p) => p.fechaFin < hoy).length
  return {
    activosAlDia: activos.length - vencidos,
    vencidos,
    cerrados: mios.length - activos.length,
    score: activos.length ? r1(((activos.length - vencidos) / activos.length) * 100) : null,
  }
}

// ── Piso ───────────────────────────────────────────────────────────────────

export type ResumenPisoSup = {
  checklistsCompletos: number
  checklistsParciales: number
  huddles: number
  flashes: number
  diasConChecklist: number
  diasBase: number
  score: number | null
  dias: Set<string>
}

export function resumirPisoSup(
  checklists: ChecklistSupIn[],
  huddles: HuddleSupIn[],
  flashes: FlashSupIn[],
  sup: string,
  diasBase: number
): ResumenPisoSup {
  const s = low(sup)
  const mios = checklists.filter((c) => low(c.supervisorEmail) === s)
  const porDia = new Map<string, number>()
  for (const c of mios) {
    const v = c.fase === 'completo' ? 1 : 0.5
    porDia.set(c.fecha, Math.min(1, Math.max(porDia.get(c.fecha) || 0, v)))
  }
  const suma = [...porDia.values()].reduce((a, b) => a + b, 0)
  const hud = huddles.filter((h) => low(h.supervisorEmail) === s)
  const fl = flashes.filter((f) => low(f.supervisorEmail) === s)
  return {
    checklistsCompletos: mios.filter((c) => c.fase === 'completo').length,
    checklistsParciales: mios.filter((c) => c.fase !== 'completo').length,
    huddles: hud.length,
    flashes: fl.length,
    diasConChecklist: porDia.size,
    diasBase,
    score: diasBase > 0 ? r1(clamp01(suma / diasBase) * 100) : null,
    dias: new Set([...mios.map((c) => c.fecha), ...hud.map((h) => h.fecha), ...fl.map((f) => f.fecha)]),
  }
}

// ── Incidentes ─────────────────────────────────────────────────────────────

const ESTADOS_CERRADOS_INC = new Set(['cerrado', 'validado', 'resuelto'])

export function esIncidenteCerrado(estado: string): boolean {
  return ESTADOS_CERRADOS_INC.has(String(estado || '').toLowerCase())
}

/** Instante de cierre: último evento del timeline (o actualizadoEn) si el estado es de cierre. */
export function instanteCierreIncidente(inc: IncidenteSupIn): number | null {
  if (!esIncidenteCerrado(inc.estado)) return null
  const tl = (inc.timeline || []).map((t) => Date.parse(t.ts)).filter(Number.isFinite)
  const ms = tl.length ? Math.max(...tl) : Date.parse(String(inc.actualizadoEn || ''))
  return Number.isFinite(ms) ? ms : null
}

export type ResumenIncidentesSup = {
  registrados: number
  cerrados: number
  abiertos: number
  cierrePromHoras: number | null
  score: number | null
  dias: Set<string>
}

export function resumirIncidentesSup(
  incidentes: IncidenteSupIn[],
  sup: string,
  metas: MetasSupervisionCc,
  nowMs: number
): ResumenIncidentesSup {
  const mios = incidentes.filter((i) => low(i.registradoPor) === low(sup))
  const plazoMs = metas.incidenteCierreHorasMax * 3600_000
  let enPlazo = 0
  let evaluables = 0
  const horas: number[] = []
  for (const i of mios) {
    const ini = Date.parse(i.creadoEn)
    const fin = instanteCierreIncidente(i)
    if (fin != null && Number.isFinite(ini)) {
      const h = (fin - ini) / 3600_000
      horas.push(h)
      evaluables++
      if (fin - ini <= plazoMs) enPlazo++
    } else if (Number.isFinite(ini) && nowMs - ini > plazoMs) {
      evaluables++ // abierto y ya vencido
    }
  }
  const cerrados = mios.filter((i) => esIncidenteCerrado(i.estado)).length
  return {
    registrados: mios.length,
    cerrados,
    abiertos: mios.length - cerrados,
    cierrePromHoras: horas.length ? r1(horas.reduce((a, b) => a + b, 0) / horas.length) : null,
    score: evaluables ? r1((enPlazo / evaluables) * 100) : null,
    dias: new Set(mios.map((i) => i.fecha)),
  }
}

// ── Alertas de planta ──────────────────────────────────────────────────────

export type AlertaPlantaSup = {
  fecha: string
  bucket: string
  /** Llamadas no contestadas en esa franja (delta del acumulado). */
  perdidas: number
  instanteMs: number
}

/**
 * Franjas de 15 min en que las no contestadas subieron ≥ umbral. La primera captura de cada día
 * sirve solo de base (su acumulado viene desde las 00:00).
 */
export function detectarAlertasPlanta(capturas: CapturaSupIn[], umbral: number): AlertaPlantaSup[] {
  const porDia = new Map<string, CapturaSupIn[]>()
  for (const c of capturas) {
    if (!porDia.has(c.fecha)) porDia.set(c.fecha, [])
    porDia.get(c.fecha)!.push(c)
  }
  const out: AlertaPlantaSup[] = []
  for (const [fecha, rows] of porDia) {
    const ord = [...rows].sort((a, b) => a.bucket.localeCompare(b.bucket))
    for (let i = 1; i < ord.length; i++) {
      const delta = (Number(ord[i].noContestadas) || 0) - (Number(ord[i - 1].noContestadas) || 0)
      if (delta >= umbral) {
        out.push({ fecha, bucket: ord[i].bucket, perdidas: delta, instanteMs: instanteBucketSup(fecha, ord[i].bucket) })
      }
    }
  }
  return out.sort((a, b) => a.instanteMs - b.instanteMs)
}

export type AccionAlertaSup = { email: string; instanteMs: number }

/** Acciones que cuentan como reacción: flash intradía o incidente registrado. */
export function accionesReaccion(flashes: FlashSupIn[], incidentes: IncidenteSupIn[]): AccionAlertaSup[] {
  return [
    ...flashes.map((f) => ({ email: low(f.supervisorEmail), instanteMs: Date.parse(f.creadoEn) })),
    ...incidentes.map((i) => ({ email: low(i.registradoPor), instanteMs: Date.parse(i.creadoEn) })),
  ].filter((a) => a.email && Number.isFinite(a.instanteMs))
}

export function reaccionoA(
  alerta: AlertaPlantaSup,
  acciones: AccionAlertaSup[],
  metas: MetasSupervisionCc,
  email?: string
): boolean {
  const fin = alerta.instanteMs + metas.reaccionAlertaMin * 60_000
  // La franja termina 15 min después del bucket: se acepta una acción desde el inicio de la franja.
  const ini = alerta.instanteMs - 15 * 60_000
  return acciones.some(
    (a) => (!email || a.email === low(email)) && a.instanteMs >= ini && a.instanteMs <= fin
  )
}

export type ResumenAlertasSup = {
  alertas: number
  reaccionadas: number
  score: number | null
}

export function resumirAlertasSup(
  alertas: AlertaPlantaSup[],
  acciones: AccionAlertaSup[],
  sup: string,
  diasEnTurno: Set<string>,
  metas: MetasSupervisionCc
): ResumenAlertasSup {
  const suyas = alertas.filter((a) => diasEnTurno.has(a.fecha))
  const reacc = suyas.filter((a) => reaccionoA(a, acciones, metas, sup)).length
  return { alertas: suyas.length, reaccionadas: reacc, score: suyas.length ? r1((reacc / suyas.length) * 100) : null }
}

// ── Índice ─────────────────────────────────────────────────────────────────

export type SemaforoSup = 'verde' | 'amarillo' | 'rojo' | 'sin_datos'

export function semaforoIndiceSup(indice: number | null, metas: MetasSupervisionCc): SemaforoSup {
  if (indice == null) return 'sin_datos'
  if (indice >= metas.indiceVerdeMin) return 'verde'
  if (indice >= metas.indiceAmarilloMin) return 'amarillo'
  return 'rojo'
}

/** Promedio ponderado de los componentes con dato (los «Sin datos» no cuentan). */
export function calcularIndiceSupervision(
  scores: Partial<Record<ComponenteSupId, number | null>>
): { indice: number | null; pesoUsado: number; sinDatos: ComponenteSupId[] } {
  let suma = 0
  let peso = 0
  const sinDatos: ComponenteSupId[] = []
  for (const id of ORDEN_COMPONENTES_SUP) {
    const v = scores[id]
    if (v == null || !Number.isFinite(v)) {
      sinDatos.push(id)
      continue
    }
    suma += PESOS_INDICE_SUPERVISION[id] * Math.max(0, Math.min(100, v))
    peso += PESOS_INDICE_SUPERVISION[id]
  }
  return { indice: peso > 0 ? r1(suma / peso) : null, pesoUsado: peso, sinDatos }
}

// ── Fila por supervisor ────────────────────────────────────────────────────

export type FilaGestionSupervisionCc = {
  email: string
  nombre: string
  diasConActividad: number
  diasHabiles: number
  capturasPlanta: number
  cumplimientos: number
  pausas: ResumenPausasSup
  qa: ResumenQaSup
  coaching: ResumenCoachingSup
  pip: ResumenPipSup
  piso: ResumenPisoSup
  incidentes: ResumenIncidentesSup
  alertas: ResumenAlertasSup
  scores: Record<ComponenteSupId, number | null>
  indice: number | null
  semaforo: SemaforoSup
  sinDatos: ComponenteSupId[]
}

export type OpcionesGestionSupervisionCc = {
  desde: string
  hasta: string
  hoy: string
  nowMs: number
  metas: MetasSupervisionCc
  supervisores: PersonaSup[]
  datos: DatosGestionSupervisionCc
  /** Coaching desde `desde` hasta hoy (para la retro de QA). Si falta, se usa `datos.coaching`. */
  coachingHastaHoy?: CoachingSupIn[]
  /** Padrón de colaboradores CC (respaldo de activos). */
  agentes?: PersonaSup[]
}

export function calcularFilaSupervisor(
  sup: PersonaSup,
  o: OpcionesGestionSupervisionCc,
  alertas: AlertaPlantaSup[],
  acciones: AccionAlertaSup[]
): FilaGestionSupervisionCc {
  const email = low(sup.email)
  const { datos, metas } = o
  const enRango = (f: string) => f >= o.desde && f <= o.hasta && f <= o.hoy
  const semanas = semanasEquivalentes(o.desde, o.hasta, o.hoy)
  const habiles = diasHabilesTranscurridos(o.desde, o.hasta, o.hoy).length

  const pausas = resumirPausasSup(datos.pausas, email, metas, o.nowMs)
  const qa = resumirQaSup(datos.qa, email, metas, {
    desde: o.desde,
    hasta: o.hasta,
    hoy: o.hoy,
    nowMs: o.nowMs,
    actividad: datos.actividad || [],
    agentes: o.agentes || [],
  })
  const coaching = resumirCoachingSup(datos.coaching, o.coachingHastaHoy || datos.coaching, datos.qa, email, metas, semanas)
  const incidentes = resumirIncidentesSup(datos.incidentes, email, metas, o.nowMs)
  const capt = datos.capturas.filter((c) => low(c.capturadoPor) === email)
  const cumpl = datos.cumplimientos.filter((c) => low(c.responsable || c.supervisorEmail) === email)

  const dias = new Set<string>()
  const add = (s: Iterable<string>) => {
    for (const f of s) if (f && enRango(f)) dias.add(f)
  }
  add(pausas.dias)
  add(qa.diasActividad)
  add(coaching.dias)
  add(incidentes.dias)
  add(capt.map((c) => c.fecha))
  add(cumpl.map((c) => c.fecha))
  const pisoPrev = resumirPisoSup(datos.checklists, datos.huddles, datos.flashes, email, 0)
  add(pisoPrev.dias)

  // Sin ninguna actividad en el rango, la base son los días hábiles: el checklist faltante cuenta.
  const diasBase = dias.size > 0 ? dias.size : habiles
  const piso = resumirPisoSup(datos.checklists, datos.huddles, datos.flashes, email, diasBase)
  const pip = resumirPipSup(datos.pip, email, o.desde, o.hasta, o.hoy)
  const alertasSup = resumirAlertasSup(alertas, acciones, email, dias, metas)

  const scores: Record<ComponenteSupId, number | null> = {
    pausas: pausas.score,
    qa: qa.score,
    coaching: coaching.score,
    piso: piso.score,
    pip: pip.score,
    incidentes: incidentes.score,
    alertas: alertasSup.score,
  }
  const { indice, sinDatos } = calcularIndiceSupervision(scores)
  return {
    email,
    nombre: sup.nombre || nombreDesdeEmailSup(email),
    diasConActividad: dias.size,
    diasHabiles: habiles,
    capturasPlanta: capt.length,
    cumplimientos: cumpl.length,
    pausas,
    qa,
    coaching,
    pip,
    piso,
    incidentes,
    alertas: alertasSup,
    scores,
    indice,
    semaforo: semaforoIndiceSup(indice, metas),
    sinDatos,
  }
}

export type ResumenEquipoSup = {
  alertas: number
  alertasConReaccion: number
  solicitudesCanceladasEsperando: number
  capturasPlanta: number
}

export function calcularGestionSupervisionCc(o: OpcionesGestionSupervisionCc): {
  filas: FilaGestionSupervisionCc[]
  alertas: AlertaPlantaSup[]
  equipo: ResumenEquipoSup
} {
  const alertas = detectarAlertasPlanta(o.datos.capturas, o.metas.alertaPerdidasFranja)
  const acciones = accionesReaccion(o.datos.flashes, o.datos.incidentes)
  const filas = o.supervisores
    .map((s) => calcularFilaSupervisor(s, o, alertas, acciones))
    .sort((a, b) => (b.indice ?? -1) - (a.indice ?? -1) || a.nombre.localeCompare(b.nombre, 'es'))
  return {
    filas,
    alertas,
    equipo: {
      alertas: alertas.length,
      alertasConReaccion: alertas.filter((a) => reaccionoA(a, acciones, o.metas)).length,
      solicitudesCanceladasEsperando: o.datos.pausas.filter((p) => p.authEstado === 'CANCELADA').length,
      capturasPlanta: o.datos.capturas.length,
    },
  }
}

/**
 * Supervisores a mostrar: usuarios con rol de supervisión + cualquier otra persona que aparezca
 * como autora de una acción de supervisión en el rango (p. ej. ADMIN que evaluó un QA).
 */
export function supervisoresDelRango(
  base: PersonaSup[],
  datos: DatosGestionSupervisionCc,
  excluir: Set<string>
): PersonaSup[] {
  const map = new Map<string, PersonaSup>()
  for (const p of base) if (p.email) map.set(low(p.email), { email: low(p.email), nombre: p.nombre })
  const actores = [
    ...datos.qa.map((q) => q.evaluadorEmail),
    ...datos.coaching.map((c) => c.coachEmail),
    ...datos.checklists.map((c) => c.supervisorEmail),
    ...datos.huddles.map((h) => h.supervisorEmail),
    ...datos.flashes.map((f) => f.supervisorEmail),
    ...datos.pausas.filter((p) => low(p.autorizadoPorEmail) && low(p.autorizadoPorEmail) !== low(p.agenteEmail)).map((p) => p.autorizadoPorEmail || ''),
  ]
  for (const a of actores) {
    const e = low(a)
    if (e && !map.has(e) && !excluir.has(e)) map.set(e, { email: e, nombre: nombreDesdeEmailSup(e) })
  }
  return [...map.values()]
}

// ── Calidad por colaborador ────────────────────────────────────────────────

export type FilaCalidadColaborador = {
  qaId: string
  folio: string
  colaboradorEmail: string
  colaborador: string
  fecha: string
  fechaEvento: string
  evaluadorEmail: string
  evaluador: string
  score: number
  clasificacion: string
  aprobado: boolean
  critico: boolean
  observaciones: string
  retro: RetroQa
}

export type ResumenCalidadColaborador = {
  colaboradorEmail: string
  colaborador: string
  evaluaciones: number
  promedio: number
  ultimoScore: number
  ultimaFecha: string
  retroPendientes: number
}

export function calidadPorColaborador(opts: {
  qa: QaSupIn[]
  coachingHastaHoy: CoachingSupIn[]
  agentes: PersonaSup[]
  supervisores: PersonaSup[]
  /** Filtra por evaluador (vacío = todos). */
  evaluador?: string
}): {
  filas: FilaCalidadColaborador[]
  resumen: ResumenCalidadColaborador[]
  sinEvaluar: PersonaSup[]
} {
  const nombres = new Map<string, string>()
  for (const p of [...opts.agentes, ...opts.supervisores]) nombres.set(low(p.email), p.nombre)
  const nom = (e: string) => nombres.get(low(e)) || nombreDesdeEmailSup(e)
  const ev = low(opts.evaluador)
  const qa = opts.qa.filter((q) => !ev || low(q.evaluadorEmail) === ev)
  const filas: FilaCalidadColaborador[] = qa
    .map((q) => ({
      qaId: q.id,
      folio: q.folio,
      colaboradorEmail: low(q.agenteEmail),
      colaborador: nom(q.agenteEmail),
      fecha: q.fecha,
      fechaEvento: q.fechaEvento || q.fecha,
      evaluadorEmail: low(q.evaluadorEmail),
      evaluador: nom(q.evaluadorEmail),
      score: Number(q.score) || 0,
      clasificacion: q.clasificacion || '',
      aprobado: q.aprobado === true,
      critico: q.incumplimientoCritico === true,
      observaciones: observacionesConHoraQa(q, [q.hechoObservado, q.comentario].map((x) => (x || '').trim()).filter(Boolean).join(' · ')),
      retro: retroDeQa(q, opts.coachingHastaHoy),
    }))
    .sort((a, b) => a.colaborador.localeCompare(b.colaborador, 'es') || b.fecha.localeCompare(a.fecha))

  const grupos = new Map<string, FilaCalidadColaborador[]>()
  for (const f of filas) {
    if (!grupos.has(f.colaboradorEmail)) grupos.set(f.colaboradorEmail, [])
    grupos.get(f.colaboradorEmail)!.push(f)
  }
  const resumen: ResumenCalidadColaborador[] = [...grupos.entries()].map(([email, rows]) => {
    const ord = [...rows].sort((a, b) => b.fecha.localeCompare(a.fecha))
    return {
      colaboradorEmail: email,
      colaborador: rows[0].colaborador,
      evaluaciones: rows.length,
      promedio: r1(rows.reduce((a, r) => a + r.score, 0) / rows.length),
      ultimoScore: ord[0].score,
      ultimaFecha: ord[0].fecha,
      retroPendientes: rows.filter((r) => r.retro.estado === 'pendiente').length,
    }
  })
  resumen.sort((a, b) => a.colaborador.localeCompare(b.colaborador, 'es'))
  const evaluados = new Set(grupos.keys())
  const sinEvaluar = opts.agentes
    .filter((a) => !evaluados.has(low(a.email)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  return { filas, resumen, sinEvaluar }
}

export const TEXTO_RETRO: Record<EstadoRetroQa, string> = {
  hecha: 'Retroalimentación hecha',
  pendiente: 'Retroalimentación pendiente',
  no_requerida: 'No requerida',
}

// ── Textos de apoyo ────────────────────────────────────────────────────────

export function fmtMinSeg(seg: number | null): string {
  if (seg == null) return '—'
  const m = Math.floor(seg / 60)
  const s = seg % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export const COMPONENTES_NO_DISPONIBLES_SUP: { nombre: string; motivo: string }[] = [
  {
    nombre: 'Informe semanal generado / revisado',
    motivo: 'SIAC no guarda quién descarga o revisa el Informe Semanal; no se puede medir sin un registro nuevo.',
  },
  {
    nombre: 'Tiempo con Supervisión abierta',
    motivo:
      'No hay registro de sesión. Como indicio se muestra cuántas capturas de planta (cada 15 min) hizo la sesión del supervisor; no entra al índice porque solo la primera sesión abierta captura.',
  },
  {
    nombre: 'Escuchas en vivo en planta',
    motivo:
      'Se escuchan en la planta DMS, fuera de SIAC. Solo existe el número que el supervisor anota en el cierre de turno (Piso); no se verifica.',
  },
]

export function explicacionComponente(id: ComponenteSupId, m: MetasSupervisionCc): string {
  switch (id) {
    case 'pausas':
      return `% de solicitudes de pausa respondidas (autorizadas o rechazadas) en ${m.respuestaPausaMaxMin} min o menos. Sin solicitudes atendidas = sin datos.`
    case 'qa':
      return `50 % cumplimiento mañana / tarde (${m.qaMananaPorDia} monitoreos antes de las ${m.horaCorteManana} y ${m.qaTardePorDia} después, por día hábil; hoy la mañana cuenta desde las ${m.horaCorteManana} y la tarde desde las ${m.horaFinJornada}) + 50 % cobertura diaria: colaboradores activos del día con al menos ${m.minQaPorColaboradorDia} QA del supervisor. Meta diaria = max(${m.qaMananaPorDia + m.qaTardePorDia}, activos × ${m.minQaPorColaboradorDia}).`
    case 'coaching':
      return `60 % sesiones contra la meta (${m.coachingSemana} por semana) + 40 % de QA no aprobados o con coaching requerido que ya tienen retroalimentación.`
    case 'piso':
      return 'Días con checklist de turno (completo = 1, solo apertura = 0.5) ÷ días con actividad del supervisor (o días hábiles si no tuvo ninguna).'
    case 'pip':
      return 'PIP activos del supervisor que no han vencido sin cierre. Sin PIP activos = sin datos.'
    case 'incidentes':
      return `Incidentes registrados por el supervisor cerrados en ${m.incidenteCierreHorasMax} h o menos, frente a los cerrados más los abiertos ya vencidos. Sin incidentes = sin datos.`
    case 'alertas':
      return `Franjas de 15 min con ${m.alertaPerdidasFranja} o más llamadas no contestadas, en días con actividad del supervisor, en las que registró un flash o un incidente en los ${m.reaccionAlertaMin} min siguientes. Sin capturas o sin alertas = sin datos.`
  }
}

// ── CSV ────────────────────────────────────────────────────────────────────

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function csvGestionSupervisionCc(opts: {
  desde: string
  hasta: string
  generadoPor: string
  generadoEn: string
  filas: FilaGestionSupervisionCc[]
  calidad: FilaCalidadColaborador[]
  sinEvaluar: PersonaSup[]
}): string {
  const L: string[] = []
  const row = (...c: unknown[]) => L.push(c.map(csvCell).join(','))
  row('SIAC · Call Center 130 · Gestión de supervisión')
  row('Período', `${opts.desde} al ${opts.hasta}`)
  row('Generado por', opts.generadoPor, 'Fecha', opts.generadoEn)
  row()
  row(
    'Supervisor', 'Correo', 'Índice', 'Semáforo', 'Días con actividad',
    'Pausas atendidas', 'Autorizadas', 'Rechazadas', 'Resp. prom. (min:seg)', 'Resp. máx. (min:seg)', 'Excedidas sin gestionar',
    'QA realizados', 'Meta QA período', 'Cumplimiento mañana/tarde %', 'Cobertura diaria supervisor %', 'Cobertura diaria equipo %', 'Prom. QA',
    'Coaching sesiones', 'Meta coaching', 'Retro hechas', 'Retro requeridas',
    'PIP al día', 'PIP vencidos', 'Checklists completos', 'Huddles', 'Flash',
    'Incidentes registrados', 'Incidentes cerrados', 'Cierre prom. (h)',
    'Alertas planta', 'Alertas con reacción', 'Capturas planta', 'Componentes sin datos'
  )
  for (const f of opts.filas) {
    row(
      f.nombre, f.email, f.indice ?? 'Sin datos', f.semaforo, f.diasConActividad,
      f.pausas.atendidas, f.pausas.autorizadas, f.pausas.rechazadas, fmtMinSeg(f.pausas.respuestaPromSeg), fmtMinSeg(f.pausas.respuestaMaxSeg), f.pausas.excedidasSinGestionar,
      f.qa.realizados, f.qa.meta, f.qa.cumplimientoMitadesPct ?? 'Sin datos', f.qa.coberturaPct, f.qa.coberturaEquipoPct, f.qa.promedioScore ?? '',
      f.coaching.sesiones, f.coaching.meta, f.coaching.retroHechas, f.coaching.retroRequeridas,
      f.pip.activosAlDia, f.pip.vencidos, f.piso.checklistsCompletos, f.piso.huddles, f.piso.flashes,
      f.incidentes.registrados, f.incidentes.cerrados, f.incidentes.cierrePromHoras ?? '',
      f.alertas.alertas, f.alertas.reaccionadas, f.capturasPlanta,
      f.sinDatos.map((id) => ETIQUETAS_COMPONENTE_SUP[id]).join(' / ')
    )
  }
  row()
  row('Calidad por colaborador')
  row('Colaborador', 'Fecha evento', 'Fecha registro', 'Folio', 'Evaluador', 'Puntaje', 'Clasificación', 'Aprobado', 'Crítico', 'Observaciones', 'Retroalimentación', 'Folio coaching', 'Compromiso')
  for (const c of opts.calidad) {
    row(
      c.colaborador, c.fechaEvento, c.fecha, c.folio, c.evaluador, c.score, c.clasificacion,
      c.aprobado ? 'Sí' : 'No', c.critico ? 'Sí' : 'No', c.observaciones,
      TEXTO_RETRO[c.retro.estado], c.retro.coachingFolio || '', c.retro.compromiso || ''
    )
  }
  row()
  row('Colaboradores sin evaluación QA en el período')
  for (const p of opts.sinEvaluar) row(p.nombre, p.email)
  return L.join('\n')
}
