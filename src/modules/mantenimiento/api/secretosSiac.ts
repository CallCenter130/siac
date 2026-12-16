/**
 * Secretos del sistema: llamadas directas al Web App GAS (HTTPS, POST text/plain) con el ID
 * token de Firebase. El valor viaja solo en el cuerpo de esa petición: nunca se guarda en
 * Firestore, localStorage, registros ni analítica, y GAS nunca lo devuelve.
 */
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth'
import { getFirebaseAuth, getSiacAppCheckToken } from '@/core/firebase'
import { siacGasPostInit, siacGasUrl } from '@/core/siacGasClient'
import type { AuditoriaSecretoSiac, EstadoSecretoSiac } from '../lib/secretosSiac'

export type RespuestaSecretos = { ok: boolean; codigo?: string; message?: string; huella?: string }

async function llamar<T extends RespuestaSecretos>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  const base = siacGasUrl()
  if (!base) throw new Error('Sin VITE_SIAC_GAS_URL')
  const user = getFirebaseAuth().currentUser
  if (!user) throw new Error('Inicie sesión.')
  const [idToken, appCheckToken] = await Promise.all([user.getIdToken(), getSiacAppCheckToken()])
  const res = await fetch(base, {
    ...siacGasPostInit({ action, ...extra, idToken, appCheckToken }),
    cache: 'no-store',
  })
  const text = (await res.text()).trim()
  if (!text || text.startsWith('<')) throw new Error('El Web App no respondió JSON.')
  return JSON.parse(text) as T
}

export async function leerEstadoSecretos(): Promise<{ listo: boolean; secretos: EstadoSecretoSiac[] }> {
  const r = await llamar<RespuestaSecretos & { listo?: boolean; secretos?: EstadoSecretoSiac[] }>('secretosSiacEstado')
  if (!r.ok) throw new Error(r.message || 'No se pudo leer el estado.')
  return { listo: r.listo === true, secretos: r.secretos || [] }
}

export async function leerAuditoriaSecretos(): Promise<AuditoriaSecretoSiac[]> {
  const r = await llamar<RespuestaSecretos & { auditoria?: AuditoriaSecretoSiac[] }>('secretosSiacAuditoria')
  if (!r.ok) throw new Error(r.message || 'No se pudo leer la bitácora.')
  return r.auditoria || []
}

export function guardarSecreto(nombre: string, valor: string, rotar: boolean): Promise<RespuestaSecretos> {
  return llamar(rotar ? 'secretosSiacRotar' : 'secretosSiacGuardar', { nombre, valor })
}

export function borrarSecreto(nombre: string): Promise<RespuestaSecretos> {
  return llamar('secretosSiacBorrar', { nombre })
}

export function usaContrasena(): boolean {
  const user = getFirebaseAuth().currentUser
  return Boolean(user?.providerData.some((p) => p.providerId === 'password'))
}

/** Vuelve a autenticar (contraseña o Google) y fuerza un ID token nuevo con auth_time actual. */
export async function reautenticar(contrasena?: string): Promise<void> {
  const user = getFirebaseAuth().currentUser
  if (!user || !user.email) throw new Error('Inicie sesión.')
  if (contrasena && usaContrasena()) {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, contrasena))
  } else {
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ hd: 'mtps.gob.sv', login_hint: user.email, prompt: 'login' })
    await reauthenticateWithPopup(user, provider)
  }
  await user.getIdToken(true)
}

/** Segundos epoch de la última autenticación según el ID token vigente (0 si no hay). */
export async function ultimaAutenticacionSeg(): Promise<number> {
  const user = getFirebaseAuth().currentUser
  if (!user) return 0
  const r = await user.getIdTokenResult()
  const t = Date.parse(r.authTime)
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0
}
