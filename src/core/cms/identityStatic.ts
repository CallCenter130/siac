/**
 * F0.12 — espejo estático de identidad en Hosting (`/identity.json`).
 * HTTP Hosting no cuenta como lectura Firestore; Firestore sigue siendo la fuente
 * de verdad del editor (Mantenimiento → Identidad).
 */
import type { IdentityDoc } from '@/types/cms'

export const IDENTITY_STATIC_URL = '/identity.json'

/** Soft-refresh del JSON estático (solo HTTP). */
export const IDENTITY_STATIC_REFRESH_MS = 5 * 60 * 1000

/**
 * ¿Usar Hosting en vez de `onSnapshot(identity/current)`?
 * - Producción: sí (0 lecturas FS de identidad) si el archivo responde.
 * - Dev: no por defecto (el CMS debe verse en vivo sin redeploy).
 * - Overrides: `?identityStatic=1` fuerza estático · `?identityFs=1` fuerza Firestore.
 */
export function shouldPreferStaticIdentity(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search)
    if (q.get('identityFs') === '1') return false
    if (q.get('identityStatic') === '1') return true
  } catch {
    // ignore
  }
  return !import.meta.env.DEV
}

/** Descarga el JSON publicado para colocarlo en `public/identity.json` o disparar el sync de Hosting. */
export function downloadIdentityJson(doc: IdentityDoc, filename = 'identity.json'): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
