/**
 * Provider del switch de ficha personal — un `onSnapshot` compartido sobre `config/fichaPersonal`.
 */
import { doc, onSnapshot } from 'firebase/firestore'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSiacFirestore, hasFirebaseConfig } from './firebase'
import {
  DEFAULT_FICHA_PERSONAL_CONFIG,
  mapFichaPersonalConfig,
  rememberFichaPersonalConfig,
} from './fichaPersonalConfig'
import { FichaPersonalConfigContext } from './fichaPersonalConfigContext'

export function FichaPersonalConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState(DEFAULT_FICHA_PERSONAL_CONFIG)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!hasFirebaseConfig()) {
      setConfig(DEFAULT_FICHA_PERSONAL_CONFIG)
      setLoading(false)
      return
    }
    const ref = doc(getSiacFirestore(), 'config', 'fichaPersonal')
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const next = snap.exists()
          ? mapFichaPersonalConfig(snap.data() as Record<string, unknown>)
          : DEFAULT_FICHA_PERSONAL_CONFIG
        rememberFichaPersonalConfig(next)
        setConfig(next)
        setLoading(false)
      },
      () => {
        setConfig(DEFAULT_FICHA_PERSONAL_CONFIG)
        setLoading(false)
      }
    )
    return unsub
  }, [])

  const value = useMemo(() => ({ config, loading }), [config, loading])

  return (
    <FichaPersonalConfigContext.Provider value={value}>
      {children}
    </FichaPersonalConfigContext.Provider>
  )
}
