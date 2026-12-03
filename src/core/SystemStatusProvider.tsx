/**
 * Provider de modo mantenimiento — un `onSnapshot` compartido.
 * @see docs/07-roadmap-fases.md · docs/12-firestore-lecturas-minimo-cero.md
 */
import { doc, onSnapshot } from 'firebase/firestore'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSiacFirestore, hasFirebaseConfig } from './firebase'
import {
  DEFAULT_SYSTEM_STATUS,
  mapSystemStatus,
  rememberSystemStatus,
} from './systemStatus'
import { SystemStatusContext } from './systemStatusContext'

export function SystemStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(DEFAULT_SYSTEM_STATUS)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!hasFirebaseConfig()) {
      setStatus(DEFAULT_SYSTEM_STATUS)
      setLoading(false)
      return
    }
    const ref = doc(getSiacFirestore(), 'config', 'systemStatus')
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const next = snap.exists()
          ? mapSystemStatus(snap.data() as Record<string, unknown>)
          : DEFAULT_SYSTEM_STATUS
        rememberSystemStatus(next)
        setStatus(next)
        setLoading(false)
      },
      () => {
        setStatus(DEFAULT_SYSTEM_STATUS)
        setLoading(false)
      }
    )
    return unsub
  }, [])

  const value = useMemo(() => ({ status, loading }), [status, loading])

  return <SystemStatusContext.Provider value={value}>{children}</SystemStatusContext.Provider>
}
