import { useIdentity } from '@/core'

type MtpsLogoProps = {
  /** Clases de tamaño del <img> (ej. h-10). Mín. digital manual: ~85×103 px vertical; horizontal más ancho. */
  className?: string
  /**
   * light — emblema positivo (navy) sobre blanco / gris 10% (manual).
   * dark — header navy: placa blanca + logo positivo (no invertir colores).
   */
  variant?: 'light' | 'dark'
}

const FALLBACK_LOGO_URL = '/brand/logo-mtps-completo.webp'

/**
 * Logo institucional — URL desde `identity/current` (Mantenimiento → Identidad),
 * con fallback al asset local del Manual de marca GOES si el CMS aún no lo define.
 * @see src/core/cms/identity.ts
 */
export function MtpsLogo({ className = 'h-12', variant = 'light' }: MtpsLogoProps) {
  const { identity } = useIdentity()
  const logo = identity.logos.imagotipoHorizontal
  const src = logo?.url || FALLBACK_LOGO_URL
  const alt = identity.nombreOficial || 'Ministerio de Trabajo — Gobierno de El Salvador'

  const img = (
    <img
      src={src}
      alt={alt}
      className={`${className} w-auto max-w-[min(100%,20rem)] object-contain object-left`}
      decoding="async"
      style={{
        paddingTop: logo?.margenTopPx || 0,
        paddingBottom: logo?.margenBottomPx || 0,
        paddingLeft: logo?.margenLeftPx || 0,
        paddingRight: logo?.margenRightPx || 0,
        filter: logo?.invertir ? 'invert(1)' : undefined,
      }}
    />
  )

  // Placa de fondo detrás del logo — configurable desde Identidad → Marca (fondoVisible/fondoColor).
  // Por defecto true en imagotipoHorizontal (placa blanca sobre el header navy); si se apaga, solo
  // queda el logo (transparente) sobre el fondo real de la página.
  if (variant === 'dark' && logo?.fondoVisible) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-sm p-1 shadow-sm"
        style={{ backgroundColor: logo?.fondoColor || '#FFFFFF' }}
      >
        {img}
      </span>
    )
  }

  return img
}
