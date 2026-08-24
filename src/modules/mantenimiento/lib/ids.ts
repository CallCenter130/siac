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

/**
 * Clave para unificar Dirección Administrativa, Ejecutiva, DGE, etc.
 * Quita el prefijo DIRECCIÓN / DIRECCIÓN GENERAL DE y aplana sinónimos cortos.
 */
export function claveNombreDireccion(nombre: string): string {
  let s = normalizarNombreUnidad(nombre)
  s = s.replace(/^DIRECCION GENERAL DE /, '')
  s = s.replace(/^DIRECCION DE /, '')
  s = s.replace(/^DIRECCION /, '')
  return SINONIMO_DIRECCION[s] || s
}

const PARTICULAS_TITULO = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'o', 'u', 'al', 'a'])

/** Siglas reales; no usar “cualquier palabra corta en mayúsculas” (EMPLEO, LEGAL, VICE…). */
const ACRONIMOS_TITULO = new Set([
  'RNCAM',
  'DTIC',
  'TIC',
  'TICS',
  'UCP',
  'IET',
  'CSSO',
  'ATUS',
  'MTPS',
  'SIAC',
  'STT',
  'DGE',
  'DGT',
  'DGIT',
  'DGPS',
  'DUI',
  'ISSS',
])

/**
 * Presentación uniforme: `DIRECCIÓN GENERAL DE EMPLEO` y `Dirección General de EMPLEO`
 * → `Dirección General de Empleo`. Listas maestras siguen guardándose en mayúsculas.
 */
export function tituloNombreUnidad(nombre: string): string {
  const raw = nombre.trim()
  if (!raw) return raw
  return raw
    .split(/\s+/)
    .map((w, i) => {
      const clave = stripDiacritics(w).toUpperCase()
      if (ACRONIMOS_TITULO.has(clave)) return clave
      const lower = w.toLocaleLowerCase('es')
      if (i > 0 && PARTICULAS_TITULO.has(lower)) return lower
      return lower.charAt(0).toLocaleUpperCase('es') + lower.slice(1)
    })
    .join(' ')
}

const SINONIMO_DIRECCION: Record<string, string> = {
  TIC: 'TECNOLOGIAS DE LA INFORMACION Y COMUNICACION',
  TICS: 'TECNOLOGIAS DE LA INFORMACION Y COMUNICACION',
  DTIC: 'TECNOLOGIAS DE LA INFORMACION Y COMUNICACION',
  RNCAM: 'REGISTRO NACIONAL DE LA CARRERA ADMINISTRATIVA MUNICIPAL',
  'CARRERA ADMINISTRATIVA MUNICIPAL':
    'REGISTRO NACIONAL DE LA CARRERA ADMINISTRATIVA MUNICIPAL',
  UCP: 'COMPRA PUBLICAS',
  'COMPRAS PUBLICAS': 'COMPRA PUBLICAS',
  'UNIDAD DE COMPRA PUBLICAS': 'COMPRA PUBLICAS',
  'UNIDAD DE COMPRAS PUBLICAS': 'COMPRA PUBLICAS',
  IET: 'INSTITUTO DE ESTUDIO DEL TRABAJO',
  'INSTITUDO DE ESTUDIO DEL TRABAJO': 'INSTITUTO DE ESTUDIO DEL TRABAJO',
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

const TIPO_PREFIX: Record<'DIRECCION' | 'DEPARTAMENTO' | 'JEFATURA' | 'OFICINA', string> = {
  DIRECCION: 'DIR',
  DEPARTAMENTO: 'DEP',
  JEFATURA: 'JEF',
  OFICINA: 'OFI',
}

export function nextUnidadId(
  tipo: 'DIRECCION' | 'DEPARTAMENTO' | 'JEFATURA' | 'OFICINA',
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

/** Siguiente letra libre para ticket (salta I y O). */
export function nextPrefijoTicket(existing: Iterable<string>): string {
  const used = new Set(
    [...existing].map((p) => p.trim().toUpperCase()).filter(Boolean)
  )
  for (const letter of 'ABCDEFGHJKLMNPQRSTUVWXYZ') {
    if (!used.has(letter)) return letter
  }
  let n = 2
  while (used.has(`Z${n}`)) n++
  return `Z${n}`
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
