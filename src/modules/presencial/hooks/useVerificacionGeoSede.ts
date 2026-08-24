import { useEffect, useMemo, useRef, useState } from 'react'
import { DEVICE_GEO_ENABLED, DEVICE_GEO_STRICT } from '@/core'
import type { Sede } from '@/types/siac'
import {
  radioMetrosSede,
  sedeMasCercana,
  sedeTieneCoordenadas,
  verificarCoordenadasSede,
} from '../lib/geoSede'
import { logGeoAcceso, type GeoAccesoModulo } from '../lib/logGeoAcceso'

export type GeoSedeEstado =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok' }
  | { status: 'sin_coords'; sedeNombre: string }
  | { status: 'lejos'; sedeNombre: string }
  | { status: 'denegado' }
  | { status: 'error' }

export type GeoSedeOpts = {
  enabled?: boolean
  modulo?: GeoAccesoModulo
  deviceCode?: string
  actorEmail?: string
}

function leerPosicion(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Este navegador no soporta geolocalización'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 120000,
    })
  })
}

/**
 * Verifica que el navegador esté cerca de la sede (coordenadas en Mantenimiento → Sedes).
 * Complemento al gate ?d= — no reemplaza MAC ni código de dispositivo.
 * Distancia y coordenadas solo en geoAccessLog; la UI no las muestra.
 */
export function useVerificacionGeoSede(
  sedeId: string | undefined,
  sedes: Sede[],
  opts?: GeoSedeOpts
): GeoSedeEstado & { bloqueado: boolean } {
  const enabled = opts?.enabled !== false && DEVICE_GEO_ENABLED && Boolean(sedeId)
  const sede = useMemo(() => sedes.find((s) => s.sedeId === sedeId), [sedes, sedeId])
  const [estado, setEstado] = useState<GeoSedeEstado>({ status: 'idle' })
  const logRef = useRef<string>('')

  const registrar = (
    motivo: 'lejos' | 'denegado' | 'error' | 'sin_coords',
    extra?: Omit<
      Parameters<typeof logGeoAcceso>[0],
      'modulo' | 'motivo' | 'sedeId' | 'deviceCode' | 'actorEmail'
    >
  ) => {
    if (!enabled || !sedeId || !opts?.modulo) return
    const logKey = `${motivo}:${sedeId}`
    if (logRef.current === logKey) return
    logRef.current = logKey
    void logGeoAcceso({
      modulo: opts.modulo,
      sedeId,
      deviceCode: opts.deviceCode,
      actorEmail: opts.actorEmail,
      motivo,
      ...extra,
    })
  }

  useEffect(() => {
    if (!enabled) {
      setEstado({ status: 'idle' })
      return
    }
    if (!sede) {
      setEstado({ status: 'error' })
      registrar('error', { reason: 'Sede no encontrada en catálogo' })
      return
    }
    if (!sedeTieneCoordenadas(sede)) {
      setEstado({ status: 'sin_coords', sedeNombre: sede.nombre })
      registrar('sin_coords', { reason: `Sede ${sede.nombre} sin coordenadas` })
      return
    }

    let cancel = false
    setEstado({ status: 'loading' })
    void leerPosicion()
      .then((pos) => {
        if (cancel) return
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const accuracy = pos.coords.accuracy
        const r = verificarCoordenadasSede(sede, lat, lng)
        if (r.ok) {
          setEstado({ status: 'ok' })
          return
        }
        if (r.motivo === 'lejos') {
          const cerca = sedeMasCercana(sedes, lat, lng)
          setEstado({ status: 'lejos', sedeNombre: sede.nombre })
          registrar('lejos', {
            lat,
            lng,
            accuracy,
            distanciaMetros: r.distanciaMetros,
            radioMetros: r.radioMetros ?? radioMetrosSede(sede),
            sedeCercanaId:
              cerca && cerca.sede.sedeId !== sede.sedeId ? cerca.sede.sedeId : undefined,
          })
          return
        }
        setEstado({ status: 'sin_coords', sedeNombre: sede.nombre })
        registrar('sin_coords', { reason: `Coordenadas inválidas para ${sede.nombre}` })
      })
      .catch((err: unknown) => {
        if (cancel) return
        const code = err && typeof err === 'object' && 'code' in err ? Number((err as GeolocationPositionError).code) : 0
        if (code === 1) {
          setEstado({ status: 'denegado' })
          registrar('denegado', { reason: 'Permiso de ubicación denegado' })
          return
        }
        setEstado({ status: 'error' })
        registrar('error', {
          reason: err instanceof Error ? err.message : 'No se pudo obtener ubicación',
        })
      })
    return () => {
      cancel = true
    }
  }, [enabled, sede, sedeId, sedes, opts?.modulo, opts?.deviceCode, opts?.actorEmail])

  const bloqueado =
    enabled &&
    DEVICE_GEO_STRICT &&
    (estado.status === 'lejos' || estado.status === 'denegado' || estado.status === 'error')

  return { ...estado, bloqueado }
}
