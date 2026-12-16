/**
 * Cliente JSONP Buzones → Web App GAS SIAC (Gmail como asesorialaboral@).
 * Independiente de CallCenter u otras carpetas.
 */
import { siacApiPost, siacGasConfigured, siacGasMissingConfigMessage } from '@/core/siacGasClient'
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
  /** Total real de pendientes sin el tope de hilos (GAS nuevo). */
  totalReal?: number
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
  if (!siacGasConfigured()) {
    return Promise.resolve({
      success: false,
      message: siacGasMissingConfigMessage(),
      data: [],
    } as unknown as T)
  }

  const cuerpo: Record<string, string> = { action }
  for (const [k, v] of Object.entries(params)) {
    if (v) cuerpo[k] = v
  }
  return siacApiPost<T>(cuerpo, 45_000).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : 'network buzones'
    return { success: false, message, data: [] } as unknown as T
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
  /** Remitente real. No usar el buzón del grupo. */
  para?: string
}): Promise<{
  success: boolean
  message?: string
  replied?: boolean
  markedRead?: boolean
  to?: string
  cc?: string
  from?: string
  messageId?: string
  via?: string
}> {
  return jsonpBuzones('cerrarCorreo', {
    agenteEmail: opts.agenteEmail,
    gestionId: opts.gestionId,
    threadId: opts.threadId || '',
    responder: opts.responder ? '1' : '0',
    marcarLeido: opts.marcarLeido ? '1' : '0',
    respuesta: opts.respuesta || '',
    para: (opts.para || '').trim().toLowerCase(),
  })
}
