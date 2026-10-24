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
