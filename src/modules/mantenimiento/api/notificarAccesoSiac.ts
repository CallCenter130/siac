/**
 * Notifica acceso SIAC por correo (GAS MailApp, best-effort JSONP).
 * ?page=api&action=notifyAcceso&email=…  (varios: emails=a@…,b@…)
 */
import { siacApiPost, siacGasMissingConfigMessage, siacGasToken, siacGasUrl } from '@/core/siacGasClient'

function jsonpNotifyAcceso(
  _urlBase: string,
  params: Record<string, string>
): Promise<{ success: boolean; message?: string; sent?: number }> {
  const token = siacGasToken()
  return siacApiPost<{ success?: boolean; message?: string; sent?: number }>(
    { action: 'notifyAcceso', ...(token ? { token } : {}), ...params },
    25_000
  )
    .then((d) => ({
      success: d?.success === true,
      message: d?.message,
      sent: typeof d?.sent === 'number' ? d.sent : undefined,
    }))
    .catch((err: unknown) => ({
      success: false,
      message: err instanceof Error ? err.message : 'network',
    }))
}

export async function notificarAccesoSiac(
  emails: string[]
): Promise<{ success: boolean; message?: string; sent?: number }> {
  const base = siacGasUrl()
  const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))]
  if (!base) return { success: false, message: siacGasMissingConfigMessage() }
  if (!list.length) return { success: false, message: 'Sin correos' }
  if (list.length === 1) {
    return jsonpNotifyAcceso(base, { email: list[0] })
  }
  return jsonpNotifyAcceso(base, { emails: list.join(',') })
}
