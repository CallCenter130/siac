import { ticketSiacValido } from './tickets'

let ticket = ''
let motivo = ''

export function fijarTicketMotivo(siguienteTicket: string, siguienteMotivo: string): void {
  ticket = siguienteTicket
  motivo = siguienteMotivo
}

export function leerTicketMotivo(): { ticket: string; motivo: string } {
  return { ticket, motivo }
}

/** Ticket SIAC-AAAA-MM-NNNN y motivo, ambos obligatorios, tomados de la pantalla. */
export function exigirTicketMotivo(): { ticket: string; motivo: string } {
  const t = ticket.trim()
  const m = motivo.trim()
  if (!ticketSiacValido(t) || !m) {
    throw new Error('Ticket y motivo son obligatorios. El ticket es SIAC-AAAA-MM-NNNN.')
  }
  return { ticket: t, motivo: m }
}
