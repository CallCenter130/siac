/**
 * Arma el documento de la ficha y su entrada de auditLog para escribirlos en el mismo lote.
 * Lo usan Ventanilla (`upsertCiudadano`) y la captura del Call Center, así una sola regla
 * de `ciudadanos` vale para todos los roles. Funciones puras (sin Firestore).
 */

export type ActorAuditoria = { uid: string; email: string; ticket?: string }

export type EntradaFichaAuditada = {
  /** Documento completo a guardar: lo heredado + los cambios + `_rev` y `_auditId`. */
  cuerpo: Record<string, unknown>
  auditId: string
  /** Entrada de auditLog sin `ts` (el cliente agrega serverTimestamp). */
  audit: Record<string, unknown>
  esAlta: boolean
}

/** Firestore rechaza `undefined`: los opcionales se omiten en vez de enviarse vacíos. */
export function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

export function armarEntradaFichaAuditada(input: {
  keyAtus: string
  prevRaw: Record<string, unknown> | null
  cambios: Record<string, unknown>
  actor: ActorAuditoria
  motivo: string
  /** Solo se adjunta en una corrección de identidad de una ficha existente. */
  ticketIdentidad?: string
}): EntradaFichaAuditada {
  const { keyAtus, prevRaw, actor } = input
  const esAlta = !prevRaw
  const rev = Number(prevRaw?._rev || 0) + 1
  const auditId = `ciudadanos__${keyAtus}__${rev}`
  // Se conserva lo heredado (campos que esta escritura no toca) para no perder ni reescribir datos.
  const cuerpo = sinUndefined({
    ...(prevRaw || {}),
    ...sinUndefined(input.cambios),
    _rev: rev,
    _auditId: auditId,
  })
  const audit: Record<string, unknown> = {
    actorUid: actor.uid,
    actorEmail: actor.email,
    coleccion: 'ciudadanos',
    docId: keyAtus,
    rev,
    accion: esAlta ? 'crear' : 'actualizar',
    antes: prevRaw,
    despues: cuerpo,
    motivo: input.motivo,
    origen: 'web',
  }
  if (!esAlta && input.ticketIdentidad) audit.ticket = input.ticketIdentidad
  return { cuerpo, auditId, audit, esAlta }
}
