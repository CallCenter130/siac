/**
 * Tiempo de captura de una gestión CC (lógica pura, sin Firestore ni React).
 *
 * Definición de «inicio de captura» (la aplica useTiempoCapturaCc en FormularioCapturaCc):
 *  - Llamada: el momento en que la llamada (callId o ANI) se carga en el formulario. Si entra
 *    otra llamada distinta con la captura en curso, el reloj se reinicia.
 *  - Correo: el momento en que «Atender en formulario» pasa el correo a la captura.
 *  - Atención presencial u otro caso sin llamada ni correo: la primera vez que el colaborador
 *    escribe o cambia un campo tras abrir o reiniciar el formulario.
 *  - Reinicio: al guardar la gestión el reloj se apaga; la siguiente gestión empieza de cero.
 *
 * Fin: el instante en que el colaborador pulsa «Finalizar gestión» (antes de escribir en
 * Firestore, para no contar la latencia de la red).
 */

/** Objetivo de duración por gestión: al pasar este tiempo se avisa al colaborador. */
export const CC_TIEMPO_OBJETIVO_CAPTURA_MIN = 7
export const CC_TIEMPO_OBJETIVO_CAPTURA_SEG = CC_TIEMPO_OBJETIVO_CAPTURA_MIN * 60

export type TiempoCapturaCc = {
  inicioCapturaEn: string
  finCapturaEn: string
  duracionCapturaSeg: number
}

/** Segundos enteros transcurridos; nunca negativos (reloj del equipo ajustado hacia atrás). */
export function segundosCaptura(inicioMs: number | null | undefined, ahoraMs: number): number {
  if (inicioMs == null || !Number.isFinite(inicioMs) || !Number.isFinite(ahoraMs)) return 0
  return Math.max(0, Math.floor((ahoraMs - inicioMs) / 1000))
}

/** mm:ss (los minutos pueden pasar de 59: 75:03). */
export function formatearMmSs(seg: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seg) ? seg : 0))
  const mm = Math.floor(total / 60)
  const ss = total % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export function capturaExcedida(
  seg: number,
  limiteSeg: number = CC_TIEMPO_OBJETIVO_CAPTURA_SEG
): boolean {
  return seg >= limiteSeg
}

/**
 * Campos que se agregan a la gestión al guardar. Devuelve null si nunca hubo inicio:
 * en ese caso la gestión se guarda sin los tres campos (no se inventa una duración).
 */
export function calcularTiempoCaptura(
  inicioMs: number | null | undefined,
  finMs: number
): TiempoCapturaCc | null {
  if (inicioMs == null || !Number.isFinite(inicioMs) || !Number.isFinite(finMs)) return null
  const fin = Math.max(finMs, inicioMs)
  return {
    inicioCapturaEn: new Date(inicioMs).toISOString(),
    finCapturaEn: new Date(fin).toISOString(),
    duracionCapturaSeg: segundosCaptura(inicioMs, fin),
  }
}

/** Clave que identifica «la llamada cargada»: callId si existe; si no, el ANI. */
export function claveLlamadaCaptura(callId: string, telefono: string): string {
  const id = (callId || '').trim()
  if (id) return `id:${id}`
  const tel = (telefono || '').replace(/\D+/g, '')
  return tel ? `tel:${tel}` : ''
}

/** Texto del tiempo para listados/detalle: «Tiempo de captura: 07:25» o '' si no hay dato. */
export function etiquetaTiempoCaptura(seg: unknown): string {
  if (typeof seg !== 'number' || !Number.isFinite(seg) || seg < 0) return ''
  return `Tiempo de captura: ${formatearMmSs(seg)}`
}

/**
 * Texto que se anuncia (aria-live) al cruzar el objetivo; vacío si no hay captura o no se
 * excedió. No depende de los segundos, así el lector de pantalla no lo repite cada segundo.
 */
export function anuncioRelojCapturaCc(activo: boolean, excedido: boolean): string {
  if (!activo || !excedido) return ''
  return `El tiempo de captura superó los ${CC_TIEMPO_OBJETIVO_CAPTURA_MIN} minutos.`
}
