/**
 * Admin CRUD — plantillas PDF (`documento/current`).
 */
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore'
import type { DocumentoCmsDoc } from '@/types/documento'
import {
  DEFAULT_DOCUMENTO_CMS,
  getSiacFirestore,
  invalidateDocumentoCache,
  logAdminAction,
  mergeDocumentoWithDefaults,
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
  await setDoc(doc(db(), 'documento', 'current'), payload)
  invalidateDocumentoCache()
  void logAdminAction({
    actorEmail,
    modulo: 'identidad',
    accion: 'actualizar',
    entidad: 'documento',
    entidadId: 'current',
    detalle: `v${payload.version} · ${payload.plantillas.length} plantillas`,
  })
}
