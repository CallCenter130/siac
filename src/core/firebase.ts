/**
 * Firebase client — SIAC (core compartido)
 * Named DB: `siac` · Hosting: https://siac-mtps.web.app
 * App Check: telemetría inicial (enforcement en consola tras piloto).
 * @see docs/18-infraestructura-siac.md · docs/31-control-costos.md
 */

import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'
import { tokenAppCheckUnico } from './appCheckToken'

export const FIRESTORE_DATABASE_ID = 'siac' as const

/** Vite inyecta `import.meta.env`; en `tsx --test` puede ser undefined. */
const viteEnv: Record<string, unknown> =
  (import.meta as unknown as { env?: Record<string, unknown> }).env ?? {}

function envStr(key: string): string {
  return String(viteEnv[key] ?? '').trim()
}

function envBool(key: string): boolean {
  const v = viteEnv[key]
  return v === true || v === 'true'
}

const firebaseConfig = {
  apiKey: envStr('VITE_FIREBASE_API_KEY'),
  authDomain: envStr('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: envStr('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: envStr('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: envStr('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: envStr('VITE_FIREBASE_APP_ID'),
}

const appCheckSiteKey = envStr('VITE_FIREBASE_APPCHECK_KEY')

export function hasFirebaseConfig(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)
}

function createFirebaseApp(): FirebaseApp {
  return initializeApp(firebaseConfig)
}

let app: FirebaseApp | undefined
let auth: Auth | undefined
let db: Firestore | undefined
let appCheck: AppCheck | undefined
let appCheckReady = false

function ensureAppCheck(): void {
  if (appCheckReady || typeof window === 'undefined') return
  appCheckReady = true
  if (!appCheckSiteKey) return

  const explicitOn = envStr('VITE_FIREBASE_APPCHECK_ENABLED').toUpperCase() === 'S'
  const prodWithKey = envBool('PROD')
  if (!explicitOn && !prodWithKey) return

  if (envBool('DEV') && envStr('VITE_FIREBASE_APPCHECK_DEBUG') === 'S') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true
  }

  appCheck = initializeAppCheck(getFirebaseApp(), {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
  // El primer intercambio con reCAPTCHA Enterprise tarda; primer acceso y el buzón
  // disparan en cuanto hay sesión. Pedirlo aquí deja el token listo antes de esas llamadas.
  void getSiacAppCheckToken()
}

/** ID token de la sesión actual. Vacío si no hay usuario. */
export async function getSiacIdToken(): Promise<string> {
  try {
    const user = getFirebaseAuth().currentUser
    if (!user) return ''
    return await user.getIdToken()
  } catch {
    return ''
  }
}

/** Token de App Check. Vacío si no está inicializado o reCAPTCHA no respondió. Nunca lanza. */
export async function getSiacAppCheckToken(): Promise<string> {
  getFirebaseApp()
  if (!appCheck) return ''
  const inst = appCheck
  return tokenAppCheckUnico(async () => {
    const result = await getToken(inst, false)
    return String(result.token || '')
  })
}

export function getFirebaseApp(): FirebaseApp {
  if (!app) {
    app = createFirebaseApp()
    ensureAppCheck()
  }
  return app
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp())
  }
  return auth
}

export function getSiacFirestore(): Firestore {
  if (!db) {
    db = getFirestore(getFirebaseApp(), FIRESTORE_DATABASE_ID)
  }
  return db
}
