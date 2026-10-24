import { useEffect, useState } from 'react'
import { MOTIVOS_ACCESO, fijarTicketMotivo } from '@/core/ticketMotivo'

type TicketMotivoCamposProps = {
  /** Motivo fijo de la operación. Si no viene, el agente elige de la lista. */
  motivoFijo?: string
  /** Lista de la pantalla. Alertas trae la suya; el resto usa la de acceso. */
  motivos?: readonly string[]
}

/** Ticket y motivo de la escritura auditada. Lo comparten mantenimiento y la ficha. */
export function TicketMotivoCampos({
  motivoFijo,
  motivos = MOTIVOS_ACCESO,
}: TicketMotivoCamposProps) {
  const [ticket, setTicket] = useState('')
  const [motivo, setMotivo] = useState(motivoFijo || '')

  function publicar(siguienteTicket: string, siguienteMotivo: string) {
    setTicket(siguienteTicket)
    setMotivo(siguienteMotivo)
    fijarTicketMotivo(siguienteTicket, siguienteMotivo)
  }

  useEffect(() => {
    if (!motivoFijo) return
    fijarTicketMotivo(ticket, motivoFijo)
  }, [ticket, motivoFijo])

  useEffect(() => {
    if (motivoFijo || !motivo || motivos.includes(motivo)) return
    publicar(ticket, '')
  }, [motivos, motivo, motivoFijo, ticket])

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs text-slate-600">
        Ticket
        <input
          className="mt-1 w-full rounded border px-2 py-1"
          value={ticket}
          placeholder="SIAC-AAAA-MM-NNNN"
          onChange={(e) => publicar(e.target.value, motivoFijo || motivo)}
        />
      </label>
      {motivoFijo ? (
        <p className="text-xs text-slate-600">
          Motivo
          <span className="mt-1 block rounded border bg-slate-50 px-2 py-1 text-slate-800">{motivoFijo}</span>
        </p>
      ) : (
        <label className="text-xs text-slate-600">
          Motivo
          <select
            className="mt-1 w-full rounded border px-2 py-1"
            value={motivo}
            onChange={(e) => publicar(ticket, e.target.value)}
          >
            <option value="">Seleccione</option>
            {motivos.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
