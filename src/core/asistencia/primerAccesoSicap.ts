/**
 * Primer acceso diario AGENTE_CC → marca PRIMER_ACCESO en SICAP (hoja MARCAS_SIAC).
 *
 * Disparo: AuthProvider (src/core/auth/AuthProvider.tsx) cuando el perfil
 * está listo y el usuario tiene rol AGENTE_CC (src/core/auth/roles.ts).
 * Transporte: siacGasJsonp (src/core/siacGasClient.ts) → action marcarPrimerAcceso
 * con idToken de Firebase (getIdToken). Sin VITE_SIAC_BUZONES_TOKEN.
 *
 * Idempotencia cliente: localStorage clave `siac.primerAcceso.<uid>.<yyyy-MM-dd>`
 * (fecha America/El_Salvador). Un fallo limpia la marca y permite un reintento
 * silencioso en el siguiente ciclo (p. ej. remount / reloadProfile).
 */

import type { User } from 'firebase/auth'
import { hasAnyRole } from '@/core/auth/roles'
import { siacGasJsonp, siacGasUrl } from '@/core/siacGasClient'

const TZ = 'America/El_Salvador'
const LS_PREFIX = 'siac.primerAcceso.'

export function fechaOperativaSv(now: Date = new Date()): string {
  // en-CA → yyyy-MM-dd
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function storageKey(uid: string, fecha: string): string {
  return `${LS_PREFIX}${uid}.${fecha}`
}

function alreadyMarkedLocally(uid: string, fecha: string): boolean {
  try {
    return localStorage.getItem(storageKey(uid, fecha)) === '1'
  } catch {
    return false
  }
}

function markLocally(uid: string, fecha: string): void {
  try {
    localStorage.setItem(storageKey(uid, fecha), '1')
  } catch {
    /* private mode / quota — el backend sigue siendo idempotente */
  }
}

function clearLocalMark(uid: string, fecha: string): void {
  try {
    localStorage.removeItem(storageKey(uid, fecha))
  } catch {
    /* ignore */
  }
}

type MarcaResp = {
  success?: boolean
  duplicado?: boolean
  fecha?: string
  email?: string
  message?: string
}

/**
 * Si el perfil tiene AGENTE_CC y aún no marcamos hoy, pide getIdToken y
 * llama a GAS. Errores: se limpian y se tragan (reintento silencioso después).
 */
export async function maybeMarcarPrimerAccesoSicap(opts: {
  user: User
  roles: string[] | undefined
}): Promise<void> {
  const { user, roles } = opts
  if (!user?.uid) return
  if (!hasAnyRole(roles, ['AGENTE_CC'])) return
  if (!siacGasUrl()) return

  const fecha = fechaOperativaSv()
  if (alreadyMarkedLocally(user.uid, fecha)) return

  // Reserva local antes de la red para evitar dobles concurrentes en la misma pestaña.
  markLocally(user.uid, fecha)

  try {
    const idToken = await user.getIdToken(/* forceRefresh */ false)
    const out = await siacGasJsonp<MarcaResp>('marcarPrimerAcceso', {
      withSharedToken: false,
      params: { idToken },
      timeoutMs: 25_000,
    })
    if (!out || out.success !== true) {
      clearLocalMark(user.uid, fecha)
      return
    }
    // éxito o duplicado en Sheet: dejamos la marca local
  } catch {
    clearLocalMark(user.uid, fecha)
  }
}
