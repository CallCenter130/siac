/**
 * Notificaciones CC vía Web App GAS SIAC (best-effort JSONP).
 */
import { siacApiPost, siacGasMissingConfigMessage, siacGasToken, siacGasUrl } from '@/core/siacGasClient'
import { resolveCrmBridgeConfig } from './crmBridge'

function jsonpNotify(_urlBase: string, params: Record<string, string>): Promise<{ success: boolean; message?: string }> {
  const token = siacGasToken()
  return siacApiPost<{ success?: boolean; message?: string }>(
    { action: 'notifyGestion', ...(token ? { token } : {}), ...params },
    20_000
  )
    .then((d) => ({ success: d?.success === true, message: d?.message }))
    .catch((err: unknown) => ({
      success: false,
      message: err instanceof Error ? err.message : 'network',
    }))
}

/** kind: oficina | cita | trasladoRemitente | trasladoArea */
export async function notificarGestionCcGas(
  gestionId: string,
  kind: 'oficina' | 'cita' | 'trasladoRemitente' | 'trasladoArea'
): Promise<{ success: boolean; message?: string }> {
  const base = siacGasUrl()
  if (!base || !gestionId) {
    return { success: false, message: siacGasMissingConfigMessage() }
  }
  return jsonpNotify(base, { gestionId, kind })
}

/** @deprecated no usar CRM para esto */
export function crmUrlConfigured(): boolean {
  return resolveCrmBridgeConfig().enabled
}
