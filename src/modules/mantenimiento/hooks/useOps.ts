import { useEffect, useState } from 'react'
import type { AuditLogEntry } from '@/types/ops'
import { fetchAuditLog } from '../api/ops'

type LoadState<T> = {
  data: T
  loading: boolean
  error: string | null
  reload: () => void
}

function useAsyncCatalog<T>(loader: () => Promise<T>, initial: T): LoadState<T> {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    loader()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tick, loader])

  return {
    data,
    loading,
    error,
    reload: () => setTick((n) => n + 1),
  }
}

/** Últimas 200 entradas del historial de auditoría. Solo ROOT/AUDITOR (rules). */
export function useAuditLog(): LoadState<AuditLogEntry[]> {
  return useAsyncCatalog<AuditLogEntry[]>(() => fetchAuditLog(200), [])
}
