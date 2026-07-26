import { useEffect, useState } from 'react'
import type { ListaMaestraDoc, ListasMeta, Sede } from '@/types/siac'
import { fetchListasMaestras, fetchListasMeta, fetchSedes } from '../api/catalog'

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
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error al cargar')
        }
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

const loadSedes = () => fetchSedes()
const loadMeta = () => fetchListasMeta()
const loadListas = () => fetchListasMaestras()

export function useSedes() {
  return useAsyncCatalog<Sede[]>(loadSedes, [])
}

export function useListasMeta() {
  return useAsyncCatalog<ListasMeta | null>(loadMeta, null)
}

export function useListasMaestras() {
  return useAsyncCatalog<ListaMaestraDoc[]>(loadListas, [])
}
