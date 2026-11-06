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
const viteEnv =
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}

const firebaseConfig = {
  apiKey: String(viteEnv.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: String(viteEnv.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: String(viteEnv.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: String(viteEnv.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: String(viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: String(viteEnv.VITE_FIREBASE_APP_ID || '').trim(),
}

const appCheckSiteKey = String(viteEnv.VITE_FIREBASE_APPCHECK_KEY || '').trim()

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

  const explicitOn = String(viteEnv.VITE_FIREBASE_APPCHECK_ENABLED || 'N').toUpperCase() === 'S'
  const prodWithKey = viteEnv.PROD === true || viteEnv.PROD === 'true'
  if (!explicitOn && !prodWithKey) return

  if ((viteEnv.DEV === true || viteEnv.DEV === 'true') && viteEnv.VITE_FIREBASE_APPCHECK_DEBUG === 'S') {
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
