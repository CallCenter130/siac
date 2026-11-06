/**
 * Ficha de visitante: funciones puras (sin Firestore).
 * Las reexporta `api/ciudadanos.ts`. La pantalla no cambia.
 */

export type SexoHm = 'H' | 'M'

/** Una letra sola (con o sin punto) es la inicial del nombre corto, no un apellido. */
export function esApellidoIncompleto(apellidos: string): boolean {
  return /^[A-Z]\.?$/.test(String(apellidos || '').trim().toUpperCase())
}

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

/**
 * Nombres y apellidos para precargar el formulario desde un nombre que puede ser corto
 * («JUAN P.»). Si el último elemento es una inicial, no se inventa un apellido.
 */
export function partirNombreParaFormulario(nombre: string): { nombres: string; apellidos: string } {
  const parts = nombre
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length >= 2 && esApellidoIncompleto(parts[parts.length - 1])) {
    return { nombres: parts.slice(0, -1).join(' '), apellidos: '' }
  }
  return partirNombreCompleto(nombre)
}

export type FichaComparable = {
  nombres?: string
  apellidos?: string
  tipoDoc?: string
  docNorm?: string
  sexo?: string
  telefono?: string
  correo?: string
  caracteristica?: string
  paisId?: string
  fechaNacimiento?: string
  estadoCivil?: string
  departamento?: string
  municipio?: string
  distrito?: string
  geoId?: string
  direccion?: string
  areaServicio?: string
}

const CAMPOS_IDENTIDAD = ['nombres', 'apellidos', 'tipoDoc', 'docNorm'] as const
const CAMPOS_DATOS = [
  'sexo',
  'telefono',
  'correo',
  'caracteristica',
  'paisId',
  'fechaNacimiento',
  'estadoCivil',
  'departamento',
  'municipio',
  'distrito',
  'geoId',
  'direccion',
  'areaServicio',
] as const

export type CambioFicha = {
  /** Algún campo de la ficha es distinto. Si es falso no se escribe nada. */
  cambia: boolean
  /** Cambia un campo de identidad que ya tenía valor: exige ticket. */
  identidadCambia: boolean
  campos: string[]
}

function norm(v: string | undefined): string {
  return String(v ?? '').trim()
}

/**
 * Compara la ficha guardada con la que se quiere guardar.
 * Completar un campo vacío o cambiar contactos no es cambio de identidad.
 */
export function clasificarCambioFicha(prev: FichaComparable, next: FichaComparable): CambioFicha {
  const campos: string[] = []
  let identidadCambia = false
  for (const c of CAMPOS_IDENTIDAD) {
    if (norm(prev[c]) !== norm(next[c])) {
      campos.push(c)
      if (norm(prev[c]) !== '') identidadCambia = true
    }
  }
  for (const c of CAMPOS_DATOS) {
    if (norm(prev[c]) !== norm(next[c])) campos.push(c)
  }
  return { cambia: campos.length > 0, identidadCambia, campos }
}

export type PlanFicha =
  | { accion: 'ninguna' }
  | { accion: 'crear'; identidadCambia: false; motivo: string }
  | { accion: 'actualizar'; identidadCambia: boolean; motivo: string }

export const MENSAJE_TICKET_IDENTIDAD =
  'Cambiar nombres o apellidos de una ficha existente requiere ticket SIAC-AAAA-MM-NNNN'

/**
 * Decide qué escribir al guardar la ficha. Asignar un servicio pasa por aquí con la ficha
 * ya guardada: si nada cambió, no se escribe. El ticket solo hace falta si cambia un campo
 * de identidad que ya tenía valor.
 */
export function planificarEscrituraFicha(
  prev: FichaComparable | null,
  next: FichaComparable,
  ticketValido: boolean
): PlanFicha {
  if (!prev) return { accion: 'crear', identidadCambia: false, motivo: 'alta en ventanilla' }
  const cambio = clasificarCambioFicha(prev, next)
  if (!cambio.cambia) return { accion: 'ninguna' }
  if (cambio.identidadCambia && !ticketValido) throw new Error(MENSAJE_TICKET_IDENTIDAD)
  return {
    accion: 'actualizar',
    identidadCambia: cambio.identidadCambia,
    motivo: cambio.identidadCambia ? 'corrección en ventanilla' : 'completar ficha en ventanilla',
  }
}
