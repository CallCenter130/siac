import { ACCION_CONFIRMAR_LECTURA, type SiacAlertaVista } from '../types'

const VISTAS_KEY = 'siac.alertas.vistas'

export function loadAlertasVistas(): Set<string> {
  try {
    const raw = localStorage.getItem(VISTAS_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as unknown
    return new Set(Array.isArray(arr) ? arr.map(String) : [])
  } catch {
    return new Set()
  }
}

export function markAlertasVistas(ids: string[]): void {
  const set = loadAlertasVistas()
  ids.forEach((id) => set.add(id))
  try {
    localStorage.setItem(VISTAS_KEY, JSON.stringify([...set]))
  } catch {
    /* modo privado / cuota */
  }
}

/**
 * Cintillo naranja. «Leer y confirmar» exige acuse (`confirmar_lectura`);
 * el resto sale al marcarlo visto. La campana sigue con la lista completa.
 */
export function alertasParaCintillo(
  alertas: SiacAlertaVista[],
  opts: {
    acksConfirmados: Set<string>
    /** Hasta hidratar, no mostrar requireAck (evita reabrir uno ya confirmado). */
    acksHydrated: boolean
    vistas?: Set<string>
  }
): SiacAlertaVista[] {
  const vistas = opts.vistas ?? loadAlertasVistas()
  return alertas.filter((a) => {
    if (!a.mostrarCintillo) return false
    if (a.requireAck) {
      if (!opts.acksHydrated) return false
      const key = a.alertaId
      if (!key) return true
      return !opts.acksConfirmados.has(key)
    }
    return !vistas.has(a.id)
  })
}

/** Claves con acuse válido. Ignora «visto» y otras acciones. */
export function clavesAcuseLectura(
  eventos: Array<{ alertaKey?: string; tipo?: string; accion?: string }>
): string[] {
  const keys = new Set<string>()
  for (const e of eventos) {
    if (e.tipo !== 'atendido' || e.accion !== ACCION_CONFIRMAR_LECTURA) continue
    const key = String(e.alertaKey || '').trim()
    if (key) keys.add(key)
  }
  return [...keys]
}

const ACUSES_KEY = 'siac.alertas.acuses'

function readAcuseMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(ACUSES_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, string[]> = {}
    for (const [uid, keys] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(keys)) continue
      out[uid] = keys.map(String).filter(Boolean)
    }
    return out
  } catch {
    return {}
  }
}

/** Acuses de este navegador, por uid. Respaldo si Firestore tarda o falla. */
export function loadAcusesLocales(uid: string): Set<string> {
  if (!uid) return new Set()
  return new Set(readAcuseMap()[uid] || [])
}

export function saveAcusesLocales(uid: string, keys: Iterable<string>): void {
  if (!uid) return
  try {
    const map = readAcuseMap()
    map[uid] = [...new Set([...keys].map(String).filter(Boolean))]
    localStorage.setItem(ACUSES_KEY, JSON.stringify(map))
  } catch {
    /* modo privado / cuota */
  }
}

export function markAcuseLocal(uid: string, alertaKey: string): void {
  if (!uid || !alertaKey) return
  const set = loadAcusesLocales(uid)
  set.add(alertaKey)
  saveAcusesLocales(uid, set)
}
