/**
 * Modo mantenimiento del sistema (F0.11) — `config/systemStatus`, lectura pública.
 * Un único `onSnapshot` compartido: 1 lectura al conectar + 1 por cambio real (0 en reposo).
 * @see docs/07-roadmap-fases.md · docs/12-firestore-lecturas-minimo-cero.md
 */
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { SystemStatusDoc } from '@/types/ops'
import { getSiacFirestore } from './firebase'

export const DEFAULT_SYSTEM_STATUS: SystemStatusDoc = {
  enabled: false,
  mensaje: 'El sistema se encuentra en mantenimiento. Intenta de nuevo en unos minutos.',
}

let memoryCache: { data: SystemStatusDoc; fetchedAt: number } | null = null
let inflight: Promise<SystemStatusDoc> | null = null

function mapSystemStatus(data: Record<string, unknown> | undefined): SystemStatusDoc {
  if (!data) return DEFAULT_SYSTEM_STATUS
  return {
    enabled: data.enabled === true,
    mensaje:
      typeof data.mensaje === 'string' && data.mensaje
        ? data.mensaje
        : DEFAULT_SYSTEM_STATUS.mensaje,
    updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
  }
}

async function fetchSystemStatusFromFirestore(): Promise<SystemStatusDoc> {
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'config', 'systemStatus'))
    if (!snap.exists()) return DEFAULT_SYSTEM_STATUS
    return mapSystemStatus(snap.data() as Record<string, unknown>)
  } catch {
    return DEFAULT_SYSTEM_STATUS
  }
}

/** Lectura puntual (admin/config). Preferir el provider para pantallas operativas. */
export async function fetchSystemStatus(opts?: { force?: boolean }): Promise<SystemStatusDoc> {
  const now = Date.now()
  if (!opts?.force && memoryCache) {
    return memoryCache.data
  }
  if (inflight) return inflight
  inflight = fetchSystemStatusFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: now }
    inflight = null
    return data
  })
  return inflight
}

export function invalidateSystemStatusCache(): void {
  memoryCache = null
}

type SystemStatusContextValue = {
  status: SystemStatusDoc
  loading: boolean
}

const SystemStatusContext = createContext<SystemStatusContextValue>({
  status: DEFAULT_SYSTEM_STATUS,
  loading: true,
})

export function SystemStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SystemStatusDoc>(DEFAULT_SYSTEM_STATUS)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const ref = doc(getSiacFirestore(), 'config', 'systemStatus')
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const next = snap.exists()
          ? mapSystemStatus(snap.data() as Record<string, unknown>)
          : DEFAULT_SYSTEM_STATUS
        memoryCache = { data: next, fetchedAt: Date.now() }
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

/** Estado de mantenimiento compartido (sin polling). */
export function useSystemStatus(): SystemStatusContextValue {
  return useContext(SystemStatusContext)
}
