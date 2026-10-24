import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { DMS_AGENTE_URL } from '../hooks/useDmsBridge'
import {
  SiacPaneLayoutProvider,
  useSiacPaneLayout,
} from '../lib/siacPaneLayout'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { resolvePlantaUrls } from '../lib/plantaCc'
import { AvisoFaltaSiacOperativo } from './AvisoFaltaSiacOperativo'
import { AVISO_FALTA_SIAC_OPERATIVO } from '@/core/pbxEnv'

/** Panel embebido SIAC: siempre inicia oculto. */
const LS_OPEN = 'siac.cc.dmsPanel.open.v3'
const LS_PCT = 'siac.cc.dmsPanel.siacPct'

function leerPct(): number {
  try {
    const n = Number(localStorage.getItem(LS_PCT))
    if (Number.isFinite(n) && n >= 35 && n <= 85) return n
  } catch {
    /* ignore */
  }
  return 58
}

/**
 * Normaliza URL de planta. Respeta http:// o https:// si vienen explícitos.
 * Sin esquema → http (default LAN actual).
 */
export function normalizarUrlPlanta(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return DMS_AGENTE_URL
  if (s.startsWith('//')) return `http:${s}`
  if (/^https?:\/\//i.test(s)) return s
  return `http://${s.replace(/^\/+/, '')}`
}

/** @deprecated alias — ya no fuerza downgrade HTTPS→HTTP */
export function normalizarUrlPlantaHttp(raw: string): string {
  return normalizarUrlPlanta(raw)
}

function iframeBloqueadoPorHttps(dmsUrl: string): boolean {
  if (typeof window === 'undefined') return false
  const u = normalizarUrlPlanta(dmsUrl)
  return window.location.protocol === 'https:' && u.startsWith('http:')
}

type Props = {
  children: React.ReactNode
  dmsUrl?: string
}

/**
 * Escritorio SIAC + controles de planta.
 * Por defecto NO muestra panel/iframe a la derecha.
 */
export function EscritorioSplitPlantaCc({ children, dmsUrl }: Props) {
  return (
    <SiacPaneLayoutProvider>
      <EscritorioSplitPlantaCcInner dmsUrl={dmsUrl}>{children}</EscritorioSplitPlantaCcInner>
    </SiacPaneLayoutProvider>
  )
}

function EscritorioSplitPlantaCcInner({ children, dmsUrl }: Props) {
  const [urlConfig, setUrlConfig] = useState(() =>
    normalizarUrlPlanta(dmsUrl || DMS_AGENTE_URL)
  )
  const urlPlanta = normalizarUrlPlanta(dmsUrl || urlConfig)
  const soloHttpsBloqueaIframe = iframeBloqueadoPorHttps(urlPlanta)
  const { zoom, zoomIn, zoomOut, resetZoom, cols, reportPaneWidth } = useSiacPaneLayout()

  const [abierto, setAbierto] = useState(false)
  const [siacPct, setSiacPct] = useState(leerPct)
  const [arrastrando, setArrastrando] = useState(false)
  const [esDesktop, setEsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  )
  const [hint, setHint] = useState<string | null>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const siacPaneRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const labelId = useId()

  useEffect(() => {
    if (dmsUrl) {
      setUrlConfig(normalizarUrlPlanta(dmsUrl))
      return
    }
    let cancelled = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (cancelled) return
        const resolved = resolvePlantaUrls({
          dmsAgenteUrl: cfg.dmsAgenteUrl,
          tableroDesempenoUrl: cfg.tableroDesempenoUrl,
          tableroAgentesUrl: cfg.tableroAgentesUrl,
          plantaUrlCertificada: cfg.plantaUrlCertificada,
        })
        // Preferir URL resuelta (HTTPS público cuando exista); si no, LAN dmsAgenteUrl
        const u = resolved.dmsAgente || cfg.dmsAgenteUrl
        if (u) setUrlConfig(normalizarUrlPlanta(u))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [dmsUrl])

  useEffect(() => {
    try {
      localStorage.setItem(LS_OPEN, '0')
    } catch {
      /* ignore */
    }
  }, [])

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

  function abrirPlantaTelefonica() {
    if (!urlPlanta) {
      setHint(AVISO_FALTA_SIAC_OPERATIVO)
      return
    }
    const hasBridge =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-mtps-bridge') === '1'
    try {
      window.postMessage({ tipo: 'MTPS_BRIDGE_SPLIT_REQUEST', url: urlPlanta }, '*')
    } catch {
      /* ignore */
    }
    if (!hasBridge) {
      try {
        window.open(urlPlanta, '_blank', 'noopener,noreferrer')
      } catch {
        /* ignore */
      }
    }
    setHint(
      soloHttpsBloqueaIframe
        ? `Planta (manual): ${urlPlanta}. SIAC HTTPS no embebe HTTP; configure «URL planta certificada» HTTPS en Mantenimiento cuando exista el proxy. Use Vista dividida / pestaña.`
        : `Planta: ${urlPlanta}. Use «Abrir pestaña en vista dividida» en la barra.`
    )
  }

  function recargarIframe() {
    const frame = iframeRef.current
    if (frame) frame.src = urlPlanta
  }

  const mostrarPanelDerecho = Boolean(urlPlanta) && abierto && !soloHttpsBloqueaIframe

  return (
    <div className="flex flex-col gap-1">
      <div
        className="grid grid-cols-1 items-center gap-x-3 gap-y-1 rounded border border-mtps-line bg-mtps-paper px-2 py-1 text-xs sm:grid-cols-3"
        aria-labelledby={labelId}
      >
        <p id={labelId} className="min-w-0 truncate font-medium text-mtps-navy">
          Call Center · SIAC
          {soloHttpsBloqueaIframe ? (
            <span className="ml-1 font-normal text-slate-500">
              (planta en pestaña / vista dividida)
            </span>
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
          {urlPlanta ? (
          <button
            type="button"
            className="rounded bg-mtps-navy px-2 py-0.5 font-semibold text-white hover:bg-mtps-navy-mid"
            onClick={abrirPlantaTelefonica}
            title="Abre la planta en pestaña al lado; luego use Vista dividida del navegador"
          >
            Abrir planta telefónica
          </button>
          ) : (
            <AvisoFaltaSiacOperativo />
          )}
          {urlPlanta && !soloHttpsBloqueaIframe ? (
            <button
              type="button"
              className="rounded border border-mtps-navy/30 bg-white px-2 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist/60"
              onClick={() => setAbierto((v) => !v)}
              aria-pressed={abierto}
              aria-controls="panel-planta-dms"
            >
              {abierto ? 'Ocultar iframe' : 'Mostrar iframe'}
            </button>
          ) : null}
          {abierto && !soloHttpsBloqueaIframe ? (
            <button
              type="button"
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-slate-700 hover:bg-slate-50"
              onClick={recargarIframe}
            >
              Recargar
            </button>
          ) : null}
        </div>
      </div>

      {hint ? (
        <p className="rounded border border-sky-200 bg-sky-50 px-2 py-1.5 text-[11px] leading-snug text-sky-950">
          {hint}{' '}
          <button type="button" className="font-semibold underline" onClick={() => setHint(null)}>
            Cerrar
          </button>
        </p>
      ) : null}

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
          <div className="flex h-full w-full min-w-0 flex-col origin-top-left" style={{ zoom }}>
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
              <div className="shrink-0 border-b border-mtps-line bg-mtps-mist/50 px-2 py-1 leading-tight text-mtps-navy/90">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide">
                  Planta (iframe local)
                </p>
                <p
                  className="truncate font-mono text-[10px] normal-case text-slate-500"
                  title={urlPlanta}
                >
                  {urlPlanta}
                </p>
              </div>
              <iframe
                ref={iframeRef}
                title="Planta telefónica DMS"
                src={urlPlanta}
                className="min-h-[45vh] w-full flex-1 border-0 bg-white lg:min-h-0"
                referrerPolicy="no-referrer"
                allow="microphone; clipboard-read; clipboard-write"
              />
            </aside>
          </>
        ) : null}
      </div>
    </div>
  )
}
