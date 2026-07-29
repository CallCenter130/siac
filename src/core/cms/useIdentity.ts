import { useEffect, useState } from 'react'
import type { IdentityDoc } from '@/types/cms'
import { subscribeIdentity } from './identity'
import { applyIdentityTheme } from './theme'
import { DEFAULT_IDENTITY } from './defaults'

/**
 * Sigue `identity/current` en vivo y aplica colores/tipografía como variables CSS en `:root`.
 *
 * Es una suscripción, no una lectura puntual: al publicar desde Mantenimiento, las pantallas
 * abiertas (TV en sala, kiosco) se actualizan solas sin recargar el navegador. El listener de
 * Firestore es único por pestaña aunque varios componentes llamen a este hook.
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
