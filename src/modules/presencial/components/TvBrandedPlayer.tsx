/**
 * Player institucional de la TV: iframe YouTube recortado (patrón Academy / doc 11).
 * El chrome (título superior y barra inferior) queda fuera del cajón con overflow:hidden.
 */
import { useEffect, useRef } from 'react'

const CROP_TOP_DEFAULT = 55
const CROP_BOTTOM_DEFAULT = 58

type TvBrandedPlayerProps = {
  videoId: string
  /** 0…1 — se aplica vía postMessage cuando el video no está silenciado. */
  volumen: number
  silenciado: boolean
  cropTopPx?: number
  cropBottomPx?: number
  className?: string
}

export function TvBrandedPlayer({
  videoId,
  volumen,
  silenciado,
  cropTopPx = CROP_TOP_DEFAULT,
  cropBottomPx = CROP_BOTTOM_DEFAULT,
  className = '',
}: TvBrandedPlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    const host = hostRef.current
    const iframe = iframeRef.current
    if (!host || !iframe) return

    function aplicar() {
      if (!host || !iframe) return
      const w = host.clientWidth
      const h = host.clientHeight
      if (w < 8 || h < 8) return
      const fullH = h + cropTopPx + cropBottomPx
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
  }, [cropTopPx, cropBottomPx, videoId, silenciado])

  // Volumen vía IFrame API (enablejsapi=1). Silenciado se controla en la URL.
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
  }, [volumen, silenciado, videoId])

  const origen = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : ''
  const src =
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` +
    `?autoplay=1&mute=${silenciado ? 1 : 0}&controls=0&rel=0&modestbranding=1` +
    `&fs=0&disablekb=1&iv_load_policy=3&cc_load_policy=0` +
    `&loop=1&playlist=${encodeURIComponent(videoId)}` +
    `&enablejsapi=1&origin=${origen}`

  return (
    <div
      ref={hostRef}
      className={`yt-player-host relative min-h-[18rem] w-full overflow-hidden bg-black ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <iframe
        key={`${videoId}-${silenciado ? 'm' : 'u'}`}
        ref={iframeRef}
        src={src}
        title="Contenido institucional"
        allow="autoplay; encrypted-media"
        referrerPolicy="strict-origin-when-cross-origin"
        className="border-0"
      />
    </div>
  )
}
