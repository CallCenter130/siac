/** Bridge temporal al CRM legacy (GAS) — F2.1. Gestiones nativas en F2.2. */

export type CrmBridgeConfig = {
  /** URL de la Web App GAS del CRM 130 (`…/exec`). Vacío = bridge deshabilitado. */
  legacyWebAppUrl: string
  enabled: boolean
}

export const DEFAULT_CRM_BRIDGE: CrmBridgeConfig = {
  legacyWebAppUrl: '',
  enabled: false,
}
