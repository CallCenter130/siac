/**
 * Aplica `identity/current` como variables CSS en vivo (theming sin rebuild).
 * @see docs/08-modulo-identidad-institucional.md §2.5
 */
import type { IdentityDoc, IdentityFontFamily } from '@/types/cms'

/** '#111E60' → '17 30 96' (triplete para `rgb(var(--x) / <alpha-value>)` de Tailwind). */
export function hexToRgbTriplet(hex: string | undefined): string | null {
  if (!hex) return null
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const int = parseInt(m[1], 16)
  const r = (int >> 16) & 255
  const g = (int >> 8) & 255
  const b = int & 255
  return `${r} ${g} ${b}`
}

function buildFontStack(font: IdentityFontFamily | undefined, fallback: string): string {
  if (!font?.family) return fallback
  const parts = [font.family.includes(' ') ? `'${font.family}'` : font.family, ...(font.fallbacks || [])]
  return parts.join(', ')
}

const GOOGLE_FONT_LINK_IDS = {
  principal: 'cms-font-principal',
  secundaria: 'cms-font-secundaria',
} as const

function ensureGoogleFontLink(id: string, href: string | undefined) {
  if (typeof document === 'undefined') return
  const existing = document.getElementById(id) as HTMLLinkElement | null
  if (!href) {
    existing?.remove()
    return
  }
  if (existing) {
    if (existing.href !== href) existing.href = href
    return
  }
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

const COLOR_VAR_BY_TOKEN: Record<keyof IdentityDoc['colores'], string> = {
  primario: '--mtps-navy',
  secundario: '--mtps-navy-mid',
  apoyo: '--mtps-accent',
  confirmacion: '--mtps-success',
  advertencia: '--mtps-warning',
  error: '--mtps-danger',
  informacion: '--mtps-info',
  prioridad: '--mtps-priority',
}

/** Inyecta colores/tipografía del doc de Identidad publicado en `:root`. No toca neutros (ink/mist/line/paper). */
export function applyIdentityTheme(identity: IdentityDoc): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  for (const [token, cssVar] of Object.entries(COLOR_VAR_BY_TOKEN) as [
    keyof IdentityDoc['colores'],
    string,
  ][]) {
    const triplet = hexToRgbTriplet(identity.colores?.[token]?.hex)
    if (triplet) root.style.setProperty(cssVar, triplet)
  }

  root.style.setProperty(
    '--mtps-font-principal',
    buildFontStack(identity.tipografia?.principal, "'Libre Baskerville', Georgia, serif")
  )
  root.style.setProperty(
    '--mtps-font-secundaria',
    buildFontStack(identity.tipografia?.secundaria, "'Source Sans 3', 'Segoe UI', system-ui, sans-serif")
  )

  ensureGoogleFontLink(GOOGLE_FONT_LINK_IDS.principal, identity.tipografia?.principal?.googleFontsUrl)
  ensureGoogleFontLink(GOOGLE_FONT_LINK_IDS.secundaria, identity.tipografia?.secundaria?.googleFontsUrl)
}
