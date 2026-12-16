/**
 * KPI semanal CC → «Aplicar recálculo».
 *
 * «Recalcular» solo cambia el divisor y el piso en la sesión de quien lo pulsa. «Aplicar recálculo»
 * guarda esos valores (y el ciclo Jue–Mié usado) para todos los colaboradores. Se guarda en una
 * colección propia (`ccKpiRecalculoAplicado`, doc `actual`) porque `configOperativo` solo lo pueden
 * escribir ROOT/ADMIN; aquí también puede escribir JEFE_CC. El historial (quién, cuándo, anterior y nuevo)
 * va en la subcolección `historial` y no se edita.
 *
 * Ciclo: jueves a miércoles (America/El_Salvador). Por defecto el último ciclo cerrado; si el rango
 * consultado es exactamente un ciclo Jue–Mié, se usa ese.
 */

export const COL_KPI_RECALCULO_APLICADO = 'ccKpiRecalculoAplicado'
export const DOC_KPI_RECALCULO_ACTUAL = 'actual'
export const SUB_KPI_RECALCULO_HISTORIAL = 'historial'

export type ValoresKpiRecalculoCc = {
  colaboradoresEvaluados: number
  pisoGestionesDia: number
  cicloDesde: string
  cicloHasta: string
}

export type KpiRecalculoAplicadoCc = ValoresKpiRecalculoCc & {
  aplicadoPorEmail: string
  aplicadoEn: string
}

export type HistorialKpiRecalculoCc = KpiRecalculoAplicadoCc & {
  id: string
  anterior: ValoresKpiRecalculoCc | null
}

/** Último ciclo Jue–Mié cerrado antes de `hoyYmd` (copia local para no crear dependencia circular con kpiSemanalCc). */
function ultimoCicloCerrado(hoyYmd: string): { desde: string; hasta: string } {
  const d = new Date(`${hoyYmd}T12:00:00Z`)
  const day = d.getUTCDay()
  const atras = (day - 3 + 7) % 7 || 7
  const t = (ymd: string, n: number) => {
    const x = new Date(`${ymd}T12:00:00Z`)
    x.setUTCDate(x.getUTCDate() - n)
    return x.toISOString().slice(0, 10)
  }
  const hasta = t(hoyYmd, atras)
  return { desde: t(hasta, 6), hasta }
}

const diaSemana = (ymd: string): number => new Date(`${ymd}T12:00:00Z`).getUTCDay() // 0=Dom … 4=Jue … 3=Mié
const diasEntre = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400_000)

/** true si [desde, hasta] es exactamente un ciclo jueves → miércoles (7 días). */
export function esCicloJueMieCc(desde: string, hasta: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return false
  return diaSemana(desde) === 4 && diaSemana(hasta) === 3 && diasEntre(desde, hasta) === 6
}

/**
 * Ciclo Jue–Mié para el recálculo: el rango consultado si es exactamente un ciclo; si no, el último
 * ciclo cerrado respecto de `hoy`.
 */
export function cicloKpiRecalculoCc(
  hoy: string,
  rangoConsultado?: { desde: string; hasta: string } | null
): { desde: string; hasta: string; origen: 'seleccionado' | 'ultimo_cerrado' } {
  if (rangoConsultado && esCicloJueMieCc(rangoConsultado.desde, rangoConsultado.hasta)) {
    return { desde: rangoConsultado.desde, hasta: rangoConsultado.hasta, origen: 'seleccionado' }
  }
  const c = ultimoCicloCerrado(hoy)
  return { desde: c.desde, hasta: c.hasta, origen: 'ultimo_cerrado' }
}

export function mismosValoresKpiRecalculoCc(a: ValoresKpiRecalculoCc | null, b: ValoresKpiRecalculoCc): boolean {
  return (
    !!a &&
    a.colaboradoresEvaluados === b.colaboradoresEvaluados &&
    a.pisoGestionesDia === b.pisoGestionesDia &&
    a.cicloDesde === b.cicloDesde &&
    a.cicloHasta === b.cicloHasta
  )
}

export function validarValoresKpiRecalculoCc(v: { colaboradoresEvaluados: number; pisoGestionesDia: number }): string | null {
  if (!Number.isInteger(v.colaboradoresEvaluados) || v.colaboradoresEvaluados < 1 || v.colaboradoresEvaluados > 100) {
    return 'Los colaboradores evaluados deben ser un entero entre 1 y 100.'
  }
  if (!Number.isFinite(v.pisoGestionesDia) || v.pisoGestionesDia < 0 || v.pisoGestionesDia > 500) {
    return 'El piso mínimo debe estar entre 0 y 500.'
  }
  return null
}

const sumarDias = (ymd: string, n: number): string => {
  const x = new Date(`${ymd}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

/** Fecha (YYYY-MM-DD) en hora SV de un instante ISO. */
export function fechaSvDeIsoCc(iso: string): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  return new Date(ms - 6 * 3600_000).toISOString().slice(0, 10)
}

/**
 * Primer jueves estrictamente posterior a `ymd` (si `ymd` es jueves, el jueves siguiente).
 * Es el momento del «avance automático» del ciclo.
 */
export function siguienteJuevesDespuesCc(ymd: string): string {
  const dow = diaSemana(ymd)
  const delta = (4 - dow + 7) % 7 || 7
  return sumarDias(ymd, delta)
}

/**
 * Ciclo Jue–Mié vigente para el KPI exigido a los colaboradores cuando la jefatura aplicó un recálculo:
 * - Desde la aplicación hasta antes del siguiente jueves se usa el ciclo (o rango) elegido al aplicar.
 * - Desde ese jueves (avance automático) se usa siempre el último ciclo Jue–Mié cerrado.
 * El divisor y el piso aplicados siguen vigentes hasta la próxima aplicación; solo el ciclo avanza.
 * Devuelve null si no hay aplicación o el ciclo guardado no es válido.
 */
export function cicloVigenteRecalculoAplicadoCc(
  aplicado: { cicloDesde: string; cicloHasta: string; aplicadoEn: string } | null | undefined,
  hoy: string
): { desde: string; hasta: string; origen: 'aplicado' | 'avance_automatico' } | null {
  if (!aplicado) return null
  const fechaAplic = fechaSvDeIsoCc(aplicado.aplicadoEn)
  const cerrado = ultimoCicloCerrado(hoy)
  if (!fechaAplic) return { ...cerrado, origen: 'avance_automatico' }
  if (hoy >= siguienteJuevesDespuesCc(fechaAplic)) return { ...cerrado, origen: 'avance_automatico' }
  const rangoValido =
    /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloDesde) &&
    /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloHasta) &&
    aplicado.cicloDesde <= aplicado.cicloHasta
  if (rangoValido) {
    return { desde: aplicado.cicloDesde, hasta: aplicado.cicloHasta, origen: 'aplicado' }
  }
  return { ...cerrado, origen: 'avance_automatico' }
}

// ---------------------------------------------------------------------------
// Meta de correos: recálculo aplicado propio (doc `ccKpiRecalculoAplicado/correos`, historial
// `ccKpiRecalculoAplicado/correos/historial`). Mismo funcionamiento que el de llamadas, adaptado a correos.
// Vacío / sin aplicación = comportamiento automático actual (divisor = agentes activos, sin piso).
// ---------------------------------------------------------------------------

export const DOC_KPI_RECALCULO_CORREOS = 'correos'

export type ValoresKpiRecalculoCorreosCc = {
  /** null = automático (agentes activos detectados). */
  colaboradoresEvaluadosCorreos: number | null
  /** 0 = sin piso. */
  pisoCorreosDia: number
  cicloDesde: string
  cicloHasta: string
}

export type KpiRecalculoCorreosAplicadoCc = ValoresKpiRecalculoCorreosCc & {
  aplicadoPorEmail: string
  aplicadoEn: string
}

export type HistorialKpiRecalculoCorreosCc = KpiRecalculoCorreosAplicadoCc & {
  id: string
  anterior: ValoresKpiRecalculoCorreosCc | null
}

export function mismosValoresKpiRecalculoCorreosCc(
  a: ValoresKpiRecalculoCorreosCc | null,
  b: ValoresKpiRecalculoCorreosCc
): boolean {
  return (
    !!a &&
    a.colaboradoresEvaluadosCorreos === b.colaboradoresEvaluadosCorreos &&
    a.pisoCorreosDia === b.pisoCorreosDia &&
    a.cicloDesde === b.cicloDesde &&
    a.cicloHasta === b.cicloHasta
  )
}

export function validarValoresKpiRecalculoCorreosCc(v: {
  colaboradoresEvaluadosCorreos: number | null
  pisoCorreosDia: number
}): string | null {
  const c = v.colaboradoresEvaluadosCorreos
  if (c !== null && (!Number.isInteger(c) || c < 1 || c > 100)) {
    return 'Los colaboradores evaluados para correos deben ser un entero entre 1 y 100 (o vacío para automático).'
  }
  if (!Number.isFinite(v.pisoCorreosDia) || v.pisoCorreosDia < 0 || v.pisoCorreosDia > 500) {
    return 'El piso mínimo de correos debe estar entre 0 y 500.'
  }
  return null
}
