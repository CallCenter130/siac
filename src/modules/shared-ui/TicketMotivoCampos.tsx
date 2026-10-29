import { useEffect, useState } from 'react'
import { MOTIVOS_ACCESO, fijarTicketMotivo, prepararTicketSiac, suscribirTicket } from '@/core/ticketMotivo'

type TicketMotivoCamposProps = {
  /** Motivo fijo de la operación. Si no viene, el agente elige de la lista. */
  motivoFijo?: string
  /** Lista de la pantalla. Alertas trae la suya; el resto usa la de acceso. */
  motivos?: readonly string[]
}

/** Motivo de la escritura auditada. El ticket SIAC lo asigna el sistema. */
export function TicketMotivoCampos({
  motivoFijo,
  motivos = MOTIVOS_ACCESO,
}: TicketMotivoCamposProps) {
  const [ticket, setTicket] = useState('')
  const [motivo, setMotivo] = useState(motivoFijo || '')

  useEffect(() => {
    const off = suscribirTicket(setTicket)
    void prepararTicketSiac()
    return off
  }, [])

  useEffect(() => {
    fijarTicketMotivo(ticket, motivoFijo || motivo)
  }, [ticket, motivo, motivoFijo])

  useEffect(() => {
    if (motivoFijo || !motivo || motivos.includes(motivo)) return
    setMotivo('')
  }, [motivos, motivo, motivoFijo])

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs text-slate-600">
        Ticket
        <input
          className="mt-1 w-full rounded border bg-slate-50 px-2 py-1 text-slate-800"
          value={ticket || 'Asignando…'}
          readOnly
          aria-readonly="true"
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
            onChange={(e) => setMotivo(e.target.value)}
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
      <p className="text-[11px] text-slate-500 sm:col-span-2">
        El ticket se asigna solo, con el año y el mes de hoy. El motivo lo elige usted.
      </p>
    </div>
  )
}
