/**
 * Supervisión CC — Llamadas sin formulario (SOLO LECTURA).
 *
 * Lógica pura (sin Firestore ni React). Reutiliza el mismo emparejamiento llamada–formulario
 * que usa el colaborador en su panel «Hoy» (`emparejarLlamadasConGestionesCc`), aplicado por
 * colaborador y por día, para que el total que ve el supervisor coincida con el aviso del
 * colaborador.
 *
 * Los períodos semanales siguen el ciclo institucional jueves a miércoles (America/El_Salvador).
 */
import { canAccessTableroCc } from '../../../core/auth/roles'
import {
  emparejarLlamadasConGestionesCc,
  esLlamadaContestadaCerradaCc,
  type GestionEmparejableCc,
  type LlamadaEmparejableCc,
} from '../../callcenter/lib/llamadasSinFormularioCc'
import {
  rangoSemanaJueMieActual,
  rangoSemanaJueMieOffset,
} from '../../callcenter/lib/informeSemanalCc'

/**
 * Supervisores CC y jefatura: la misma puerta que el resto del tablero de Supervisión CC
 * (ROOT, ADMIN, JEFE_CC, SUPERVISOR_CC). El colaborador (AGENTE_CC) no entra.
 */
export function puedeVerLlamadasSinFormularioSupCc(roles: string[] | undefined): boolean {
  return canAccessTableroCc(roles)
}

/** Tope de días por consulta (protege la cuota de lectura). */
export const MAX_DIAS_CONSULTA_LLAMADAS_SIN_FORM_SUP = 31

export type PeriodoLlamadasSinFormSup = 'hoy' | 'ciclo-actual' | 'ciclo-anterior' | 'rango'

export const ETIQUETA_PERIODO_LLAMADAS_SIN_FORM_SUP: Record<PeriodoLlamadasSinFormSup, string> = {
  hoy: 'Hoy',
  'ciclo-actual': 'Ciclo Jue–Mié en curso',
  'ciclo-anterior': 'Ciclo Jue–Mié anterior',
  rango: 'Rango de fechas',
}

const RE_YMD = /^\d{4}-\d{2}-\d{2}$/

export function esFechaYmdSup(v: string | undefined): boolean {
  if (!v || !RE_YMD.test(v)) return false
  const t = Date.parse(`${v}T12:00:00Z`)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v
}

function sumarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export type RangoConsultaSup =
  | { ok: true; desde: string; hasta: string; fechas: string[] }
  | { ok: false; error: string }

/**
 * Rango a consultar según el período elegido. «hasta» nunca pasa de hoy.
 * El ciclo en curso va del jueves de esta semana a hoy; el anterior es el último Jue–Mié cerrado.
 */
export function rangoConsultaLlamadasSinFormSup(
  periodo: PeriodoLlamadasSinFormSup,
  hoy: string,
  desdeLibre = '',
  hastaLibre = ''
): RangoConsultaSup {
  if (!esFechaYmdSup(hoy)) return { ok: false, error: 'Fecha de hoy inválida.' }
  let desde: string
  let hasta: string
  if (periodo === 'hoy') {
    desde = hoy
    hasta = hoy
  } else if (periodo === 'ciclo-actual') {
    ;({ desde, hasta } = rangoSemanaJueMieActual(hoy))
  } else if (periodo === 'ciclo-anterior') {
    ;({ desde, hasta } = rangoSemanaJueMieOffset(hoy, 0))
  } else {
    if (!esFechaYmdSup(desdeLibre) || !esFechaYmdSup(hastaLibre)) {
      return { ok: false, error: 'Indique las fechas «desde» y «hasta».' }
    }
    if (desdeLibre > hastaLibre) {
      return { ok: false, error: 'La fecha «desde» no puede ser posterior a «hasta».' }
    }
    if (desdeLibre > hoy) return { ok: false, error: 'La fecha «desde» no puede ser futura.' }
    desde = desdeLibre
    hasta = hastaLibre > hoy ? hoy : hastaLibre
  }
  const fechas: string[] = []
  for (let cur = desde; cur <= hasta; cur = sumarDias(cur, 1)) {
    fechas.push(cur)
    if (fechas.length > MAX_DIAS_CONSULTA_LLAMADAS_SIN_FORM_SUP) {
      return {
        ok: false,
        error: `El rango máximo es de ${MAX_DIAS_CONSULTA_LLAMADAS_SIN_FORM_SUP} días. Reduzca el período.`,
      }
    }
  }
  return { ok: true, desde, hasta, fechas }
}

/** Llamada del diario `ccLlamadasDia` con su día y colaborador. */
export type LlamadaDiaColaboradorSup = LlamadaEmparejableCc & {
  fecha: string
  agenteEmail: string
}

/** Gestión (formulario) con su día y colaborador. */
export type GestionDiaColaboradorSup = GestionEmparejableCc & {
  fechaSv: string
  agenteEmail: string
}

export type FilaLlamadaSinFormSup = LlamadaDiaColaboradorSup & {
  /** true si la llamada terminó hace menos de 7 minutos: el colaborador aún puede estar capturando. */
  enCaptura: boolean
}

export type ResumenColaboradorSinFormSup = {
  agenteEmail: string
  contestadas: number
  conFormulario: number
  sinFormulario: number
  /** De las sin formulario, las que siguen dentro de los 7 minutos de captura. */
  enCaptura: number
}

export type ResultadoLlamadasSinFormSup = {
  filas: FilaLlamadaSinFormSup[]
  porColaborador: ResumenColaboradorSinFormSup[]
  totalContestadas: number
  totalSinFormulario: number
}

/** Ventana del reloj de captura del formulario (7 minutos). */
export const VENTANA_CAPTURA_MS_SUP = 7 * 60 * 1000

function normEmail(e: string | undefined): string {
  return String(e || '').trim().toLowerCase()
}

function ms(iso: string | undefined): number {
  const t = Date.parse(String(iso || ''))
  return Number.isFinite(t) ? t : 0
}

/**
 * Empareja por colaborador y día, y devuelve las llamadas contestadas sin formulario y el
 * conteo por colaborador (incluye a quienes tuvieron contestadas pero ninguna pendiente, con 0).
 */
export function calcularLlamadasSinFormularioSupCc(
  llamadas: LlamadaDiaColaboradorSup[],
  gestiones: GestionDiaColaboradorSup[],
  opts?: { ahoraMs?: number; fechas?: string[] }
): ResultadoLlamadasSinFormSup {
  const ahora = opts?.ahoraMs ?? Date.now()
  const dias = opts?.fechas ? new Set(opts.fechas) : null
  const gruposLlamadas = new Map<string, LlamadaDiaColaboradorSup[]>()
  for (const l of llamadas) {
    const email = normEmail(l.agenteEmail)
    if (!email || !l.fecha || (dias && !dias.has(l.fecha))) continue
    const k = `${l.fecha}|${email}`
    const arr = gruposLlamadas.get(k) || []
    arr.push({ ...l, agenteEmail: email })
    gruposLlamadas.set(k, arr)
  }
  const gruposGestiones = new Map<string, GestionDiaColaboradorSup[]>()
  for (const g of gestiones) {
    const email = normEmail(g.agenteEmail)
    if (!email || !g.fechaSv) continue
    const k = `${g.fechaSv}|${email}`
    const arr = gruposGestiones.get(k) || []
    arr.push(g)
    gruposGestiones.set(k, arr)
  }

  const filas: FilaLlamadaSinFormSup[] = []
  const resumen = new Map<string, ResumenColaboradorSinFormSup>()
  const fila = (email: string) => {
    let r = resumen.get(email)
    if (!r) {
      r = { agenteEmail: email, contestadas: 0, conFormulario: 0, sinFormulario: 0, enCaptura: 0 }
      resumen.set(email, r)
    }
    return r
  }

  for (const [k, ls] of gruposLlamadas) {
    const email = k.split('|')[1]
    const r = emparejarLlamadasConGestionesCc(ls, gruposGestiones.get(k) || [])
    const contestadas = ls.filter(esLlamadaContestadaCerradaCc).length
    if (contestadas === 0) continue
    const f = fila(email)
    f.contestadas += contestadas
    f.conFormulario += r.conFormulario.length
    f.sinFormulario += r.sinFormulario.length
    for (const l of r.sinFormulario) {
      const fin = ms(l.endedAt)
      const enCaptura = fin > 0 && ahora - fin >= 0 && ahora - fin < VENTANA_CAPTURA_MS_SUP
      if (enCaptura) f.enCaptura += 1
      filas.push({ ...l, enCaptura })
    }
  }

  filas.sort(
    (a, b) => ms(b.startedAt) - ms(a.startedAt) || a.agenteEmail.localeCompare(b.agenteEmail) || a.id.localeCompare(b.id)
  )
  const porColaborador = [...resumen.values()].sort(
    (a, b) => b.sinFormulario - a.sinFormulario || a.agenteEmail.localeCompare(b.agenteEmail)
  )
  return {
    filas,
    porColaborador,
    totalContestadas: porColaborador.reduce((s, x) => s + x.contestadas, 0),
    totalSinFormulario: filas.length,
  }
}

/** Filtra filas y resumen por colaborador ('' = todos). */
export function filtrarPorColaboradorSupCc(
  res: ResultadoLlamadasSinFormSup,
  agenteEmail: string
): ResultadoLlamadasSinFormSup {
  const e = normEmail(agenteEmail)
  if (!e) return res
  const filas = res.filas.filter((f) => f.agenteEmail === e)
  const porColaborador = res.porColaborador.filter((c) => c.agenteEmail === e)
  return {
    filas,
    porColaborador,
    totalContestadas: porColaborador.reduce((s, x) => s + x.contestadas, 0),
    totalSinFormulario: filas.length,
  }
}

/** «2026-12-10» → «10/12/2026». */
export function fmtFechaYmdSup(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ymd
}
