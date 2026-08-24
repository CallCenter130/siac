/**
 * Gate TV/Kiosco por dispositivo.
 * Por defecto **activo** (S). Desactivar solo en desarrollo: VITE_DEVICE_GATE_ENABLED=N
 * @see docs/23 §9 · TRACKING preproducción
 */
export const DEVICE_GATE_ENABLED =
  String(import.meta.env.VITE_DEVICE_GATE_ENABLED ?? 'S').toUpperCase() === 'S'

/** Verificación GPS vs coordenadas de sede (Mantenimiento → Sedes). */
export const DEVICE_GEO_ENABLED =
  String(import.meta.env.VITE_DEVICE_GEO_ENABLED ?? (DEVICE_GATE_ENABLED ? 'S' : 'N')).toUpperCase() === 'S'

/** En producción bloquea si GPS está lejos; en dev solo avisa salvo VITE_DEVICE_GEO_STRICT=S. */
export const DEVICE_GEO_STRICT =
  import.meta.env.VITE_DEVICE_GEO_STRICT != null
    ? String(import.meta.env.VITE_DEVICE_GEO_STRICT).toUpperCase() === 'S'
    : import.meta.env.PROD

export function deviceLinkPath(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  const path = tipo === 'TV' ? '/tv' : '/kiosco'
  return `${path}?d=${encodeURIComponent(deviceCode)}`
}

export function deviceAbsoluteLink(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  if (typeof window === 'undefined') return deviceLinkPath(tipo, deviceCode)
  return `${window.location.origin}${deviceLinkPath(tipo, deviceCode)}`
}
