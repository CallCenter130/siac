/**
 * Extracción de IDs de YouTube a partir de lo que el usuario pega.
 *
 * Los campos de Identidad guardan IDs, no URLs, porque el player los inserta en la ruta del
 * embed. Pero lo natural es pegar el enlace de la barra de direcciones, así que se acepta y se
 * normaliza acá en vez de exigirle al usuario que recorte el ID a mano.
 */

/** IDs de video: 11 caracteres del alfabeto base64url. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * Playlists reales empiezan con `PL` (usuario), `UU`/`OL`/`RD`/`FL` (generadas por YouTube).
 * La longitud varía según la antigüedad de la lista (hay IDs cortos legítimos de 13 caracteres),
 * así que no se valida el largo. Las que empiezan con `TLPQ`/`TLGG` sí se descartan: son
 * temporales de la sesión del navegador y no existen para nadie más.
 */
const PLAYLIST_ID = /^(?:PL|UU|OL|RD|FL|LL)[A-Za-z0-9_-]{6,}$/

/** `true` si es una lista temporal de sesión, inservible en un embed. */
export function esPlaylistTemporal(valor: string): boolean {
  return /^TL[A-Z]{2}/.test(valor.trim())
}


/** Devuelve el videoId a partir de una URL de YouTube o del ID ya suelto. */
export function extraerVideoId(entrada: string): string {
  const v = entrada.trim()
  if (!v) return ''
  if (VIDEO_ID.test(v)) return v

  try {
    const url = new URL(v.startsWith('http') ? v : `https://${v}`)
    const host = url.hostname.replace(/^www\./, '')

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || ''
      return VIDEO_ID.test(id) ? id : ''
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const param = url.searchParams.get('v')
      if (param && VIDEO_ID.test(param)) return param
      // /embed/ID, /shorts/ID, /live/ID
      const partes = url.pathname.split('/').filter(Boolean)
      const ultima = partes[partes.length - 1] || ''
      return VIDEO_ID.test(ultima) ? ultima : ''
    }
  } catch {
    return ''
  }
  return ''
}

/**
 * Une el video principal y los IDs adicionales, sin duplicados y en orden.
 * Acepta ID suelto o URL pegada.
 */
export function listaVideosTv(principal: string | undefined, extras: string[] | undefined): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const bruto of [principal || '', ...(extras || [])]) {
    const id = extraerVideoId(bruto) || (/^[A-Za-z0-9_-]{11}$/.test(bruto.trim()) ? bruto.trim() : '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/**
 * Lista completa para TV / editor.
 * - Modelo nuevo: `tvYoutubeIds` ya trae todos los IDs.
 * - Legado: `tvYoutubeId` + extras (extras sin el principal).
 */
export function listaVideosTvDesdeMedios(medios: {
  tvYoutubeId?: string
  tvYoutubeIds?: string[]
} | null | undefined): string[] {
  if (!medios) return []
  const stored = Array.isArray(medios.tvYoutubeIds) ? medios.tvYoutubeIds : []
  const fromList = listaVideosTv('', stored)
  const principalRaw = (medios.tvYoutubeId || '').trim()
  if (!principalRaw) return fromList
  const principal = extraerVideoId(principalRaw) || (/^[A-Za-z0-9_-]{11}$/.test(principalRaw) ? principalRaw : '')
  if (!principal) return fromList
  if (fromList[0] === principal || fromList.includes(principal)) return fromList.length ? fromList : [principal]
  return listaVideosTv(principal, stored)
}

/**
 * Devuelve el playlistId a partir de una URL o del ID suelto.
 * Las listas temporales (`TLPQ…`) devuelven cadena vacía: no sirven en un embed.
 * @deprecated La TV usa lista local `tvYoutubeIds`; se mantiene por compatibilidad.
 */
export function extraerPlaylistId(entrada: string): string {
  const v = entrada.trim()
  if (!v) return ''
  if (esPlaylistTemporal(v)) return ''
  if (PLAYLIST_ID.test(v)) return v

  try {
    const url = new URL(v.startsWith('http') ? v : `https://${v}`)
    const param = url.searchParams.get('list') || ''
    if (!param || esPlaylistTemporal(param)) return ''
    return PLAYLIST_ID.test(param) ? param : ''
  } catch {
    return ''
  }
  return ''
}
