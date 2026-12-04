/**
 * Presencia de agentes en Ventanilla + asignación remota de puesto por Supervisión.
 */
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type { AgentAssignment, AgentPresence } from '@/types/turnos'

const PRESENCE_TTL_MS = 5 * 60_000

export function presenceRef(uid: string) {
  return doc(getSiacFirestore(), 'agentPresence', uid)
}

export function assignmentRef(uid: string) {
  return doc(getSiacFirestore(), 'agentAssignments', uid)
}

function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

export function mapPresence(data: Record<string, unknown>): AgentPresence {
  return {
    uid: String(data.uid || ''),
    email: String(data.email || ''),
    sedeId: String(data.sedeId || ''),
    direccionId: data.direccionId ? String(data.direccionId) : undefined,
    colaIds: Array.isArray(data.colaIds) ? data.colaIds.map(String) : [],
    puestoId: data.puestoId ? String(data.puestoId) : undefined,
    puestoEtiqueta: data.puestoEtiqueta ? String(data.puestoEtiqueta) : undefined,
    sessionId: String(data.sessionId || ''),
    lastSeenAt: String(data.lastSeenAt || ''),
  }
}

export function mapAssignment(data: Record<string, unknown>): AgentAssignment {
  const disp = String(data.disponibilidad || '')
  return {
    uid: String(data.uid || ''),
    sedeId: String(data.sedeId || ''),
    direccionId: data.direccionId ? String(data.direccionId) : undefined,
    colaId: String(data.colaId || ''),
    puestoId: data.puestoId ? String(data.puestoId) : undefined,
    puestoEtiqueta: String(data.puestoEtiqueta || ''),
    assignedByUid: String(data.assignedByUid || ''),
    assignedByEmail: data.assignedByEmail ? String(data.assignedByEmail) : undefined,
    assignedAt: String(data.assignedAt || ''),
    revision: Number(data.revision || 0),
    disponibilidad: disp === 'PAUSADO' || disp === 'ACTIVO' ? disp : undefined,
    disponibilidadAt: data.disponibilidadAt ? String(data.disponibilidadAt) : undefined,
    disponibilidadPorUid: data.disponibilidadPorUid
      ? String(data.disponibilidadPorUid)
      : undefined,
    disponibilidadPorEmail: data.disponibilidadPorEmail
      ? String(data.disponibilidadPorEmail)
      : undefined,
    pausaPresencialId: data.pausaPresencialId ? String(data.pausaPresencialId) : undefined,
  }
}

export function estaEnLinea(presence: AgentPresence, ahora = Date.now()): boolean {
  const ts = Date.parse(presence.lastSeenAt)
  if (Number.isNaN(ts)) return false
  return ahora - ts < PRESENCE_TTL_MS
}

/** Latido del agente: solo su propio documento. */
export async function latirPresencia(input: {
  uid: string
  email: string
  sedeId: string
  direccionId?: string
  colaIds: string[]
  puestoId?: string
  puestoEtiqueta?: string
  sessionId: string
}): Promise<void> {
  if (!input.uid || !input.sedeId) return
  const ahora = new Date().toISOString()
  await setDoc(
    presenceRef(input.uid),
    sinUndefined({
      uid: input.uid,
      email: input.email.trim().toLowerCase(),
      sedeId: input.sedeId,
      // Cadena vacía en vez de omitir: con `merge` una clave ausente conserva el valor
      // anterior y Supervisión seguiría viendo un puesto que el agente ya soltó.
      direccionId: input.direccionId || '',
      colaIds: input.colaIds,
      puestoId: input.puestoId || '',
      puestoEtiqueta: input.puestoEtiqueta || '',
      sessionId: input.sessionId,
      lastSeenAt: ahora,
      // serverTimestamp como respaldo de auditoría; la UI usa lastSeenAt ISO.
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  )
}

export function subscribePresenceSede(
  sedeId: string,
  onChange: (rows: AgentPresence[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!sedeId) {
    onChange([])
    return () => undefined
  }
  const q = query(collection(getSiacFirestore(), 'agentPresence'), where('sedeId', '==', sedeId))
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => mapPresence(d.data() as Record<string, unknown>)))
    },
    (err) => onError?.(err)
  )
}

/** Asignaciones de la sede (incluye disponibilidad PAUSADO/ACTIVO). */
export function subscribeAssignmentsSede(
  sedeId: string,
  onChange: (rows: AgentAssignment[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!sedeId) {
    onChange([])
    return () => undefined
  }
  const q = query(collection(getSiacFirestore(), 'agentAssignments'), where('sedeId', '==', sedeId))
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => mapAssignment(d.data() as Record<string, unknown>)))
    },
    (err) => onError?.(err)
  )
}

export function subscribeAssignment(
  uid: string,
  onChange: (asig: AgentAssignment | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!uid) {
    onChange(null)
    return () => undefined
  }
  return onSnapshot(
    assignmentRef(uid),
    (snap) => {
      onChange(snap.exists() ? mapAssignment(snap.data() as Record<string, unknown>) : null)
    },
    (err) => onError?.(err)
  )
}

export async function asignarPuestoAgente(input: {
  uid: string
  sedeId: string
  direccionId?: string
  colaId: string
  puestoId?: string
  puestoEtiqueta: string
  assignedByUid: string
  assignedByEmail?: string
  revisionPrev?: number
}): Promise<void> {
  const ahora = new Date().toISOString()
  await setDoc(
    assignmentRef(input.uid),
    sinUndefined({
      uid: input.uid,
      sedeId: input.sedeId,
      direccionId: input.direccionId,
      colaId: input.colaId,
      puestoId: input.puestoId,
      puestoEtiqueta: input.puestoEtiqueta.trim(),
      assignedByUid: input.assignedByUid,
      assignedByEmail: input.assignedByEmail,
      assignedAt: ahora,
      revision: (input.revisionPrev || 0) + 1,
    }),
    { merge: true }
  )
}

/** Quita la asignación remota: el agente vuelve al modo temporal local. */
export async function liberarPuestoAgente(uid: string): Promise<void> {
  await deleteDoc(assignmentRef(uid))
}

/**
 * Pausa o reactiva al agente (Supervisión).
 * Si no hay asignación, crea una mínima con el puesto/cola reportados en presencia.
 */
export async function setDisponibilidadAgente(input: {
  uid: string
  sedeId: string
  disponibilidad: 'ACTIVO' | 'PAUSADO'
  assignedByUid: string
  assignedByEmail?: string
  colaId?: string
  puestoEtiqueta?: string
  direccionId?: string
  revisionPrev?: number
}): Promise<void> {
  const ahora = new Date().toISOString()
  const puesto = (input.puestoEtiqueta || '').trim() || 'Sin puesto'
  await setDoc(
    assignmentRef(input.uid),
    sinUndefined({
      uid: input.uid,
      sedeId: input.sedeId,
      direccionId: input.direccionId || '',
      colaId: input.colaId || '',
      puestoEtiqueta: puesto,
      assignedByUid: input.assignedByUid,
      assignedByEmail: input.assignedByEmail,
      assignedAt: ahora,
      revision: (input.revisionPrev || 0) + 1,
      disponibilidad: input.disponibilidad,
      disponibilidadAt: ahora,
      disponibilidadPorUid: input.assignedByUid,
      disponibilidadPorEmail: input.assignedByEmail,
    }),
    { merge: true }
  )
}

export function assignmentActiva(asig: AgentAssignment | null | undefined): boolean {
  return Boolean(asig && asig.sedeId && asig.puestoEtiqueta?.trim())
}

export function agentePausado(asig: AgentAssignment | null | undefined): boolean {
  return asig?.disponibilidad === 'PAUSADO'
}
