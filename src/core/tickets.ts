/** Tickets de cambio. Una sola definición; la paridad vive en gas/siac/Tickets.js. */

export const TICKET_SIAC_REGEX = /^SIAC-\d{4}-\d{2}-\d{4}$/

/** Solo referencias cruzadas, por ejemplo ticketRelacionado. */
export const TICKET_REF_REGEX = /^(SIAC|SICAP)-\d{4}-\d{2}-\d{4}$/

function mesEnRango(ticket: string): boolean {
  const m = /^[A-Z]+-(\d{4})-(\d{2})-(\d{4})$/.exec(ticket)
  if (!m) return false
  const mes = Number(m[2])
  return mes >= 1 && mes <= 12
}

/** Cambio nacido en SIAC. El mes MM tiene que estar entre 01 y 12. */
export function ticketSiacValido(ticket: string): boolean {
  return TICKET_SIAC_REGEX.test(ticket) && mesEnRango(ticket)
}

/** Referencia SIAC o SICAP. El mes MM tiene que estar entre 01 y 12. */
export function ticketRefValido(ticket: string): boolean {
  return TICKET_REF_REGEX.test(ticket) && mesEnRango(ticket)
}

/** Año y mes civiles en El Salvador, que son los que van en el ticket. */
export function periodoTicketSiac(fecha = new Date()): { anio: string; mes: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(fecha)
  const anio = parts.find((p) => p.type === 'year')?.value ?? ''
  const mes = parts.find((p) => p.type === 'month')?.value ?? ''
  return { anio, mes }
}

/** SIAC-AAAA-MM-NNNN. La secuencia es 1…9999 dentro del mes. */
export function armarTicketSiac(anio: string, mes: string, secuencia: number): string {
  const n = Math.trunc(secuencia)
  if (!/^\d{4}$/.test(anio) || !/^(0[1-9]|1[0-2])$/.test(mes) || n < 1 || n > 9999) {
    throw new Error('No se pudo armar el ticket SIAC.')
  }
  return `SIAC-${anio}-${mes}-${String(n).padStart(4, '0')}`
}
