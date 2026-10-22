/**
 * Notificaciones CC vía Web App GAS SIAC (best-effort JSONP).
 */
import { adjuntarIdentidadSiac, applySiacGasAuth, siacGasMissingConfigMessage, siacGasUrl } from '@/core/siacGasClient'
import { resolveCrmBridgeConfig } from './crmBridge'

function jsonpNotify(urlBase: string, params: Record<string, string>): Promise<{ success: boolean; message?: string }> {
  return new Promise((resolve) => {
    void (async () => {
    const cb = `_mtpsCcNotify_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => {
      cleanup()
      resolve({ success: false, message: 'timeout' })
    }, 20000)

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
      const d = (data || {}) as { success?: boolean; message?: string }
      resolve({ success: d.success === true, message: d.message })
    }
    script.onerror = () => {
      cleanup()
      resolve({ success: false, message: 'network' })
    }

    const u = new URL(urlBase)
    u.searchParams.set('page', 'api')
    u.searchParams.set('action', 'notifyGestion')
    u.searchParams.set('callback', cb)
    applySiacGasAuth(u)
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v))
    await adjuntarIdentidadSiac(u)
    script.src = u.toString()
    document.body.appendChild(script)
    })()
  })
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
