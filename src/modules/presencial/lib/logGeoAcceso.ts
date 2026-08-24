import { addDoc, collection } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'

export type GeoAccesoModulo = 'TV' | 'KIOSCO' | 'VENTANILLA'
export type GeoAccesoMotivo = 'lejos' | 'denegado' | 'error' | 'sin_coords'

export type GeoAccesoLogInput = {
  modulo: GeoAccesoModulo
  motivo: GeoAccesoMotivo
  sedeId: string
  deviceCode?: string
  actorEmail?: string
  lat?: number
  lng?: number
  accuracy?: number
  distanciaMetros?: number
  radioMetros?: number
  sedeCercanaId?: string
  reason?: string
}

/**
 * Registra intento de acceso con ubicación (solo auditoría — nunca mostrar al operador).
 * Best-effort: no interrumpe la UI si Firestore rechaza la escritura.
 */
export async function logGeoAcceso(input: GeoAccesoLogInput): Promise<void> {
  const entry = {
    ts: new Date().toISOString(),
    modulo: input.modulo,
    motivo: input.motivo,
    sedeId: input.sedeId.trim(),
    ...(input.deviceCode ? { deviceCode: input.deviceCode.trim() } : {}),
    ...(input.actorEmail ? { actorEmail: input.actorEmail.trim().toLowerCase() } : {}),
    ...(Number.isFinite(input.lat) ? { lat: input.lat } : {}),
    ...(Number.isFinite(input.lng) ? { lng: input.lng } : {}),
    ...(Number.isFinite(input.accuracy) ? { accuracy: input.accuracy } : {}),
    ...(Number.isFinite(input.distanciaMetros) ? { distanciaMetros: input.distanciaMetros } : {}),
    ...(Number.isFinite(input.radioMetros) ? { radioMetros: input.radioMetros } : {}),
    ...(input.sedeCercanaId ? { sedeCercanaId: input.sedeCercanaId } : {}),
    ...(input.reason ? { reason: input.reason.slice(0, 500) } : {}),
  }

  if (!import.meta.env.PROD) {
    console.warn('[SIAC geo]', entry)
  }

  try {
    await addDoc(collection(getSiacFirestore(), 'geoAccessLog'), entry)
  } catch {
    // Auditoría best-effort
  }
}
