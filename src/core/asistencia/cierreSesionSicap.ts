/**
 * Cierre de sesión AGENTE_CC → marca CIERRE_SESION en SICAP (hoja MARCAS_SIAC).
 *
 * Disparo: logout() en AuthProvider, ANTES de signOut. Nunca bloquea el cierre:
 * timeout corto y errores tragados. Sin dedupe local (SICAP toma la última del día).
 * Transporte: siacGasJsonp → action marcarCierreSesion con idToken de Firebase.
 */

import type { User } from 'firebase/auth'
import { hasAnyRole } from '@/core/auth/roles'
import { siacGasJsonp, siacGasUrl } from '@/core/siacGasClient'

const TIMEOUT_MS = 4_000

export async function maybeMarcarCierreSesionSicap(opts: {
  user: User | null | undefined
  roles: string[] | undefined
}): Promise<void> {
  const { user, roles } = opts
  if (!user?.uid) return
  if (!hasAnyRole(roles, ['AGENTE_CC'])) return
  if (!siacGasUrl()) return
  try {
    const run = (async () => {
      const idToken = await user.getIdToken(false)
      await siacGasJsonp<{ success?: boolean }>('marcarCierreSesion', {
        withSharedToken: false,
        params: { idToken },
        timeoutMs: TIMEOUT_MS,
      })
    })()
    await Promise.race([
      run.catch(() => undefined),
      new Promise<void>((r) => setTimeout(r, TIMEOUT_MS + 500)),
    ])
  } catch {
    /* nunca bloquear el logout */
  }
}
