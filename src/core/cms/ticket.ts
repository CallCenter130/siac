/**
 * Lectura runtime de `ticket/current` con caché (memoria + localStorage TTL).
 * Público (rules: allow read: if true) — lo consumirá el kiosco al imprimir (F0.6/F06).
 */
import { doc, getDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import type { TicketTemplateDoc } from '@/types/ticket'
import { DEFAULT_TICKET_TEMPLATE } from './defaults'

const CACHE_KEY = 'siac.cms.ticket.v1'
const TTL_MS = 5 * 60 * 1000

let memoryCache: { data: TicketTemplateDoc; fetchedAt: number } | null = null
let inflight: Promise<TicketTemplateDoc> | null = null

/** Completa un doc parcial con `DEFAULT_TICKET_TEMPLATE` para que nunca falte una rama anidada. */
export function mergeTicketWithDefaults(
  partial: Partial<TicketTemplateDoc> | undefined | null
): TicketTemplateDoc {
  if (!partial) return DEFAULT_TICKET_TEMPLATE
  const camposDefault = DEFAULT_TICKET_TEMPLATE.campos
  const camposPartial = partial.campos || ({} as Partial<TicketTemplateDoc['campos']>)
  return {
    ...DEFAULT_TICKET_TEMPLATE,
    ...partial,
    campos: {
      logo: { ...camposDefault.logo, ...camposPartial.logo },
      sede: { ...camposDefault.sede, ...camposPartial.sede },
      cola: { ...camposDefault.cola, ...camposPartial.cola },
      codigoTurno: { ...camposDefault.codigoTurno, ...camposPartial.codigoTurno },
      nombreCiudadano: { ...camposDefault.nombreCiudadano, ...camposPartial.nombreCiudadano },
      fechaHora: { ...camposDefault.fechaHora, ...camposPartial.fechaHora },
    },
    pieFormato: { ...DEFAULT_TICKET_TEMPLATE.pieFormato, ...partial.pieFormato },
    qr: { ...DEFAULT_TICKET_TEMPLATE.qr, ...partial.qr },
    pie: Array.isArray(partial.pie) ? partial.pie : DEFAULT_TICKET_TEMPLATE.pie,
  }
}

function readLocalStorageCache(): { data: TicketTemplateDoc; fetchedAt: number } | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data: TicketTemplateDoc; fetchedAt: number }
    if (!parsed?.data || typeof parsed.fetchedAt !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

function writeLocalStorageCache(data: TicketTemplateDoc, fetchedAt: number) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ data, fetchedAt }))
  } catch {
    // no-op
  }
}

async function fetchTicketFromFirestore(): Promise<TicketTemplateDoc> {
  try {
    const snap = await getDoc(doc(getSiacFirestore(), 'ticket', 'current'))
    const data = snap.exists() ? (snap.data() as Partial<TicketTemplateDoc>) : undefined
    return mergeTicketWithDefaults(data)
  } catch {
    return DEFAULT_TICKET_TEMPLATE
  }
}

/** Lee `ticket/current`, con caché en memoria + localStorage (TTL 5 min). */
export async function fetchTicketTemplate(opts?: { force?: boolean }): Promise<TicketTemplateDoc> {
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

  inflight = fetchTicketFromFirestore().then((data) => {
    memoryCache = { data, fetchedAt: Date.now() }
    writeLocalStorageCache(data, memoryCache.fetchedAt)
    inflight = null
    return data
  })
  return inflight
}

export function invalidateTicketCache(): void {
  memoryCache = null
  try {
    window.localStorage.removeItem(CACHE_KEY)
  } catch {
    // no-op
  }
}
