/**
 * Player institucional de la TV: iframe YouTube recortado (patrón Academy / doc 11).
 * El chrome (título superior y barra inferior) queda fuera del cajón con overflow:hidden.
 *
 * - Un video: loop del mismo `videoId`.
 * - Playlist YouTube (`PLxxxx`): reproduce la lista en loop vía `list=`, y necesita el `videoId`
 *   de arranque porque YouTube retiró `/embed/videoseries`.
 */
import { useEffect, useMemo, useRef } from 'react'

const CROP_TOP_DEFAULT = 55
const CROP_BOTTOM_DEFAULT = 58

type TvBrandedPlayerProps = {
  /** Video único o video de arranque de la playlist. Requerido en ambos casos. */
  videoId?: string
  /** Lista YouTube (`PL…`). Requiere `videoId`; sin él YouTube devuelve Error 153. */
  playlistId?: string
  /** 0…1 — se aplica vía postMessage cuando el video no está silenciado. */
  volumen: number
  silenciado: boolean
  cropTopPx?: number
  cropBottomPx?: number
  className?: string
}

function buildEmbedSrc(
  videoId: string,
  playlistId: string,
  silenciado: boolean,
  origen: string
): string {
  const common =
    `autoplay=1&mute=${silenciado ? 1 : 0}&controls=0&rel=0&modestbranding=1` +
    `&fs=0&disablekb=1&iv_load_policy=3&cc_load_policy=0` +
    `&enablejsapi=1&origin=${origen}`

  // Playlist: YouTube retiró el endpoint `/embed/videoseries` y ahora responde «Error 153 ·
  // Error de configuración del reproductor». La única forma soportada es
  // `/embed/{videoId}?list={playlistId}`, así que la playlist exige un video de arranque.
  if (playlistId && videoId) {
    return (
      `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` +
      `?list=${encodeURIComponent(playlistId)}&loop=1&${common}`
    )
  }

  // Un solo video: `playlist=` con el mismo id es el truco oficial de YouTube para loop.
  return (
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` +
    `?${common}&loop=1&playlist=${encodeURIComponent(videoId)}`
  )
}

export function TvBrandedPlayer({
  videoId = '',
  playlistId = '',
  volumen,
  silenciado,
  cropTopPx = CROP_TOP_DEFAULT,
  cropBottomPx = CROP_BOTTOM_DEFAULT,
  className = '',
}: TvBrandedPlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const vid = videoId.trim()
  const list = playlistId.trim()
  const mediaKey = `${vid}|${list}|${silenciado ? 'm' : 'u'}`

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
  }, [cropTopPx, cropBottomPx, mediaKey])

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
  }, [volumen, silenciado, mediaKey])

  const origen = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : ''
  const src = useMemo(
    () => buildEmbedSrc(vid, list, silenciado, origen),
    [vid, list, silenciado, origen]
  )

  if (!vid && !list) {
    return (
      <div
        className={`flex min-h-[18rem] items-center justify-center bg-black text-sm text-white/40 ${className}`}
      >
        Sin video ni playlist configurados
      </div>
    )
  }

  // Diagnóstico explícito en vez del «Error 153» opaco de YouTube.
  if (list && !vid) {
    return (
      <div
        className={`flex min-h-[18rem] flex-col items-center justify-center gap-2 bg-black p-6 text-center text-sm text-white/60 ${className}`}
      >
        <p className="font-semibold text-white/80">Falta el video de arranque de la playlist</p>
        <p className="max-w-md">
          YouTube ya no permite insertar una lista sola. En Mantenimiento → Identidad → Medios,
          complete «YouTube videoId» con el primer video de la lista.
        </p>
      </div>
    )
  }

  return (
    <div
      ref={hostRef}
      className={`yt-player-host relative min-h-[18rem] w-full overflow-hidden bg-black ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <iframe
        key={mediaKey}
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
