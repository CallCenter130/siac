/**
 * Auditoría de servidor (fail-closed).
 * El documento y la entrada `auditLog` salen en el mismo writeBatch.
 * Si el commit falla, no queda la escritura a medias: se propaga el error.
 * 
 */
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore'
import { getFirebaseAuth, getSiacFirestore } from './firebase'
import { ticketSiacValido } from './tickets'

export type AccionAuditada = 'crear' | 'actualizar' | 'eliminar'

export interface EscrituraAuditadaInput {
  ref: DocumentReference
  /** Documento completo deseado, o null para eliminar. */
  data: Record<string, unknown> | null
  accion: AccionAuditada
  motivo?: string
  ticket?: string
  /** Claves que no deben copiarse del documento anterior al nuevo. */
  quitarClaves?: string[]
}

function sinVacios(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

function mensajeClaro(err: unknown): string {
  const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''
  if (code === 'permission-denied') {
    return 'No tiene permiso para este cambio, o la auditoría no cerró. No se guardó nada.'
  }
  const detalle = err instanceof Error ? err.message : 'error'
  return `No se pudo guardar el cambio auditado. No se aplicó nada. ${detalle}`
}

/**
 * Lee el antes, arma el lote (documento + auditLog) y hace commit.
 * `updatedAt` y `ts` van con serverTimestamp para coincidir con request.time.
 */
export async function escrituraAuditada(input: EscrituraAuditadaInput): Promise<{ rev: number }> {
  const user = getFirebaseAuth().currentUser
  const actorEmail = (user?.email || '').trim().toLowerCase()
  const actorUid = user?.uid || ''
  if (!actorUid || !actorEmail) {
    throw new Error('No hay sesión para auditar el cambio. No se guardó nada.')
  }
  const motivo = (input.motivo || '').trim()
  const ticket = (input.ticket || '').trim()
  if (!motivo || !ticketSiacValido(ticket)) {
    throw new Error('Ticket y motivo son obligatorios. El ticket es SIAC-AAAA-MM-NNNN. No se guardó nada.')
  }

  const coleccion = input.ref.parent.id
  const docId = input.ref.id
  let antes: Record<string, unknown> | null = null
  try {
    const snap = await getDoc(input.ref)
    antes = snap.exists() ? (snap.data() as Record<string, unknown>) : null
  } catch (err) {
    throw new Error(mensajeClaro(err))
  }

  const existe = antes !== null
  if (input.accion === 'crear' && existe) {
    throw new Error('El documento ya existe. No se guardó nada.')
  }
  if (input.accion !== 'crear' && !existe) {
    throw new Error('El documento no existe. No se guardó nada.')
  }
  if (input.accion === 'eliminar' && input.data !== null) {
    throw new Error('Eliminar no lleva datos nuevos. No se guardó nada.')
  }
  if (input.accion !== 'eliminar' && input.data === null) {
    throw new Error('Faltan los datos del documento. No se guardó nada.')
  }

  const rev = existe ? Number(antes?._rev || 0) + 1 : 1
  const auditId = `${coleccion}__${docId}__${rev}`
  const auditRef = doc(getSiacFirestore(), 'auditLog', auditId)
  const batch = writeBatch(getSiacFirestore())

  let despues: Record<string, unknown> | null = null
  if (input.accion === 'eliminar') {
    batch.delete(input.ref)
  } else {
    const base = existe && antes ? { ...antes } : {}
    despues = sinVacios({
      ...base,
      ...(input.data || {}),
      _rev: rev,
      _auditId: auditId,
      updatedBy: actorEmail,
    })
    despues.updatedAt = serverTimestamp()
    for (const clave of input.quitarClaves || []) delete despues[clave]
    batch.set(input.ref, despues)
  }

  const entrada: Record<string, unknown> = {
    actorUid,
    actorEmail,
    coleccion,
    docId,
    rev,
    accion: input.accion,
    antes: input.accion === 'crear' ? null : antes,
    despues: input.accion === 'eliminar' ? null : { ...despues, updatedAt: serverTimestamp() },
    motivo,
    ticket,
    origen: 'web',
  }
  entrada.ts = serverTimestamp()
  batch.set(auditRef, entrada)

  try {
    await batch.commit()
  } catch (err) {
    throw new Error(mensajeClaro(err))
  }
  return { rev }
}

/** Alta o actualización: elige crear o actualizar según exista el documento. */
export async function upsertAuditado(
  input: Omit<EscrituraAuditadaInput, 'accion'> & { accion?: AccionAuditada }
): Promise<{ rev: number }> {
  if (input.data === null) {
    return escrituraAuditada({ ...input, data: null, accion: 'eliminar' })
  }
  const snap = await getDoc(input.ref)
  return escrituraAuditada({
    ...input,
    accion: snap.exists() ? 'actualizar' : 'crear',
  })
}
