/**
 * Player institucional de la TV: iframe YouTube recortado (doc 11) + riel inferior
 * a ancho completo con texto desplazable (fondo blanco, tipografía negra bold).
 *
 * Lista local: varios `videoId` vía parámetro `playlist=` (coma-separados), sin lista PL
 * de YouTube ni franja de miniaturas.
 *
 * Al cambiar video/lista: transición suave (fade) del cajón.
 */
import { useEffect, useMemo, useRef, useState } from 'react'

const CROP_TOP_DEFAULT = 55
const CROP_BOTTOM_DEFAULT = 58
/** Fondo del marquee a la mitad del riel anterior (~52 → 26); el texto mantiene su tamaño. */
const RAIL_H = 26
const FADE_MS = 420

type TvBrandedPlayerProps = {
  /** Lista local completa de videoIds (1 = único; N = secuencia en loop). */
  videoIds?: string[]
  /** 0…1 — se aplica vía postMessage cuando el video no está silenciado. */
  volumen: number
  silenciado: boolean
  /** Subtítulos cerrados (CC) del video YouTube. */
  subtitulos?: boolean
  cropTopPx?: number
  cropBottomPx?: number
  /** Mensaje institucional del riel inferior (scrolling). */
  bottomMessage?: string
  className?: string
}

function uniqIds(ids: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of ids) {
    const id = raw.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function buildEmbedSrc(
  ids: string[],
  silenciado: boolean,
  subtitulos: boolean,
  origen: string
): string {
  const first = ids[0] || ''
  if (!first) return ''
  const common =
    `autoplay=1&mute=${silenciado ? 1 : 0}&controls=0&rel=0&modestbranding=1` +
    `&fs=0&disablekb=1&iv_load_policy=3&cc_load_policy=${subtitulos ? 1 : 0}` +
    `&enablejsapi=1&origin=${origen}`
  // `playlist=` con IDs locales: loop de la secuencia sin franja de playlist PL.
  const lista = ids.join(',')
  return (
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(first)}` +
    `?${common}&loop=1&playlist=${encodeURIComponent(lista)}`
  )
}

function TvMensajeRail({ text }: { text: string }) {
  const msg = text.trim()
  const durationSec = Math.max(14, Math.min(55, Math.round(msg.length / 2.2)))

  return (
    <div
      className="tv-rail-scroll flex w-full shrink-0 items-center overflow-hidden bg-white"
      style={{ height: RAIL_H, minHeight: RAIL_H }}
      role="marquee"
      aria-label={msg}
    >
      <div
        className="tv-rail-scroll__track flex w-max items-center"
        style={{ animationDuration: `${durationSec}s` }}
      >
        <span className="whitespace-nowrap pl-6 pr-16 text-base font-bold leading-none tracking-wide text-black sm:text-lg">
          {msg}
        </span>
        <span
          className="whitespace-nowrap pl-6 pr-16 text-base font-bold leading-none tracking-wide text-black sm:text-lg"
          aria-hidden
        >
          {msg}
        </span>
      </div>
    </div>
  )
}

export function TvBrandedPlayer({
  videoIds = [],
  volumen,
  silenciado,
  subtitulos = false,
  cropTopPx = CROP_TOP_DEFAULT,
  cropBottomPx = CROP_BOTTOM_DEFAULT,
  bottomMessage = '',
  className = '',
}: TvBrandedPlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const ids = useMemo(() => uniqIds(videoIds), [videoIds])
  const idsKey = ids.join(',')
  const mediaKey = `${idsKey}|${silenciado ? 'm' : 'u'}|${subtitulos ? 'cc' : 'nocc'}`
  const [visible, setVisible] = useState(true)
  const [activeKey, setActiveKey] = useState(mediaKey)
  const prevIdsKeyRef = useRef(idsKey)

  useEffect(() => {
    const prevIds = prevIdsKeyRef.current
    prevIdsKeyRef.current = idsKey
    if (idsKey === prevIds) {
      setActiveKey(mediaKey)
      return
    }
    setVisible(false)
    const t = window.setTimeout(() => {
      setActiveKey(mediaKey)
      setVisible(true)
    }, FADE_MS / 2)
    return () => window.clearTimeout(t)
  }, [mediaKey, idsKey])

  useEffect(() => {
    const host = hostRef.current
    const iframe = iframeRef.current
    if (!host || !iframe) return

    function aplicar() {
      if (!host || !iframe) return
      const w = host.clientWidth
      const h = host.clientHeight
      if (w < 8 || h < 8) return
      const cropB = subtitulos ? Math.min(cropBottomPx, 28) : cropBottomPx
      const fullH = h + cropTopPx + cropB
      iframe.style.position = 'absolute'
      iframe.style.left = '0'
      iframe.style.width = `${w}px`
      iframe.style.top = `${-cropTopPx}px`
      iframe.style.height = `${fullH}px`
    }

    aplicar()
    const ro = new ResizeObserver(aplicar)
    ro.observe(host)
    return () => ro.disconnect()
  }, [cropTopPx, cropBottomPx, activeKey, subtitulos])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe?.contentWindow || silenciado) return
    const vol = Math.round(Math.min(1, Math.max(0, volumen)) * 100)
    const msg = JSON.stringify({ event: 'command', func: 'setVolume', args: [vol] })
    const unMute = JSON.stringify({ event: 'command', func: 'unMute', args: [] })
    const tick = window.setInterval(() => {
      iframe.contentWindow?.postMessage(unMute, '*')
      iframe.contentWindow?.postMessage(msg, '*')
    }, 1500)
    iframe.contentWindow.postMessage(unMute, '*')
    iframe.contentWindow.postMessage(msg, '*')
    return () => window.clearInterval(tick)
  }, [volumen, silenciado, activeKey])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe?.contentWindow) return
    const load = JSON.stringify({ event: 'command', func: 'loadModule', args: ['captions'] })
    const unload = JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] })
    const tick = window.setInterval(() => {
      iframe.contentWindow?.postMessage(subtitulos ? load : unload, '*')
    }, 2000)
    iframe.contentWindow.postMessage(subtitulos ? load : unload, '*')
    return () => window.clearInterval(tick)
  }, [subtitulos, activeKey])

  const origen = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : ''
  const src = useMemo(() => {
    const [idsPart, mutePart, ccPart] = activeKey.split('|')
    const activeIds = (idsPart || '').split(',').filter(Boolean)
    return buildEmbedSrc(activeIds, mutePart === 'm', ccPart === 'cc', origen)
  }, [activeKey, origen])

  if (!ids.length) {
    return (
      <div
        className={`flex min-h-[18rem] items-center justify-center bg-black text-sm text-white/40 ${className}`}
      >
        Sin video configurado
      </div>
    )
  }

  const railText = bottomMessage.trim()

  return (
    <div
      className={`flex min-h-[18rem] w-full flex-col overflow-hidden bg-black ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={hostRef}
        className="yt-player-host relative min-h-0 w-full flex-1 overflow-hidden bg-black transition-opacity duration-[210ms] ease-out"
        style={{ opacity: visible ? 1 : 0 }}
      >
        <iframe
          key={activeKey}
          ref={iframeRef}
          src={src}
          title="Contenido institucional"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          className="border-0"
        />
      </div>

      {railText ? <TvMensajeRail text={railText} /> : null}
    </div>
  )
}
