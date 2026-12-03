/**
 * Movimiento diario del buzón institucional (asesorialaboral@).
 *
 * Carga del día = acarreo (pendiente de ayer) + nuevos.
 * Si el leftover sigue no leído en Gmail, el inbox de apertura ya lo incluye
 * (inbox 7|4|3 con acarreo 1|0|1 → nuevos 6|4|2, carga 7|4|3).
 */
export type ConteoBuzonCc = {
  total: number
  asesoria: number
  buzon: number
}

export function conteoCeroBuzon(): ConteoBuzonCc {
  return { total: 0, asesoria: 0, buzon: 0 }
}

function n(v: unknown): number {
  const x = Number(v)
  return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0
}

export function normalizarConteoBuzon(c?: Partial<ConteoBuzonCc> | null): ConteoBuzonCc {
  return {
    total: n(c?.total),
    asesoria: n(c?.asesoria),
    buzon: n(c?.buzon),
  }
}

export function sumarConteoBuzon(a: ConteoBuzonCc, b: ConteoBuzonCc): ConteoBuzonCc {
  return {
    total: a.total + b.total,
    asesoria: a.asesoria + b.asesoria,
    buzon: a.buzon + b.buzon,
  }
}

export function restarConteoBuzon(a: ConteoBuzonCc, b: ConteoBuzonCc): ConteoBuzonCc {
  return {
    total: Math.max(0, a.total - b.total),
    asesoria: Math.max(0, a.asesoria - b.asesoria),
    buzon: Math.max(0, a.buzon - b.buzon),
  }
}

export function pendientesBuzonDia(carga: ConteoBuzonCc, gestionados: ConteoBuzonCc): ConteoBuzonCc {
  return restarConteoBuzon(carga, gestionados)
}

/**
 * Heurística de apertura (una vez por fecha SV).
 * inbox >= acarreo → leftover sigue en Gmail; carga = inbox.
 * inbox < acarreo → leftover ya no está en inbox; carga = acarreo + inbox.
 */
export function calcularAperturaBuzonDia(
  inbox: ConteoBuzonCc,
  acarreo: ConteoBuzonCc
): { nuevos: ConteoBuzonCc; carga: ConteoBuzonCc } {
  const i = normalizarConteoBuzon(inbox)
  const a = normalizarConteoBuzon(acarreo)
  if (i.total >= a.total) {
    const nuevos = restarConteoBuzon(i, a)
    return { nuevos, carga: i }
  }
  return { nuevos: i, carga: sumarConteoBuzon(a, i) }
}

export function fechaSvAyer(hoy: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(hoy || '').trim())
  if (!m) return hoy
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  dt.setUTCDate(dt.getUTCDate() - 1)
  return dt.toISOString().slice(0, 10)
}

export function incrementoGestionBuzon(
  tipoServicio: string,
  subcanal?: string
): ConteoBuzonCc {
  const tipo = String(tipoServicio || '').toUpperCase()
  const sub = String(subcanal || '').toUpperCase()
  const asesoria = tipo.includes('ASESOR') || sub.includes('ASESORIALABORAL')
  const buzon =
    !asesoria &&
    (tipo.includes('QUEJA') || tipo.includes('BUZON') || sub.includes('SUGERENCIA'))
  return {
    total: 1,
    asesoria: asesoria ? 1 : 0,
    buzon: buzon ? 1 : 0,
  }
}

export type DiaBuzonParaKpiCc = {
  fecha: string
  acarreo?: Partial<ConteoBuzonCc> | null
  nuevos?: Partial<ConteoBuzonCc> | null
  carga?: Partial<ConteoBuzonCc> | null
}

/**
 * Correos recibidos en una ventana, sin contar dos veces el acarreo:
 * carga del primer día (acarreo inicial + nuevos de ese día) más solo
 * los `nuevos` de los días siguientes.
 */
export function totalRecibidosBuzonVentanaCc(dias: DiaBuzonParaKpiCc[]): number {
  const sorted = dias
    .filter((d) => String(d.fecha || '').trim())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (!sorted.length) return 0
  const first = sorted[0]
  const cargaFirst = normalizarConteoBuzon(first.carga)
  const acarreoFirst = normalizarConteoBuzon(first.acarreo)
  const nuevosFirst = normalizarConteoBuzon(first.nuevos)
  let total =
    cargaFirst.total > 0 ? cargaFirst.total : acarreoFirst.total + nuevosFirst.total
  for (let i = 1; i < sorted.length; i++) {
    total += normalizarConteoBuzon(sorted[i].nuevos).total
  }
  return total
}

