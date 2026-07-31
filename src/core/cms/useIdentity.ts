import { useEffect, useState } from 'react'
import type { IdentityDoc } from '@/types/cms'
import { subscribeIdentity } from './identity'
import { applyIdentityTheme } from './theme'
import { DEFAULT_IDENTITY } from './defaults'

/**
 * Aplica colores/tipografía como variables CSS en `:root`.
 *
 * F0.12: en producción prefiere `/identity.json` (Hosting, 0 lecturas FS) con soft-refresh;
 * si no hay JSON, cae a `onSnapshot(identity/current)`. En dev usa Firestore para ver el CMS
 * en vivo. Overrides: `?identityStatic=1` / `?identityFs=1`.
 */
export function useIdentity(): { identity: IdentityDoc; loading: boolean } {
  const [identity, setIdentity] = useState<IdentityDoc>(DEFAULT_IDENTITY)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stop = subscribeIdentity((data) => {
      setIdentity(data)
      applyIdentityTheme(data)
      setLoading(false)
    })
    return stop
  }, [])

  return { identity, loading }
}
