/**
 * La bitácora copia el documento. La lista de audiencia (nombres y correos)
 * no entra: solo el conteo. `quitarClaves` saca la lista si el documento
 * anterior todavía la tenía.
 */
export function datosAlertaParaBitacora(data: Record<string, unknown>): {
  data: Record<string, unknown>
  quitarClaves: string[]
} {
  const next: Record<string, unknown> = { ...data }
  if ('audienceSnapshot' in next) {
    const snap = next.audienceSnapshot
    next.audienceSnapshotCount = Array.isArray(snap) ? snap.length : 0
    delete next.audienceSnapshot
  }
  return { data: next, quitarClaves: ['audienceSnapshot'] }
}
