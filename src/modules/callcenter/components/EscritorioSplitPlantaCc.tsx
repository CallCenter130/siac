import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { DMS_AGENTE_URL } from '../hooks/useDmsBridge'
import {
  SiacPaneLayoutProvider,
  useSiacPaneLayout,
} from '../lib/siacPaneLayout'

const LS_OPEN = 'siac.cc.dmsPanel.open'
const LS_PCT = 'siac.cc.dmsPanel.siacPct'
const POPUP_NAME = 'siac_dms_planta'

function leerAbierto(): boolean {
  try {
    const v = localStorage.getItem(LS_OPEN)
    if (v === null) return true
    return v !== '0'
  } catch {
    return true
  }
}

function leerPct(): number {
  try {
    const n = Number(localStorage.getItem(LS_PCT))
    if (Number.isFinite(n) && n >= 35 && n <= 85) return n
  } catch {
    /* ignore */
  }
  return 58
}

/** Fuerza http:// en LAN; evita que el navegador “suba” a https por accidente. */
export function normalizarUrlPlantaHttp(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return DMS_AGENTE_URL
  if (s.startsWith('//')) return `http:${s}`
  if (s.startsWith('https://172.') || s.startsWith('https://10.') || s.startsWith('https://192.168.')) {
    return `http://${s.slice('https://'.length)}`
  }
  return s
}

function iframeBloqueadoPorHttps(dmsUrl: string): boolean {
  if (typeof window === 'undefined') return false
  const u = normalizarUrlPlantaHttp(dmsUrl)
  return window.location.protocol === 'https:' && u.startsWith('http:')
}

function abrirVentanaPlanta(url: string, anchoSiacPct: number): Window | null {
  const httpUrl = normalizarUrlPlantaHttp(url)
  const screenW = window.screen.availWidth || window.innerWidth
  const screenH = window.screen.availHeight || window.innerHeight
  const leftSiac = Math.round((screenW * Math.min(85, Math.max(35, anchoSiacPct))) / 100)
  const w = Math.max(420, screenW - leftSiac)
  const h = Math.max(500, screenH - 40)
  const features = [
    `popup=yes`,
    `width=${w}`,
    `height=${h}`,
    `left=${leftSiac}`,
    `top=0`,
    'noopener=no',
    'noreferrer=no',
  ].join(',')
  const win = window.open(httpUrl, POPUP_NAME, features)
  try {
    win?.focus()
  } catch {
    /* ignore */
  }
  return win
}

type Props = {
  children: React.ReactNode
  dmsUrl?: string
}

/**
 * Escritorio dual SIAC + planta.
 * En producción (SIAC https + planta http LAN) el iframe está bloqueado por mixed content /
 * HTTPS-First: se usa ventana acoplada HTTP (navegación de primer nivel, permitida).
 * En http local o si la planta tiene https, se usa iframe.
 */
export function EscritorioSplitPlantaCc({ children, dmsUrl = DMS_AGENTE_URL }: Props) {
  return (
    <SiacPaneLayoutProvider>
      <EscritorioSplitPlantaCcInner dmsUrl={dmsUrl}>{children}</EscritorioSplitPlantaCcInner>
    </SiacPaneLayoutProvider>
  )
}

function EscritorioSplitPlantaCcInner({ children, dmsUrl = DMS_AGENTE_URL }: Props) {
  const urlPlanta = normalizarUrlPlantaHttp(dmsUrl)
  const soloVentana = iframeBloqueadoPorHttps(urlPlanta)
  const { zoom, zoomIn, zoomOut, resetZoom, cols, reportPaneWidth } = useSiacPaneLayout()

  const [abierto, setAbierto] = useState(leerAbierto)
  const [siacPct, setSiacPct] = useState(leerPct)
  const [arrastrando, setArrastrando] = useState(false)
  const [esDesktop, setEsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  )
  const [popupAbierta, setPopupAbierta] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const siacPaneRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const popupRef = useRef<Window | null>(null)
  const labelId = useId()

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const sync = () => setEsDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const el = siacPaneRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0
      reportPaneWidth(w)
    })
    ro.observe(el)
    reportPaneWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [reportPaneWidth])

  useEffect(() => {
    try {
      localStorage.setItem(LS_OPEN, abierto ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [abierto])

  useEffect(() => {
    try {
      localStorage.setItem(LS_PCT, String(Math.round(siacPct)))
    } catch {
      /* ignore */
    }
  }, [siacPct])

  useEffect(() => {
    if (!soloVentana) return
    const t = window.setInterval(() => {
      const w = popupRef.current
      if (!w || w.closed) {
        popupRef.current = null
        setPopupAbierta(false)
      }
    }, 1000)
    return () => window.clearInterval(t)
  }, [soloVentana])

  const onPointerMove = useCallback((clientX: number) => {
    const el = shellRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width < 80) return
    const pct = ((clientX - rect.left) / rect.width) * 100
    setSiacPct(Math.min(85, Math.max(35, pct)))
  }, [])

  useEffect(() => {
    if (!arrastrando) return
    const prev = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    const frame = iframeRef.current
    if (frame) frame.style.pointerEvents = 'none'
    function onMove(ev: PointerEvent) {
      onPointerMove(ev.clientX)
    }
    function onUp() {
      setArrastrando(false)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      document.body.style.userSelect = prev
      if (frame) frame.style.pointerEvents = ''
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [arrastrando, onPointerMove])

  function abrirOEnfocarPlanta() {
    if (popupRef.current && !popupRef.current.closed) {
      try {
        popupRef.current.focus()
      } catch {
        /* ignore */
      }
      setPopupAbierta(true)
      return
    }
    const w = abrirVentanaPlanta(urlPlanta, siacPct)
    popupRef.current = w
    setPopupAbierta(Boolean(w && !w.closed))
    if (!w) {
      window.alert(
        'El navegador bloqueó la ventana de la planta. Permita ventanas emergentes para SIAC e intente de nuevo.'
      )
    }
  }

  function recargarIframe() {
    const frame = iframeRef.current
    if (frame) frame.src = urlPlanta
  }

  const mostrarPanelDerecho = abierto

  return (
    <div className="flex flex-col gap-1">
      {/* Toolbar dual: 3 columnas compactas (máx. ~2–3 líneas) */}
      <div
        className="grid grid-cols-1 items-center gap-x-3 gap-y-1 rounded border border-mtps-line bg-mtps-paper px-2 py-1 text-xs sm:grid-cols-3"
        aria-labelledby={labelId}
      >
        <p id={labelId} className="min-w-0 truncate font-medium text-mtps-navy">
          Escritorio dual · SIAC + planta
          {soloVentana ? (
            <span className="ml-1 font-normal text-amber-800">(HTTPS→HTTP)</span>
          ) : null}
        </p>

        <div
          className="flex flex-wrap items-center justify-start gap-1 sm:justify-center"
          title={`Zoom SIAC · layout ${cols} columna${cols === 1 ? '' : 's'}`}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
            Zoom
          </span>
          <div className="flex items-center rounded border border-mtps-line bg-white">
            <button
              type="button"
              className="px-2 py-0.5 font-bold text-mtps-navy hover:bg-mtps-mist/60 disabled:opacity-40"
              onClick={zoomOut}
              disabled={zoom <= 1}
              aria-label="Reducir zoom SIAC"
            >
              −
            </button>
            <button
              type="button"
              className="min-w-[2.75rem] border-x border-mtps-line px-1 py-0.5 font-mono text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist/60"
              onClick={resetZoom}
              title="Restablecer 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="px-2 py-0.5 font-bold text-mtps-navy hover:bg-mtps-mist/60 disabled:opacity-40"
              onClick={zoomIn}
              disabled={zoom >= 2}
              aria-label="Aumentar zoom SIAC"
            >
              +
            </button>
          </div>
          <span className="text-[10px] tabular-nums text-slate-500">{cols} col.</span>
        </div>

        <div className="flex flex-wrap items-center justify-start gap-1 sm:justify-end">
          <button
            type="button"
            className="rounded border border-mtps-navy/30 bg-white px-2 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist/60"
            onClick={() => setAbierto((v) => !v)}
            aria-pressed={abierto}
            aria-controls="panel-planta-dms"
          >
            {abierto ? 'Ocultar planta' : 'Mostrar planta'}
          </button>
          {soloVentana ? (
            <button
              type="button"
              className="rounded bg-mtps-navy px-2 py-0.5 font-semibold text-white hover:bg-mtps-navy-mid"
              onClick={abrirOEnfocarPlanta}
            >
              {popupAbierta ? 'Enfocar' : 'Abrir HTTP'}
            </button>
          ) : null}
          {abierto && !soloVentana ? (
            <button
              type="button"
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-slate-700 hover:bg-slate-50"
              onClick={recargarIframe}
            >
              Recargar
            </button>
          ) : null}
          <a
            href={urlPlanta}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-mtps-navy underline-offset-2 hover:underline"
          >
            Pestaña
          </a>
        </div>
      </div>

      <div
        ref={shellRef}
        className={`flex min-h-[70vh] flex-col items-stretch lg:flex-row ${arrastrando ? 'select-none' : ''}`}
      >
        <div
          ref={siacPaneRef}
          className="min-w-0 w-full overflow-auto"
          style={
            mostrarPanelDerecho && esDesktop
              ? { flex: `0 0 ${siacPct}%`, maxWidth: `${siacPct}%` }
              : { flex: '1 1 auto' }
          }
        >
          <div
            className="flex h-full w-full min-w-0 flex-col origin-top-left"
            style={{ zoom }}
          >
            {children}
          </div>
        </div>

        {mostrarPanelDerecho ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-valuenow={Math.round(siacPct)}
              aria-valuemin={35}
              aria-valuemax={85}
              aria-label="Ajustar ancho SIAC / planta"
              tabIndex={0}
              className="relative z-10 my-1 h-1.5 w-full shrink-0 cursor-row-resize bg-mtps-line hover:bg-mtps-navy/40 lg:my-0 lg:h-auto lg:w-1.5 lg:cursor-col-resize"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault()
                setArrastrando(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                  setSiacPct((p) => Math.max(35, p - 2))
                }
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                  setSiacPct((p) => Math.min(85, p + 2))
                }
              }}
            />

            <aside
              id="panel-planta-dms"
              className="flex min-h-[45vh] min-w-0 flex-1 flex-col overflow-hidden rounded border border-mtps-line bg-white lg:min-h-[70vh]"
            >
              {/* Header planta: exactamente 2 líneas */}
              <div className="shrink-0 border-b border-mtps-line bg-mtps-mist/50 px-2 py-1 leading-tight text-mtps-navy/90">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide">
                  Planta telefónica (DMS)
                </p>
                <p className="truncate font-mono text-[10px] normal-case text-slate-500" title={urlPlanta}>
                  {urlPlanta}
                </p>
              </div>

              {soloVentana ? (
                <div className="flex flex-1 flex-col items-stretch justify-center gap-3 bg-slate-50 px-4 py-6 text-sm text-slate-800">
                  <p className="font-semibold text-mtps-navy">
                    El navegador no permite iframe HTTP dentro de SIAC (HTTPS)
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Al recargar, Chrome intenta{' '}
                    <code className="rounded bg-white px-1">https://172.16.0.1/…</code> y falla
                    porque la planta solo responde en{' '}
                    <strong className="font-mono">http://</strong>. Solución: abrir la planta en{' '}
                    <strong>ventana o pestaña</strong> (navegación completa, sí permite HTTP).
                  </p>
                  <button
                    type="button"
                    className="rounded bg-mtps-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
                    onClick={abrirOEnfocarPlanta}
                  >
                    {popupAbierta
                      ? 'Enfocar ventana de la planta'
                      : 'Abrir planta al lado (HTTP)'}
                  </button>
                  <a
                    href={urlPlanta}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-center text-xs font-semibold text-mtps-navy underline underline-offset-2"
                  >
                    O abrir {urlPlanta} en pestaña nueva
                  </a>
                  <p className="text-[11px] text-slate-500">
                    Para iframe embebido real hace falta HTTPS en la planta (certificado) o un
                    proxy TLS. Mientras tanto use la ventana acoplada.
                  </p>
                </div>
              ) : (
                <iframe
                  ref={iframeRef}
                  title="Planta telefónica DMS"
                  src={urlPlanta}
                  className="min-h-[45vh] w-full flex-1 border-0 bg-white lg:min-h-0"
                  referrerPolicy="no-referrer"
                  allow="microphone; clipboard-read; clipboard-write"
                />
              )}
            </aside>
          </>
        ) : null}
      </div>
    </div>
  )
}
