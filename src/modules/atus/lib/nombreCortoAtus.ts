/**
 * Nombre que puede leer el kiosco sin sesión.
 * Primer nombre y la inicial del primer apellido. El nombre completo queda en `ciudadanos`.
 */

export function nombreCortoAtus(nombres: string, apellidos: string): string {
  const nombre = String(nombres || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)[0] || ''
  const apellido = String(apellidos || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)[0] || ''
  const corto = apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre
  return corto.slice(0, 40)
}
