/**
 * Lectura del PDF417 / digitación del DUI (doc 28).
 * Solo se persisten DUI + nombre; el resto del PDF417 vive en memoria para auto-registro ATUS.
 */
export interface DatosDuiPdf417 {
  dui: string
  nombres?: string
  apellidos?: string
  /** Nombre completo listo para mostrar / ATUS. */
  nombreCompleto?: string
  fechaNacimiento?: string
  sexo?: string
  /** true = hay campos suficientes para intentar alta automática en ATUS. */
  suficientesParaAtus: boolean
  /** Cadena cruda (solo en memoria; no se escribe en Firestore). */
  crudo: string
}

const CAMPOS_MINIMOS_ATUS = ['dui', 'nombres', 'apellidos'] as const

/** Extrae 9 dígitos de DUI de digitación o de una ráfaga de lector. */
export function normalizarDui(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length >= 9) return digits.slice(0, 9)
  return digits
}

export function duiValido(dui: string): boolean {
  return /^\d{9}$/.test(dui)
}

/**
 * Interpreta la ráfaga del lector PDF417 de El Salvador.
 * Formatos reales varían; se aceptan separadores comunes (| , ; tab, LF) y se arma
 * nombre completo si hay al menos nombres + apellidos.
 */
export function parsearDuiLector(raw: string): DatosDuiPdf417 {
  const crudo = raw.trim()
  const dui = normalizarDui(crudo)

  // Partes no numéricas (nombres) separadas por delimitadores típicos del PDF417.
  const partes = crudo
    .split(/[\n\r|;,\t]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 1 && !/^\d[\d-]*$/.test(p))

  let nombres: string | undefined
  let apellidos: string | undefined
  let fechaNacimiento: string | undefined
  let sexo: string | undefined

  if (partes.length >= 2) {
    // Convención frecuente: apellidos primero, luego nombres.
    apellidos = partes[0]
    nombres = partes[1]
  } else if (partes.length === 1) {
    nombres = partes[0]
  }

  // Fecha tipo dd/mm/yyyy o yyyy-mm-dd en la cadena.
  const fechaMatch = crudo.match(/\b(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}[/-]\d{2}[/-]\d{2})\b/)
  if (fechaMatch) fechaNacimiento = fechaMatch[1]

  const sexoMatch = crudo.match(/\b([MF])\b/i)
  if (sexoMatch) sexo = sexoMatch[1].toUpperCase()

  const nombreCompleto = [nombres, apellidos].filter(Boolean).join(' ').trim() || undefined

  const suficientesParaAtus = Boolean(
    duiValido(dui) && nombres && apellidos && nombres.length >= 2 && apellidos.length >= 2
  )

  return {
    dui,
    nombres,
    apellidos,
    nombreCompleto,
    fechaNacimiento,
    sexo,
    suficientesParaAtus,
    crudo,
  }
}

export { CAMPOS_MINIMOS_ATUS }
