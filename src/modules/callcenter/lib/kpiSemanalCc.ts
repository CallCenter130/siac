import { cicloKpiRecalculoCc } from './kpiRecalculoAplicadoCc'
/**
 * Lógica pura de meta diaria automática (promedio de llamadas recibidas)
 * para Supervisión → KPI semanal Call Center.
 * Considera días hábiles (Lunes a Viernes, descontando sábado y domingo).
 */

export type ModoMetaDiariaCc =
  | 'AUTO_HIBRIDO_MES'
  | 'AUTO_RANGO'
  | 'AUTO_MES_ACTUAL'
  | 'AUTO_MES_ANTERIOR'
  | 'MANUAL'

export type ResultadoMetaDiariaCc = {
  modo: ModoMetaDiariaCc
  /** KPI final exigido por colaborador/día = max(metaPorDemanda, piso). */
  metaPorAgenteDia: number
  promedioEquipoDia: number
  totalRecibidas: number
  dias: number
  /** Divisor usado en el cálculo (colaboradores evaluados configurados, o agentes detectados si no hay valor). */
  agentesActivos: number
  fuente: 'Planta Telefónica' | 'Planta + SIAC' | 'Llamadas SIAC' | 'Gestiones equipo' | 'Manual'
  /** Demanda ÷ días ÷ divisor, antes de aplicar el piso. */
  metaPorDemanda?: number
  /** Piso mínimo de gestiones/día configurado (0 = sin piso). */
  pisoGestionesDia?: number
  /** true si el piso superó a la demanda y fijó el KPI. */
  pisoAplicado?: boolean
  /** true si el divisor viene de «Colaboradores evaluados» (config), no del conteo de agentes detectados. */
  divisorConfigurado?: boolean
}

/** Valores por defecto de «Colaboradores evaluados» y «Piso mínimo». */
export const COLABORADORES_EVALUADOS_DEFAULT = 6
export const PISO_GESTIONES_DIA_DEFAULT = 35

function redondear2(n: number): number {
  return Math.round(n * 100) / 100
}

function normalizarDivisor(colaboradoresEvaluados: number | null | undefined, agentesActivos: number) {
  const cfg = Number(colaboradoresEvaluados)
  if (Number.isFinite(cfg) && cfg >= 1) {
    return { divisor: Math.round(cfg), divisorConfigurado: true }
  }
  return { divisor: Math.max(1, Math.round(agentesActivos) || 1), divisorConfigurado: false }
}

function normalizarPiso(piso: number | null | undefined): number {
  const n = Number(piso)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function fmtNumEs(n: number): string {
  return Number(n).toLocaleString('es-SV', { maximumFractionDigits: 2 })
}

/**
 * Texto base del KPI, p. ej.
 * «1,359 ÷ 5 días hábiles ÷ 6 colaboradores = 45.3; piso 35 → KPI 45.3».
 */
export function describirFormulaMetaKpiCc(
  r: Pick<
    ResultadoMetaDiariaCc,
    'modo' | 'totalRecibidas' | 'dias' | 'agentesActivos' | 'metaPorDemanda' | 'pisoGestionesDia' | 'pisoAplicado' | 'metaPorAgenteDia'
  >,
  opts?: { etiquetaDias?: string }
): string {
  const diasTxt = opts?.etiquetaDias || 'días'
  const colab = `${fmtNumEs(r.agentesActivos)} ${r.agentesActivos === 1 ? 'colaborador' : 'colaboradores'}`
  const piso = r.pisoGestionesDia ?? 0
  const demanda = r.metaPorDemanda ?? r.metaPorAgenteDia
  const pisoTxt =
    piso > 0
      ? `piso ${fmtNumEs(piso)}${r.pisoAplicado ? ' (aplica piso)' : ''}`
      : 'sin piso'
  if (r.modo === 'MANUAL') {
    return `Manual: ${fmtNumEs(demanda)}; ${pisoTxt} → KPI ${fmtNumEs(r.metaPorAgenteDia)}`
  }
  return `${fmtNumEs(r.totalRecibidas)} ÷ ${fmtNumEs(r.dias)} ${diasTxt} ÷ ${colab} = ${fmtNumEs(demanda)}; ${pisoTxt} → KPI ${fmtNumEs(r.metaPorAgenteDia)}`
}

function listarFechasYmd(desdeYmd: string, hastaYmd: string): string[] {
  const m1 = String(desdeYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const m2 = String(hastaYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m1 || !m2) return []
  const d = new Date(Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3])))
  const fin = new Date(Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3])))
  const out: string[] = []
  let guard = 0
  while (d <= fin && guard < 62) {
    out.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() + 1)
    guard++
  }
  return out
}

function restarDiasYmd(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

function sumarDiasYmd(ymd: string, dias: number): string {
  return restarDiasYmd(ymd, -dias)
}

export function esDiaHabilSv(ymd: string): boolean {
  const m = String(ymd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return false
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
  return day >= 1 && day <= 5
}

export function contarDiasHabilesSv(fechasYmd: string[]): number {
  let count = 0
  for (const f of fechasYmd) {
    if (esDiaHabilSv(f)) count += 1
  }
  return count
}

export function diasEfectivosPeriodoCc(
  fechasYmd: string[],
  soloDiasHabiles = true
): {
  diasEfectivos: number
  diasCalendario: number
  diasHabiles: number
} {
  const diasCalendario = Math.max(1, fechasYmd.length)
  const diasHabiles = contarDiasHabilesSv(fechasYmd)
  const diasEfectivos =
    soloDiasHabiles && diasHabiles > 0 ? diasHabiles : diasCalendario
  return {
    diasEfectivos,
    diasCalendario,
    diasHabiles,
  }
}

export function rangoMesActualSv(hoyYmd: string): { desde: string; hasta: string } {
  const m = String(hoyYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return { desde: hoyYmd, hasta: hoyYmd }
  return {
    desde: `${m[1]}-${m[2]}-01`,
    hasta: hoyYmd,
  }
}

export function rangoMesAnteriorSv(hoyYmd: string): { desde: string; hasta: string } {
  const m = String(hoyYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return { desde: hoyYmd, hasta: hoyYmd }
  const anio = Number(m[1])
  const mes = Number(m[2]) // 1..12
  const ultimoDiaPrev = new Date(Date.UTC(anio, mes - 1, 0))
  const prevAnio = ultimoDiaPrev.getUTCFullYear()
  const prevMes = String(ultimoDiaPrev.getUTCMonth() + 1).padStart(2, '0')
  const prevDiaFin = String(ultimoDiaPrev.getUTCDate()).padStart(2, '0')
  return {
    desde: `${prevAnio}-${prevMes}-01`,
    hasta: `${prevAnio}-${prevMes}-${prevDiaFin}`,
  }
}

/**
 * Devuelve la última semana institucional (Jueves a Miércoles) contenida
 * íntegramente en el mes anterior respecto a `hoyYmd`.
 * Ya no se usa en la regla híbrida AUTO_HIBRIDO_MES (esa toma el último
 * corte Jue–Mié cerrado, aunque cruce de mes). Se conserva por compatibilidad.
 * Ej.: para 2026-12-02 (fin nov = lun 2026-11-30) -> 2026-11-19 (Jue) a 2026-11-25 (Mié).
 */
export function ultimaSemanaJueMieMesAnteriorSv(hoyYmd: string): {
  desde: string
  hasta: string
} {
  const prev = rangoMesAnteriorSv(hoyYmd)
  const fin = prev.hasta
  const m = fin.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return prev
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
  // 3 = miércoles; si fin es miércoles, diasAtras = 0
  const diasAtrasHastaMiercoles = (day - 3 + 7) % 7
  const hasta = restarDiasYmd(fin, diasAtrasHastaMiercoles)
  const desde = restarDiasYmd(hasta, 6)
  return { desde, hasta }
}

/**
 * Ciclo semanal institucional Jueves a Miércoles ya cerrado (corte el miércoles
 * a las 23:59; el informe se genera el jueves). Si `hoyYmd` es jueves, retorna
 * la semana que acaba de cerrar. Si es miércoles, esa fecha aún no ha cerrado.
 * Ej.: el jueves 2026-12-03 retorna { desde: '2026-11-26', hasta: '2026-12-02' }.
 */
export function rangoSemanaJueMieCerrada(hoyYmd: string): { desde: string; hasta: string } {
  const d = new Date(`${hoyYmd}T12:00:00Z`)
  const day = d.getUTCDay() // 0=Dom .. 3=Mie, 4=Jue .. 6=Sab
  const diasHastaUltimoMiercolesCerrado = (day - 3 + 7) % 7 || 7
  const hasta = restarDiasYmd(hoyYmd, diasHastaUltimoMiercolesCerrado)
  const desde = restarDiasYmd(hasta, 6)
  return { desde, hasta }
}

/**
 * Primer corte Jue–Mié del mes de `hoyYmd` cuyo tramo dentro del mes
 * (del 1.º a ese miércoles, inclusive) tiene al menos `umbralDiasCalendario`
 * días calendario. El corte cierra ese miércoles a las 23:59.
 * Con el umbral por defecto (5), el jueves de cambio cae entre el día 6 y el 12.
 */
export function primerCorteJueMieCalificadoMesSv(
  hoyYmd: string,
  umbralDiasCalendario = 5
): { desde: string; hasta: string } | null {
  const m = String(hoyYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const umbral = Math.max(1, Math.round(umbralDiasCalendario) || 5)
  const primerDia = `${m[1]}-${m[2]}-01`
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)).getUTCDay()
  const diasHastaMiercoles = (3 - day + 7) % 7
  let hasta = sumarDiasYmd(primerDia, diasHastaMiercoles)
  const prefijoMes = `${m[1]}-${m[2]}`
  let guard = 0
  while (hasta.startsWith(prefijoMes) && guard < 6) {
    const diasEnMes = listarFechasYmd(primerDia, hasta).length
    if (diasEnMes >= umbral) {
      return { desde: restarDiasYmd(hasta, 6), hasta }
    }
    hasta = sumarDiasYmd(hasta, 7)
    guard += 1
  }
  return null
}

export type FaseVentanaMetaKpiCc =
  | 'ULTIMA_SEMANA_MES_ANTERIOR'
  | 'MES_ACTUAL_TIEMPO_REAL'
  | 'MES_ANTERIOR'
  | 'RANGO'
  | 'MANUAL'

export type VentanaMetaKpiResueltaCc = {
  desde: string
  hasta: string
  fase: FaseVentanaMetaKpiCc
  diasHabilesMesTranscurridos: number
  descripcion: string
}

/**
 * Regla institucional híbrida de arranque de mes (semanas Jueves a Miércoles,
 * con corte el miércoles a las 23:59):
 * - Se toma el primer corte Jue–Mié del mes vigente cuyo tramo dentro del mes
 *   (del 1.º a ese miércoles) tiene al menos `diasCalendarioUmbral` días
 *   calendario (5 por defecto).
 * - Mientras ese corte no haya cerrado (`hoyYmd` ≤ ese miércoles), pondera con
 *   el último corte Jue–Mié cerrado (puede incluir días del mes nuevo).
 * - Desde el jueves siguiente a ese corte, pondera en tiempo real desde el 1.º
 *   del mes actual hasta `hoyYmd`. El cambio ocurre siempre un jueves de corte,
 *   entre el día 6 y el 12 del mes (con umbral 5).
 */
export function resolverVentanaMetaKpiCc(
  hoyYmd: string,
  opts?: {
    modo?: ModoMetaDiariaCc
    rangoDesde?: string
    rangoHasta?: string
    /** Días calendario del mes (del 1.º al miércoles del corte) para calificar el primer corte. */
    diasCalendarioUmbral?: number
    /** Alias de `diasCalendarioUmbral` (nombre legado; ya no cuenta días hábiles L–V). */
    diasHabilesUmbral?: number
  }
): VentanaMetaKpiResueltaCc {
  const modo = opts?.modo || 'AUTO_HIBRIDO_MES'
  const umbralDiasCalendario = Math.max(
    1,
    Math.round(opts?.diasCalendarioUmbral ?? opts?.diasHabilesUmbral ?? 5)
  )
  const mesActual = rangoMesActualSv(hoyYmd)
  const fechasMes = listarFechasYmd(mesActual.desde, mesActual.hasta)
  const diasHabilesMesTranscurridos = contarDiasHabilesSv(fechasMes)

  if (modo === 'MANUAL') {
    return {
      desde: hoyYmd,
      hasta: hoyYmd,
      fase: 'MANUAL',
      diasHabilesMesTranscurridos,
      descripcion: 'Umbral fijo manual (Mantenimiento)',
    }
  }

  if (modo === 'AUTO_RANGO') {
    const desde = opts?.rangoDesde || hoyYmd
    const hasta = opts?.rangoHasta || hoyYmd
    return {
      desde,
      hasta,
      fase: 'RANGO',
      diasHabilesMesTranscurridos,
      descripcion: `Rango consultado (${desde} a ${hasta})`,
    }
  }

  if (modo === 'AUTO_MES_ANTERIOR') {
    const prev = rangoMesAnteriorSv(hoyYmd)
    return {
      desde: prev.desde,
      hasta: prev.hasta,
      fase: 'MES_ANTERIOR',
      diasHabilesMesTranscurridos,
      descripcion: `Mes anterior completo (${prev.desde} a ${prev.hasta})`,
    }
  }

  if (modo === 'AUTO_MES_ACTUAL') {
    return {
      desde: mesActual.desde,
      hasta: mesActual.hasta,
      fase: 'MES_ACTUAL_TIEMPO_REAL',
      diasHabilesMesTranscurridos,
      descripcion: `Mes actual acumulado (${mesActual.desde} a ${mesActual.hasta})`,
    }
  }

  // AUTO_HIBRIDO_MES → regla vigente: ciclo semanal Jueves–Miércoles (ya no se pondera con el mes).
  // Si el rango consultado es exactamente un ciclo Jue–Mié se usa ese; si no, el último ciclo cerrado.
  void umbralDiasCalendario
  const ciclo = cicloKpiRecalculoCc(hoyYmd, opts?.rangoDesde && opts?.rangoHasta ? { desde: opts.rangoDesde, hasta: opts.rangoHasta } : null)
  return {
    desde: ciclo.desde,
    hasta: ciclo.hasta,
    fase: 'ULTIMA_SEMANA_MES_ANTERIOR',
    diasHabilesMesTranscurridos,
    descripcion:
      ciclo.origen === 'seleccionado'
        ? `Ciclo Jue–Mié seleccionado (${ciclo.desde} a ${ciclo.hasta})`
        : `Último ciclo Jue–Mié cerrado (${ciclo.desde} a ${ciclo.hasta})`,
  }
}

/**
 * Agrupa un rango de fechas en bloques semanales institucionales Jueves → Miércoles
 * (recortados al rango `[desdeYmd, hastaYmd]` para mostrar subtotales sin perder días).
 */
export function semanasJueMieEnRangoSv(
  desdeYmd: string,
  hastaYmd: string
): Array<{
  cicloDesde: string
  cicloHasta: string
  visibleDesde: string
  visibleHasta: string
  fechas: string[]
}> {
  const todas = listarFechasYmd(desdeYmd, hastaYmd)
  if (!todas.length) return []

  const groups = new Map<
    string,
    {
      cicloDesde: string
      cicloHasta: string
      fechas: string[]
    }
  >()

  for (const f of todas) {
    const m = f.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!m) continue
    const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
    const diasDesdeJueves = (day - 4 + 7) % 7
    const cicloDesde = restarDiasYmd(f, diasDesdeJueves)
    const cicloHasta = sumarDiasYmd(cicloDesde, 6)
    const cur = groups.get(cicloDesde)
    if (cur) {
      cur.fechas.push(f)
    } else {
      groups.set(cicloDesde, { cicloDesde, cicloHasta, fechas: [f] })
    }
  }

  return Array.from(groups.values()).map((g) => ({
    cicloDesde: g.cicloDesde,
    cicloHasta: g.cicloHasta,
    visibleDesde: g.fechas[0],
    visibleHasta: g.fechas[g.fechas.length - 1],
    fechas: g.fechas,
  }))
}

/**
 * Calcula la meta diaria por agente desde el total real de llamadas recibidas.
 * Prioridad de fuente de demanda recibida:
 *  1) Snapshots de Planta Telefónica (`totalLlamadas`)
 *  2) Diario de llamadas SIAC (`totalLlamadasSiac`)
 *  3) Total de gestiones registradas (`totalGestiones`)
 */
export function calcularMetaDiariaLlamadasCc(opts: {
  modo: ModoMetaDiariaCc
  manualUmbral: number
  totalLlamadasPlanta: number
  totalLlamadasSiac: number
  totalGestiones: number
  dias: number
  /** Agentes detectados en los datos (divisor de respaldo). */
  agentesActivos: number
  /**
   * «Colaboradores evaluados»: divisor fijo configurable (6 por defecto en config).
   * Si es null/undefined/0 se usa `agentesActivos`.
   */
  colaboradoresEvaluados?: number | null
  /** Piso mínimo de gestiones/día: KPI = max(demanda ÷ días ÷ divisor, piso). */
  pisoGestionesDia?: number | null
  /**
   * Etiqueta de la demanda cuando `totalLlamadasPlanta` es la demanda mixta por día
   * (planta si ese día hay corte; si no, llamadas SIAC). Ver `demandaMixtaPorDiaCc`.
   */
  fuenteDemanda?: 'Planta Telefónica' | 'Planta + SIAC' | 'Llamadas SIAC' | null
}): ResultadoMetaDiariaCc {
  const dias = Math.max(1, Math.round(opts.dias) || 1)
  const { divisor: agentesActivos, divisorConfigurado } = normalizarDivisor(
    opts.colaboradoresEvaluados,
    opts.agentesActivos
  )
  const piso = normalizarPiso(opts.pisoGestionesDia)

  if (opts.modo === 'MANUAL') {
    const manual = Math.max(0, Number(opts.manualUmbral) || 0)
    return {
      modo: 'MANUAL',
      metaPorAgenteDia: redondear2(manual),
      promedioEquipoDia: redondear2(manual * agentesActivos),
      totalRecibidas: Math.round(manual * agentesActivos * dias),
      dias,
      agentesActivos,
      fuente: 'Manual',
      metaPorDemanda: redondear2(manual),
      pisoGestionesDia: 0,
      pisoAplicado: false,
      divisorConfigurado,
    }
  }

  const planta = Math.max(0, Number(opts.totalLlamadasPlanta) || 0)
  const siac = Math.max(0, Number(opts.totalLlamadasSiac) || 0)
  const gest = Math.max(0, Number(opts.totalGestiones) || 0)

  let totalRecibidas = 0
  let fuente: ResultadoMetaDiariaCc['fuente'] = 'Gestiones equipo'
  if (planta > 0) {
    totalRecibidas = planta
    fuente = opts.fuenteDemanda || 'Planta Telefónica'
  } else if (siac > 0) {
    totalRecibidas = siac
    fuente = 'Llamadas SIAC'
  } else {
    totalRecibidas = gest
    fuente = 'Gestiones equipo'
  }

  const promedioEquipoDia = totalRecibidas / dias
  const metaPorDemanda = promedioEquipoDia / agentesActivos
  const pisoAplicado = piso > metaPorDemanda
  const metaPorAgenteDia = pisoAplicado ? piso : metaPorDemanda

  return {
    modo: opts.modo,
    metaPorAgenteDia: redondear2(metaPorAgenteDia),
    promedioEquipoDia: redondear2(promedioEquipoDia),
    totalRecibidas,
    dias,
    agentesActivos,
    fuente,
    metaPorDemanda: redondear2(metaPorDemanda),
    pisoGestionesDia: piso,
    pisoAplicado,
    divisorConfigurado,
  }
}

export type FuenteMetaCorreosCc =
  | 'Buzón institucional'
  | 'Gestiones correo'
  | 'Manual'
  | 'Sin datos'

export type ResultadoMetaDiariaCorreosCc = Omit<ResultadoMetaDiariaCc, 'fuente'> & {
  fuente: FuenteMetaCorreosCc
  /** Agentes activos detectados en los datos (divisor automático). */
  agentesDetectados?: number
}

export type AvanceKpiCanalCc = {
  avanzado: number
  meta: number
  pct: number
  cumple: boolean
  faltan: number
  etiqueta: string
}

/**
 * Calcula la meta diaria por agente desde el total real de correos recibidos.
 * Prioridad de fuente:
 *  1) Movimiento del buzón institucional (`ccBuzonDia`, sin contar el acarreo dos veces)
 *  2) Gestiones del equipo con canal correo (`CORREOS` / `EMAIL` / `MEDIOS DIGITALES`)
 * En modo MANUAL no se usa el umbral de llamadas: si hay demanda de correo se calcula;
 * si no hay datos, la meta queda en 0 (`Sin datos`).
 */
export function calcularMetaDiariaCorreosCc(opts: {
  modo: ModoMetaDiariaCc
  totalCorreosBuzon: number
  totalGestionesCorreo: number
  dias: number
  agentesActivos: number
  /**
   * «Colaboradores evaluados para correos» (recálculo de la meta de correos aplicado).
   * null/undefined/0 = automático: se usa `agentesActivos`.
   */
  colaboradoresEvaluados?: number | null
  /** Piso mínimo de correos/día: meta = max(correos ÷ días ÷ divisor, piso). 0/null = sin piso. */
  pisoCorreosDia?: number | null
}): ResultadoMetaDiariaCorreosCc {
  const dias = Math.max(1, Math.round(opts.dias) || 1)
  const { divisor: agentesActivos, divisorConfigurado } = normalizarDivisor(
    opts.colaboradoresEvaluados,
    opts.agentesActivos
  )
  const piso = normalizarPiso(opts.pisoCorreosDia)
  const agentesDetectados = Math.max(1, Math.round(opts.agentesActivos) || 1)
  const buzon = Math.max(0, Number(opts.totalCorreosBuzon) || 0)
  const gest = Math.max(0, Number(opts.totalGestionesCorreo) || 0)

  let totalRecibidas = 0
  let fuente: FuenteMetaCorreosCc = 'Sin datos'
  if (buzon > 0) {
    totalRecibidas = buzon
    fuente = 'Buzón institucional'
  } else if (gest > 0) {
    totalRecibidas = gest
    fuente = 'Gestiones correo'
  }

  if (totalRecibidas <= 0) {
    // Sin datos de correo: igual que antes la meta es 0, salvo que haya un piso aplicado.
    const conPiso = piso > 0
    return {
      modo: opts.modo,
      metaPorAgenteDia: conPiso ? redondear2(piso) : 0,
      promedioEquipoDia: 0,
      totalRecibidas: 0,
      dias,
      agentesActivos,
      fuente: 'Sin datos',
      agentesDetectados,
      metaPorDemanda: 0,
      pisoGestionesDia: piso,
      pisoAplicado: conPiso,
      divisorConfigurado,
    }
  }

  const promedioEquipoDia = totalRecibidas / dias
  const metaPorDemanda = promedioEquipoDia / agentesActivos
  const pisoAplicado = piso > metaPorDemanda
  const metaPorAgenteDia = pisoAplicado ? piso : metaPorDemanda
  return {
    modo: opts.modo,
    metaPorAgenteDia: redondear2(metaPorAgenteDia),
    promedioEquipoDia: redondear2(promedioEquipoDia),
    totalRecibidas,
    dias,
    agentesActivos,
    fuente,
    agentesDetectados,
    metaPorDemanda: redondear2(metaPorDemanda),
    pisoGestionesDia: piso,
    pisoAplicado,
    divisorConfigurado,
  }
}

/** Avance del colaborador frente a la meta diaria de un canal (llamadas o correos). */
export function resumirAvanceKpiCanalCc(opts: {
  avanzado: number
  meta: number
}): AvanceKpiCanalCc {
  const avanzado = Math.max(0, Number(opts.avanzado) || 0)
  const meta = Math.max(0, Number(opts.meta) || 0)
  const pct = meta > 0 ? Math.min(100, Math.round((avanzado / meta) * 100)) : 0
  const cumple = meta > 0 && avanzado >= meta
  const faltan = meta > 0 ? Math.max(0, Math.ceil((meta - avanzado) * 10) / 10) : 0
  const metaTxt =
    meta > 0 ? (Number.isInteger(meta) ? String(meta) : String(meta)) : '—'
  return {
    avanzado,
    meta,
    pct,
    cumple,
    faltan,
    etiqueta: `${Number.isInteger(avanzado) ? avanzado : avanzado} de ${metaTxt}`,
  }
}

const MESES_CORTOS_SV = [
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
] as const

/** Rango corto para la tarjeta del colaborador, p. ej. «26 nov–2 dic 2026». */
export function formatearRangoCortoSv(desdeYmd: string, hastaYmd: string): string {
  const a = String(desdeYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const b = String(hastaYmd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!a || !b) return [desdeYmd, hastaYmd].filter(Boolean).join('–') || '—'
  const dia = (m: RegExpMatchArray) => String(Number(m[3]))
  const mon = (m: RegExpMatchArray) => MESES_CORTOS_SV[Number(m[2]) - 1] || m[2]
  if (desdeYmd === hastaYmd) return `${dia(a)} ${mon(a)} ${a[1]}`
  if (a[1] === b[1]) return `${dia(a)} ${mon(a)}–${dia(b)} ${mon(b)} ${a[1]}`
  return `${dia(a)} ${mon(a)} ${a[1]}–${dia(b)} ${mon(b)} ${b[1]}`
}
