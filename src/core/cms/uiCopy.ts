/**
 * Lectura runtime de `uiCopy/*` con caché (memoria + localStorage TTL).
 * Público (rules: allow read: if true).
 */
import { collection, getDocs } from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core/firebase'
import type { UiCopyDoc } from '@/types/cms'
import { DEFAULT_UI_COPY } from './defaults'

const CACHE_KEY = 'siac.cms.uiCopy.v1'
const TTL_MS = 5 * 60 * 1000

let memoryCache: { data: Record<string, string>; fetchedAt: number } | null = null
let inflight: Promise<Record<string, string>> | null = null

function readLocalStorageCache(): { data: Record<string, string>; fetchedAt: number } | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data: Record<string, string>; fetchedAt: number }
    if (!parsed?.data || typeof parsed.fetchedAt !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

function writeLocalStorageCache(data: Record<string, string>, fetchedAt: number) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ data, fetchedAt }))
  } catch {
    // no-op
  }
}

async function fetchUiCopyMapFromFirestore(): Promise<Record<string, string>> {
  if (!hasFirebaseConfig()) return { ...DEFAULT_UI_COPY }
  try {
    const snap = await getDocs(collection(getSiacFirestore(), 'uiCopy'))
    const map: Record<string, string> = { ...DEFAULT_UI_COPY }
    snap.docs.forEach((d) => {
      const data = d.data() as Partial<UiCopyDoc>
      if (data.activo === false) return
      const clave = String(data.clave || d.id)
      if (typeof data.valor === 'string' && data.valor.length > 0) {
        map[clave] = data.valor
      }
    })
    return map
  } catch {
    return { ...DEFAULT_UI_COPY }
  }
}

/** Mapa clave→valor de `uiCopy` (con defaults de código como piso). Caché TTL 5 min. */
export async function fetchUiCopyMap(opts?: { force?: boolean }): Promise<Record<string, string>> {
  const now = Date.now()
  if (!opts?.force && memoryCache && now - memoryCache.fetchedAt < TTL_MS) {
    return memoryCache.data
  }
  if (!opts?.force && !memoryCache) {
    const stored = readLocalStorageCache()
    if (stored && now - stored.fetchedAt < TTL_MS) {
      memoryCache = stored
      return stored.data
    }
  }
  if (inflight) return inflight

  inflight = fetchUiCopyMapFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: Date.now() }
    writeLocalStorageCache(data, memoryCache.fetchedAt)
    inflight = null
    return data
  })
  return inflight
}

export function invalidateUiCopyCache(): void {
  memoryCache = null
  try {
    window.localStorage.removeItem(CACHE_KEY)
  } catch {
    // no-op
  }
}
