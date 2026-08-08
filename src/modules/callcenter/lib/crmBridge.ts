import { DEFAULT_CRM_BRIDGE, type CrmBridgeConfig } from '@/types/callcenter'

/**
 * URL del CRM legacy desde env (sin redeploy de reglas; sí requiere rebuild hosting).
 * Ejemplo: `VITE_CALLCENTER_CRM_URL=https://script.google.com/macros/s/…/exec`
 */
export function resolveCrmBridgeConfig(): CrmBridgeConfig {
  const url = String(import.meta.env.VITE_CALLCENTER_CRM_URL || '').trim()
  if (!url) return { ...DEFAULT_CRM_BRIDGE }
  return { legacyWebAppUrl: url, enabled: true }
}
