/**
 * Pendientes del supervisor CC 130 — lógica pura (sin Firebase ni React).
 *
 * Convierte lo que SIAC ya registra hoy en una lista de tareas con hora límite, para que el
 * supervisor vea qué falta y qué ya venció. Cada tarea sale del Manual del Supervisor
 * (docs/manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md, secciones 3 y 4) y de las metas
 * `metasSupervisionCc` (Mantenimiento → Operativo); no se inventan obligaciones.
 *
 * Cumplimiento: se deduce de los datos (checklist, huddle, QA, coaching, cortes de planta,
 * incidentes, pausas). Solo lo que SIAC no registra (informe semanal, KPI semanal, revisión de
 * gestiones largas) lo marca el supervisor y queda guardado con su correo y la hora
 * (`ccPendientesSupMarcas`), que es lo que usa la vista de eficiencia de la jefatura.
 */
import {
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
} from '../../../core/colaboradores/nombreColaboradorRegistrado'
import {
  textoHallazgoRepetidoCc,
  type HallazgoRepetidoCc,
} from '../../callcenter/lib/hallazgosCalidadCc'
import {
  CC_TIEMPO_OBJETIVO_CAPTURA_SEG,
  formatearMmSs,
} from '../../callcenter/lib/tiempoCapturaCc'
import {
  accionesReaccion,
  detectarAlertasPlanta,
  esDiaHabilSup,
  esIncidenteCerrado,
  horaRegistroQa,
  reaccionoA,
  retroDeQa,
  type CapturaSupIn,
  type ChecklistSupIn,
  type CoachingSupIn,
  type FlashSupIn,
  type HuddleSupIn,
  type IncidenteSupIn,
  type MetasSupervisionCc,
  type PersonaSup,
  type QaSupIn,
} from './gestionSupervisionCc'

// ── Horas (hora de El Salvador, UTC-6 fijo) ─────────────────────────────────

/** Manual 27 §3: «07:00 Apertura de turno». */
export const HORA_APERTURA_SUP = '07:00'
/** Manual 27 §3: «07:00 – 07:10 Huddle (máx. 10 min)». */
export const HORA_FIN_HUDDLE_SUP = '07:10'
/** Manual 27 §3: cortes fijos de planta (también `SLOTS_DESEMPENO_CC`). */
export const HORAS_CORTE_PLANTA_SUP = ['06:00', '09:00', '13:00', '15:00', '18:00'] as const
/** SUPUESTO (no documentado): minutos de tolerancia para que el corte quede guardado. */
export const GRACIA_CORTE_PLANTA_MIN = 15
/** Manual 27 §3: «17:30 – 18:00 confirmar que cada colaborador recibió su monitoreo». */
export const MIN_ANTES_FIN_JORNADA_REVISION = 30
/** SUPUESTO: el manual dice «jueves en la mañana»; se usa el corte mañana/tarde (12:00). */
export const HORA_INFORME_SEMANAL_SUP = '12:00'
/** Una tarea sin hecho pasa a «próxima» cuando faltan 30 min o menos para su hora. */
export const MIN_AVISO_PROXIMA_SUP = 30
/** Tope de gestiones largas que se leen del día (la consulta ya filtra por duración). */
export const MAX_GESTIONES_LARGAS_DIA = 300

export type EstadoTareaSup = 'vencida' | 'proxima' | 'pendiente' | 'hecha'

export type TareaSup = {
  id: string
  titulo: string
  detalle: string
  /** «HH:MM» hora SV o null si la tarea es continua (sin hora fija). */
  horaLimite: string | null
  estado: EstadoTareaSup
  /** Avance legible, p. ej. «2/3». */
  progreso?: string
  /** Pestaña de Supervisión donde se resuelve. */
  pestana: string
  accion: string
  /** Sección del manual de donde sale la tarea. */
  fuente: string
  /** Se resuelve marcándola a mano (no hay dato en SIAC). */
  manual?: boolean
}

export type PausaPendienteSup = { id: string; agenteEmail: string; solicitadoEn: string }

export type GestionLargaSup = {
  id: string
  ticket: string
  agenteEmail: string
  agenteNombre?: string
  duracionCapturaSeg: number
  registradoEn: string
  tipoServicio?: string
}

/** Corrección de calidad pedida a un colaborador que sigue sin hacerse (ver `ccCorreccionesCalidad`). */
export type CorreccionAbiertaSup = {
  gestionId: string
  ticket: string
  agenteEmail: string
  /** Último día para corregir (YYYY-MM-DD); '' si no tiene plazo. */
  fechaLimite: string
}

export type DatosPendientesSup = {
  /** YYYY-MM-DD hora SV. */
  hoy: string
  ahoraMs: number
  /** Correo del supervisor que mira el panel. */
  email: string
  /** SUPERVISOR_CC o JEFE_CC (ROOT/ADMIN solo ven lo del equipo). */
  esSupervisorOperativo: boolean
  metas: MetasSupervisionCc
  checklists: ChecklistSupIn[]
  huddles: HuddleSupIn[]
  /** Slots de corte ya guardados hoy: '06', '09', '13', '15', '18'. */
  cortesHechos: string[]
  qa: QaSupIn[]
  coachings: CoachingSupIn[]
  agentes: PersonaSup[]
  capturas: CapturaSupIn[]
  flashes: FlashSupIn[]
  incidentes: IncidenteSupIn[]
  pausasPendientes: PausaPendienteSup[]
  gestionesLargas: GestionLargaSup[]
  /** Marcas manuales de hoy: id de tarea → valor (para gestiones largas, cuántas se revisaron). */
  marcas: Record<string, number>
  /**
   * Todas las QA de hoy (incluidas las vinculadas a gestiones) para la retroalimentación. `qa` trae
   * como máximo una por colaborador y día (metas). Si falta, se usa `qa`.
   */
  qaRetro?: QaSupIn[]
  /** Hallazgos de calidad repetidos (ciclo Jue–Mié / mes) que suman para el coaching. */
  hallazgosRepetidos?: HallazgoRepetidoCc[]
  /** Correcciones de calidad pedidas a colaboradores y todavía sin corregir. */
  correccionesAbiertas?: CorreccionAbiertaSup[]
}

// ── Utilidades de hora ──────────────────────────────────────────────────────

const low = (s: string | undefined | null) => String(s || '').trim().toLowerCase()

export function limiteMsSup(hoy: string, hhmm: string): number {
  const [h, m] = hhmm.split(':')
  return Date.parse(`${hoy}T${String(h).padStart(2, '0')}:${String(m || '00').padStart(2, '0')}:00-06:00`)
}

function minutosDeHhmm(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function hhmmDeMinutos(min: number): string {
  const x = Math.max(0, min)
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}

/** Hora «HH:MM» (SV) de un instante. */
export function hhmmSvDeMs(ms: number): string {
  const d = new Date(ms - 6 * 3600_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** Día de la semana (0 = domingo) de una fecha YYYY-MM-DD. */
export function diaSemanaSup(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay()
}

export function estadoPorHoraSup(hecha: boolean, limiteMs: number, ahoraMs: number): EstadoTareaSup {
  if (hecha) return 'hecha'
  if (ahoraMs > limiteMs) return 'vencida'
  if (limiteMs - ahoraMs <= MIN_AVISO_PROXIMA_SUP * 60_000) return 'proxima'
  return 'pendiente'
}

/** Hora de la revisión de cierre: fin de jornada − 30 min (17:30 con las metas por defecto). */
export function horaRevisionCierreSup(metas: Pick<MetasSupervisionCc, 'horaFinJornada'>): string {
  return hhmmDeMinutos(minutosDeHhmm(metas.horaFinJornada) - MIN_ANTES_FIN_JORNADA_REVISION)
}

// ── Gestiones largas (calidad de captura) ───────────────────────────────────

export type ColaboradorGestionesLargasSup = {
  agenteEmail: string
  nombre: string
  cantidad: number
  maxSeg: number
  promedioSeg: number
  /** Las más largas primero (máx. 10). */
  gestiones: GestionLargaSup[]
}

/** Gestiones de hoy que pasaron del objetivo de captura, agrupadas por colaborador. */
export function agruparGestionesLargasSup(
  filas: GestionLargaSup[],
  limiteSeg: number = CC_TIEMPO_OBJETIVO_CAPTURA_SEG,
  directorio?: DirectorioNombresColaboradores | null
): ColaboradorGestionesLargasSup[] {
  const grupos = new Map<string, GestionLargaSup[]>()
  for (const f of filas) {
    const email = low(f.agenteEmail)
    if (!email || !Number.isFinite(f.duracionCapturaSeg) || f.duracionCapturaSeg < limiteSeg) continue
    if (!grupos.has(email)) grupos.set(email, [])
    grupos.get(email)!.push(f)
  }
  return [...grupos.entries()]
    .map(([agenteEmail, rows]) => {
      const ord = [...rows].sort((a, b) => b.duracionCapturaSeg - a.duracionCapturaSeg)
      const total = ord.reduce((a, r) => a + r.duracionCapturaSeg, 0)
      return {
        agenteEmail,
        nombre: resolverNombreColaborador(
          { email: agenteEmail, nombreGuardado: ord[0].agenteNombre },
          directorio
        ),
        cantidad: ord.length,
        maxSeg: ord[0].duracionCapturaSeg,
        promedioSeg: Math.round(total / ord.length),
        gestiones: ord.slice(0, 10),
      }
    })
    .sort((a, b) => b.cantidad - a.cantidad || b.maxSeg - a.maxSeg || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Texto para buscar al colaborador en Consulta de gestiones (@usuario). */
export function consultaColaboradorSup(email: string): string {
  const user = low(email).split('@')[0]
  return user ? `@${user}` : ''
}

// ── Tareas ──────────────────────────────────────────────────────────────────

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Nombre del colaborador según el padrón de usuarios cargado; si no está, usuario del correo. */
function nombreAgentePendienteSup(email: string, agentes: PersonaSup[]): string {
  const e = low(email)
  const p = agentes.find((a) => low(a.email) === e)
  return resolverNombreColaborador({ email: e, nombreGuardado: p?.nombre }, null)
}

export function calcularPendientesSup(d: DatosPendientesSup): TareaSup[] {
  const { hoy, ahoraMs, metas } = d
  const yo = low(d.email)
  const habil = esDiaHabilSup(hoy)
  const tareas: TareaSup[] = []
  const lim = (hhmm: string) => limiteMsSup(hoy, hhmm)

  // — Tareas propias del supervisor (solo días hábiles) —
  if (habil && d.esSupervisorOperativo) {
    const aperturaHecha = d.checklists.some(
      (c) => c.fecha === hoy && (c.fase === 'apertura' || c.fase === 'completo')
    )
    tareas.push({
      id: 'apertura',
      titulo: 'Apertura de turno',
      detalle: 'Asistencia y checklist de 6 puntos.',
      horaLimite: HORA_APERTURA_SUP,
      estado: estadoPorHoraSup(aperturaHecha, lim(HORA_APERTURA_SUP), ahoraMs),
      pestana: 'piso',
      accion: 'Piso → «Guardar apertura / huddle»',
      fuente: '3. Rutina diaria con horario',
    })
    const huddleHecho = d.huddles.some((h) => h.fecha === hoy)
    tareas.push({
      id: 'huddle',
      titulo: 'Huddle del equipo',
      detalle: 'Reunión breve (máx. 10 min) con un solo foco del día.',
      horaLimite: HORA_FIN_HUDDLE_SUP,
      estado: estadoPorHoraSup(huddleHecho, lim(HORA_FIN_HUDDLE_SUP), ahoraMs),
      pestana: 'piso',
      accion: 'Piso → «Guardar apertura / huddle»',
      fuente: '3. Rutina diaria con horario',
    })

    const mios = d.qa.filter((q) => q.fecha === hoy && low(q.evaluadorEmail) === yo)
    const corteMin = minutosDeHhmm(metas.horaCorteManana)
    const hora = (q: QaSupIn) => {
      const h = horaRegistroQa(q)
      return h == null ? null : minutosDeHhmm(h)
    }
    const nManana = mios.filter((q) => (hora(q) ?? Infinity) < corteMin).length
    const nTarde = mios.filter((q) => (hora(q) ?? -1) >= corteMin).length
    if (metas.qaMananaPorDia > 0) {
      tareas.push({
        id: 'qa-manana',
        titulo: `Monitoreos QA de la mañana (${metas.qaMananaPorDia})`,
        detalle: 'A colaboradores distintos, antes del corte de la mañana.',
        horaLimite: metas.horaCorteManana,
        estado: estadoPorHoraSup(nManana >= metas.qaMananaPorDia, lim(metas.horaCorteManana), ahoraMs),
        progreso: `${nManana}/${metas.qaMananaPorDia}`,
        pestana: 'monitoreo',
        accion: 'QA / Monitoreo → «Guardar evaluación»',
        fuente: '11. QA / Monitoreo: evaluar una llamada',
      })
    }
    if (metas.qaTardePorDia > 0) {
      tareas.push({
        id: 'qa-tarde',
        titulo: `Monitoreos QA de la tarde (${metas.qaTardePorDia})`,
        detalle: 'A los colaboradores que no se monitorearon en la mañana.',
        horaLimite: metas.horaFinJornada,
        estado: estadoPorHoraSup(nTarde >= metas.qaTardePorDia, lim(metas.horaFinJornada), ahoraMs),
        progreso: `${nTarde}/${metas.qaTardePorDia}`,
        pestana: 'monitoreo',
        accion: 'QA / Monitoreo → «Guardar evaluación»',
        fuente: '11. QA / Monitoreo: evaluar una llamada',
      })
    }

    const horaRev = horaRevisionCierreSup(metas)
    const monitoreados = new Set(d.qa.filter((q) => q.fecha === hoy).map((q) => low(q.agenteEmail)))
    const faltan = d.agentes.filter((a) => !monitoreados.has(low(a.email)))
    if (d.agentes.length > 0) {
      const cubiertos = d.agentes.length - faltan.length
      tareas.push({
        id: 'cobertura-qa',
        titulo: 'Cada colaborador con su monitoreo del día',
        detalle: faltan.length
          ? `Sin monitoreo hoy: ${faltan.map((a) => a.nombre).join(', ')}.`
          : 'Todos los colaboradores del equipo tienen monitoreo hoy.',
        horaLimite: horaRev,
        estado: estadoPorHoraSup(faltan.length === 0, lim(horaRev), ahoraMs),
        progreso: `${cubiertos}/${d.agentes.length}`,
        pestana: 'gestion-sup',
        accion: 'Gestión de supervisión → «Calidad por colaborador»',
        fuente: '3. Rutina diaria con horario',
      })
    }

    const qaHoy = (d.qaRetro ?? d.qa).filter((q) => q.fecha === hoy)
    const retroPend = qaHoy.filter((q) => retroDeQa(q, d.coachings).estado === 'pendiente')
    if (qaHoy.length > 0) {
      tareas.push({
        id: 'retro-qa',
        titulo: 'Retroalimentación a quien no aprobó el QA',
        detalle: retroPend.length
          ? `Pendiente: ${[...new Set(retroPend.map((q) => nombreAgentePendienteSup(q.agenteEmail, d.agentes)))].join(', ')}.`
          : 'Sin retroalimentación pendiente de los QA de hoy.',
        horaLimite: metas.horaFinJornada,
        estado: estadoPorHoraSup(retroPend.length === 0, lim(metas.horaFinJornada), ahoraMs),
        progreso: retroPend.length ? `${retroPend.length} pendiente(s)` : undefined,
        pestana: 'coaching',
        accion: 'Coaching → «Guardar coaching»',
        fuente: '12. Coaching: cómo dar retroalimentación',
      })
    }

    const cierreHecho = d.checklists.some(
      (c) => c.fecha === hoy && (c.fase === 'cierre' || c.fase === 'completo')
    )
    tareas.push({
      id: 'cierre',
      titulo: 'Cierre de turno con handover',
      detalle: 'Checklist de cierre y entrega al siguiente turno.',
      horaLimite: metas.horaFinJornada,
      estado: estadoPorHoraSup(cierreHecho, lim(metas.horaFinJornada), ahoraMs),
      pestana: 'piso',
      accion: 'Piso → «Guardar cierre»',
      fuente: '3. Rutina diaria con horario',
    })
  }

  // — Cortes de planta (equipo) —
  if (habil) {
    const hechos = new Set(d.cortesHechos)
    const slotDe = (h: string) => h.slice(0, 2)
    const faltantes = HORAS_CORTE_PLANTA_SUP.filter((h) => !hechos.has(slotDe(h)))
    const vencidos = faltantes.filter((h) => ahoraMs > lim(h) + GRACIA_CORTE_PLANTA_MIN * 60_000)
    const siguiente = faltantes.find((h) => ahoraMs <= lim(h) + GRACIA_CORTE_PLANTA_MIN * 60_000)
    const hechosN = HORAS_CORTE_PLANTA_SUP.length - faltantes.length
    // Los cortes los guarda SIAC solo (sesión abierta + Bridge): antes de la hora no hay nada que
    // hacer, por eso el siguiente corte queda «pendiente» y solo se pone roja si falló uno.
    const estado: EstadoTareaSup = vencidos.length ? 'vencida' : siguiente ? 'pendiente' : 'hecha'
    tareas.push({
      id: 'cortes-planta',
      titulo: 'Cortes fijos de planta (06, 09, 13, 15 y 18 h)',
      detalle: vencidos.length
        ? `Sin guardar: ${vencidos.join(', ')}. Deje SIAC abierto con la extensión Bridge y recargue (Ctrl+F5).`
        : siguiente
          ? `Siguiente corte: ${siguiente}.`
          : 'Los 5 cortes del día están guardados.',
      horaLimite: vencidos[0] ?? siguiente ?? null,
      estado,
      progreso: `${hechosN}/${HORAS_CORTE_PLANTA_SUP.length}`,
      pestana: 'kpi',
      accion: 'KPI semanal → «Planta · último corte del día vs umbrales»',
      fuente: '3. Rutina diaria con horario',
    })
  }

  // — Pausas pendientes de autorización (continua) —
  {
    const limMs = metas.respuestaPausaMaxMin * 60_000
    const edades = d.pausasPendientes
      .map((p) => ahoraMs - Date.parse(p.solicitadoEn))
      .filter((x) => Number.isFinite(x))
    const vencidas = edades.filter((x) => x > limMs).length
    const n = d.pausasPendientes.length
    tareas.push({
      id: 'pausas-pendientes',
      titulo: `Responder solicitudes de pausa (máx. ${metas.respuestaPausaMaxMin} min)`,
      detalle: n
        ? `${plural(n, 'solicitud pendiente', 'solicitudes pendientes')}${vencidas ? `, ${vencidas} con más de ${metas.respuestaPausaMaxMin} min esperando` : ''}.`
        : 'No hay solicitudes pendientes.',
      horaLimite: null,
      estado: n === 0 ? 'hecha' : vencidas > 0 ? 'vencida' : 'proxima',
      progreso: n ? `${n} pendiente(s)` : undefined,
      pestana: 'agentes',
      accion: 'Agente activo → «Autorizar» / «Rechazar»',
      fuente: '7. Autorizar o rechazar pausas (bolsa de descanso de 30 minutos)',
    })
  }

  // — Alertas de planta sin reacción (continua) —
  if (habil) {
    const alertas = detectarAlertasPlanta(d.capturas.filter((c) => c.fecha === hoy), metas.alertaPerdidasFranja)
    const acciones = accionesReaccion(d.flashes, d.incidentes)
    const sinReaccion = alertas.filter((a) => !reaccionoA(a, acciones, metas))
    const vencidas = sinReaccion.filter((a) => ahoraMs > a.instanteMs + metas.reaccionAlertaMin * 60_000)
    tareas.push({
      id: 'alertas-planta',
      titulo: 'Reaccionar a franjas con llamadas perdidas',
      detalle: sinReaccion.length
        ? `Franjas sin flash ni incidente: ${sinReaccion.map((a) => `${a.bucket.slice(0, 2)}:${a.bucket.slice(2)} (${a.perdidas} perdidas)`).join(', ')}.`
        : alertas.length
          ? 'Todas las franjas con llamadas perdidas ya tienen flash o incidente.'
          : `Sin franjas con ${metas.alertaPerdidasFranja} o más llamadas no contestadas.`,
      horaLimite: null,
      estado: sinReaccion.length === 0 ? 'hecha' : vencidas.length ? 'vencida' : 'proxima',
      progreso: alertas.length ? `${alertas.length - sinReaccion.length}/${alertas.length}` : undefined,
      pestana: 'piso',
      accion: 'Piso → «Registrar flash» o Incidentes → «Registrar incidente»',
      fuente: '10. KPI semanal',
    })
  }

  // — Gestiones largas (seguimiento de calidad) —
  {
    const grupos = agruparGestionesLargasSup(d.gestionesLargas)
    const total = grupos.reduce((a, g) => a + g.cantidad, 0)
    const revisadas = d.marcas['gestiones-largas'] ?? 0
    const horaRev = horaRevisionCierreSup(metas)
    const hecha = total === 0 || revisadas >= total
    tareas.push({
      id: 'gestiones-largas',
      titulo: `Gestiones de más de ${Math.round(CC_TIEMPO_OBJETIVO_CAPTURA_SEG / 60)} min de captura`,
      detalle: total
        ? `${plural(total, 'gestión', 'gestiones')} de ${plural(grupos.length, 'colaborador', 'colaboradores')}: revise el motivo y converse con quien corresponda.`
        : 'Hoy ninguna gestión pasó del tiempo objetivo.',
      horaLimite: habil ? horaRev : null,
      estado: habil ? estadoPorHoraSup(hecha, lim(horaRev), ahoraMs) : hecha ? 'hecha' : 'pendiente',
      progreso: total ? `${Math.min(revisadas, total)}/${total} revisadas` : undefined,
      pestana: 'pendientes',
      accion: 'Abra cada colaborador en Consulta de gestiones y marque «Ya las revisé»',
      fuente: '3. Rutina diaria con horario',
      manual: total > 0,
    })
  }

  // — Incidentes abiertos —
  {
    const plazoMs = metas.incidenteCierreHorasMax * 3600_000
    const abiertos = d.incidentes.filter((i) => !esIncidenteCerrado(i.estado))
    const vencidos = abiertos.filter((i) => {
      const ini = Date.parse(i.creadoEn)
      return Number.isFinite(ini) && ahoraMs - ini > plazoMs
    })
    tareas.push({
      id: 'incidentes-abiertos',
      titulo: `Cerrar incidentes resueltos (máx. ${metas.incidenteCierreHorasMax} h)`,
      detalle: abiertos.length
        ? `${plural(abiertos.length, 'incidente abierto', 'incidentes abiertos')}${vencidos.length ? `, ${vencidos.length} con más de ${metas.incidenteCierreHorasMax} h` : ''}.`
        : 'No hay incidentes abiertos.',
      horaLimite: habil && abiertos.length && !vencidos.length ? metas.horaFinJornada : null,
      estado: abiertos.length === 0
        ? 'hecha'
        : vencidos.length
          ? 'vencida'
          : habil
            ? estadoPorHoraSup(false, lim(metas.horaFinJornada), ahoraMs)
            : 'pendiente',
      progreso: abiertos.length ? `${abiertos.length} abierto(s)` : undefined,
      pestana: 'incidentes',
      accion: 'Incidentes → cambiar el estado hasta «cerrado»',
      fuente: '16. Incidentes',
    })
  }

  // — Hallazgos de calidad repetidos (suman para el coaching) —
  const hallazgos = d.hallazgosRepetidos || []
  if (hallazgos.length > 0) {
    const sinCoaching = hallazgos.filter((h) => !h.atendido)
    tareas.push({
      id: 'hallazgos-repetidos',
      titulo: 'Hallazgos de calidad repetidos: coaching',
      detalle: sinCoaching.length
        ? `Sin coaching: ${sinCoaching
            .slice(0, 6)
            .map((h) => `${nombreAgentePendienteSup(h.agenteEmail, d.agentes)} (${textoHallazgoRepetidoCc(h)})`)
            .join('; ')}${sinCoaching.length > 6 ? ` y ${sinCoaching.length - 6} más` : ''}.`
        : 'Todos los hallazgos repetidos ya tienen coaching posterior.',
      horaLimite: null,
      estado: sinCoaching.length === 0 ? 'hecha' : 'pendiente',
      progreso: sinCoaching.length ? `${sinCoaching.length} sin coaching` : undefined,
      pestana: 'coaching',
      accion: 'Coaching → «Hallazgos repetidos» → «Preparar coaching»',
      fuente: '12. Coaching: cómo dar retroalimentación',
    })
  }

  // — Correcciones de calidad pedidas a los colaboradores (gestiones que no son quejas) —
  const abiertas = d.correccionesAbiertas || []
  if (abiertas.length > 0) {
    const vencidas = abiertas.filter((c) => c.fechaLimite && hoy > c.fechaLimite)
    tareas.push({
      id: 'correcciones-calidad',
      titulo: 'Correcciones de calidad pendientes de los colaboradores',
      detalle: `${plural(abiertas.length, 'corrección pedida sin hacer', 'correcciones pedidas sin hacer')}${vencidas.length ? `, ${vencidas.length} con el plazo vencido` : ''}: ${abiertas
        .slice(0, 6)
        .map((c) => `${nombreAgentePendienteSup(c.agenteEmail, d.agentes)} (${c.ticket}${c.fechaLimite ? `, hasta ${c.fechaLimite}` : ''})`)
        .join('; ')}${abiertas.length > 6 ? ` y ${abiertas.length - 6} más` : ''}.`,
      horaLimite: null,
      estado: vencidas.length ? 'vencida' : 'pendiente',
      progreso: `${abiertas.length} sin corregir`,
      pestana: 'consulta-gestiones',
      accion: 'Consulta de gestiones → buscar la gestión → «Evaluar calidad de esta gestión» → Corrección: pedir de nuevo, registrar o cancelar',
      fuente: '12. Coaching: cómo dar retroalimentación',
    })
  }

  // — Semanales (jueves) —
  if (diaSemanaSup(hoy) === 4 && d.esSupervisorOperativo) {
    const limite = lim(HORA_INFORME_SEMANAL_SUP)
    tareas.push({
      id: 'informe-semanal',
      titulo: 'Informe Semanal de la semana cerrada (jueves)',
      detalle: 'Genere, revise y descargue el PDF; envíelo a la jefatura. SIAC no registra la entrega: márquelo cuando lo envíe.',
      horaLimite: HORA_INFORME_SEMANAL_SUP,
      estado: estadoPorHoraSup((d.marcas['informe-semanal'] ?? 0) > 0, limite, ahoraMs),
      pestana: 'informe-semanal',
      accion: 'Informe Semanal → «Jue–Mié cerrada» → «Descargar PDF»',
      fuente: '4. Rutina semanal (corte jueves a miércoles)',
      manual: true,
    })
    tareas.push({
      id: 'kpi-semana-cerrada',
      titulo: 'KPI de la semana cerrada (jueves)',
      detalle: 'Revise quiénes quedaron bajo KPI. SIAC no registra la revisión: márquela cuando termine.',
      horaLimite: HORA_INFORME_SEMANAL_SUP,
      estado: estadoPorHoraSup((d.marcas['kpi-semana-cerrada'] ?? 0) > 0, limite, ahoraMs),
      pestana: 'kpi',
      accion: 'KPI semanal → «Jue–Mié cerrada»',
      fuente: '4. Rutina semanal (corte jueves a miércoles)',
      manual: true,
    })
  }

  return ordenarTareasSup(tareas)
}

const PESO_ESTADO: Record<EstadoTareaSup, number> = { vencida: 0, proxima: 1, pendiente: 2, hecha: 3 }

export function ordenarTareasSup(tareas: TareaSup[]): TareaSup[] {
  return [...tareas].sort((a, b) => {
    const p = PESO_ESTADO[a.estado] - PESO_ESTADO[b.estado]
    if (p) return p
    return (a.horaLimite ?? '99:99').localeCompare(b.horaLimite ?? '99:99')
  })
}

export type ResumenPendientesSup = {
  vencidas: number
  proximas: number
  pendientes: number
  hechas: number
  /** Lo que requiere atención ahora: vencidas + próximas. */
  accionables: number
  total: number
}

export function resumirPendientesSup(tareas: TareaSup[]): ResumenPendientesSup {
  const c = (e: EstadoTareaSup) => tareas.filter((t) => t.estado === e).length
  const vencidas = c('vencida')
  const proximas = c('proxima')
  return {
    vencidas,
    proximas,
    pendientes: c('pendiente'),
    hechas: c('hecha'),
    accionables: vencidas + proximas,
    total: tareas.length,
  }
}

export const ETIQUETA_ESTADO_TAREA_SUP: Record<EstadoTareaSup, string> = {
  vencida: 'Vencida',
  proxima: 'Próxima',
  pendiente: 'Pendiente',
  hecha: 'Hecha',
}

/** «mm:ss» de una gestión larga, para listas. */
export function duracionLargaSup(seg: number): string {
  return formatearMmSs(seg)
}
