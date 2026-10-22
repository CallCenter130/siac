/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_STORAGE_BUCKET: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  /** URL Web App GAS SIAC (`…/exec`) — NumLookup / notify / Buzones. */
  readonly VITE_SIAC_GAS_URL?: string
  /** Token Script Property SIAC_BUZONES_TOKEN (obligatorio en API JSONP GAS). */
  readonly VITE_SIAC_BUZONES_TOKEN?: string
  /** Opcional: respaldo JSONP de teléfono internacional. La pestaña «Sistema anterior» ya no existe. */
  readonly VITE_CALLCENTER_CRM_URL?: string
  /** Opcional. Si se define, el /exec de SICAP queda en el bundle. Preferir Firestore. */
  readonly VITE_SICAP_ASISTENCIA_URL?: string
  /** @deprecated preferir VITE_SIAC_BUZONES_TOKEN */
  readonly VITE_CALLCENTER_BUZONES_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.md?raw' {
  const source: string
  export default source
}
