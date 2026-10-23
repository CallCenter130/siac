import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * Admin CRUD — plantillas PDF (`documento/current`).
 */
import { doc, getDoc, type Firestore } from 'firebase/firestore'
import type { DocumentoCmsDoc } from '@/types/documento'
import {
  DEFAULT_DOCUMENTO_CMS,
  getSiacFirestore,
  invalidateDocumentoCache,
  mergeDocumentoWithDefaults,
  upsertAuditado,
} from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

export async function fetchDocumentoCmsAdmin(): Promise<DocumentoCmsDoc> {
  const snap = await getDoc(doc(db(), 'documento', 'current'))
  if (!snap.exists()) return structuredClone(DEFAULT_DOCUMENTO_CMS)
  return mergeDocumentoWithDefaults(snap.data() as Partial<DocumentoCmsDoc>)
}

export async function saveDocumentoCms(input: DocumentoCmsDoc, actorEmail: string): Promise<void> {
  const payload: DocumentoCmsDoc = {
    ...mergeDocumentoWithDefaults(input),
    version: (input.version || 0) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  }
  await upsertAuditado({
    ref: doc(db(), 'documento', 'current'),
    data: { ...payload },
    motivo: `v${payload.version} · ${payload.plantillas.length} plantillas`,
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateDocumentoCache()
}
