/**
 * Gate TV/Kiosco por dispositivo.
 * Activar en preprod/prod: VITE_DEVICE_GATE_ENABLED=S + devices activos con ?d=CODIGO
 * @see docs/23 §9 · TRACKING preproducción
 */
export const DEVICE_GATE_ENABLED =
  String(import.meta.env.VITE_DEVICE_GATE_ENABLED || 'N').toUpperCase() === 'S'

export function deviceLinkPath(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  const path = tipo === 'TV' ? '/tv' : '/kiosco'
  return `${path}?d=${encodeURIComponent(deviceCode)}`
}

export function deviceAbsoluteLink(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  if (typeof window === 'undefined') return deviceLinkPath(tipo, deviceCode)
  return `${window.location.origin}${deviceLinkPath(tipo, deviceCode)}`
}
