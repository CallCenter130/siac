import { useEffect, useState } from 'react'
import type { IdentityDoc } from '@/types/cms'
import { fetchIdentity } from './identity'
import { applyIdentityTheme } from './theme'
import { DEFAULT_IDENTITY } from './defaults'

/**
 * Carga `identity/current` y aplica colores/tipografía como variables CSS en `:root`.
 * Se puede llamar en cualquier página (Kiosco, TV, Login, Mantenimiento); usar una sola vez
 * en el nodo raíz de rutas (`App.tsx`) evita refetch por página.
 */
export function useIdentity(): { identity: IdentityDoc; loading: boolean } {
  const [identity, setIdentity] = useState<IdentityDoc>(DEFAULT_IDENTITY)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchIdentity()
      .then((data) => {
        if (cancelled) return
        setIdentity(data)
        applyIdentityTheme(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { identity, loading }
}
