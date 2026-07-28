import { useEffect, useState } from 'react'
import type { IdentityDoc, IdentityVersionDoc, UiCopyDoc } from '@/types/cms'
import type { TicketTemplateDoc } from '@/types/ticket'
import { DEFAULT_IDENTITY, DEFAULT_TICKET_TEMPLATE } from '@/core'
import { fetchIdentityDraftOrCurrent, fetchIdentityVersions, fetchUiCopyAll } from '../api/cms'
import { fetchTicketTemplateAdmin } from '../api/ticket'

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

/** Identidad en edición: borrador si existe, si no la publicada. */
export function useIdentityAdmin(): LoadState<IdentityDoc> {
  return useAsyncCatalog<IdentityDoc>(fetchIdentityDraftOrCurrent, DEFAULT_IDENTITY)
}

export function useIdentityVersions(): LoadState<IdentityVersionDoc[]> {
  return useAsyncCatalog<IdentityVersionDoc[]>(fetchIdentityVersions, [])
}

export function useUiCopyAdmin(): LoadState<UiCopyDoc[]> {
  return useAsyncCatalog<UiCopyDoc[]>(fetchUiCopyAll, [])
}

export function useTicketTemplateAdmin(): LoadState<TicketTemplateDoc> {
  return useAsyncCatalog<TicketTemplateDoc>(fetchTicketTemplateAdmin, DEFAULT_TICKET_TEMPLATE)
}
