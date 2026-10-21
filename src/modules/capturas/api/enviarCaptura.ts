import { siacGasPost } from '@/core/siacGasClient'

export type RespuestaCaptura = {
  success?: boolean
  message?: string
  fileUrl?: string
  ts?: string
  email?: string
}

export async function enviarCapturaPantalla(cuerpo: Record<string, string>): Promise<RespuestaCaptura> {
  const out = await siacGasPost<RespuestaCaptura>(cuerpo, 60_000)
  if (!out || typeof out !== 'object') {
    throw new Error('Respuesta vacía del servicio de capturas.')
  }
  if (!out.success) {
    throw new Error(out.message || 'No se pudo enviar la captura.')
  }
  return out
}
