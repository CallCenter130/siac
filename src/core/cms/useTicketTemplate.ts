import { useEffect, useState } from 'react'
import type { TicketTemplateDoc } from '@/types/ticket'
import { DEFAULT_TICKET_TEMPLATE } from './defaults'
import { fetchTicketTemplate } from './ticket'

/** Carga `ticket/current` (layout de ticket) — lo usará el kiosco al imprimir (F0.6/F06). */
export function useTicketTemplate(): { ticket: TicketTemplateDoc; loading: boolean } {
  const [ticket, setTicket] = useState<TicketTemplateDoc>(DEFAULT_TICKET_TEMPLATE)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchTicketTemplate()
      .then((data) => {
        if (!cancelled) setTicket(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { ticket, loading }
}
