/**
 * Validación pura de la bitácora ATUS. La reexporta `api/gestiones.ts`.
 */

/** Trámites de bitácora pura: comentario obligatorio. */
export const TRAMITES_COMENTARIO_OBLIGATORIO = new Set([
  'CORRESPONDENCIA',
  'V_PERS',
  'V_COLAB',
  'PROVEEDORES',
  'CFL',
])

export function comentarioObligatorio(tramiteCod: string): boolean {
  return TRAMITES_COMENTARIO_OBLIGATORIO.has(String(tramiteCod || '').toUpperCase())
}
