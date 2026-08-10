/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_STORAGE_BUCKET: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  /** URL Web App GAS del CRM 130 (`…/exec`). Vacío = bridge buzones deshabilitado. */
  readonly VITE_CALLCENTER_CRM_URL?: string
  /** URL Web App GAS SIAC (`…/exec`) — NumLookup / API nativa. */
  readonly VITE_SIAC_GAS_URL?: string
  /** Evitar en prod: expone la key en el bundle. */
  readonly VITE_NUM_LOOKUP_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
