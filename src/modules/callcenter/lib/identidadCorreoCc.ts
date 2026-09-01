/**
 * Identidad por correo (Buzones / CORREOS) — sin dependencias GAS.
 */

/** Límite `casos.keyAtus` en firestore.rules. */
const KEY_ATUS_MAX = 48

export function correoValidoCc(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim())
}

export function normalizarCorreoCc(raw: string): string {
  return String(raw || '').trim().toLowerCase()
}

function hash8Correo(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(16).padStart(8, '0').slice(0, 8).toUpperCase()
}

/**
 * KEY de padrón para contacto solo-correo.
 * `MAIL-user@dominio` si cabe en 48; si no, compacto + hash.
 */
export function construirKeyMail(correo: string): string | null {
  const email = normalizarCorreoCc(correo)
  if (!correoValidoCc(email) || email.includes('/')) return null
  const full = `MAIL-${email}`.toUpperCase()
  if (full.length <= KEY_ATUS_MAX) return full
  const compact = email.replace(/[^a-z0-9]/g, '').toUpperCase()
  const h = hash8Correo(email)
  const room = KEY_ATUS_MAX - 'MAIL-'.length - h.length
  return `MAIL-${compact.slice(0, Math.max(1, room))}${h}`
}

export function esKeyMail(keyAtus: string): boolean {
  return /^MAIL-/i.test(keyAtus.trim())
}

/** Identidad mínima para Finalizar gestión (teléfono, DUI, o correo en buzones). */
export function identificadoCapturaCc(input: {
  anonimo: boolean
  tieneFicha: boolean
  telefono: string
  numeroDoc: string
  correo: string
  canalAceptaCorreo: boolean
}): boolean {
  if (input.anonimo || input.tieneFicha) return true
  if (String(input.telefono || '').trim() || String(input.numeroDoc || '').trim()) return true
  return input.canalAceptaCorreo && correoValidoCc(input.correo)
}
