import { useCallback, useEffect, useState } from 'react'
import { fetchUiCopyMap } from './uiCopy'
import { DEFAULT_UI_COPY } from './defaults'

export type TFunction = (clave: string, fallback?: string) => string

/**
 * Carga `uiCopy/*` y expone `t(clave, fallback)` para textos institucionales editables.
 * Si Firestore falla o la clave no existe, usa `fallback` (o `DEFAULT_UI_COPY[clave]`).
 */
export function useUiCopy(): { t: TFunction; loading: boolean } {
  const [map, setMap] = useState<Record<string, string>>(DEFAULT_UI_COPY)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchUiCopyMap()
      .then((data) => {
        if (!cancelled) setMap(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const t = useCallback<TFunction>(
    (clave, fallback) => map[clave] ?? fallback ?? DEFAULT_UI_COPY[clave] ?? clave,
    [map]
  )

  return { t, loading }
}
