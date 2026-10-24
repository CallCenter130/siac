import { useEffect, useState } from 'react'

export type AsyncCatalogState<T> = {
  data: T
  loading: boolean
  error: string | null
  reload: () => void
}

/**
 * Carga asíncrona con recarga manual (`reload`).
 * El `loader` debe ser referencia estable (definido a nivel de módulo).
 * No incluir callbacks inline en dependencias — evita bucles de fetch.
 *
 * Recargas (`reload`) son soft: no ponen `loading=true` si ya hay datos,
 * para no desmontar paneles (p.ej. Matriz CC) ni re-disparar cargas hijas.
 */
export function useAsyncCatalog<T>(
  loader: () => Promise<T>,
  initial: T,
  enabled = true,
  clave = ''
): AsyncCatalogState<T> {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    let cancelled = false
    const softReload = tick > 0
    if (!softReload) {
      setLoading(true)
    }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loader estable a nivel de módulo
  }, [tick, enabled, clave])

  return {
    data,
    loading,
    error,
    reload: () => setTick((n) => n + 1),
  }
}
