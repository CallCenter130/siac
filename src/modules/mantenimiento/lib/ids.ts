/**
 * IDs técnicos de catálogo SIAC.
 * UX Mant.: el operador elige por nombre (listas); el id se genera solo.
 * No pedir códigos a mano en altas de usuario simple.
 */

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

/** Comparar nombres de dirección entre árbol legacy y LIST_DIREC (sin acentos/mayúsculas). */
export function normalizarNombreUnidad(nombre: string): string {
  return stripDiacritics(nombre)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/** Letras/números mayúsculas, sin espacios; vacío → 'X' */
export function slugCode(nombre: string, maxLen = 10): string {
  const s = stripDiacritics(nombre)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, maxLen)
  return s || 'X'
}

function ensureUnique(candidate: string, existing: Iterable<string>): string {
  const taken = new Set(existing)
  if (!taken.has(candidate)) return candidate
  let n = 2
  while (taken.has(`${candidate}-${n}`)) n++
  return `${candidate}-${n}`
}

const TIPO_PREFIX: Record<'DIRECCION' | 'DEPARTAMENTO' | 'JEFATURA', string> = {
  DIRECCION: 'DIR',
  DEPARTAMENTO: 'DEP',
  JEFATURA: 'JEF',
}

export function nextUnidadId(
  tipo: 'DIRECCION' | 'DEPARTAMENTO' | 'JEFATURA',
  nombre: string,
  existingIds: Iterable<string>
): string {
  const base = `${TIPO_PREFIX[tipo]}-${slugCode(nombre, 8)}`
  return ensureUnique(base, existingIds)
}

export function nextServicioId(nombre: string, existingIds: Iterable<string>): string {
  return ensureUnique(`SRV-${slugCode(nombre, 10)}`, existingIds)
}

/** colaId interno; el prefijo de ticket (A, B…) sigue siendo campo visible */
export function nextColaId(
  sedeId: string,
  prefijoTicket: string,
  existingIds: Iterable<string>
): string {
  const sede = slugCode(sedeId.replace(/-/g, ''), 6)
  const pref = slugCode(prefijoTicket, 4)
  return ensureUnique(`COLA-${sede}-${pref}`, existingIds)
}

export function nextDeviceCode(
  tipo: 'TV' | 'KIOSCO',
  sedeId: string,
  etiqueta: string,
  existingCodes: Iterable<string>
): string {
  const sede = slugCode(sedeId.replace(/-/g, ''), 6)
  const tag = slugCode(etiqueta || tipo, 6)
  return ensureUnique(`${tipo}-${sede}-${tag}`, existingCodes)
}
