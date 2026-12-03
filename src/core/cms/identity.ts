/**
 * Lectura runtime de identidad con caché (memoria + localStorage TTL).
 *
 * F0.12: en producción se prefiere `/identity.json` (Hosting, 0 lecturas Firestore).
 * Firestore `identity/current` queda como fuente de verdad del editor y como fallback
 * si el JSON estático no está publicado aún.
 *
 * `subscribeIdentity` mantiene un único canal por pestaña (estático con soft-refresh
 * o `onSnapshot`), compartido entre consumidores.
 */
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core/firebase'
import type { IdentityDoc } from '@/types/cms'
import { DEFAULT_IDENTITY } from './defaults'
import {
  IDENTITY_STATIC_REFRESH_MS,
  IDENTITY_STATIC_URL,
  shouldPreferStaticIdentity,
} from './identityStatic'

// Re-export helpers usados por el panel Identidad.
export {
  downloadIdentityJson,
  IDENTITY_STATIC_REFRESH_MS,
  IDENTITY_STATIC_URL,
  shouldPreferStaticIdentity,
} from './identityStatic'

const CACHE_KEY = 'siac.cms.identity.v1'
const TTL_MS = 5 * 60 * 1000

let memoryCache: { data: IdentityDoc; fetchedAt: number } | null = null
let inflight: Promise<IdentityDoc> | null = null

/**
 * Completa un doc parcial/legado (ej. `identity/current` sembrado antes de F0.6 con el
 * esquema mínimo `{systemName, logoUrl, primaryColor, tvVideoId}`) con `DEFAULT_IDENTITY`,
 * para que nunca falte una rama anidada (`colores`, `logos`, `tipografia`, etc.).
 */
export function mergeIdentityWithDefaults(partial: Partial<IdentityDoc> | undefined | null): IdentityDoc {
  if (!partial) return DEFAULT_IDENTITY
  return {
    ...DEFAULT_IDENTITY,
    ...partial,
    logos: {
      isotipo: { ...DEFAULT_IDENTITY.logos.isotipo, ...partial.logos?.isotipo },
      imagotipoHorizontal: { ...DEFAULT_IDENTITY.logos.imagotipoHorizontal, ...partial.logos?.imagotipoHorizontal },
      imagotipoVertical: { ...DEFAULT_IDENTITY.logos.imagotipoVertical, ...partial.logos?.imagotipoVertical },
      monoClaro: { ...DEFAULT_IDENTITY.logos.monoClaro, ...partial.logos?.monoClaro },
      monoOscuro: { ...DEFAULT_IDENTITY.logos.monoOscuro, ...partial.logos?.monoOscuro },
      gris: { ...DEFAULT_IDENTITY.logos.gris, ...partial.logos?.gris },
    },
    colores: { ...DEFAULT_IDENTITY.colores, ...partial.colores },
    tipografia: {
      ...DEFAULT_IDENTITY.tipografia,
      ...partial.tipografia,
      principal: { ...DEFAULT_IDENTITY.tipografia.principal, ...partial.tipografia?.principal },
      secundaria: { ...DEFAULT_IDENTITY.tipografia.secundaria, ...partial.tipografia?.secundaria },
      escala: { ...DEFAULT_IDENTITY.tipografia.escala, ...partial.tipografia?.escala },
    },
    medios: {
      ...DEFAULT_IDENTITY.medios,
      ...partial.medios,
      ...(() => {
        const ids = (() => {
          const stored = Array.isArray(partial.medios?.tvYoutubeIds)
            ? partial.medios.tvYoutubeIds.map((id) => String(id || '').trim()).filter(Boolean)
            : []
          const principal = String(partial.medios?.tvYoutubeId || '').trim()
          const out: string[] = []
          const seen = new Set<string>()
          for (const bruto of [principal, ...stored]) {
            const id = bruto.trim()
            if (!id || seen.has(id)) continue
            seen.add(id)
            out.push(id)
          }
          return out
        })()
        return {
          tvYoutubeIds: ids,
          tvYoutubeId: ids[0] || '',
        }
      })(),
      locucion: {
        ...DEFAULT_IDENTITY.medios.locucion,
        ...partial.medios?.locucion,
      },
    },
    proteccion: { ...DEFAULT_IDENTITY.proteccion, ...partial.proteccion },
    iconos: { ...DEFAULT_IDENTITY.iconos, ...partial.iconos },
  }
}

async function fetchIdentityFromStatic(): Promise<IdentityDoc | null> {
  try {
    const res = await fetch(`${IDENTITY_STATIC_URL}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (ct.includes('text/html')) return null
    const raw = (await res.json()) as Partial<IdentityDoc>
    if (!raw || typeof raw !== 'object' || !raw.nombreOficial || !raw.acronimo) return null
    return mergeIdentityWithDefaults(raw)
  } catch {
    return null
  }
}

function readLocalStorageCache(): { data: IdentityDoc; fetchedAt: number } | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data: IdentityDoc; fetchedAt: number }
    if (!parsed?.data || typeof parsed.fetchedAt !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

function writeLocalStorageCache(data: IdentityDoc, fetchedAt: number) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ data, fetchedAt }))
  } catch {
    // localStorage puede fallar (modo privado, kiosco bloqueado) — no es crítico.
  }
}

async function fetchIdentityFromFirestore(): Promise<IdentityDoc> {
  if (!hasFirebaseConfig()) return DEFAULT_IDENTITY
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'identity', 'current'))
    const data = snap.exists() ? (snap.data() as Partial<IdentityDoc>) : undefined
    return mergeIdentityWithDefaults(data)
  } catch {
    return DEFAULT_IDENTITY
  }
}

/** Lee identidad: estático (Hosting) → Firestore → caché/default. */
export async function fetchIdentity(opts?: { force?: boolean }): Promise<IdentityDoc> {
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

  inflight = (async () => {
    if (shouldPreferStaticIdentity()) {
      const fromStatic = await fetchIdentityFromStatic()
      if (fromStatic) {
        memoryCache = { data: fromStatic, fetchedAt: Date.now() }
        writeLocalStorageCache(fromStatic, memoryCache.fetchedAt)
        return fromStatic
      }
    }
    const data = await fetchIdentityFromFirestore()
    memoryCache = { data, fetchedAt: Date.now() }
    writeLocalStorageCache(data, memoryCache.fetchedAt)
    return data
  })().finally(() => {
    inflight = null
  })

  return inflight
}

/** Invalida la caché (llamar tras publicar/restaurar desde el panel de administración). */
export function invalidateIdentityCache(): void {
  memoryCache = null
  try {
    window.localStorage.removeItem(CACHE_KEY)
  } catch {
    // no-op
  }
}

type IdentityListener = (identity: IdentityDoc) => void

const listeners = new Set<IdentityListener>()
let unsubscribeSnapshot: (() => void) | null = null
let staticRefreshTimer: ReturnType<typeof setInterval> | null = null
let staticVisibilityHandler: (() => void) | null = null
let staticModeActive = false

function emitir(data: IdentityDoc) {
  memoryCache = { data, fetchedAt: Date.now() }
  writeLocalStorageCache(data, memoryCache.fetchedAt)
  listeners.forEach((l) => l(data))
}

function stopStaticRefresh() {
  if (staticRefreshTimer) {
    clearInterval(staticRefreshTimer)
    staticRefreshTimer = null
  }
  if (staticVisibilityHandler && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', staticVisibilityHandler)
    staticVisibilityHandler = null
  }
  staticModeActive = false
}

async function refreshFromStatic(): Promise<boolean> {
  const data = await fetchIdentityFromStatic()
  if (!data) return false
  const prev = memoryCache?.data
  if (
    prev &&
    prev.version === data.version &&
    prev.publishedAt === data.publishedAt &&
    prev.medios?.tvYoutubeId === data.medios?.tvYoutubeId &&
    JSON.stringify(prev.medios?.tvYoutubeIds || []) === JSON.stringify(data.medios?.tvYoutubeIds || [])
  ) {
    memoryCache = { data, fetchedAt: Date.now() }
    return true
  }
  emitir(data)
  return true
}

function startStaticRefresh() {
  if (staticModeActive) return
  staticModeActive = true
  staticRefreshTimer = setInterval(() => {
    void refreshFromStatic()
  }, IDENTITY_STATIC_REFRESH_MS)
  staticVisibilityHandler = () => {
    if (document.visibilityState === 'visible') void refreshFromStatic()
  }
  document.addEventListener('visibilitychange', staticVisibilityHandler)
}

function startFirestoreSubscribe() {
  if (unsubscribeSnapshot) return
  if (!hasFirebaseConfig()) {
    emitir(DEFAULT_IDENTITY)
    return
  }
  unsubscribeSnapshot = onSnapshot(
    doc(getSiacFirestore(), 'identity', 'current'),
    (snap) => {
      const raw = snap.exists() ? (snap.data() as Partial<IdentityDoc>) : undefined
      emitir(mergeIdentityWithDefaults(raw))
    },
    () => {
      // Sin red o sin permisos: se conserva la caché en vez de degradar a los valores por defecto.
    }
  )
}

/**
 * Suscribe a identidad en vivo (estático soft-refresh o Firestore).
 * Devuelve la función de baja; cuando no queda ningún consumidor se cierra el canal.
 */
export function subscribeIdentity(listener: IdentityListener): () => void {
  listeners.add(listener)

  // Pintado inmediato con lo que ya se tenga, para no mostrar los valores por defecto un instante.
  if (memoryCache) {
    listener(memoryCache.data)
  } else {
    const stored = readLocalStorageCache()
    if (stored) listener(stored.data)
  }

  if (listeners.size === 1 && !unsubscribeSnapshot && !staticModeActive) {
    void (async () => {
      if (shouldPreferStaticIdentity()) {
        const ok = await refreshFromStatic()
        if (listeners.size === 0) return
        if (ok) {
          startStaticRefresh()
          return
        }
      }
      if (listeners.size === 0) return
      startFirestoreSubscribe()
    })()
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot()
        unsubscribeSnapshot = null
      }
      stopStaticRefresh()
    }
  }
}
