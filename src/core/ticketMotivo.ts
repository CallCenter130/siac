import { siguienteTicketSiac } from './ticketSecuencia'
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
let preparando: Promise<void> | null = null
const oyentes = new Set<(ticketAsignado: string) => void>()

function avisar(): void {
  for (const fn of oyentes) fn(ticket)
}

/** La pantalla muestra el ticket que el sistema ya reservó. */
export function suscribirTicket(fn: (ticketAsignado: string) => void): () => void {
  oyentes.add(fn)
  fn(ticket)
  return () => {
    oyentes.delete(fn)
  }
}

/** Reserva SIAC-AAAA-MM-NNNN si todavía no hay uno en esta pantalla. */
export function prepararTicketSiac(): Promise<void> {
  if (ticketSiacValido(ticket)) return Promise.resolve()
  if (preparando) return preparando
  preparando = siguienteTicketSiac()
    .then((nuevo) => {
      if (!ticketSiacValido(ticket)) {
        ticket = nuevo
        avisar()
      }
    })
    .finally(() => {
      preparando = null
    })
  return preparando
}

export function fijarTicketMotivo(siguienteTicket: string, siguienteMotivo: string): void {
  motivo = siguienteMotivo
  const t = siguienteTicket.trim()
  if (ticketSiacValido(t)) ticket = t
}

export function leerTicketMotivo(): { ticket: string; motivo: string } {
  return { ticket, motivo }
}

/** Ticket ya asignado y motivo elegido en la lista. */
export function exigirTicketMotivo(
  motivos: readonly string[] = MOTIVOS_ACCESO,
): { ticket: string; motivo: string } {
  const t = ticket.trim()
  const m = motivo.trim()
  if (!ticketSiacValido(t)) {
    void prepararTicketSiac()
    throw new Error('El ticket se está asignando. Espere un momento y vuelva a guardar.')
  }
  if (!motivos.includes(m)) {
    throw new Error('Elija el motivo de la lista. El ticket ya quedó asignado.')
  }
  return { ticket: t, motivo: m }
}
