import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * Plantilla de ticket térmico — admin CRUD (F0.8).
 * @see docs/14-restricciones-exigencias-prioridades.md §8
 */
import { doc, getDoc, type Firestore } from 'firebase/firestore'
import type { TicketTemplateDoc } from '@/types/ticket'
import {
  DEFAULT_TICKET_TEMPLATE,
  getSiacFirestore,
  invalidateTicketCache,
  mergeTicketWithDefaults,
  upsertAuditado,
} from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

export async function fetchTicketTemplateAdmin(): Promise<TicketTemplateDoc> {
  const snap = await getDoc(doc(db(), 'ticket', 'current'))
  if (!snap.exists()) return DEFAULT_TICKET_TEMPLATE
  return mergeTicketWithDefaults(snap.data() as Partial<TicketTemplateDoc>)
}

export async function saveTicketTemplate(input: TicketTemplateDoc, actorEmail: string): Promise<void> {
  const payload: TicketTemplateDoc = {
    ...input,
    version: (input.version || 0) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  }
  await upsertAuditado({
    ref: doc(db(), 'ticket', 'current'),
    data: { ...payload },
    motivo: `v${payload.version} · ${payload.anchoMm}mm`,
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateTicketCache()
}
