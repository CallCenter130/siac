/**
 * Plantilla de ticket térmico — admin CRUD (F0.8).
 * @see docs/14-restricciones-exigencias-prioridades.md §8
 */
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore'
import type { TicketTemplateDoc } from '@/types/ticket'
import {
  DEFAULT_TICKET_TEMPLATE,
  getSiacFirestore,
  invalidateTicketCache,
  logAdminAction,
  mergeTicketWithDefaults,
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
  await setDoc(doc(db(), 'ticket', 'current'), payload)
  invalidateTicketCache()
  void logAdminAction({
    actorEmail,
    modulo: 'ticket',
    accion: 'actualizar',
    entidad: 'ticket',
    entidadId: 'current',
    detalle: `v${payload.version} · ${payload.anchoMm}mm`,
  })
}
