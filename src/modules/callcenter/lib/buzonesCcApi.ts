/**
 * Cliente JSONP Buzones → Web App GAS SIAC (Gmail como asesorialaboral@).
 * Independiente de CallCenter u otras carpetas.
 */
import { adjuntarIdentidadSiac, applySiacGasAuth, siacGasConfigured, siacGasMissingConfigMessage, siacGasUrl } from '@/core/siacGasClient'
import type { PrefillCorreoCc } from './prefillCorreoCc'

export type FiltroBuzonCc = 'general' | 'asesoria' | 'sugerencias'

export type CorreoBuzonItem = {
  id: string
  threadId?: string
  buzon?: string
  buzonBadge?: string
  de?: string
  emailRemitente?: string
  nombreRemitente?: string
  asunto?: string
  resumen?: string
  cuerpo?: string
  fecha?: string
  estado?: string
  faltaEmailRemitente?: boolean
}

export type ListCorreosResult = {
  success: boolean
  message?: string
  data: CorreoBuzonItem[]
  total?: number
  asesoria?: number
  sugerencias?: number
  gmailCuenta?: string
  gmailOk?: boolean
  fromCache?: boolean
  omitido?: boolean
}

export function buzonesApiConfigured(): boolean {
  return siacGasConfigured()
}

function jsonpBuzones<T extends Record<string, unknown>>(
  action: string,
  params: Record<string, string>
): Promise<T> {
  const base = siacGasUrl()
  if (!siacGasConfigured() || !base) {
    return Promise.resolve({
      success: false,
      message: siacGasMissingConfigMessage(),
      data: [],
    } as unknown as T)
  }

  return new Promise((resolve) => {
    void (async () => {
    const cb = `_mtpsBuz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => {
      cleanup()
      resolve({ success: false, message: 'timeout buzones', data: [] } as unknown as T)
    }, 45000)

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
      resolve((data || { success: false, data: [] }) as T)
    }
    script.onerror = () => {
      cleanup()
      resolve({
        success: false,
        message:
          'network buzones: no cargó el Web App. En GAS → Implementar: Ejecutar como asesorialaboral@ y Quién tiene acceso = Cualquiera (Anyone). Luego nueva versión y reinicie npm run dev.',
        data: [],
      } as unknown as T)
    }

    const u = new URL(base)
    u.searchParams.set('page', 'api')
    u.searchParams.set('action', action)
    u.searchParams.set('callback', cb)
    applySiacGasAuth(u)
    Object.entries(params).forEach(([k, v]) => {
      if (v) u.searchParams.set(k, v)
    })
    await adjuntarIdentidadSiac(u)
    script.src = u.toString()
    document.body.appendChild(script)
    })()
  })
}

export async function listCorreosBuzonesCc(opts: {
  agenteEmail: string
  filtro?: FiltroBuzonCc
  limite?: number
}): Promise<ListCorreosResult> {
  return jsonpBuzones<ListCorreosResult>('listCorreos', {
    agenteEmail: opts.agenteEmail,
    filtro: opts.filtro || 'general',
    limite: String(opts.limite || 40),
  })
}

export async function syncCorreosBuzonesCc(opts: {
  agenteEmail: string
  filtro?: FiltroBuzonCc
}): Promise<ListCorreosResult> {
  return jsonpBuzones<ListCorreosResult>('syncCorreos', {
    agenteEmail: opts.agenteEmail,
    filtro: opts.filtro || 'general',
  })
}

export async function detalleCorreoBuzonesCc(opts: {
  agenteEmail: string
  correoId: string
}): Promise<{ success: boolean; message?: string; data?: CorreoBuzonItem }> {
  return jsonpBuzones('detalleCorreo', {
    agenteEmail: opts.agenteEmail,
    id: opts.correoId,
  })
}

export function correoToPrefill(item: CorreoBuzonItem): PrefillCorreoCc {
  const fecha = String(item.fecha || '')
  const [fechaRecibido, horaRecibido] = fecha.includes(' ')
    ? fecha.split(' ').slice(0, 2)
    : [fecha.slice(0, 10), '']
  return {
    emailThreadId: item.id,
    emailRemitente: item.emailRemitente || '',
    nombreRemitente: item.nombreRemitente || '',
    asunto: item.asunto || '',
    cuerpo: (item.cuerpo || item.resumen || '').slice(0, 1500),
    buzon: item.buzon || '',
    buzonBadge: item.buzonBadge || '',
    fechaRecibido: fechaRecibido || undefined,
    horaRecibido: horaRecibido || undefined,
  }
}

export async function cerrarCorreoBuzonesCc(opts: {
  agenteEmail: string
  gestionId: string
  threadId?: string
  responder: boolean
  marcarLeido: boolean
  respuesta?: string
}): Promise<{
  success: boolean
  message?: string
  replied?: boolean
  markedRead?: boolean
}> {
  return jsonpBuzones('cerrarCorreo', {
    agenteEmail: opts.agenteEmail,
    gestionId: opts.gestionId,
    threadId: opts.threadId || '',
    responder: opts.responder ? '1' : '0',
    marcarLeido: opts.marcarLeido ? '1' : '0',
    respuesta: opts.respuesta || '',
  })
}
