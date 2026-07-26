/**
 * Gate TV/Kiosco por dispositivo.
 * false = libre hasta preproducción (acordado F0.5d).
 * Activar en preprod: true + devices activos con ?d=CODIGO
 */
export const DEVICE_GATE_ENABLED = false

export function deviceLinkPath(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  const path = tipo === 'TV' ? '/tv' : '/kiosco'
  return `${path}?d=${encodeURIComponent(deviceCode)}`
}

export function deviceAbsoluteLink(tipo: 'TV' | 'KIOSCO', deviceCode: string): string {
  if (typeof window === 'undefined') return deviceLinkPath(tipo, deviceCode)
  return `${window.location.origin}${deviceLinkPath(tipo, deviceCode)}`
}
