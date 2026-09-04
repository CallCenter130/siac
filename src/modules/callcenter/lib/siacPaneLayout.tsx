import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clampZoom,
  colsDesdeAnchoUtil,
  SIAC_COLS_3_MIN,
  SIAC_ZOOM_MAX,
  SIAC_ZOOM_MIN,
  SIAC_ZOOM_STEP,
  type SiacCols,
} from './siacPaneLayoutCore'

export {
  colsDesdeAnchoUtil,
  SIAC_COLS_2_MIN,
  SIAC_COLS_3_MIN,
  SIAC_ZOOM_MAX,
  SIAC_ZOOM_MIN,
  SIAC_ZOOM_STEP,
  type SiacCols,
} from './siacPaneLayoutCore'

const LS_ZOOM = 'siac.cc.siacPane.zoom'

type SiacPaneLayoutValue = {
  /** Factor de zoom (1 = 100%). */
  zoom: number
  setZoom: (z: number) => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  /** Columnas del escritorio según ancho del panel ÷ zoom. */
  cols: SiacCols
  /** Notificar ancho medido del panel SIAC (sin zoom). */
  reportPaneWidth: (widthPx: number) => void
}

const SiacPaneLayoutContext = createContext<SiacPaneLayoutValue | null>(null)

function leerZoom(): number {
  try {
    const n = Number(localStorage.getItem(LS_ZOOM))
    if (Number.isFinite(n) && n >= SIAC_ZOOM_MIN && n <= SIAC_ZOOM_MAX) return clampZoom(n)
  } catch {
    /* ignore */
  }
  return 1
}

export function SiacPaneLayoutProvider({ children }: { children: ReactNode }) {
  const [zoom, setZoomState] = useState(leerZoom)
  const [paneWidth, setPaneWidth] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth : SIAC_COLS_3_MIN)
  )

  useEffect(() => {
    try {
      localStorage.setItem(LS_ZOOM, String(zoom))
    } catch {
      /* ignore */
    }
  }, [zoom])

  const setZoom = useCallback((z: number) => {
    setZoomState(clampZoom(z))
  }, [])

  const zoomIn = useCallback(() => {
    setZoomState((z) => clampZoom(z + SIAC_ZOOM_STEP))
  }, [])

  const zoomOut = useCallback(() => {
    setZoomState((z) => clampZoom(z - SIAC_ZOOM_STEP))
  }, [])

  const resetZoom = useCallback(() => {
    setZoomState(1)
  }, [])

  const reportPaneWidth = useCallback((widthPx: number) => {
    if (!Number.isFinite(widthPx) || widthPx <= 0) return
    setPaneWidth((prev) => (Math.abs(prev - widthPx) < 1 ? prev : widthPx))
  }, [])

  const cols = useMemo(
    () => colsDesdeAnchoUtil(paneWidth / zoom),
    [paneWidth, zoom]
  )

  const value = useMemo(
    () => ({
      zoom,
      setZoom,
      zoomIn,
      zoomOut,
      resetZoom,
      cols,
      reportPaneWidth,
    }),
    [zoom, setZoom, zoomIn, zoomOut, resetZoom, cols, reportPaneWidth]
  )

  return (
    <SiacPaneLayoutContext.Provider value={value}>{children}</SiacPaneLayoutContext.Provider>
  )
}

export function useSiacPaneLayout(): SiacPaneLayoutValue {
  const ctx = useContext(SiacPaneLayoutContext)
  if (!ctx) {
    throw new Error('useSiacPaneLayout debe usarse dentro de SiacPaneLayoutProvider')
  }
  return ctx
}

/** Fallback seguro si el escritorio se monta fuera del split (tests / legacy). */
export function useSiacPaneLayoutOptional(): SiacPaneLayoutValue | null {
  return useContext(SiacPaneLayoutContext)
}
