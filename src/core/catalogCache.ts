/** Caché en memoria con TTL para catálogos Firestore (reduce lecturas repetidas en kiosco/TV). */
const TTL_MS = 15 * 60 * 1000

type Entry<T> = {
  data: T
  fetchedAt: number
  inflight?: Promise<T>
}

const store = new Map<string, Entry<unknown>>()

export async function cachedCatalogFetch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const now = Date.now()
  const hit = store.get(key) as Entry<T> | undefined
  if (hit && now - hit.fetchedAt < TTL_MS && !hit.inflight) {
    return hit.data
  }
  if (hit?.inflight) return hit.inflight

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
  if (!keyPrefix) {
    store.clear()
    return
  }
  for (const key of store.keys()) {
    if (key.startsWith(keyPrefix)) store.delete(key)
  }
}
