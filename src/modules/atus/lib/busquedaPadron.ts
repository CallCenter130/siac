/**
 * Aviso cuando las reglas de `ciudadanos` impiden leer el padrón.
 * La búsqueda sigue al espejo, pero la pantalla tiene que decirlo.
 */

export const AVISO_PADRON_NO_DISPONIBLE =
  'Padrón no disponible (reglas). El resultado es del espejo; no asuma que el visitante es nuevo.'

export function esFalloReglasPadron(err: unknown): boolean {
  if (typeof err === 'string') {
    return /permission-denied|insufficient permissions/i.test(err)
  }
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code: unknown }).code || '') : ''
  const message = 'message' in err ? String((err as { message: unknown }).message || '') : ''
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    /permission-denied|insufficient permissions/i.test(message)
  )
}
