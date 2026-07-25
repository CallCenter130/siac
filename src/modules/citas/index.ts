/**
 * Módulo citas — tipos y contratos de lookup (Sheet diario DTIC).
 * La lógica server-side vive en gas/CitasLookup.js hasta el bridge webapp.
 * @see docs/24-integracion-citas-dtic.md
 */

export type {
  OrigenLlegada,
  CitaLookupResult,
  TurnoCitaFields,
} from '@/types/siac'

/** Flag espejo de CONFIG (cliente no lee Sheet directo). */
export const CITAS_FLAG_KEY = 'CITAS_LOOKUP_ENABLED' as const
