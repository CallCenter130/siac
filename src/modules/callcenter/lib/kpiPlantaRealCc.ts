/**
 * KPI con datos reales de la planta telefónica (cmstat) + registro de pausas SIAC.
 *
 * - Capturas cada 15 min (además de los 5 cortes fijos) del tablero acumulado desde 00:00.
 * - Demanda diaria mixta: total entrantes de planta (último corte del día) o, si ese día
 *   no hay planta, llamadas registradas en SIAC.
 * - Llamadas faltantes: contestadas en planta − gestiones de llamada registradas en SIAC.
 * - Demanda perdida por franja (delta entre capturas consecutivas) y cruce con agentes
 *   conectados (planta) y agentes en pausa (SIAC).
 * - Meta ajustada por pausas: solo actividades autorizadas fuera de línea reducen la meta.
 *
 * Lógica pura (sin Firebase) para pruebas unitarias.
 */
import type { MetricasDesempenoCc } from './desempenoPlantaCc'

/** Debajo de este total de llamadas acumuladas no se evalúan alertas de planta. */
export const MUESTRA_MINIMA_PLANTA_CC = 20
/** Minutos de jornada en línea por día (8 h) para prorratear la meta. */
export const JORNADA_MIN_DIA_CC = 480
export const INTERVALO_CAPTURA_PLANTA_MIN = 15
/** Primer bucket de captura (06:00) y último (19:00), hora El Salvador. */
export const HORA_INICIO_CAPTURA_PLANTA = 6
export const HORA_FIN_CAPTURA_PLANTA = 19
/** Roles que pueden disparar la captura de planta (jefe hacia arriba). Nunca colaboradores. */
export const ROLES_CAPTURA_PLANTA_CC = ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'] as const

/**
 * Pausas que SÍ reducen la meta: actividades autorizadas fuera de la línea telefónica.
 * Descanso (bolsa 30 min), Alimentación y Baño son parte de la jornada estándar y NO reducen.
 * Calificación de correo / buzón de voz tampoco: generan gestiones que ya cuentan en el KPI.
 */
export const TIPOS_PAUSA_NO_LINEA_CC = ['CAPACITACION', 'MISION_OFICIAL', 'CLINICA'] as const

/** El Salvador no tiene horario de verano: UTC-6 fijo. */
const OFFSET_SV = '-06:00'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function n0(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export type BucketCapturaPlantaCc = { id: string; label: string; hour: number; minute: number }

/**
 * Bucket de 15 min (piso) para una hora SV, o null fuera de la ventana 06:00–19:00.
 * Ej.: 07:52 → { id: '0745', label: '07:45' }.
 */
export function bucketCapturaPlantaCc(hora: number, minuto: number): BucketCapturaPlantaCc | null {
  const h = Math.floor(n0(hora))
  const m = Math.floor(n0(minuto))
  if (h < HORA_INICIO_CAPTURA_PLANTA || h > HORA_FIN_CAPTURA_PLANTA) return null
  const mb = Math.floor(m / INTERVALO_CAPTURA_PLANTA_MIN) * INTERVALO_CAPTURA_PLANTA_MIN
  if (h === HORA_FIN_CAPTURA_PLANTA && mb > 0) return null
  return { id: `${pad2(h)}${pad2(mb)}`, label: `${pad2(h)}:${pad2(mb)}`, hour: h, minute: mb }
}

/** Corte fijo (06/09/13/15/18) que coincide con un bucket en punto, o null. */
export function slotFijoDeBucketCc(bucketId: string): '06' | '09' | '13' | '15' | '18' | null {
  const m = /^(\d{2})00$/.exec(String(bucketId || ''))
  if (!m) return null
  const s = m[1]
  return s === '06' || s === '09' || s === '13' || s === '15' || s === '18' ? s : null
}

/** Epoch ms del instante de un bucket (fecha YYYY-MM-DD + HHMM, hora SV). */
export function instanteBucketSvMs(fecha: string, bucketId: string): number {
  const b = String(bucketId || '').replace(':', '')
  const hh = b.slice(0, 2)
  const mm = b.slice(2, 4) || '00'
  return Date.parse(`${fecha}T${hh}:${mm}:00${OFFSET_SV}`)
}

/** true si el acumulado tiene muy pocas llamadas para evaluar alertas (TMO, NS, Acc…). */
export function esMuestraBajaPlantaCc(
  m: Pick<MetricasDesempenoCc, 'totalLlamadas'> | null | undefined,
  minimo = MUESTRA_MINIMA_PLANTA_CC
): boolean {
  return n0(m?.totalLlamadas) < minimo
}

export type PlantaDiaCc = {
  fecha: string
  /** Hora del corte (HH:MM). */
  hora: string
  metricas: MetricasDesempenoCc
}

/**
 * Último corte del día entre varias fuentes (resumen diario, cortes fijos, capturas 15 min).
 * Como el tablero es acumulado, gana el mayor total de llamadas; empate → hora más tardía.
 */
export function ultimaPlantaDelDiaCc(
  fecha: string,
  entradas: ReadonlyArray<{ hora: string; metricas: MetricasDesempenoCc } | null | undefined>
): PlantaDiaCc | null {
  let best: PlantaDiaCc | null = null
  for (const e of entradas) {
    if (!e || !e.metricas) continue
    const tot = n0(e.metricas.totalLlamadas)
    if (!best) {
      best = { fecha, hora: e.hora, metricas: e.metricas }
      continue
    }
    const bt = n0(best.metricas.totalLlamadas)
    if (tot > bt || (tot === bt && String(e.hora) > String(best.hora))) {
      best = { fecha, hora: e.hora, metricas: e.metricas }
    }
  }
  return best
}

export type FuenteDemandaDiaCc = 'Planta' | 'SIAC' | 'Sin datos'

export type FilaDemandaDiaCc = {
  fecha: string
  fuente: FuenteDemandaDiaCc
  /** Demanda usada en el KPI ese día. */
  demanda: number
  plantaEntrantes: number | null
  plantaContestadas: number | null
  plantaNoContestadas: number | null
  horaCorte: string | null
  llamadasSiac: number
  gestionesLlamada: number
  /** max(0, contestadas planta − gestiones de llamada SIAC). null sin planta. */
  faltantes: number | null
  /** contestadas planta − gestiones de llamada (puede ser negativo). null sin planta. */
  diferencia: number | null
}

export type DemandaMixtaCc = {
  filas: FilaDemandaDiaCc[]
  total: number
  diasPlanta: number
  diasSiac: number
  totalFaltantes: number
  totalContestadasPlanta: number
  totalNoContestadasPlanta: number
  totalGestionesLlamadaConPlanta: number
  /** Etiqueta de fuente para la meta. null si no hay demanda de llamadas. */
  fuente: 'Planta Telefónica' | 'Llamadas SIAC' | 'Planta + SIAC' | null
}

/**
 * Demanda de llamadas por día: planta si ese día hay corte con entrantes > 0;
 * si no, llamadas registradas en SIAC. Suma en el rango.
 */
export function demandaMixtaPorDiaCc(
  fechas: readonly string[],
  plantaPorDia: Readonly<Record<string, PlantaDiaCc | null | undefined>>,
  llamadasSiacPorDia: Readonly<Record<string, number>>,
  gestionesLlamadaPorDia: Readonly<Record<string, number>> = {}
): DemandaMixtaCc {
  const filas: FilaDemandaDiaCc[] = []
  let total = 0
  let diasPlanta = 0
  let diasSiac = 0
  let totalFaltantes = 0
  let totalContestadasPlanta = 0
  let totalNoContestadasPlanta = 0
  let totalGestionesLlamadaConPlanta = 0
  for (const fecha of fechas) {
    const p = plantaPorDia[fecha] || null
    const siac = Math.max(0, n0(llamadasSiacPorDia[fecha]))
    const gestLl = Math.max(0, n0(gestionesLlamadaPorDia[fecha]))
    const ent = p ? Math.max(0, n0(p.metricas.totalLlamadas)) : 0
    if (p && ent > 0) {
      const cont = Math.max(0, n0(p.metricas.contestadas))
      const noCont = Math.max(0, n0(p.metricas.noContestadas))
      const diferencia = cont - gestLl
      const faltantes = Math.max(0, diferencia)
      total += ent
      diasPlanta += 1
      totalFaltantes += faltantes
      totalContestadasPlanta += cont
      totalNoContestadasPlanta += noCont
      totalGestionesLlamadaConPlanta += gestLl
      filas.push({
        fecha,
        fuente: 'Planta',
        demanda: ent,
        plantaEntrantes: ent,
        plantaContestadas: cont,
        plantaNoContestadas: noCont,
        horaCorte: p.hora || null,
        llamadasSiac: siac,
        gestionesLlamada: gestLl,
        faltantes,
        diferencia,
      })
    } else if (siac > 0) {
      total += siac
      diasSiac += 1
      filas.push({
        fecha,
        fuente: 'SIAC',
        demanda: siac,
        plantaEntrantes: null,
        plantaContestadas: null,
        plantaNoContestadas: null,
        horaCorte: null,
        llamadasSiac: siac,
        gestionesLlamada: gestLl,
        faltantes: null,
        diferencia: null,
      })
    } else {
      filas.push({
        fecha,
        fuente: 'Sin datos',
        demanda: 0,
        plantaEntrantes: null,
        plantaContestadas: null,
        plantaNoContestadas: null,
        horaCorte: null,
        llamadasSiac: 0,
        gestionesLlamada: gestLl,
        faltantes: null,
        diferencia: null,
      })
    }
  }
  const fuente =
    diasPlanta > 0 && diasSiac > 0
      ? 'Planta + SIAC'
      : diasPlanta > 0
        ? 'Planta Telefónica'
        : diasSiac > 0
          ? 'Llamadas SIAC'
          : null
  return {
    filas,
    total,
    diasPlanta,
    diasSiac,
    totalFaltantes,
    totalContestadasPlanta,
    totalNoContestadasPlanta,
    totalGestionesLlamadaConPlanta,
    fuente,
  }
}

export type CapturaPlantaCc = {
  fecha: string
  /** HHMM */
  bucket: string
  metricas: MetricasDesempenoCc
}

export type PausaParaCruceCc = {
  agenteEmail: string
  tipo?: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  authEstado?: string
}

function pausaEfectiva(p: Pick<PausaParaCruceCc, 'authEstado'>): boolean {
  return p.authEstado !== 'PENDIENTE' && p.authEstado !== 'RECHAZADA' && p.authEstado !== 'CANCELADA'
}

function finPausaMs(p: PausaParaCruceCc, nowMs: number): number {
  const ini = Date.parse(p.startedAt)
  if (p.endedAt) {
    const fin = Date.parse(p.endedAt)
    if (Number.isFinite(fin)) return fin
  }
  if (p.endedAt == null && Number.isFinite(ini) && p.duracionSeg && p.duracionSeg > 0) {
    // registro cerrado sin endedAt legible: usar duración
    return ini + p.duracionSeg * 1000
  }
  return nowMs
}

/** Colaboradores distintos con una pausa efectiva (autorizada o sin autorización requerida) en el instante. */
export function agentesEnPausaEnInstanteCc(
  pausas: readonly PausaParaCruceCc[],
  instanteMs: number,
  nowMs = Date.now()
): number {
  const set = new Set<string>()
  for (const p of pausas) {
    if (!pausaEfectiva(p)) continue
    const ini = Date.parse(p.startedAt)
    if (!Number.isFinite(ini) || ini > instanteMs) continue
    const fin = finPausaMs(p, nowMs)
    if (instanteMs >= fin) continue
    const em = String(p.agenteEmail || '').trim().toLowerCase()
    if (em) set.add(em)
  }
  return set.size
}

export type FranjaPlantaCc = {
  /** 'HH' (hora de inicio de la franja) o '<06' para lo acumulado antes del primer corte. */
  franja: string
  label: string
  entrantes: number
  contestadas: number
  noContestadas: number
  pctPerdida: number
  /** Cantidad de capturas que cerraron en esta franja (todas las fechas). */
  capturas: number
  promAgentesConectados: number
  promAgentesEnPausa: number
  /** max(0, conectados − en pausa), promedio. */
  promDisponibles: number
  /** Hubo llamadas perdidas y casi nadie disponible (≤ 1). */
  brechaDisponibilidad: boolean
}

function redondear1(n: number): number {
  return Math.round(n * 10) / 10
}

/**
 * Demanda perdida por franja horaria: delta de entrantes / contestadas / no contestadas entre
 * capturas consecutivas del mismo día (el tablero es acumulado desde 00:00). La primera captura
 * del día cuenta desde 00:00. Cada delta se asigna a la hora en que terminó el intervalo
 * (captura 07:00 → franja 06:00–07:00). Deltas negativos (reinicio del contador) cuentan 0.
 */
export function franjasPlantaCc(
  capturas: readonly CapturaPlantaCc[],
  opts?: {
    agentesEnPausaEn?: (fecha: string, bucket: string) => number
  }
): { franjas: FranjaPlantaCc[]; picos: FranjaPlantaCc[]; noContestadasPorDia: Record<string, number> } {
  const porFecha = new Map<string, CapturaPlantaCc[]>()
  for (const c of capturas) {
    if (!c || !c.metricas || !/^\d{4}$/.test(String(c.bucket))) continue
    if (!porFecha.has(c.fecha)) porFecha.set(c.fecha, [])
    porFecha.get(c.fecha)!.push(c)
  }
  type Acc = {
    entrantes: number
    contestadas: number
    noContestadas: number
    capturas: number
    sumCon: number
    sumPausa: number
    sumDisp: number
  }
  const acc = new Map<string, Acc>()
  const noContestadasPorDia: Record<string, number> = {}
  for (const [fecha, lista] of porFecha) {
    lista.sort((a, b) => a.bucket.localeCompare(b.bucket))
    let prevTot = 0
    let prevCont = 0
    let prevNo = 0
    for (const c of lista) {
      const tot = n0(c.metricas.totalLlamadas)
      const cont = n0(c.metricas.contestadas)
      const no = n0(c.metricas.noContestadas)
      const dTot = Math.max(0, tot - prevTot)
      const dCont = Math.max(0, cont - prevCont)
      const dNo = Math.max(0, no - prevNo)
      prevTot = Math.max(prevTot, tot)
      prevCont = Math.max(prevCont, cont)
      prevNo = Math.max(prevNo, no)
      const h = Number(c.bucket.slice(0, 2))
      const mi = Number(c.bucket.slice(2, 4))
      const finMin = h * 60 + mi - 1
      const hIni = Math.floor(finMin / 60)
      const key = hIni < HORA_INICIO_CAPTURA_PLANTA ? '<06' : pad2(hIni)
      const a = acc.get(key) || {
        entrantes: 0,
        contestadas: 0,
        noContestadas: 0,
        capturas: 0,
        sumCon: 0,
        sumPausa: 0,
        sumDisp: 0,
      }
      a.entrantes += dTot
      a.contestadas += dCont
      a.noContestadas += dNo
      a.capturas += 1
      const con = n0(c.metricas.agentesConectados)
      const pausa = opts?.agentesEnPausaEn ? n0(opts.agentesEnPausaEn(fecha, c.bucket)) : 0
      a.sumCon += con
      a.sumPausa += pausa
      a.sumDisp += Math.max(0, con - pausa)
      acc.set(key, a)
      noContestadasPorDia[fecha] = Math.max(noContestadasPorDia[fecha] || 0, no)
    }
  }
  const franjas: FranjaPlantaCc[] = [...acc.entries()]
    .sort((a, b) => (a[0] === '<06' ? -1 : b[0] === '<06' ? 1 : a[0].localeCompare(b[0])))
    .map(([key, a]) => {
      const promCon = a.capturas ? a.sumCon / a.capturas : 0
      const promPausa = a.capturas ? a.sumPausa / a.capturas : 0
      const promDisp = a.capturas ? a.sumDisp / a.capturas : 0
      const label =
        key === '<06'
          ? `Antes de ${pad2(HORA_INICIO_CAPTURA_PLANTA)}:00`
          : `${key}:00–${pad2(Number(key) + 1)}:00`
      return {
        franja: key,
        label,
        entrantes: a.entrantes,
        contestadas: a.contestadas,
        noContestadas: a.noContestadas,
        pctPerdida: a.entrantes > 0 ? redondear1((a.noContestadas / a.entrantes) * 100) : 0,
        capturas: a.capturas,
        promAgentesConectados: redondear1(promCon),
        promAgentesEnPausa: redondear1(promPausa),
        promDisponibles: redondear1(promDisp),
        brechaDisponibilidad: a.noContestadas > 0 && promDisp <= 1,
      }
    })
  const picos = franjas
    .filter((f) => f.noContestadas > 0 && f.franja !== '<06')
    .sort((a, b) => b.noContestadas - a.noContestadas || b.pctPerdida - a.pctPerdida)
    .slice(0, 3)
  return { franjas, picos, noContestadasPorDia }
}

export function esPausaNoLineaCc(tipo: string | null | undefined): boolean {
  const t = String(tipo || '').trim().toUpperCase()
  return (TIPOS_PAUSA_NO_LINEA_CC as readonly string[]).includes(t)
}

/**
 * Minutos de pausas autorizadas fuera de línea (capacitación, misión oficial, clínica)
 * por colaborador. Solo fechas incluidas en `fechasValidas` (si se indica).
 */
export function minutosNoLineaPorAgenteCc(
  pausas: ReadonlyArray<PausaParaCruceCc & { fecha?: string }>,
  opts?: { fechasValidas?: ReadonlySet<string>; nowMs?: number }
): Record<string, number> {
  const nowMs = opts?.nowMs ?? Date.now()
  const out: Record<string, number> = {}
  for (const p of pausas) {
    if (!esPausaNoLineaCc(p.tipo)) continue
    if (!pausaEfectiva(p)) continue
    if (opts?.fechasValidas && p.fecha && !opts.fechasValidas.has(p.fecha)) continue
    const ini = Date.parse(p.startedAt)
    if (!Number.isFinite(ini)) continue
    let seg = 0
    if (p.endedAt && Number.isFinite(Date.parse(p.endedAt))) {
      seg = n0(p.duracionSeg) > 0 ? n0(p.duracionSeg) : (Date.parse(p.endedAt) - ini) / 1000
    } else if (!p.endedAt) {
      seg = (nowMs - ini) / 1000
    }
    if (seg <= 0) continue
    const em = String(p.agenteEmail || '').trim().toLowerCase()
    if (!em) continue
    out[em] = (out[em] || 0) + seg / 60
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 10) / 10
  return out
}

export type MetaAjustadaCc = {
  metaBasePeriodo: number
  minutosNoLinea: number
  /** Días de jornada descontados (minutos ÷ jornada), tope = días del período. */
  diasDescontados: number
  metaAjustadaPeriodo: number
  /** Meta ajustada expresada por día del período. */
  metaAjustadaDia: number
  ajustada: boolean
}

/**
 * Meta proporcional al tiempo realmente disponible en línea:
 * metaAjustada = metaDiaria × (días − minutosNoLínea ÷ jornada).
 */
export function metaAjustadaPorPausasCc(opts: {
  metaDiaria: number
  dias: number
  minutosNoLinea: number
  jornadaMin?: number
}): MetaAjustadaCc {
  const meta = Math.max(0, n0(opts.metaDiaria))
  const dias = Math.max(0, n0(opts.dias))
  const jornada = Math.max(1, n0(opts.jornadaMin) || JORNADA_MIN_DIA_CC)
  const min = Math.max(0, n0(opts.minutosNoLinea))
  const diasDescontados = Math.min(dias, min / jornada)
  const metaBasePeriodo = Math.round(meta * dias * 100) / 100
  const metaAjustadaPeriodo = Math.round(meta * (dias - diasDescontados) * 100) / 100
  return {
    metaBasePeriodo,
    minutosNoLinea: Math.round(min * 10) / 10,
    diasDescontados: Math.round(diasDescontados * 100) / 100,
    metaAjustadaPeriodo,
    metaAjustadaDia: dias > 0 ? Math.round((metaAjustadaPeriodo / dias) * 100) / 100 : 0,
    ajustada: diasDescontados > 0,
  }
}

/** Día que cuenta para la meta: hábil (L–V) si `soloDiasHabiles`, o cualquiera. */
export function esDiaHabilParaMetaCc(fecha: string, soloDiasHabiles: boolean): boolean {
  if (!soloDiasHabiles) return true
  const m = String(fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return false
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
  return d >= 1 && d <= 5
}
