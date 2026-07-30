/**
 * Auditoría de cambios admin (F0.11) — colección `auditLog`, append-only.
 * @see docs/07-roadmap-fases.md
 */
import { addDoc, collection } from 'firebase/firestore'
import type { AuditAccion, AuditLogEntry } from '@/types/ops'
import { getSiacFirestore } from './firebase'

export interface LogAdminActionInput {
  actorEmail: string
  actorUid?: string
  modulo: string
  accion: AuditAccion
  entidad: string
  entidadId: string
  detalle?: string
}

/**
 * Registra una acción admin en `auditLog`. Nunca lanza: un fallo de auditoría
 * no debe interrumpir la operación principal del usuario (ver reglas: create
 * exige `actorEmail == request.auth.token.email`, así que un email vacío/incorrecto
 * simplemente no se registra en vez de romper la UI).
 */
export async function logAdminAction(input: LogAdminActionInput): Promise<void> {
  try {
    const entry: Omit<AuditLogEntry, 'id'> = {
      ts: new Date().toISOString(),
      actorEmail: input.actorEmail.trim().toLowerCase(),
      // Firestore rechaza `undefined`: sin uid se omite la clave.
      ...(input.actorUid ? { actorUid: input.actorUid } : {}),
      modulo: input.modulo,
      accion: input.accion,
      entidad: input.entidad,
      entidadId: input.entidadId,
      detalle: input.detalle || '',
    }
    await addDoc(collection(getSiacFirestore(), 'auditLog'), entry)
  } catch {
    // Ver comentario arriba: la auditoría es best-effort.
  }
}
