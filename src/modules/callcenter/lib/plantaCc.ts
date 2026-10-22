import { pbxOrigen } from '@/core/pbxEnv'

/**
 * Planta telefónica (DMS / cmstat / Supervisor V3) ↔ SIAC.
 *
 * Reglas:
 * - Bridge ANI + snapshots cmstat funcionan en LAN (HTTP) vía extensión; no requieren iframe.
 * - Embeber planta dentro de siac-mtps.web.app (HTTPS) exige URL pública HTTPS
 *   (ej. https://callcenter.mtps.gob.sv vía proxy). Mientras `plantaUrlCertificada` sea HTTP,
 *   el Tablero abre planta en pestaña (manual) y deja ranking/productividad SIAC conectados.
 */

export type PlantaModoUi = 'embed' | 'manual_pestana'

export type PlantaUrlsResueltas = {
  dmsAgente: string
  desempeno: string
  agentes: string
  /** Base pública configurada (hoy puede ser HTTP LAN; futuro HTTPS certificado). */
  publicaBase: string
  /** true si la base pública ya es https://… */
  publicaEsHttps: boolean
  /** Si SIAC va por HTTPS y la URL de embed no es HTTPS → no iframe. */
  puedeEmbeberDesempeno: boolean
  puedeEmbeberAgentes: boolean
  modo: PlantaModoUi
  /** Condiciones pendientes para embed completo. */
  condicionesPendientes: string[]
}

export type PlantaConfigUrls = {
  dmsAgenteUrl: string
  tableroDesempenoUrl: string
  tableroAgentesUrl: string
  /**
   * Link “público” de planta: hoy sin certificado (HTTP LAN);
   * mañana https://callcenter.mtps.gob.sv (proxy TLS).
   */
  plantaUrlCertificada: string
}

/** Condiciones funcionales hasta tener proxy TLS (documentación operativa). */
export const PLANTA_CONDICIONES_EMBED = [
  'DNS callcenter.mtps.gob.sv (o nombre acordado) apunta al proxy HTTPS',
  'Certificado TLS confiable en PCs MTPS',
  'Reverse proxy HTTPS hacia el origen de VITE_PBX_ORIGEN (y ruta para el puerto del tablero)',
  'Campo Mantenimiento «URL planta certificada» actualizado a https://…',
  'CSP SIAC frame-src incluye ese host HTTPS',
] as const

export function esUrlHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

export function esUrlHttp(url: string): boolean {
  try {
    return new URL(url).protocol === 'http:'
  } catch {
    return false
  }
}

/** SIAC en HTTPS no puede embeber http:// (contenido mixto). */
export function plantaIframeBloqueadoPorMixedContent(urlEmbed: string): boolean {
  if (typeof window === 'undefined') return false
  return window.location.protocol === 'https:' && esUrlHttp(urlEmbed)
}

/**
 * Si `publicaBase` es un origen (path `/`), reemplaza origen de `lanUrl` conservando path/query.
 * Si `publicaBase` viene vacío, devuelve `lanUrl`.
 */
export function aplicarOrigenPublico(lanUrl: string, publicaBase: string): string {
  const base = publicaBase.trim()
  if (!base) return lanUrl
  try {
    const lan = new URL(lanUrl)
    const pub = new URL(base.includes('://') ? base : `https://${base}`)
    // Origen + path vacío o solo / → reescribir host; si publica trae path, se usa como base de agentes
    if (pub.pathname === '/' || pub.pathname === '') {
      // Puerto 3600 en LAN no se puede mapear solo con origen 443: se deja path LAN
      // y se cambia host; el proxy debe enrutar (ej. / → :80, /supervisor → :3600).
      const portPart =
        lan.port && lan.port !== '80' && lan.port !== '443' ? `:${lan.port}` : ''
      // Si publica es HTTPS estándar, no copiar :3600 al host público
      if (pub.protocol === 'https:' && lan.port === '3600') {
        return `${pub.origin}/supervisor/${lan.search}${lan.hash}`
      }
      if (pub.protocol === 'https:') {
        return `${pub.origin}${lan.pathname}${lan.search}${lan.hash}`
      }
      // Pública aún HTTP: mantener LAN tal cual si es el mismo host
      return `${pub.protocol}//${pub.hostname}${portPart || (lan.port ? `:${lan.port}` : '')}${lan.pathname}${lan.search}${lan.hash}`
    }
    return lanUrl
  } catch {
    return lanUrl
  }
}

export function resolvePlantaUrls(cfg: PlantaConfigUrls): PlantaUrlsResueltas {
  const publicaBase =
    cfg.plantaUrlCertificada.trim() ||
    (() => {
      try {
        return new URL(cfg.tableroDesempenoUrl).origin
      } catch {
        return pbxOrigen()
      }
    })()

  const publicaEsHttps = esUrlHttps(publicaBase)

  const desempeno = publicaEsHttps
    ? aplicarOrigenPublico(cfg.tableroDesempenoUrl, publicaBase)
    : cfg.tableroDesempenoUrl
  const agentes = publicaEsHttps
    ? aplicarOrigenPublico(cfg.tableroAgentesUrl, publicaBase)
    : cfg.tableroAgentesUrl
  const dmsAgente = publicaEsHttps
    ? aplicarOrigenPublico(cfg.dmsAgenteUrl, publicaBase)
    : cfg.dmsAgenteUrl

  const bloqueoDes = plantaIframeBloqueadoPorMixedContent(desempeno)
  const bloqueoAge = plantaIframeBloqueadoPorMixedContent(agentes)

  const condicionesPendientes: string[] = []
  if (!publicaEsHttps) {
    condicionesPendientes.push(
      ...PLANTA_CONDICIONES_EMBED.map((c) => String(c)),
      'Mientras la URL certificada sea HTTP, abra planta en pestaña (manual) o Bridge'
    )
  } else if (bloqueoDes || bloqueoAge) {
    condicionesPendientes.push(
      'URL pública HTTPS no aplica aún en este navegador (revisar CSP / mixed content)'
    )
  }

  const puedeEmbeberDesempeno = !bloqueoDes && esUrlHttps(desempeno)
  const puedeEmbeberAgentes = !bloqueoAge && esUrlHttps(agentes)
  // En local HTTP se permite embeber HTTP LAN
  const embedLanOk =
    typeof window !== 'undefined' &&
    window.location.protocol === 'http:' &&
    (esUrlHttp(desempeno) || esUrlHttp(agentes))

  const puedeEmbed =
    (puedeEmbeberDesempeno && puedeEmbeberAgentes) ||
    (embedLanOk && !bloqueoDes && !bloqueoAge)

  return {
    dmsAgente,
    desempeno,
    agentes,
    publicaBase,
    publicaEsHttps,
    puedeEmbeberDesempeno: puedeEmbeberDesempeno || (embedLanOk && !bloqueoDes),
    puedeEmbeberAgentes: puedeEmbeberAgentes || (embedLanOk && !bloqueoAge),
    modo: puedeEmbed || embedLanOk ? 'embed' : 'manual_pestana',
    condicionesPendientes,
  }
}

/** Features que dependen de planta y cómo se cubren hoy. */
export const PLANTA_FEATURE_GATES = {
  aniBridge: {
    id: 'ani_bridge',
    requiere: 'Extensión MTPS-Bridge + agente.php (LAN HTTP OK)',
    estado: 'disponible_ecosistema' as const,
  },
  snapshotCmstat: {
    id: 'snapshot_cmstat',
    requiere: 'Bridge FETCH_DESEMPENO o LAN; Tablero abierto en slot',
    estado: 'disponible_ecosistema' as const,
  },
  rankingGestiones: {
    id: 'ranking_siac',
    requiere: 'Firestore gestiones (sin planta)',
    estado: 'disponible_ecosistema' as const,
  },
  productividadCc: {
    id: 'productividad_cc',
    requiere: 'gestiones + ccLlamadasDia (sin planta)',
    estado: 'disponible_ecosistema' as const,
  },
  iframeDesempeno: {
    id: 'iframe_desempeno',
    requiere: 'plantaUrlCertificada HTTPS + proxy',
    estado: 'pendiente_tls' as const,
  },
  iframeAgentes: {
    id: 'iframe_agentes',
    requiere: 'plantaUrlCertificada HTTPS + ruta /supervisor o subdominio',
    estado: 'pendiente_tls' as const,
  },
  estadoPlantaPorAgente: {
    id: 'estado_planta_agente',
    requiere: 'Bridge scrapea softphone o API planta (no implementado)',
    estado: 'pendiente_producto' as const,
  },
} as const
