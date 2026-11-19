/**
 * Gestiones del ATUS legado por KEY_ATUS, vía Web App SIAC (`historialAtus`).
 * Reutilizable por Ventanilla y Call Center. Nunca lanza: si ATUS no responde,
 * devuelve estado `error` con aviso y el historial sigue con lo de SIAC.
 */
import { siacApiPost, siacGasConfigured, siacGasToken } from '@/core/siacGasClient'
import { CacheSesion } from '../lib/cacheSesion'
import {
  AVISO_ATUS_NO_CONFIGURADO,
  AVISO_ATUS_NO_RESPONDE,
  keyConsultableEnAtus,
  normalizarGestionesAtus,
  type EstadoFuenteAtus,
  type GestionAtusLegado,
} from '../lib/historialUnificado'

export type ResultadoHistorialAtus = {
  estado: EstadoFuenteAtus
  gestiones: GestionAtusLegado[]
  total: number
  truncado: boolean
  aviso?: string
}

/**
 * 10 min en memoria de la pestaña (el Web App además cachea 10 min por KEY).
 * No va a sessionStorage: trae comentarios y datos de la gestión (PII).
 */
const cache = new CacheSesion<ResultadoHistorialAtus>({
  prefijo: 'siac.histAtus.',
  ttlMs: 10 * 60 * 1000,
})

const TIMEOUT_MS = 12_000

export function invalidarHistorialAtus(keyAtus: string) {
  cache.delete(keyAtus.trim().toUpperCase())
}

export async function fetchGestionesAtusLegado(
  keyAtus: string,
  opts: { forzar?: boolean } = {}
): Promise<ResultadoHistorialAtus> {
  const key = keyAtus.trim().toUpperCase()
  if (!keyConsultableEnAtus(key)) {
    return { estado: 'omitido', gestiones: [], total: 0, truncado: false }
  }
  if (!opts.forzar) {
    const hit = cache.get(key)
    if (hit) return hit
  }
  if (!siacGasConfigured()) {
    return {
      estado: 'no_configurado',
      gestiones: [],
      total: 0,
      truncado: false,
      aviso: AVISO_ATUS_NO_CONFIGURADO,
    }
  }
  try {
    const token = siacGasToken()
    const data = await siacApiPost<{
      success?: boolean
      configurado?: boolean
      message?: string
      gestiones?: unknown
      total?: number
      truncado?: boolean
    }>(
      {
        action: 'historialAtus',
        ...(token ? { token } : {}),
        keyAtus: key,
        ...(opts.forzar ? { sinCache: '1' } : {}),
      },
      TIMEOUT_MS
    )
    if (!data || data.success !== true) {
      // No configurado no se cachea largo: puede habilitarse en cualquier momento.
      return {
        estado: data && data.configurado === false ? 'no_configurado' : 'error',
        gestiones: [],
        total: 0,
        truncado: false,
        aviso: data && data.configurado === false ? AVISO_ATUS_NO_CONFIGURADO : AVISO_ATUS_NO_RESPONDE,
      }
    }
    const gestiones = normalizarGestionesAtus(data.gestiones)
    const out: ResultadoHistorialAtus = {
      estado: 'ok',
      gestiones,
      total: Number(data.total) || gestiones.length,
      truncado: data.truncado === true,
    }
    cache.set(key, out)
    return out
  } catch {
    return { estado: 'error', gestiones: [], total: 0, truncado: false, aviso: AVISO_ATUS_NO_RESPONDE }
  }
}
