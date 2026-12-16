/**
 * Tope de la imagen (PNG o JPEG) ya decodificada de la pantalla completa.
 * Pantalla completa en resolución nativa (hasta 3840 px de lado mayor).
 * El servidor admite hasta 4 MB decodificados.
 */
export const CAPTURA_MAX_BYTES = 4 * 1024 * 1024
/** Calidad de `canvas.toDataURL('image/jpeg', …)` cuando el PNG no cabe. */
export const CAPTURA_JPEG_CALIDAD = 0.92
/** Lado mayor máximo antes de codificar la pantalla completa. */
export const CAPTURA_LADO_MAX = 3840
/**
 * La vista de la aplicación (html2canvas, respaldo y evidencia automática) conserva
 * el tamaño liviano de antes: lado mayor 1600 px, JPEG 0.82 y tope 800 KB.
 */
export const CAPTURA_VISTA_LADO_MAX = 1600
export const CAPTURA_VISTA_MAX_BYTES = 800 * 1024
export const CAPTURA_VISTA_JPEG_CALIDAD = 0.82
export const CAPTURA_COMENTARIO_MAX = 800

const PNG_MAGIC_B64 = 'iVBORw0KGgo'
const JPEG_MAGIC_B64 = '/9j/'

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

/**
 * PNG (`iVBORw0KGgo`) o JPEG (`/9j/`, firma FF D8 FF).
 * No recorre ni copia el string entero: el charset se mira solo en un prefijo.
 */
export function extraerBase64Imagen(dataUrlOrB64: string): string {
  let s = String(dataUrlOrB64 || '').trim()
  const marker = 'base64,'
  const at = s.indexOf(marker)
  if (s.startsWith('data:') && at !== -1) s = s.slice(at + marker.length)
  if (!s) throw new Error('La captura está vacía.')
  const prefijo = s.slice(0, 32)
  if (!/^[A-Za-z0-9+/]+=*$/.test(prefijo)) throw new Error('La captura no es una imagen válida.')
  if (!s.startsWith(PNG_MAGIC_B64) && !s.startsWith(JPEG_MAGIC_B64)) {
    throw new Error('La captura no es una imagen PNG o JPEG válida.')
  }
  return s
}

/** Tipo MIME según la firma: PNG o JPEG. */
export function tipoImagenBase64(b64: string): 'image/png' | 'image/jpeg' {
  return String(b64 || '').startsWith(PNG_MAGIC_B64) ? 'image/png' : 'image/jpeg'
}

export function bytesDeBase64(b64: string): number {
  const limpio =
    b64.includes(' ') || b64.includes('\n') || b64.includes('\r') || b64.includes('\t')
      ? b64.replace(/\s/g, '')
      : b64
  const padding = limpio.endsWith('==') ? 2 : limpio.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((limpio.length * 3) / 4) - padding)
}

export function capturaDentroDeLimite(bytes: number): boolean {
  return bytes >= 32 && bytes <= CAPTURA_MAX_BYTES
}

/** Factor para que el lado mayor no pase de maxEdge. 1 si ya cabe. */
export function escalaParaLimite(width: number, height: number, maxEdge = CAPTURA_LADO_MAX): number {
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
  const b64 = extraerBase64Imagen(input.imageBase64)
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

export const MENSAJE_CAPTURA_ENVIADA =
  'Captura enviada. El equipo la verá en el espacio de Chat.'

/** El diálogo de éxito se cierra solo. Cerrar lo hace al instante. */
export const CAPTURA_CIERRE_MS = 3000

export type EstadoPanelCaptura = {
  mostrarRecaptura: boolean
  mostrarEnviar: boolean
  mostrarCancelar: boolean
  mostrarCerrar: boolean
  motivoSoloLectura: boolean
  enviarDeshabilitado: boolean
  cerrarAutomaticoMs: number | null
}

/** Qué botones quedan en el diálogo según si está enviando o ya se envió. */
export function estadoPanelCaptura(input: {
  enviando: boolean
  enviada: boolean
  hayImagen: boolean
}): EstadoPanelCaptura {
  if (input.enviada) {
    return {
      mostrarRecaptura: false,
      mostrarEnviar: false,
      mostrarCancelar: false,
      mostrarCerrar: true,
      motivoSoloLectura: true,
      enviarDeshabilitado: true,
      cerrarAutomaticoMs: CAPTURA_CIERRE_MS,
    }
  }
  return {
    mostrarRecaptura: true,
    mostrarEnviar: true,
    mostrarCancelar: true,
    mostrarCerrar: false,
    motivoSoloLectura: false,
    enviarDeshabilitado: input.enviando || !input.hayImagen,
    cerrarAutomaticoMs: null,
  }
}

/** El POST puede haber guardado la imagen y publicado en Chat aunque el navegador vea CORS. */
export const MENSAJE_CAPTURA_QUIZAS_ENVIADA =
  'Puede que la captura ya se haya enviado; revise el chat antes de reintentar.'

function esFalloRedCaptura(message: string): boolean {
  return /no se pudo contactar el servicio de capturas|no respondió json|respuesta no json|failed to fetch|networkerror/i.test(
    message
  )
}

export function mensajeErrorCaptura(err: unknown): string {
  if (esCancelacionCaptura(err)) return 'Captura de pantalla cancelada.'
  if (err instanceof Error && err.message) {
    if (err.message === 'Sin VITE_SIAC_GAS_URL') {
      return 'El envío de capturas no está configurado en este entorno. Avise a mantenimiento.'
    }
    if (err.message === MENSAJE_CAPTURA_QUIZAS_ENVIADA || esFalloRedCaptura(err.message)) {
      return MENSAJE_CAPTURA_QUIZAS_ENVIADA
    }
    return err.message
  }
  return 'No se pudo preparar la captura.'
}
