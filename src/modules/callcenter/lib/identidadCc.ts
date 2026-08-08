/**
 * Identidad CallCenter: documento ATUS, TEL- (últimos 8 dígitos) o anónimo.
 * Espejo del CRM GAS (`buildKeyFromPhone_`) — sin OTP.
 */

/** Normaliza teléfono SV: solo dígitos, últimos 8. */
export function normalizarTelefonoCc(raw: string): string {
  return String(raw || '')
    .replace(/\D/g, '')
    .slice(-8)
}

/** KEY_ATUS telefónica: `TEL-` + 7–8 dígitos. */
export function construirKeyTel(telefono: string): string | null {
  const digits = normalizarTelefonoCc(telefono)
  if (digits.length < 7) return null
  return `TEL-${digits}`
}

export function esKeyTel(keyAtus: string): boolean {
  return /^TEL-\d{7,8}$/i.test(keyAtus.trim())
}

export const CC_TIPOS_CONTACTO = [
  'TRABAJADOR',
  'EMPLEADOR',
  'PARTICULAR',
  'ESTUDIANTE',
] as const

export type CcTipoContacto = (typeof CC_TIPOS_CONTACTO)[number]
