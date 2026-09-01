/**
 * Firebase client — SIAC (core compartido)
 * Named DB: `siac` · Hosting: https://siac-mtps.web.app
 * App Check: telemetría inicial (enforcement en consola tras piloto).
 * @see docs/18-infraestructura-siac.md · docs/31-control-costos.md
 */

import { initializeApp, type FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

export const FIRESTORE_DATABASE_ID = 'siac' as const

const firebaseConfig = {
  apiKey: String(import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: String(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: String(import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
}

const appCheckSiteKey = String(import.meta.env.VITE_FIREBASE_APPCHECK_KEY || '').trim()

function createFirebaseApp(): FirebaseApp {
  return initializeApp(firebaseConfig)
}

let app: FirebaseApp | undefined
let auth: Auth | undefined
let db: Firestore | undefined
let appCheckReady = false

function ensureAppCheck(): void {
  if (appCheckReady || typeof window === 'undefined') return
  appCheckReady = true
  if (!appCheckSiteKey) return

  const explicitOn = String(import.meta.env.VITE_FIREBASE_APPCHECK_ENABLED || 'N').toUpperCase() === 'S'
  const prodWithKey = import.meta.env.PROD === true
  if (!explicitOn && !prodWithKey) return

  if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG === 'S') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true
  }

  initializeAppCheck(getFirebaseApp(), {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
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
