/**
 * Ayudas del modal «Mis pausas» del colaborador: navegación de fechas (YYYY-MM-DD,
 * calendario de El Salvador) y presentación de cada fila.
 */
import {
  calcularExcedidoSeg,
  duracionPausaSeg,
  esPausaPendienteCc,
  etiquetaAutorizacionPausaCc,
  fmtDuracionSeg,
  fmtHoraSv,
  type PausaRegistroCc,
} from './pausasCc'

const YMD = /^\d{4}-\d{2}-\d{2}$/

export function esFechaYmd(valor: string): boolean {
  return YMD.test(valor)
}

/** Suma (o resta) días a una fecha YYYY-MM-DD sin desviarse por zona horaria. */
export function desplazarFechaYmd(fechaYmd: string, dias: number): string {
  if (!esFechaYmd(fechaYmd)) throw new Error('Fecha inválida (use YYYY-MM-DD)')
  const d = new Date(`${fechaYmd}T12:00:00.000Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function clampFechaNoFutura(fechaYmd: string, hoy: string): string {
  const f = esFechaYmd(fechaYmd) ? fechaYmd : hoy
  if (!esFechaYmd(hoy)) return f
  return f > hoy ? hoy : f
}

export function puedeAvanzarFecha(fechaYmd: string, hoy: string): boolean {
  return esFechaYmd(fechaYmd) && esFechaYmd(hoy) && fechaYmd < hoy
}

export function rangoUltimosNDias(
  hoy: string,
  n: number
): { desde: string; hasta: string } {
  const dias = Math.max(1, Math.floor(n))
  return { desde: desplazarFechaYmd(hoy, -(dias - 1)), hasta: hoy }
}

export function fechasEntreYmd(desde: string, hasta: string): string[] {
  if (!esFechaYmd(desde) || !esFechaYmd(hasta)) {
    throw new Error('Fechas inválidas (use YYYY-MM-DD)')
  }
  if (desde > hasta) throw new Error('La fecha «desde» no puede ser posterior a «hasta»')
  const out: string[] = []
  let cur = desde
  while (cur <= hasta) {
    out.push(cur)
    cur = desplazarFechaYmd(cur, 1)
    if (out.length > 366) throw new Error('El período máximo es de 366 días.')
  }
  return out
}

export function fmtFechaYmdLargaSv(ymd: string): string {
  if (!esFechaYmd(ymd)) return ymd
  const ms = Date.parse(`${ymd}T12:00:00.000Z`)
  if (!Number.isFinite(ms)) return ymd
  const texto = new Intl.DateTimeFormat('es-SV', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(ms))
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function esPausaSinTiempoCc(p: Pick<PausaRegistroCc, 'authEstado'>): boolean {
  return (
    p.authEstado === 'PENDIENTE' ||
    p.authEstado === 'CANCELADA' ||
    p.authEstado === 'RECHAZADA'
  )
}

export function textoInicioPausaFila(p: PausaRegistroCc): string {
  const iso =
    p.authEstado === 'PENDIENTE' || p.authEstado === 'CANCELADA' || p.authEstado === 'RECHAZADA'
      ? p.solicitadoEn || p.startedAt
      : p.startedAt
  return iso ? fmtHoraSv(iso) : '—'
}

export function textoFinPausaFila(p: PausaRegistroCc): string {
  if (esPausaPendienteCc(p)) return 'Pendiente'
  if (p.authEstado === 'CANCELADA') return 'Cancelada'
  if (p.authEstado === 'RECHAZADA') return p.endedAt ? fmtHoraSv(p.endedAt) : 'Rechazada'
  if (!p.endedAt) return 'En curso'
  return fmtHoraSv(p.endedAt)
}

export function duracionMostradaPausaFila(
  p: PausaRegistroCc,
  nowMs = Date.now()
): { texto: string; excedidoSeg: number; porCantidad?: boolean; cuenta: boolean } {
  if (esPausaSinTiempoCc(p)) {
    return { texto: '—', excedidoSeg: 0, cuenta: false }
  }
  const dur = duracionPausaSeg(p, nowMs)
  const excedidoSeg = calcularExcedidoSeg(dur, p.limiteMin)
  return { texto: fmtDuracionSeg(dur), excedidoSeg, porCantidad: p.excedeCantidad === true, cuenta: true }
}

export function clasesBadgeAuthPausaCc(
  p: Pick<PausaRegistroCc, 'authEstado' | 'endedAt'>
): string {
  switch (p.authEstado) {
    case 'PENDIENTE':
      return p.endedAt
        ? 'bg-slate-100 text-slate-700 border border-slate-300'
        : 'bg-amber-100 text-amber-950 border border-amber-300'
    case 'AUTORIZADA':
      return 'bg-emerald-50 text-emerald-900 border border-emerald-300'
    case 'RECHAZADA':
      return 'bg-rose-50 text-rose-900 border border-rose-300'
    case 'CANCELADA':
      return 'bg-slate-100 text-slate-700 border border-slate-300'
    default:
      return ''
  }
}

export { etiquetaAutorizacionPausaCc }
