/**
 * Identidad documental alineada a ATUS (`KEY_ATUS = tipoId + número`).
 * Prefijos oficiales del UI ATUS: DUI- | RES- | DCA- | PAS-
 * @see docs/29 §16 · atus/atuSist.html · atus/Código.js buscarUsuario
 */

export type TipoDocumentoAtus = 'DUI-' | 'RES-' | 'DCA-' | 'PAS-'

export const TIPOS_DOCUMENTO_ATUS: ReadonlyArray<{
  value: TipoDocumentoAtus
  label: string
  hint: string
}> = [
  { value: 'DUI-', label: 'DUI', hint: 'Documento Único de Identidad' },
  { value: 'RES-', label: 'Residencia', hint: 'Carnet de Residencia' },
  { value: 'DCA-', label: 'DCA', hint: 'Documento Centroamericano' },
  { value: 'PAS-', label: 'Pasaporte', hint: 'Pasaporte' },
]

/** Normaliza el número: DUI → 9 dígitos; resto → trim mayúsculas sin espacios extremos. */
export function normalizarNumeroDocumento(tipo: TipoDocumentoAtus, raw: string): string {
  const trimmed = raw.trim()
  if (tipo === 'DUI-') {
    const digits = trimmed.replace(/\D/g, '')
    return digits.length >= 9 ? digits.slice(0, 9) : digits
  }
  return trimmed.replace(/\s+/g, '').toUpperCase()
}

export function construirKeyAtus(tipo: TipoDocumentoAtus, numeroNorm: string): string {
  return `${tipo}${numeroNorm}`
}

/** Heurística local: 9 dígitos (con/sin guion) o ráfaga PDF417 numérica larga → DUI. */
export function pareceDui(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  // PDF417 del DUI SV suele traer muchos dígitos; digitación manual = 9.
  if (digits.length === 9) return true
  if (digits.length >= 9 && !/[A-Za-z]/.test(raw.replace(/\s/g, ''))) return true
  return false
}

export function numeroDocumentoValido(tipo: TipoDocumentoAtus, numeroNorm: string): boolean {
  if (!numeroNorm) return false
  if (tipo === 'DUI-') return /^\d{9}$/.test(numeroNorm)
  // Residencia / DCA / pasaporte: al menos 5 caracteres alfanuméricos.
  return /^[A-Z0-9-]{5,20}$/i.test(numeroNorm)
}

export function etiquetaTipoDocumento(tipo: TipoDocumentoAtus): string {
  return TIPOS_DOCUMENTO_ATUS.find((t) => t.value === tipo)?.label || tipo
}
