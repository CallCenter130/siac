/**
 * Firebase client — SIAC
 *
 * Named Firestore database: `siac` (Enterprise, us-central1).
 * Hosting target: https://siac-mtps.web.app
 *
 * @see docs/18-infraestructura-siac.md
 */

import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

/** Official named database id — do not use (default). */
export const FIRESTORE_DATABASE_ID = 'siac' as const

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

function createFirebaseApp(): FirebaseApp {
  return initializeApp(firebaseConfig)
}

let app: FirebaseApp | undefined
let auth: Auth | undefined
let db: Firestore | undefined

/** Lazily initialized Firebase app (safe for dev without .env). */
export function getFirebaseApp(): FirebaseApp {
  if (!app) {
    app = createFirebaseApp()
  }
  return app
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp())
  }
  return auth
}

/** Firestore client bound to the named database `siac`. */
export function getSiacFirestore(): Firestore {
  if (!db) {
    db = getFirestore(getFirebaseApp(), FIRESTORE_DATABASE_ID)
  }
  return db
}
