/**
 * Cliente JSONP/GET hacia el Web App GAS SIAC.
 * El token (VITE_SIAC_BUZONES_TOKEN) es obligatorio para acciones sensibles.
 */

export function siacGasUrl(): string {
  return String(import.meta.env.VITE_SIAC_GAS_URL || '').trim()
}

export function siacGasToken(): string {
  const primary = String(import.meta.env.VITE_SIAC_BUZONES_TOKEN || '').trim()
  if (primary) return primary
  return String(import.meta.env.VITE_CALLCENTER_BUZONES_TOKEN || '').trim()
}

export function siacGasConfigured(): boolean {
  return Boolean(siacGasUrl() && siacGasToken())
}

/** Añade token= a la URL del Web App. No-op si el token está vacío. */
export function attachSiacGasToken(u: URL, token: string): void {
  const tok = String(token || '').trim()
  if (tok) u.searchParams.set('token', tok)
}

export function applySiacGasAuth(u: URL): void {
  attachSiacGasToken(u, siacGasToken())
}

export function siacGasMissingConfigMessage(): string {
  if (!siacGasUrl()) return 'Sin VITE_SIAC_GAS_URL'
  if (!siacGasToken()) return 'Sin VITE_SIAC_BUZONES_TOKEN'
  return 'API GAS SIAC no configurada'
}
