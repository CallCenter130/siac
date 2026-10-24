import { ticketSiacValido } from './tickets'

/** Mismos valores que `SIAC_MOTIVOS_ACCESO_` en `gas/siac/UsuariosRolesSiac.js`. El texto libre responde DATOS. */
export const MOTIVOS_ACCESO = [
  'alta',
  'cambio de rol',
  'cambio de sede',
  'activacion',
  'desactivacion',
  'baja',
  'completar ficha',
] as const

export function motivoAccesoValido(motivo: string): boolean {
  return (MOTIVOS_ACCESO as readonly string[]).includes(motivo.trim())
}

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
  if (!ticketSiacValido(t) || !motivoAccesoValido(m)) {
    throw new Error('Ticket y motivo son obligatorios. El ticket es SIAC-AAAA-MM-NNNN y el motivo sale de la lista.')
  }
  return { ticket: t, motivo: m }
}
