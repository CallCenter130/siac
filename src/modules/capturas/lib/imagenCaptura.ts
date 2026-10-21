/** Tope del PNG ya decodificado. El servidor rechaza por encima de 4 MB. */
export const CAPTURA_MAX_BYTES = 3_500_000
export const CAPTURA_COMENTARIO_MAX = 800

const PNG_MAGIC_B64 = 'iVBORw0KGgo'

export function limitarTexto(valor: string, max: number): string {
  const t = String(valor || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length <= max) return t
  return t.slice(0, max)
}

/** Motivo de la captura: conserva saltos de línea y recorta el exceso. */
export function limitarMotivo(valor: string, max: number): string {
  const t = String(valor || '')
    .replace(/\r\n/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (t.length <= max) return t
  return t.slice(0, max)
}

export function extraerBase64Png(dataUrlOrB64: string): string {
  const raw = String(dataUrlOrB64 || '').trim()
  const marked = raw.match(/^data:image\/png;base64,([\s\S]+)$/i)
  const b64 = (marked ? marked[1] : raw).replace(/\s/g, '')
  if (!b64) throw new Error('La captura está vacía.')
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) throw new Error('La captura no es un PNG válido.')
  if (!b64.startsWith(PNG_MAGIC_B64)) throw new Error('La captura no es un PNG válido.')
  return b64
}

export function bytesDeBase64(b64: string): number {
  const clean = b64.replace(/\s/g, '')
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding)
}

export function capturaDentroDeLimite(bytes: number): boolean {
  return bytes >= 32 && bytes <= CAPTURA_MAX_BYTES
}

/** Factor para que el lado mayor no pase de maxEdge. 1 si ya cabe. */
export function escalaParaLimite(width: number, height: number, maxEdge = 1600): number {
  const w = Number(width) || 0
  const h = Number(height) || 0
  const edge = Math.max(w, h)
  if (edge <= 0 || edge <= maxEdge) return 1
  return maxEdge / edge
}

export type ModoCaptura = 'vista' | 'pantalla'

export type CuerpoCapturaInput = {
  idToken: string
  imageBase64: string
  /** Motivo escrito en el diálogo. `comentario` se acepta como alias. */
  motivo?: string
  comentario?: string
  nombre?: string
  ruta?: string
  modo?: ModoCaptura
  /** `automatica` usa otra acción POST para no mezclarla con el botón manual. */
  origen?: 'manual' | 'automatica'
  callKey?: string
  estado?: string
  tipoPausa?: string
  duracionEstado?: string
  telefono?: string
  callId?: string
  extension?: string
  cola?: string
}

export function armarCuerpoCaptura(input: CuerpoCapturaInput): Record<string, string> {
  const b64 = extraerBase64Png(input.imageBase64)
  const bytes = bytesDeBase64(b64)
  if (!capturaDentroDeLimite(bytes)) {
    throw new Error('La captura es demasiado grande. Intente de nuevo o use una ventana más pequeña.')
  }
  const token = String(input.idToken || '').trim()
  if (!token) throw new Error('Sesión no disponible. Vuelva a entrar.')
  const automatica = input.origen === 'automatica'
  const cuerpo: Record<string, string> = {
    action: automatica ? 'enviarCapturaPantallaAutomatica' : 'enviarCapturaPantalla',
    idToken: token,
    imageBase64: b64,
    motivo: limitarMotivo(
      input.motivo || input.comentario || '',
      automatica ? 1500 : CAPTURA_COMENTARIO_MAX
    ),
    nombre: limitarTexto(input.nombre || '', 120),
    ruta: limitarTexto(input.ruta || '', 200),
    modo: !automatica && input.modo === 'pantalla' ? 'pantalla' : 'vista',
  }
  if (!automatica) return cuerpo
  cuerpo.origen = 'automatica'
  cuerpo.callKey = limitarTexto(input.callKey || '', 180)
  cuerpo.estado = limitarTexto(input.estado || '', 40)
  cuerpo.tipoPausa = limitarTexto(input.tipoPausa || '', 40)
  cuerpo.duracionEstado = limitarTexto(input.duracionEstado || '', 40)
  cuerpo.telefono = limitarTexto(input.telefono || '', 40)
  cuerpo.callId = limitarTexto(input.callId || '', 80)
  cuerpo.extension = limitarTexto(input.extension || '', 20)
  cuerpo.cola = limitarTexto(input.cola || '', 80)
  return cuerpo
}

export function esCancelacionCaptura(err: unknown): boolean {
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name || '') : ''
  return name === 'NotAllowedError' || name === 'AbortError'
}

export function mensajeErrorCaptura(err: unknown): string {
  if (esCancelacionCaptura(err)) return 'Captura de pantalla cancelada.'
  if (err instanceof Error && err.message) {
    if (err.message === 'Sin VITE_SIAC_GAS_URL') {
      return 'El envío de capturas no está configurado en este entorno. Avise a mantenimiento.'
    }
    return err.message
  }
  return 'No se pudo preparar la captura.'
}
