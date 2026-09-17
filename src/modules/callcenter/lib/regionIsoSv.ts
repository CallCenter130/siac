/**
 * ISO 3166-2:SV — códigos de región (departamento) de El Salvador.
 * Fuente operativa: listas DEPARTAMENTO (valorExtra lat|lng|SV-XX).
 */

const REGION_ISO_BY_DEPT: Record<string, string> = {
  ahuachapan: 'SV-AH',
  cabanas: 'SV-CA',
  chalatenango: 'SV-CH',
  cuscatlan: 'SV-CU',
  'la libertad': 'SV-LI',
  'la paz': 'SV-PA',
  'la union': 'SV-UN',
  morazan: 'SV-MO',
  'san miguel': 'SV-SM',
  'san salvador': 'SV-SS',
  'san vicente': 'SV-SV',
  'santa ana': 'SV-SA',
  sonsonate: 'SV-SO',
  usulutan: 'SV-US',
}

export function foldDeptNombre(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Separa label legacy «DISTRITO, MUNICIPIO, DEPARTAMENTO». */
export function parseLabelGeoLegacy(
  raw: string | undefined | null
): { distrito: string; municipio: string; departamento: string } | null {
  const s = String(raw || '').trim()
  if (!s || !s.includes(',')) return null
  const parts = s.split(',').map((p) => p.trim())
  if (parts.length < 3) return null
  return {
    distrito: parts[0],
    municipio: parts[1],
    departamento: parts.slice(2).join(', ').trim(),
  }
}

/** Código ISO 3166-2 del departamento (ej. AHUACHAPÁN → SV-AH). */
export function regionIsoDeDepartamento(departamento: string | undefined | null): string {
  const key = foldDeptNombre(departamento || '')
  if (!key) return ''
  return REGION_ISO_BY_DEPT[key] || ''
}

/** Lee SV-XX desde valorExtra DEPARTAMENTO (`lat|lng|SV-XX`) o resuelve por nombre. */
export function regionIsoDesdeValorExtraDepartamento(
  valorExtra: string | undefined,
  departamento?: string
): string {
  const parts = String(valorExtra || '')
    .split('|')
    .map((p) => p.trim())
  const maybe = parts[2] || ''
  if (/^SV-[A-Z]{2}$/i.test(maybe)) return maybe.toUpperCase()
  return regionIsoDeDepartamento(departamento)
}
