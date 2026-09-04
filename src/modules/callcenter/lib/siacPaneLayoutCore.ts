/** Ancho útil (px) para pasar a 3 columnas. */
export const SIAC_COLS_3_MIN = 1024
/** Ancho útil (px) para pasar a 2 columnas. */
export const SIAC_COLS_2_MIN = 680

export const SIAC_ZOOM_MIN = 1
export const SIAC_ZOOM_MAX = 2
export const SIAC_ZOOM_STEP = 0.1

export type SiacCols = 1 | 2 | 3

export function colsDesdeAnchoUtil(anchoUtilPx: number): SiacCols {
  if (anchoUtilPx >= SIAC_COLS_3_MIN) return 3
  if (anchoUtilPx >= SIAC_COLS_2_MIN) return 2
  return 1
}

export function clampZoom(z: number): number {
  const stepped = Math.round(z / SIAC_ZOOM_STEP) * SIAC_ZOOM_STEP
  return Math.min(SIAC_ZOOM_MAX, Math.max(SIAC_ZOOM_MIN, Number(stepped.toFixed(2))))
}
