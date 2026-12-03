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
  metaPorAgenteDia: number
  promedioEquipoDia: number
  totalRecibidas: number
  dias: number
  agentesActivos: number
  fuente: 'Planta Telefónica' | 'Llamadas SIAC' | 'Gestiones equipo' | 'Manual'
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
 * Regla institucional híbrida de arranque de mes:
 * - Durante los primeros 5 días hábiles L–V del mes actual (primera semana operativa),
 *   pondera con la última semana Jue–Mié cerrada del mes anterior para evitar
 *   distorsiones por arranque de mes con pocos días.
 * - A partir de la segunda semana (> 5 días hábiles del mes), pondera en tiempo real
 *   desde el 1.º del mes actual hasta `hoyYmd`.
 */
export function resolverVentanaMetaKpiCc(
  hoyYmd: string,
  opts?: {
    modo?: ModoMetaDiariaCc
    rangoDesde?: string
    rangoHasta?: string
    diasHabilesUmbral?: number
  }
): VentanaMetaKpiResueltaCc {
  const modo = opts?.modo || 'AUTO_HIBRIDO_MES'
  const umbralHabiles = Math.max(1, Math.round(opts?.diasHabilesUmbral ?? 5))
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

  // AUTO_HIBRIDO_MES
  if (diasHabilesMesTranscurridos <= umbralHabiles) {
    const semPrev = ultimaSemanaJueMieMesAnteriorSv(hoyYmd)
    return {
      desde: semPrev.desde,
      hasta: semPrev.hasta,
      fase: 'ULTIMA_SEMANA_MES_ANTERIOR',
      diasHabilesMesTranscurridos,
      descripcion: `Primeros ${umbralHabiles} días hábiles (${diasHabilesMesTranscurridos}/${umbralHabiles}): última semana Jue–Mié del mes anterior (${semPrev.desde} a ${semPrev.hasta})`,
    }
  }

  return {
    desde: mesActual.desde,
    hasta: mesActual.hasta,
    fase: 'MES_ACTUAL_TIEMPO_REAL',
    diasHabilesMesTranscurridos,
    descripcion: `2.ª semana+ del mes (${diasHabilesMesTranscurridos} días hábiles): tiempo real desde el 1.º del mes (${mesActual.desde} a ${mesActual.hasta})`,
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
  agentesActivos: number
}): ResultadoMetaDiariaCc {
  const dias = Math.max(1, Math.round(opts.dias) || 1)
  const agentesActivos = Math.max(1, Math.round(opts.agentesActivos) || 1)

  if (opts.modo === 'MANUAL') {
    const manual = Math.max(0, Number(opts.manualUmbral) || 0)
    return {
      modo: 'MANUAL',
      metaPorAgenteDia: Math.round(manual * 100) / 100,
      promedioEquipoDia: Math.round(manual * agentesActivos * 100) / 100,
      totalRecibidas: Math.round(manual * agentesActivos * dias),
      dias,
      agentesActivos,
      fuente: 'Manual',
    }
  }

  const planta = Math.max(0, Number(opts.totalLlamadasPlanta) || 0)
  const siac = Math.max(0, Number(opts.totalLlamadasSiac) || 0)
  const gest = Math.max(0, Number(opts.totalGestiones) || 0)

  let totalRecibidas = 0
  let fuente: ResultadoMetaDiariaCc['fuente'] = 'Gestiones equipo'
  if (planta > 0) {
    totalRecibidas = planta
    fuente = 'Planta Telefónica'
  } else if (siac > 0) {
    totalRecibidas = siac
    fuente = 'Llamadas SIAC'
  } else {
    totalRecibidas = gest
    fuente = 'Gestiones equipo'
  }

  const promedioEquipoDia = totalRecibidas / dias
  const metaPorAgenteDia = promedioEquipoDia / agentesActivos

  return {
    modo: opts.modo,
    metaPorAgenteDia: Math.round(metaPorAgenteDia * 100) / 100,
    promedioEquipoDia: Math.round(promedioEquipoDia * 100) / 100,
    totalRecibidas,
    dias,
    agentesActivos,
    fuente,
  }
}
