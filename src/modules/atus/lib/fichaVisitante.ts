/**
 * Ficha de visitante: funciones puras (sin Firestore).
 * Las reexporta `api/ciudadanos.ts`. La pantalla no cambia.
 */

export type SexoHm = 'H' | 'M'

/** Parte el nombre completo del espejo ATUS en nombres / apellidos (heurística SV). */
export function partirNombreCompleto(nombre: string): { nombres: string; apellidos: string } {
  const parts = nombre
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return { nombres: '', apellidos: '' }
  if (parts.length === 1) return { nombres: parts[0], apellidos: '' }
  if (parts.length === 2) return { nombres: parts[0], apellidos: parts[1] }
  if (parts.length === 3) {
    return { nombres: parts[0], apellidos: parts.slice(1).join(' ') }
  }
  return {
    nombres: parts.slice(0, 2).join(' '),
    apellidos: parts.slice(2).join(' '),
  }
}

export function mapSexoLegacy(raw: string | undefined | null): SexoHm | undefined {
  const v = String(raw || '')
    .trim()
    .toUpperCase()
  if (v === 'MASCULINO' || v === 'H' || v === 'HOMBRE') return 'H'
  if (v === 'FEMENINO' || v === 'MUJER') return 'M'
  // Nunca mapear primera letra: MASCULINO[0]=M colisionaría con MUJER
  return undefined
}

export function assertSexo(sexo: string | undefined): SexoHm {
  if (!sexo) throw new Error('Sexo es obligatorio (Hombre o Mujer)')
  const mapped = mapSexoLegacy(sexo)
  if (mapped) return mapped
  const v = String(sexo).trim().toUpperCase()
  if (v === 'H' || v === 'M') return v
  throw new Error('Sexo inválido: use H (Hombre) o M (Mujer)')
}
