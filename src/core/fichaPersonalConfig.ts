/**
 * Switch global de ficha personal — `config/fichaPersonal`, lectura pública.
 * Cuando `enabled = true`, el shell bloquea (o muestra cintillo para ROOT/ADMIN)
 * hasta completar la ficha. Default desactivado.
 */
import { doc, getDoc } from 'firebase/firestore'
import type { FichaPersonalConfigDoc } from '@/types/ops'
import { getSiacFirestore } from './firebase'

export const DEFAULT_FICHA_PERSONAL_CONFIG: FichaPersonalConfigDoc = {
  enabled: false,
}

let memoryCache: { data: FichaPersonalConfigDoc; fetchedAt: number } | null = null
let inflight: Promise<FichaPersonalConfigDoc> | null = null

export function mapFichaPersonalConfig(
  data: Record<string, unknown> | undefined
): FichaPersonalConfigDoc {
  if (!data) return DEFAULT_FICHA_PERSONAL_CONFIG
  return {
    enabled: data.enabled === true,
    updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
  }
}

async function fetchFichaPersonalConfigFromFirestore(): Promise<FichaPersonalConfigDoc> {
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'config', 'fichaPersonal'))
    if (!snap.exists()) return DEFAULT_FICHA_PERSONAL_CONFIG
    return mapFichaPersonalConfig(snap.data() as Record<string, unknown>)
  } catch {
    return DEFAULT_FICHA_PERSONAL_CONFIG
  }
}

/** Lectura puntual (admin/config). Preferir el provider para pantallas operativas. */
export async function fetchFichaPersonalConfig(
  opts?: { force?: boolean }
): Promise<FichaPersonalConfigDoc> {
  const now = Date.now()
  if (!opts?.force && memoryCache) {
    return memoryCache.data
  }
  if (inflight) return inflight
  inflight = fetchFichaPersonalConfigFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: now }
    inflight = null
    return data
  })
  return inflight
}

export function rememberFichaPersonalConfig(data: FichaPersonalConfigDoc): void {
  memoryCache = { data, fetchedAt: Date.now() }
}

export function invalidateFichaPersonalConfigCache(): void {
  memoryCache = null
}
