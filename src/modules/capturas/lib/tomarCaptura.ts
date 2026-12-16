import {
  CAPTURA_JPEG_CALIDAD,
  CAPTURA_LADO_MAX,
  CAPTURA_MAX_BYTES,
  CAPTURA_VISTA_JPEG_CALIDAD,
  CAPTURA_VISTA_LADO_MAX,
  CAPTURA_VISTA_MAX_BYTES,
  bytesDeBase64,
  escalaParaLimite,
  extraerBase64Imagen,
} from './imagenCaptura'

function reducirCanvas(origen: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(origen.width * factor))
  canvas.height = Math.max(1, Math.round(origen.height * factor))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(origen, 0, 0, canvas.width, canvas.height)
  return canvas
}

const ERROR_GRANDE = 'La captura es demasiado grande. Intente de nuevo o use una ventana más pequeña.'

/**
 * JPEG en base64 (sin prefijo data:).
 * Vista de la aplicación: baja el lado mayor a ~1600 px y codifica a calidad ~0.82.
 * Si aún pasa el tope (~800 KB), reduce escala y calidad unas veces más.
 */
export function jpegAcotadoDesdeCanvas(origen: HTMLCanvasElement): string {
  let factor = escalaParaLimite(origen.width, origen.height, CAPTURA_VISTA_LADO_MAX)
  let calidad = CAPTURA_VISTA_JPEG_CALIDAD
  for (let i = 0; i < 6; i++) {
    const actual = factor < 0.999 ? reducirCanvas(origen, factor) : origen
    const b64 = extraerBase64Imagen(actual.toDataURL('image/jpeg', calidad))
    if (bytesDeBase64(b64) <= CAPTURA_VISTA_MAX_BYTES) return b64
    factor *= 0.72
    calidad = Math.max(0.5, Math.round((calidad - 0.08) * 100) / 100)
  }
  throw new Error(ERROR_GRANDE)
}

/**
 * Pantalla completa en base64 (sin prefijo data:).
 * Conserva la resolución nativa (lado mayor hasta 3840 px). Prueba PNG (sin pérdida,
 * ideal para texto) y, si no cabe en el tope (4 MB), JPEG calidad 0.92.
 * Solo si aún se pasa reduce escala y calidad, poco a poco.
 */
export function imagenPantallaDesdeCanvas(origen: HTMLCanvasElement): string {
  let factor = escalaParaLimite(origen.width, origen.height, CAPTURA_LADO_MAX)
  let calidad = CAPTURA_JPEG_CALIDAD
  for (let i = 0; i < 8; i++) {
    const actual = factor < 0.999 ? reducirCanvas(origen, factor) : origen
    const png = extraerBase64Imagen(actual.toDataURL('image/png'))
    if (bytesDeBase64(png) <= CAPTURA_MAX_BYTES) return png
    const jpg = extraerBase64Imagen(actual.toDataURL('image/jpeg', calidad))
    if (bytesDeBase64(jpg) <= CAPTURA_MAX_BYTES) return jpg
    factor *= 0.85
    calidad = Math.max(0.7, Math.round((calidad - 0.04) * 100) / 100)
  }
  throw new Error(ERROR_GRANDE)
}

/** Escala de html2canvas: la densidad de píxeles de la pantalla, entre 1 y 2. */
export function escalaVistaHtml2Canvas(dpr: number): number {
  const n = Number(dpr)
  if (!Number.isFinite(n) || n <= 0) return 1
  return Math.min(2, Math.max(1, n))
}

/**
 * html2canvas 1.4 dibuja letra por letra cuando letter-spacing no es 0, y con las
 * utilidades tracking-* de Tailwind eso separa palabras y letras de forma irregular.
 * En el clon se normaliza el espaciado y se apagan ligaduras.
 */
export const ESTILO_CLON_CAPTURA =
  '*,*::before,*::after{letter-spacing:normal!important;word-spacing:normal!important;' +
  'font-variant-ligatures:none!important;font-kerning:none!important;text-rendering:auto!important;}'

export function prepararClonCaptura(doc: Document): void {
  doc.querySelectorAll('[data-html2canvas-ignore]').forEach((n) => n.remove())
  const style = doc.createElement('style')
  style.setAttribute('data-captura-clon', 'true')
  style.textContent = ESTILO_CLON_CAPTURA
  ;(doc.head || doc.documentElement).appendChild(style)
}

async function esperarFuentes(): Promise<void> {
  try {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
    if (fonts?.ready) await fonts.ready
  } catch {
    /* sin Font Loading API: se captura igual */
  }
}

/**
 * Vista actual de la app (viewport), sin permiso del sistema. Respaldo del botón
 * y evidencia automática de llamadas.
 * Ignora nodos con data-html2canvas-ignore (el panel de envío).
 */
export async function capturarVistaApp(): Promise<string> {
  try {
    const { default: html2canvas } = await import('html2canvas')
    await esperarFuentes()
    const canvas = await html2canvas(document.documentElement, {
      x: window.scrollX,
      y: window.scrollY,
      width: Math.max(1, window.innerWidth),
      height: Math.max(1, window.innerHeight),
      scale: escalaVistaHtml2Canvas(window.devicePixelRatio || 1),
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      ignoreElements: (el) => el.hasAttribute('data-html2canvas-ignore'),
      onclone: (doc) => prepararClonCaptura(doc),
    })
    return jpegAcotadoDesdeCanvas(canvas)
  } catch (err) {
    if (err instanceof Error && /captura|imagen|PNG|JPEG|grande|vacía/i.test(err.message)) throw err
    throw new Error('No se pudo capturar la vista de la aplicación.')
  }
}

// ---------------------------------------------------------------------------
// Pantalla completa compartida: un permiso por sesión de página.
// El flujo se mantiene vivo y cada captura toma un cuadro al instante.
// ---------------------------------------------------------------------------

type Oyente = () => void

let streamSesion: MediaStream | null = null
let videoSesion: HTMLVideoElement | null = null
const oyentes = new Set<Oyente>()

function avisar(): void {
  oyentes.forEach((f) => {
    try {
      f()
    } catch {
      /* un oyente no debe romper la captura */
    }
  })
}

function pistaViva(stream: MediaStream | null): MediaStreamTrack | null {
  const t = stream?.getVideoTracks?.()[0]
  return t && t.readyState === 'live' ? t : null
}

export function pantallaCompartidaSoportada(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)
}

export function pantallaCompartidaActiva(): boolean {
  return Boolean(pistaViva(streamSesion))
}

/** Avisa cuando empieza o termina el uso compartido (barra del navegador, Detener…). */
export function suscribirPantallaCompartida(fn: Oyente): () => void {
  oyentes.add(fn)
  return () => {
    oyentes.delete(fn)
  }
}

function soltarStream(): void {
  const s = streamSesion
  streamSesion = null
  if (videoSesion) {
    try {
      videoSesion.pause()
    } catch {
      /* nada */
    }
    videoSesion.srcObject = null
    videoSesion = null
  }
  s?.getTracks().forEach((t) => {
    try {
      t.stop()
    } catch {
      /* nada */
    }
  })
}

/** Deja de compartir la pantalla. La siguiente captura vuelve a pedir permiso. */
export function detenerPantallaCompartida(): void {
  const habia = streamSesion !== null
  soltarStream()
  if (habia) avisar()
}

function nombreError(err: unknown): string {
  return err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name) : ''
}

/** Opciones con preferencia por el monitor completo (donde el navegador las admite). */
export function opcionesPantallaCompleta(): DisplayMediaStreamOptions {
  return {
    video: {
      displaySurface: 'monitor',
      frameRate: { ideal: 5, max: 15 },
    } as MediaTrackConstraints,
    audio: false,
    // Extensiones de Chromium; otros navegadores las ignoran.
    ...({
      preferCurrentTab: false,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'include',
      monitorTypeSurfaces: 'include',
      systemAudio: 'exclude',
    } as Record<string, unknown>),
  } as DisplayMediaStreamOptions
}

async function obtenerStream(): Promise<MediaStream> {
  if (pistaViva(streamSesion)) return streamSesion as MediaStream
  if (streamSesion) soltarStream()
  if (!pantallaCompartidaSoportada()) {
    throw new Error('Este navegador no permite capturar la pantalla completa.')
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(opcionesPantallaCompleta())
  } catch (err) {
    const name = nombreError(err)
    if (name === 'NotAllowedError' || name === 'AbortError') throw err
    throw new Error('No se pudo capturar la pantalla completa.')
  }
  const track = stream.getVideoTracks()[0]
  if (!track) {
    stream.getTracks().forEach((t) => t.stop())
    throw new Error('No se obtuvo imagen de la pantalla.')
  }
  streamSesion = stream
  track.addEventListener('ended', () => {
    if (streamSesion === stream) {
      soltarStream()
      avisar()
    }
  })
  avisar()
  return stream
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

async function videoDeSesion(stream: MediaStream): Promise<HTMLVideoElement> {
  if (videoSesion && videoSesion.srcObject === stream && videoSesion.videoWidth) return videoSesion
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.setAttribute('aria-hidden', 'true')
  video.srcObject = stream
  videoSesion = video
  await video.play()
  const limite = Date.now() + 5000
  while ((!video.videoWidth || !video.videoHeight) && Date.now() < limite) {
    await esperar(50)
  }
  if (!video.videoWidth || !video.videoHeight) throw new Error('No se obtuvo imagen de la pantalla.')
  return video
}

/** Espera un cuadro nuevo del flujo (evita tomar uno viejo si la pestaña estuvo oculta). */
async function esperarCuadroNuevo(video: HTMLVideoElement): Promise<void> {
  const v = video as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number
  }
  if (typeof v.requestVideoFrameCallback === 'function') {
    await Promise.race([
      new Promise<void>((resolve) => v.requestVideoFrameCallback!(() => resolve())),
      esperar(700),
    ])
    return
  }
  await esperar(120)
}

/**
 * Pantalla completa (monitor, ventana o pestaña que elija la persona).
 * Pide permiso solo si no hay un uso compartido activo en esta página.
 * Devuelve PNG o JPEG en base64, en resolución nativa.
 */
export async function capturarPantallaCompleta(): Promise<string> {
  const stream = await obtenerStream()
  const video = await videoDeSesion(stream)
  await esperarCuadroNuevo(video)
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) throw new Error('No se obtuvo imagen de la pantalla.')
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen.')
  ctx.drawImage(video, 0, 0, w, h)
  return imagenPantallaDesdeCanvas(canvas)
}
