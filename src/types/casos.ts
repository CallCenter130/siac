/**
 * Caso único omnicanal (F1.1 · docs/05 §4 · docs/07 Fase 1).
 * Une STT (turno), ATUS (gestión) y, más adelante, CallCenter / encuesta / NC.
 */
export type CasoCanal = 'STT' | 'ATUS' | 'CALLCENTER' | 'OTRO'

export type CasoEstado = 'ABIERTO' | 'EN_ATENCION' | 'CERRADO' | 'ESCALADO'

export interface Caso {
  casoId: string
  /** Llave canónica ATUS cuando hay documento (ej. `DUI-001234567`). */
  keyAtus?: string
  ciudadanoTipoDoc?: string
  ciudadanoDocNorm?: string
  ciudadanoNombre?: string
  canalApertura: CasoCanal
  sedeId?: string
  servicioId?: string
  estado: CasoEstado
  abiertoAt: string
  cerradoAt?: string
  /** Referencias livianas; el timeline detallado es F1.3. */
  turnoIds: string[]
  gestionIds: string[]
  flagNc?: boolean
  updatedAt: string
}

export type AbrirCasoInput = {
  casoId?: string
  canalApertura: CasoCanal
  keyAtus?: string
  ciudadanoTipoDoc?: string
  ciudadanoDocNorm?: string
  ciudadanoNombre?: string
  sedeId?: string
  servicioId?: string
  turnoId?: string
  gestionId?: string
  abiertoAt?: string
}
