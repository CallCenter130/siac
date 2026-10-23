import { useState } from 'react'
import { fijarTicketMotivo } from '@/core/ticketMotivo'

/** Ticket y motivo de la escritura auditada. Lo comparten mantenimiento y la ficha. */
export function TicketMotivoCampos() {
  const [ticket, setTicket] = useState('')
  const [motivo, setMotivo] = useState('')

  function publicar(siguienteTicket: string, siguienteMotivo: string) {
    setTicket(siguienteTicket)
    setMotivo(siguienteMotivo)
    fijarTicketMotivo(siguienteTicket, siguienteMotivo)
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs text-slate-600">
        Ticket
        <input
          className="mt-1 w-full rounded border px-2 py-1"
          value={ticket}
          placeholder="SIAC-AAAA-MM-NNNN"
          onChange={(e) => publicar(e.target.value, motivo)}
        />
      </label>
      <label className="text-xs text-slate-600">
        Motivo
        <input
          className="mt-1 w-full rounded border px-2 py-1"
          value={motivo}
          onChange={(e) => publicar(ticket, e.target.value)}
        />
      </label>
    </div>
  )
}
