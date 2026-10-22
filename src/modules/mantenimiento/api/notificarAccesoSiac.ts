/**
 * Notifica acceso SIAC por correo (GAS MailApp, best-effort JSONP).
 * ?page=api&action=notifyAcceso&email=…  (varios: emails=a@…,b@…)
 */
import { adjuntarIdentidadSiac, applySiacGasAuth, siacGasMissingConfigMessage, siacGasUrl } from '@/core/siacGasClient'

function jsonpNotifyAcceso(
  urlBase: string,
  params: Record<string, string>
): Promise<{ success: boolean; message?: string; sent?: number }> {
  return new Promise((resolve) => {
    void (async () => {
    const cb = `_mtpsAcceso_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => {
      cleanup()
      resolve({ success: false, message: 'timeout' })
    }, 25000)

    function cleanup() {
      window.clearTimeout(timer)
      try {
        delete (window as unknown as Record<string, unknown>)[cb]
      } catch {
        ;(window as unknown as Record<string, unknown>)[cb] = undefined
      }
      script.remove()
    }

    ;(window as unknown as Record<string, (data: unknown) => void>)[cb] = (data: unknown) => {
      cleanup()
      const d = (data || {}) as { success?: boolean; message?: string; sent?: number }
      resolve({
        success: d.success === true,
        message: d.message,
        sent: typeof d.sent === 'number' ? d.sent : undefined,
      })
    }
    script.onerror = () => {
      cleanup()
      resolve({ success: false, message: 'network' })
    }

    const u = new URL(urlBase)
    u.searchParams.set('page', 'api')
    u.searchParams.set('action', 'notifyAcceso')
    u.searchParams.set('callback', cb)
    applySiacGasAuth(u)
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v))
    await adjuntarIdentidadSiac(u)
    script.src = u.toString()
    document.body.appendChild(script)
    })()
  })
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
