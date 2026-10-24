/**
 * Códigos de característica ATUS. El sexo legado sigue en `fichaVisitante`.
 * La misma tabla la espeja el importador GAS (códigos, no personas).
 */

export const CARACTERISTICAS_ATUS = [
  'NINGUNA',
  'DISC',
  'MEMB',
  'MLACT',
  'AMAY',
  'ECRON',
  'SINDI',
  'ADOLE',
  'LGBTQI',
] as const

export type CaracteristicaAtus = (typeof CARACTERISTICAS_ATUS)[number]

/** CC guarda ficha telefónica anónima con este código. No es una característica de ventanilla. */
export const CARACTERISTICA_CC_ANONIMO = 'ANONIMO'

const MAPA_CARACTERISTICA: Record<string, CaracteristicaAtus> = {
  NINGUNA: 'NINGUNA',
  DISC: 'DISC',
  DISCAPACIDAD: 'DISC',
  MEMB: 'MEMB',
  EMBARAZO: 'MEMB',
  MLACT: 'MLACT',
  LACTANTE: 'MLACT',
  'MADRE LACTANTE': 'MLACT',
  AMAY: 'AMAY',
  'ADULTO MAYOR': 'AMAY',
  ECRON: 'ECRON',
  'ENFERMEDAD CRONICA': 'ECRON',
  'ENFERMEDAD CRÓNICA': 'ECRON',
  SINDI: 'SINDI',
  SINDICALISTA: 'SINDI',
  ADOLE: 'ADOLE',
  ADOLESCENTE: 'ADOLE',
  LGBTQI: 'LGBTQI',
  LGBTQ: 'LGBTQI',
}

export function mapCaracteristicaLegacy(raw: string | undefined | null): CaracteristicaAtus | undefined {
  const v = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
  if (!v) return undefined
  return MAPA_CARACTERISTICA[v]
}

export const PAISES_CA = [
  { id: 'BZ', nombre: 'Belice' },
  { id: 'CR', nombre: 'Costa Rica' },
  { id: 'SV', nombre: 'El Salvador' },
  { id: 'GT', nombre: 'Guatemala' },
  { id: 'HN', nombre: 'Honduras' },
  { id: 'NI', nombre: 'Nicaragua' },
  { id: 'PA', nombre: 'Panamá' },
] as const
