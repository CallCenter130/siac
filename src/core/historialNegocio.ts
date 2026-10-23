/**
 * Historial de gestión y caso en el mismo lote que el update.
 * // SIAC-2026-10-0001
 */
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore'
import { getFirebaseAuth, getSiacFirestore } from './firebase'

export async function actualizarConHistorial(
  ref: DocumentReference,
  coleccion: 'gestiones' | 'casos',
  patch: Record<string, unknown>
): Promise<void> {
  const user = getFirebaseAuth().currentUser
  const actorEmail = (user?.email || '').trim().toLowerCase()
  if (!user?.uid || !actorEmail) {
    throw new Error('No hay sesión para registrar el historial. No se guardó nada.')
  }
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('El registro no existe. No se guardó nada.')
  const antes = snap.data() as Record<string, unknown>
  const rev = Number(antes._rev || 0) + 1
  const histId = `${coleccion}__${ref.id}__${rev}`
  const cambios: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) cambios[k] = v
  }
  const despues: Record<string, unknown> = { ...antes, ...cambios, _rev: rev, _histId: histId }
  const batch = writeBatch(getSiacFirestore())
  batch.set(ref, { ...cambios, _rev: rev, _histId: histId }, { merge: true })
  batch.set(doc(getSiacFirestore(), coleccion, ref.id, 'historial', String(rev)), {
    rev,
    ts: serverTimestamp(),
    actorUid: user.uid,
    actorEmail,
    antes,
    despues,
    accion: 'actualizar',
  })
  try {
    await batch.commit()
  } catch (err) {
    const detalle = err instanceof Error ? err.message : 'error'
    throw new Error(`No se pudo guardar el historial. No se aplicó el cambio. ${detalle}`)
  }
}
