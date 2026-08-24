/** Caché en memoria con TTL para catálogos Firestore (reduce lecturas repetidas). */
const TTL_MS = 15 * 60 * 1000
const STORAGE_KEY = 'siac.catalog.invalidate'
const CHANNEL_NAME = 'siac-catalog'

export type CatalogReadOpts = { fresh?: boolean }

type Entry<T> = {
  data: T
  fetchedAt: number
  inflight?: Promise<T>
}

const store = new Map<string, Entry<unknown>>()
const listeners = new Set<(prefix?: string) => void>()
const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

let channel: BroadcastChannel | null = null
try {
  channel = new BroadcastChannel(CHANNEL_NAME)
  channel.onmessage = (ev: MessageEvent<{ prefix?: string; tabId?: string }>) => {
    if (!ev.data || ev.data.tabId === tabId) return
    applyRemoteInvalidation(ev.data.prefix)
  }
} catch {
  channel = null
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORAGE_KEY || !ev.newValue) return
    try {
      const parsed = JSON.parse(ev.newValue) as { prefix?: string; tabId?: string }
      if (parsed.tabId === tabId) return
      applyRemoteInvalidation(parsed.prefix)
    } catch {
      applyRemoteInvalidation(undefined)
    }
  })
}

function applyRemoteInvalidation(prefix?: string): void {
  invalidateLocal(prefix)
  listeners.forEach((cb) => cb(prefix))
}

function invalidateLocal(keyPrefix?: string): void {
  if (!keyPrefix) {
    store.clear()
    return
  }
  for (const key of store.keys()) {
    if (key.startsWith(keyPrefix)) store.delete(key)
  }
}

export async function cachedCatalogFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: CatalogReadOpts
): Promise<T> {
  const now = Date.now()
  const hit = store.get(key) as Entry<T> | undefined
  if (!opts?.fresh && hit && now - hit.fetchedAt < TTL_MS && !hit.inflight) {
    return hit.data
  }
  if (!opts?.fresh && hit?.inflight) return hit.inflight

  const inflight = fetcher().then((data) => {
    store.set(key, { data, fetchedAt: Date.now() })
    return data
  })
  store.set(key, {
    data: hit?.data as T,
    fetchedAt: hit?.fetchedAt ?? 0,
    inflight,
  })
  return inflight
}

export function invalidateCatalogCache(keyPrefix?: string): void {
  invalidateLocal(keyPrefix)
  const payload = { prefix: keyPrefix || '', tabId, t: Date.now() }
  try {
    channel?.postMessage(payload)
  } catch {
    // canal no disponible
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // kiosco / modo privado
  }
  listeners.forEach((cb) => cb(keyPrefix))
}

/** Otras pestañas (kiosco/TV/ventanilla) recargan el catálogo al guardar en Mantenimiento. */
export function subscribeCatalogInvalidation(cb: (prefix?: string) => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
