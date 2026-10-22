import {
  CAPTURA_JPEG_CALIDAD,
  CAPTURA_MAX_BYTES,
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
  ctx.drawImage(origen, 0, 0, canvas.width, canvas.height)
  return canvas
}

/**
 * JPEG en base64 (sin prefijo data:).
 * Baja el lado mayor a ~1600 px y codifica a calidad ~0.82.
 * Si aún pasa el tope (~800 KB), reduce escala y calidad unas veces más.
 */
export function jpegAcotadoDesdeCanvas(origen: HTMLCanvasElement): string {
  let factor = escalaParaLimite(origen.width, origen.height)
  let calidad = CAPTURA_JPEG_CALIDAD
  for (let i = 0; i < 6; i++) {
    const actual = factor < 0.999 ? reducirCanvas(origen, factor) : origen
    const b64 = extraerBase64Imagen(actual.toDataURL('image/jpeg', calidad))
    if (bytesDeBase64(b64) <= CAPTURA_MAX_BYTES) return b64
    factor *= 0.72
    calidad = Math.max(0.5, Math.round((calidad - 0.08) * 100) / 100)
  }
  throw new Error('La captura es demasiado grande. Intente de nuevo o use una ventana más pequeña.')
}

/**
 * Vista actual de la app (viewport), sin permiso del sistema.
 * Ignora nodos con data-html2canvas-ignore (el panel de envío).
 * scale = min(devicePixelRatio, 1): un ratio > 1 infla el lienzo antes del JPEG.
 */
export async function capturarVistaApp(): Promise<string> {
  try {
    const { default: html2canvas } = await import('html2canvas')
    const dpr = window.devicePixelRatio || 1
    const canvas = await html2canvas(document.documentElement, {
      x: window.scrollX,
      y: window.scrollY,
      width: Math.max(1, window.innerWidth),
      height: Math.max(1, window.innerHeight),
      scale: Math.min(dpr, 1),
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      ignoreElements: (el) => el.hasAttribute('data-html2canvas-ignore'),
      onclone: (doc) => {
        doc.querySelectorAll('[data-html2canvas-ignore]').forEach((n) => n.remove())
      },
    })
    return jpegAcotadoDesdeCanvas(canvas)
  } catch (err) {
    if (err instanceof Error && /captura|imagen|PNG|JPEG|grande|vacía/i.test(err.message)) throw err
    throw new Error('No se pudo capturar la vista de la aplicación.')
  }
}

/** Pantalla, ventana o pestaña que elija la persona. El navegador pide permiso. */
export async function capturarPantallaCompleta(): Promise<string> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Este navegador no permite capturar la pantalla completa.')
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
  } catch (err) {
    const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name) : ''
    if (name === 'NotAllowedError' || name === 'AbortError') throw err
    throw new Error('No se pudo capturar la pantalla completa.')
  }
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  try {
    await video.play()
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h) throw new Error('No se obtuvo imagen de la pantalla.')
    const factor = escalaParaLimite(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * factor))
    canvas.height = Math.max(1, Math.round(h * factor))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No se pudo preparar la imagen.')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    return jpegAcotadoDesdeCanvas(canvas)
  } finally {
    stream.getTracks().forEach((t) => t.stop())
    video.srcObject = null
  }
}
