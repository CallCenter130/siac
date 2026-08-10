/**
 * Seed geografía SV (reforma 2023) para Mantenimiento → Listas.
 * Datos: misma fuente que gas/siac/GeografiaData.js
 * valorExtra DISTRITO: municipio|departamento|lat|lng
 */
import seedJson from './seedGeografiaSv.json'

export type SeedGeografiaRow = {
  codCategoria: 'DEPARTAMENTO' | 'MUNICIPIO' | 'DISTRITO'
  categoria: string
  codLista: string
  lista: string
  descripcion?: string
  valorExtra?: string
  orden: number
  activo: boolean
  geoId: string
  tipo: string
  distrito: string
  municipio: string
  departamento: string
  latitud: number | null
  longitud: number | null
  label: string
}

export const SEED_GEOGRAFIA_SV = seedJson as SeedGeografiaRow[]

export const GEO_LISTAS_CATEGORIAS = ['DEPARTAMENTO', 'MUNICIPIO', 'DISTRITO'] as const

/** Extrae lat/lng desde valorExtra de listas geográficas. */
export function parseGeoValorExtra(
  codCategoria: string,
  valorExtra?: string
): { lat: string; lng: string } | null {
  const parts = String(valorExtra || '')
    .split('|')
    .map((p) => p.trim())
  if (codCategoria === 'DEPARTAMENTO' && parts.length >= 2) {
    return { lat: parts[0], lng: parts[1] }
  }
  if (codCategoria === 'MUNICIPIO' && parts.length >= 3) {
    return { lat: parts[1], lng: parts[2] }
  }
  if (codCategoria === 'DISTRITO' && parts.length >= 4) {
    return { lat: parts[2], lng: parts[3] }
  }
  return null
}
