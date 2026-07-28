/**
 * Modo mantenimiento del sistema (F0.11) — `config/systemStatus`, lectura pública.
 * Sondeo corto (30s) porque Kiosco/TV/Login pueden quedar montados horas.
 * @see docs/07-roadmap-fases.md
 */
import { doc, getDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { SystemStatusDoc } from '@/types/ops'
import { getSiacFirestore } from './firebase'

export const DEFAULT_SYSTEM_STATUS: SystemStatusDoc = {
  enabled: false,
  mensaje: 'El sistema se encuentra en mantenimiento. Intenta de nuevo en unos minutos.',
}

const TTL_MS = 30 * 1000

let memoryCache: { data: SystemStatusDoc; fetchedAt: number } | null = null
let inflight: Promise<SystemStatusDoc> | null = null

async function fetchSystemStatusFromFirestore(): Promise<SystemStatusDoc> {
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'config', 'systemStatus'))
    if (!snap.exists()) return DEFAULT_SYSTEM_STATUS
    const data = snap.data()
    return {
      enabled: data.enabled === true,
      mensaje: typeof data.mensaje === 'string' && data.mensaje ? data.mensaje : DEFAULT_SYSTEM_STATUS.mensaje,
      updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    }
  } catch {
    return DEFAULT_SYSTEM_STATUS
  }
}

export async function fetchSystemStatus(opts?: { force?: boolean }): Promise<SystemStatusDoc> {
  const now = Date.now()
  if (!opts?.force && memoryCache && now - memoryCache.fetchedAt < TTL_MS) {
    return memoryCache.data
  }
  if (inflight) return inflight
  inflight = fetchSystemStatusFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: Date.now() }
    inflight = null
    return data
  })
  return inflight
}

export function invalidateSystemStatusCache(): void {
  memoryCache = null
}

/** Consulta `config/systemStatus` al montar y cada 30s (para reflejar el toggle de ROOT sin recargar). */
export function useSystemStatus(): { status: SystemStatusDoc; loading: boolean } {
  const [status, setStatus] = useState<SystemStatusDoc>(DEFAULT_SYSTEM_STATUS)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = (force = false) => {
      fetchSystemStatus({ force })
        .then((data) => {
          if (!cancelled) setStatus(data)
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }
    load()
    const interval = window.setInterval(() => load(true), TTL_MS)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  return { status, loading }
}
