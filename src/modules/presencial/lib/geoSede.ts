import type { Sede, SedeTipo } from '@/types/siac'

const RADIO_DEFAULT: Record<SedeTipo, number> = {
  CENTRAL: 1500,
  REGIONAL: 6000,
  DEPARTAMENTAL: 8000,
}

/** Distancia en metros entre dos puntos WGS84 (fórmula haversine). */
export function distanciaMetros(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function sedeTieneCoordenadas(sede: Pick<Sede, 'latitud' | 'longitud'> | undefined): boolean {
  if (!sede) return false
  const lat = Number(sede.latitud)
  const lng = Number(sede.longitud)
  return Number.isFinite(lat) && Number.isFinite(lng)
}

export function radioMetrosSede(sede: Pick<Sede, 'tipo' | 'radioMetros'>): number {
  const custom = Number(sede.radioMetros)
  if (Number.isFinite(custom) && custom > 0) return custom
  return RADIO_DEFAULT[sede.tipo] ?? 8000
}

export type ResultadoGeoSede =
  | { ok: true; distanciaMetros: number; radioMetros: number }
  | { ok: false; motivo: 'sin_coords' | 'lejos' | 'sin_sede'; distanciaMetros?: number; radioMetros?: number }

/** Comprueba si (lat,lng) está dentro del radio de la sede registrada en Mantenimiento. */
export function verificarCoordenadasSede(
  sede: Sede | undefined,
  lat: number,
  lng: number
): ResultadoGeoSede {
  if (!sede) return { ok: false, motivo: 'sin_sede' }
  if (!sedeTieneCoordenadas(sede)) return { ok: false, motivo: 'sin_coords' }
  const radio = radioMetrosSede(sede)
  const dist = distanciaMetros(lat, lng, Number(sede.latitud), Number(sede.longitud))
  if (dist <= radio) return { ok: true, distanciaMetros: dist, radioMetros: radio }
  return { ok: false, motivo: 'lejos', distanciaMetros: dist, radioMetros: radio }
}

/** Sede activa más cercana con coordenadas (útil para diagnóstico). */
export function sedeMasCercana(
  sedes: Sede[],
  lat: number,
  lng: number
): { sede: Sede; distanciaMetros: number } | null {
  let best: { sede: Sede; distanciaMetros: number } | null = null
  for (const s of sedes) {
    if (s.activo === false || !sedeTieneCoordenadas(s)) continue
    const d = distanciaMetros(lat, lng, Number(s.latitud), Number(s.longitud))
    if (!best || d < best.distanciaMetros) best = { sede: s, distanciaMetros: d }
  }
  return best
}
