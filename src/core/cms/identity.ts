/**
 * Lectura runtime de `identity/current` con caché (memoria + localStorage TTL).
 * Público (rules: allow read: if true) — usado también en Kiosco/TV sin sesión.
 *
 * `subscribeIdentity` mantiene un único `onSnapshot` por pestaña, compartido entre todos los
 * consumidores: 1 lectura al conectar y 1 por publicación, cero en reposo. Es lo que permite que
 * una TV colgada en sala tome los cambios de Identidad sin que nadie vaya a recargar el navegador.
 */
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import type { IdentityDoc } from '@/types/cms'
import { DEFAULT_IDENTITY } from './defaults'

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
      locucion: {
        ...DEFAULT_IDENTITY.medios.locucion,
        ...partial.medios?.locucion,
      },
    },
    proteccion: { ...DEFAULT_IDENTITY.proteccion, ...partial.proteccion },
    iconos: { ...DEFAULT_IDENTITY.iconos, ...partial.iconos },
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
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'identity', 'current'))
    const data = snap.exists() ? (snap.data() as Partial<IdentityDoc>) : undefined
    return mergeIdentityWithDefaults(data)
  } catch {
    return DEFAULT_IDENTITY
  }
}

/** Lee `identity/current`, con caché en memoria + localStorage (TTL 5 min). */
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

  inflight = fetchIdentityFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: Date.now() }
    writeLocalStorageCache(data, memoryCache.fetchedAt)
    inflight = null
    return data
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

function emitir(data: IdentityDoc) {
  memoryCache = { data, fetchedAt: Date.now() }
  writeLocalStorageCache(data, memoryCache.fetchedAt)
  listeners.forEach((l) => l(data))
}

/**
 * Suscribe a `identity/current` en vivo. Devuelve la función de baja; cuando no queda ningún
 * consumidor se cierra el listener compartido.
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

  if (!unsubscribeSnapshot) {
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

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && unsubscribeSnapshot) {
      unsubscribeSnapshot()
      unsubscribeSnapshot = null
    }
  }
}
