import { doc, type DocumentReference, type Firestore, type Transaction } from 'firebase/firestore'

/**
 * Conteo diario de pausas por colaborador y tipo (`pausasConteoCantidad/{id}`).
 *
 * Las reglas de Firestore no pueden contar documentos, así que cada alta de pausa que cuenta para la
 * cantidad diaria agrega su id a `ids` en el mismo lote/transacción, y cada cancelación o rechazo lo
 * quita. Con ese conteo las reglas verifican la marca `excedeCantidad` contra la configuración del
 * Administrador de pausas, de modo que el colaborador no pueda ponerla, quitarla ni alterarla.
 *
 * Ids (iguales en firestore.rules.e2 / firestore.rules):
 * - CC: `CC_{fecha}_{correo en minúsculas}_{TIPO}`
 * - Ventanilla / Toma Turno: `{area}_{fecha}_{uid}_{TIPO}`
 */
export const COL_CONTEO_PAUSAS = 'pausasConteoCantidad'

export type ConteoPausas = {
  area: 'CC' | 'VENTANILLA' | 'TOMA_TURNO'
  fecha: string
  clave: string
  tipo: string
  ids: string[]
  ultimaPausaId: string
}

export function idConteoPausasCc(fecha: string, email: string, tipo: string): string {
  return `CC_${fecha}_${email.trim().toLowerCase()}_${tipo}`
}

export function idConteoPausasPresencial(area: string, fecha: string, uid: string, tipo: string): string {
  return `${area}_${fecha}_${uid}_${tipo}`
}

export function refConteoPausas(db: Firestore, id: string): DocumentReference {
  return doc(db, COL_CONTEO_PAUSAS, id)
}

function idsDe(data: Record<string, unknown> | undefined): string[] {
  const ids = data?.ids
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []
}

/** Rechazadas / canceladas no consumen el cupo diario (igual que contarUsosPorTipo). */
export function pausaCuentaParaCantidad(authEstado: unknown): boolean {
  return authEstado !== 'RECHAZADA' && authEstado !== 'CANCELADA'
}

/** Alta: agrega la pausa al conteo (llamar dentro de la misma transacción que crea la pausa). */
export function agregarAlConteo(
  tx: Transaction,
  ref: DocumentReference,
  previo: Record<string, unknown> | undefined,
  meta: Omit<ConteoPausas, 'ids' | 'ultimaPausaId'>,
  pausaId: string
): void {
  const ids = idsDe(previo)
  if (ids.includes(pausaId)) return
  tx.set(ref, { ...meta, ids: [...ids, pausaId], ultimaPausaId: pausaId })
}

/** Cancelación / rechazo: quita la pausa del conteo si estaba. Sin conteo (pausas previas) no hace nada. */
export function quitarDelConteo(
  tx: Transaction,
  ref: DocumentReference,
  previo: Record<string, unknown> | undefined,
  pausaId: string
): void {
  if (!previo) return
  const ids = idsDe(previo)
  if (!ids.includes(pausaId)) return
  tx.set(ref, { ...previo, ids: ids.filter((x) => x !== pausaId), ultimaPausaId: pausaId })
}
