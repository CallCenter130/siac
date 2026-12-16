/**
 * Meta KPI diaria por colaborador — registro histórico de cierre de día.
 *
 * Problema: la meta diaria exigida («KPI exigido») se recalcula siempre con la configuración y la
 * ventana vigentes, así que al consultar un día pasado se veía la meta de hoy, no la que regía ese día.
 *
 * Solución: al terminar cada día (después de las 23:59 America/El_Salvador) se guarda, una sola vez,
 * la meta que regía ese día con los valores de fin de día:
 *  - doc de día `ccKpiMetaDiaria/dia_{fechaSv}`: meta del equipo y todos los insumos usados;
 *  - un doc por colaborador `ccKpiMetaDiaria/{fechaSv}_{claveCorreo}`: su meta del día ajustada por
 *    pausas autorizadas fuera de línea (capacitación, misión oficial, clínica) y sus gestiones.
 * Hoy sigue en vivo durante el día. Un día cerrado es inmutable: las reglas solo permiten crear
 * (nadie puede modificar ni borrar, tampoco ROOT) y un recálculo posterior solo afecta lo vigente.
 *
 * Cierre:
 *  - disparador de Apps Script poco después de medianoche (`cerrarKpiMetaDiariaCcTrigger`, gas/siac/KpiMetaDiariaCc.js);
 *  - respaldo: al abrir KPI semanal o Informe semanal, el personal cierra los días pasados que sigan sin cerrar
 *    (origen `respaldo_acceso`, marcado como cerrado tarde).
 *
 * Este archivo es lógica pura (sin Firestore) para poder probarla.
 */
import {
  cicloVigenteRecalculoAplicadoCc,
  fechaSvDeIsoCc,
  type HistorialKpiRecalculoCc,
  type KpiRecalculoAplicadoCc,
  type HistorialKpiRecalculoCorreosCc,
  type KpiRecalculoCorreosAplicadoCc,
  type ValoresKpiRecalculoCorreosCc,
} from './kpiRecalculoAplicadoCc'

export const COL_KPI_META_DIARIA = 'ccKpiMetaDiaria'
export const VERSION_KPI_META_DIARIA = 1

export type OrigenCierreKpiMetaCc = 'trigger_gas' | 'respaldo_acceso'

export type RecalculoVigenteAlCierreCc = {
  colaboradoresEvaluados: number
  pisoGestionesDia: number
  cicloDesde: string
  cicloHasta: string
  aplicadoEn: string
} | null

export type InsumosMetaDiaCc = {
  modo: string
  etiquetaModo: string
  ventanaDesde: string
  ventanaHasta: string
  faseVentana: string
  descripcionVentana: string
  totalRecibidas: number
  fuente: string
  dias: number
  agentesActivos: number
  colaboradoresEvaluados: number | null
  pisoGestionesDia: number | null
  metaPorDemanda: number
  pisoAplicado: boolean
  manualUmbral: number
  fallbackUsado: boolean
  aplicadoRecalculo: RecalculoVigenteAlCierreCc
  correos: {
    metaPorAgenteDia: number
    fuente: string
    totalRecibidas: number
  }
  soloDiasHabiles: boolean
  jornadaMin: number
}

export type AgenteCierreDiaCc = {
  email: string
  nombre: string
  gestiones: number
  minutosNoLinea: number
  metaAjustadaDia: number
}

export type DiaMetaCerradaCc = {
  tipo: 'dia'
  version: number
  fechaSv: string
  metaDia: number
  metaCorreosDia: number
  insumos: InsumosMetaDiaCc
  agentes: AgenteCierreDiaCc[]
  origen: OrigenCierreKpiMetaCc
  /** true si se cerró después del día siguiente al día cerrado (respaldo tardío). */
  cerradoTarde: boolean
  cerradoEn: string
  cerradoPor: string
}

export type AgenteMetaCerradaCc = AgenteCierreDiaCc & {
  tipo: 'agente'
  version: number
  fechaSv: string
  metaDia: number
  origen: OrigenCierreKpiMetaCc
  cerradoTarde: boolean
  cerradoEn: string
  cerradoPor: string
}

export function idDiaMetaCc(fechaSv: string): string {
  return 'dia_' + fechaSv
}

export function claveCorreoMetaCc(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')
}

export function idAgenteMetaCc(fechaSv: string, email: string): string {
  return fechaSv + '_' + claveCorreoMetaCc(email)
}

export function sumarDiasYmdCc(ymd: string, n: number): string {
  const x = new Date(ymd + 'T12:00:00Z')
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

export function listarFechasYmdCc(desde: string, hasta: string): string[] {
  const out: string[] = []
  let f = desde
  let guard = 0
  while (f <= hasta && guard < 400) {
    out.push(f)
    f = sumarDiasYmdCc(f, 1)
    guard++
  }
  return out
}

/** Instante ISO del fin del día SV (00:00 SV del día siguiente = 06:00Z). */
export function finDiaSvIsoCc(fechaSv: string): string {
  return sumarDiasYmdCc(fechaSv, 1) + 'T06:00:00.000Z'
}

/**
 * Recálculo aplicado que estaba vigente al terminar `fechaSv` (antes de las 00:00 SV del día siguiente).
 * Usa el historial inmutable de aplicaciones. Si la primera entrada posterior trae «anterior», y no hay
 * entrada previa, se usa ese «anterior».
 */
export function recalculoVigenteAlCierreCc(
  historial: ReadonlyArray<HistorialKpiRecalculoCc>,
  actual: KpiRecalculoAplicadoCc | null,
  fechaSv: string
): RecalculoVigenteAlCierreCc {
  const fin = Date.parse(finDiaSvIsoCc(fechaSv))
  const orden = [...historial]
    .filter((h) => Number.isFinite(Date.parse(h.aplicadoEn)))
    .sort((a, b) => Date.parse(a.aplicadoEn) - Date.parse(b.aplicadoEn))
  if (!orden.length) {
    if (actual && Date.parse(actual.aplicadoEn) < fin) {
      return {
        colaboradoresEvaluados: actual.colaboradoresEvaluados,
        pisoGestionesDia: actual.pisoGestionesDia,
        cicloDesde: actual.cicloDesde,
        cicloHasta: actual.cicloHasta,
        aplicadoEn: actual.aplicadoEn,
      }
    }
    return null
  }
  let vigente: HistorialKpiRecalculoCc | null = null
  let primeraPosterior: HistorialKpiRecalculoCc | null = null
  for (const h of orden) {
    if (Date.parse(h.aplicadoEn) < fin) vigente = h
    else if (!primeraPosterior) primeraPosterior = h
  }
  if (vigente) {
    return {
      colaboradoresEvaluados: vigente.colaboradoresEvaluados,
      pisoGestionesDia: vigente.pisoGestionesDia,
      cicloDesde: vigente.cicloDesde,
      cicloHasta: vigente.cicloHasta,
      aplicadoEn: vigente.aplicadoEn,
    }
  }
  if (primeraPosterior?.anterior) {
    return { ...primeraPosterior.anterior, aplicadoEn: '' }
  }
  return null
}

/**
 * Ciclo vigente del recálculo para el día: igual que `cicloVigenteRecalculoAplicadoCc`; si el «anterior»
 * no tiene fecha de aplicación se usa su ciclo tal cual.
 */
export function cicloVigenteAlCierreCc(
  aplicado: RecalculoVigenteAlCierreCc,
  fechaSv: string
): { desde: string; hasta: string } | null {
  if (!aplicado) return null
  if (!aplicado.aplicadoEn) {
    const ok =
      /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloDesde) &&
      /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloHasta) &&
      aplicado.cicloDesde <= aplicado.cicloHasta
    return ok ? { desde: aplicado.cicloDesde, hasta: aplicado.cicloHasta } : null
  }
  const c = cicloVigenteRecalculoAplicadoCc(aplicado, fechaSv)
  return c ? { desde: c.desde, hasta: c.hasta } : null
}

/** Cerrado tarde: el cierre ocurrió después del día siguiente al día cerrado (hora SV). */
export function cerradoTardeCc(fechaSv: string, cerradoEnIso: string): boolean {
  const f = fechaSvDeIsoCc(cerradoEnIso)
  if (!f) return false
  return f > sumarDiasYmdCc(fechaSv, 1)
}

export type EstadoDiaMetaCc = 'hoy_en_vivo' | 'registrada' | 'sin_registro' | 'futuro'

export function estadoDiaMetaCc(
  fechaSv: string,
  hoy: string,
  diasCerrados: ReadonlySet<string>
): EstadoDiaMetaCc {
  if (fechaSv > hoy) return 'futuro'
  if (fechaSv === hoy) return 'hoy_en_vivo'
  return diasCerrados.has(fechaSv) ? 'registrada' : 'sin_registro'
}

export const ETIQUETA_ESTADO_DIA_META_CC: Record<EstadoDiaMetaCc, string> = {
  hoy_en_vivo: 'Hoy · en vivo (se guarda al cierre del día)',
  registrada: 'Registrada al cierre del día',
  sin_registro: 'Sin registro · calculada con valores vigentes',
  futuro: 'Futuro',
}

export function etiquetaOrigenCierreCc(origen: string, cerradoTarde: boolean): string {
  const base = origen === 'trigger_gas' ? 'Cierre automático (00:15)' : 'Cierre de respaldo al consultar'
  return cerradoTarde ? base + ' · cerrado tarde' : base
}

const red2 = (n: number) => Math.round(n * 100) / 100

export type ResumenPeriodoMetaCc = {
  /** Suma de metas diarias de los días contados (registradas, o vigentes si falta el registro). */
  metaPeriodo: number
  /** Promedio de meta diaria de los días contados. */
  metaPromedioDia: number
  diasContados: number
  diasRegistrados: number
  diasSinRegistro: number
  incluyeHoy: boolean
  /** true si todos los días pasados contados tienen registro. */
  completo: boolean
}

/**
 * Meta del período a partir de las metas diarias: días pasados con su registro de cierre; si un día
 * pasado no tiene registro se usa la meta vigente (y se cuenta como «sin registro»); hoy siempre en vivo.
 */
export function resumirPeriodoMetaCc(opts: {
  fechas: readonly string[]
  hoy: string
  diasCerrados: ReadonlyMap<string, { metaDia: number }>
  metaVigenteDia: number
  cuentaDia: (fecha: string) => boolean
}): ResumenPeriodoMetaCc {
  let suma = 0
  let dias = 0
  let reg = 0
  let sin = 0
  let hoy = false
  for (const f of opts.fechas) {
    if (f > opts.hoy || !opts.cuentaDia(f)) continue
    dias++
    if (f === opts.hoy) {
      hoy = true
      suma += opts.metaVigenteDia
      continue
    }
    const c = opts.diasCerrados.get(f)
    if (c) {
      reg++
      suma += c.metaDia
    } else {
      sin++
      suma += opts.metaVigenteDia
    }
  }
  return {
    metaPeriodo: red2(suma),
    metaPromedioDia: dias ? red2(suma / dias) : 0,
    diasContados: dias,
    diasRegistrados: reg,
    diasSinRegistro: sin,
    incluyeHoy: hoy,
    completo: sin === 0,
  }
}

export type ResumenAgentePeriodoMetaCc = {
  metaBasePeriodo: number
  metaAjustadaPeriodo: number
  minutosNoLinea: number
  diasSinRegistro: number
}

/**
 * Meta del período de un colaborador: suma por día de su meta ajustada registrada; los días sin registro
 * (y hoy) usan la meta vigente ajustada con sus minutos fuera de línea de ese día.
 */
export function resumirAgentePeriodoMetaCc(opts: {
  email: string
  fechas: readonly string[]
  hoy: string
  diasCerrados: ReadonlyMap<string, DiaMetaCerradaCc>
  agentesCerrados: ReadonlyMap<string, AgenteMetaCerradaCc>
  metaVigenteDia: number
  minutosNoLineaDia: (fecha: string, email: string) => number
  cuentaDia: (fecha: string) => boolean
  jornadaMin: number
}): ResumenAgentePeriodoMetaCc {
  const em = opts.email.trim().toLowerCase()
  let base = 0
  let aj = 0
  let min = 0
  let sin = 0
  const jornada = Math.max(1, opts.jornadaMin || 480)
  for (const f of opts.fechas) {
    if (f > opts.hoy || !opts.cuentaDia(f)) continue
    const dia = f < opts.hoy ? opts.diasCerrados.get(f) : undefined
    if (dia) {
      const ag = opts.agentesCerrados.get(idAgenteMetaCc(f, em))
      const m = ag ? ag.minutosNoLinea : 0
      base += dia.metaDia
      aj += ag ? ag.metaAjustadaDia : dia.metaDia * (1 - Math.min(1, m / jornada))
      min += m
      continue
    }
    if (f < opts.hoy) sin++
    const m = Math.max(0, opts.minutosNoLineaDia(f, em) || 0)
    base += opts.metaVigenteDia
    aj += opts.metaVigenteDia * (1 - Math.min(1, m / jornada))
    min += m
  }
  return {
    metaBasePeriodo: red2(base),
    metaAjustadaPeriodo: red2(aj),
    minutosNoLinea: Math.round(min * 10) / 10,
    diasSinRegistro: sin,
  }
}

export type RecalculoCorreosVigenteAlCierreCc = {
  colaboradoresEvaluadosCorreos: number | null
  pisoCorreosDia: number
  cicloDesde: string
  cicloHasta: string
  aplicadoEn: string
} | null

/**
 * Recálculo de la meta de correos que estaba vigente al terminar `fechaSv` (historial inmutable de
 * `ccKpiRecalculoAplicado/correos/historial`). Misma lógica que `recalculoVigenteAlCierreCc`.
 */
export function recalculoCorreosVigenteAlCierreCc(
  historial: ReadonlyArray<HistorialKpiRecalculoCorreosCc>,
  actual: KpiRecalculoCorreosAplicadoCc | null,
  fechaSv: string
): RecalculoCorreosVigenteAlCierreCc {
  const val = (v: ValoresKpiRecalculoCorreosCc, aplicadoEn: string) => ({
    colaboradoresEvaluadosCorreos:
      typeof v.colaboradoresEvaluadosCorreos === 'number' && v.colaboradoresEvaluadosCorreos >= 1
        ? v.colaboradoresEvaluadosCorreos
        : null,
    pisoCorreosDia: typeof v.pisoCorreosDia === 'number' && Number.isFinite(v.pisoCorreosDia) ? v.pisoCorreosDia : 0,
    cicloDesde: v.cicloDesde,
    cicloHasta: v.cicloHasta,
    aplicadoEn,
  })
  const fin = Date.parse(finDiaSvIsoCc(fechaSv))
  const orden = [...historial]
    .filter((h) => Number.isFinite(Date.parse(h.aplicadoEn)))
    .sort((a, b) => Date.parse(a.aplicadoEn) - Date.parse(b.aplicadoEn))
  if (!orden.length) {
    if (actual && Date.parse(actual.aplicadoEn) < fin) return val(actual, actual.aplicadoEn)
    return null
  }
  let vigente: HistorialKpiRecalculoCorreosCc | null = null
  let primeraPosterior: HistorialKpiRecalculoCorreosCc | null = null
  for (const h of orden) {
    if (Date.parse(h.aplicadoEn) < fin) vigente = h
    else if (!primeraPosterior) primeraPosterior = h
  }
  if (vigente) return val(vigente, vigente.aplicadoEn)
  if (primeraPosterior?.anterior) return val(primeraPosterior.anterior, '')
  return null
}
