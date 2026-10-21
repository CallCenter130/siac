/**
 * Receptor DMS / MTPS-Chrome-Bridge → SIAC (postMessage).
 * Contrato: docs/33-dms-bridge-telefonia.md
 *
 * Requisitos para ANI automático:
 * 1) Extensión Chrome MTPS-Chrome-Bridge instalada y activa en esta pestaña
 * 2) Pestaña del CMS planta (agente.php) abierta y logueada en el mismo Chrome
 */

import { useEffect, useRef, useState } from 'react'
import { colaDesdePayload, estadoAgenteDesdePayload } from '../lib/evidenciaLlamadaEstado'
import { normalizarTelefonoCc, analizarTelefonoCc } from '../lib/identidadCc'

/** URL del panel agente DMS (CMS planta telefónica). Default HTTP en LAN; puede ser HTTPS si hay TLS. */
export const DMS_AGENTE_URL = 'http://172.16.0.1/CallCenterV2/agente.php'

export type DmsCallPayload = {
  telefono: string
  callId: string
  extension: string
  tipoNumero: string
  origen: string
  evento: 'INICIO' | 'FIN' | string
  /**
   * Estado del agente en la planta. El bridge 1.4.1 lo manda; la 1.4.0 (solo snapshots) no.
   * Vacío: usar el último `MTPS_AGENT_STATE` si era pausa.
   */
  estadoAgente?: string
  /** Motivo de la pausa, si la planta lo muestra aparte del estado. */
  tipoPausa?: string
  /** Epoch ms en que el bridge vio la pausa por primera vez en esta página. */
  estadoDesdeMs?: number | null
  /** Cola, si el bridge la manda. Hoy no viene en el DOM que lee la extensión. */
  cola?: string
}

/** Aviso de pausa/disponible sin llamada, para recordarlo antes del INICIO. */
export type DmsAgentState = {
  estadoAgente: string
  tipoPausa: string
  estadoDesde: string
  estadoDesdeMs: number | null
  extension: string
}

export type DmsBridgeStatus = {
  /** Extensión content-crm inyectada en esta pestaña. */
  extension: boolean
  /** Pestaña DMS (agente.php) abierta según heartbeat de la extensión. */
  dmsTab: boolean
  /** Bridge no deshabilitado en el popup de la extensión. */
  enabled: boolean
  /**
   * true cuando ya terminó la ventana de detección (~3 s).
   * Si false, aún puede estar cargando el content script.
   */
  probed: boolean
  /**
   * `MTPS_BRIDGE_STATUS.version` o el detalle de `mtps-bridge-ready`.
   * null hasta que la extensión la informe.
   */
  version?: string | null
}

export function bridgeListo(status: DmsBridgeStatus): boolean {
  return status.probed && status.extension && status.dmsTab && status.enabled !== false
}

function tryParse(data: unknown): Record<string, unknown> | null {
  if (!data) return null
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as Record<string, unknown>
    } catch {
      return null
    }
  }
  if (typeof data === 'object') return data as Record<string, unknown>
  return null
}

function normalizarEvento(d: Record<string, unknown>): string {
  return String(d.evento || d.event || '')
    .trim()
    .toUpperCase()
}

function esFin(evento: string): boolean {
  return evento === 'FIN' || evento === 'HANGUP' || evento === 'FIN_LLAMADA'
}

/** Números / orígenes de prueba (5555555, 77770001, etc.) — no deben abrir llamada en SIAC. */
export function esAniDePrueba(
  telefono: string,
  origen = ''
): boolean {
  const o = String(origen || '').toUpperCase()
  if (
    o === 'BRIDGE_TEST' ||
    o === 'SIMULACION' ||
    o.startsWith('BRIDGE-TEST') ||
    o.startsWith('SIM-')
  ) {
    return true
  }
  const d = String(telefono || '').replace(/\D/g, '')
  if (!d) return false
  if (d === '77770001' || d === '5555555' || d === '555555' || d === '55555555') {
    return true
  }
  if (/^5{6,}$/.test(d)) return true
  return false
}

function esLlamada(d: Record<string, unknown>): boolean {
  const tipo = String(d.tipo || '')
  if (tipo === 'MTPS_AGENT_STATE' || tipo === 'MTPS_BRIDGE_STATUS') return false
  return (
    tipo === 'MTPS_CALL' ||
    tipo === 'CALL_DATA' ||
    !!(d.telefono || d.numero || d.ani)
  )
}

function leerEpochMs(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

function tipoPausaDesdePayload(d: Record<string, unknown>): string {
  return String(d.tipoPausa || d.tipo_pausa || '').trim()
}

function estadoDesdeMsDesdePayload(d: Record<string, unknown>): number | null {
  return leerEpochMs(d.estadoDesdeMs ?? d.estado_desde_ms ?? d.pausaDesdeMs)
}

function versionReportada(d: Record<string, unknown>): string | null {
  const raw = d.version ?? d.bridgeVersion
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const s = String(raw).trim()
  return s || null
}

function leerMarcaDom(): boolean {
  return document.documentElement.getAttribute('data-mtps-bridge') === '1'
}

export function parseDmsMessage(raw: unknown): {
  status?: Pick<DmsBridgeStatus, 'extension' | 'dmsTab' | 'enabled'> & {
    version: string | null
  }
  call?: DmsCallPayload
  fin?: boolean
  agentState?: DmsAgentState
} | null {
  const d0 = tryParse(raw)
  if (!d0) return null

  // Compat: a veces el evento viene anidado en `payload`
  const d =
    d0.payload && typeof d0.payload === 'object'
      ? ({ ...d0, ...(d0.payload as Record<string, unknown>) } as Record<string, unknown>)
      : d0

  if (String(d.tipo || '') === 'MTPS_BRIDGE_STATUS') {
    return {
      status: {
        extension: !!d.extension,
        dmsTab: !!d.dmsTab,
        enabled: d.enabled !== false,
        version: versionReportada(d),
      },
    }
  }

  if (String(d.tipo || '') === 'MTPS_AGENT_STATE') {
    return {
      agentState: {
        estadoAgente: estadoAgenteDesdePayload(d),
        tipoPausa: tipoPausaDesdePayload(d),
        estadoDesde: String(d.estadoDesde || d.estado_desde || '').trim(),
        estadoDesdeMs: estadoDesdeMsDesdePayload(d),
        extension: String(d.extension || ''),
      },
    }
  }

  const evento = normalizarEvento(d)
  if (esFin(evento)) {
    return {
      fin: true,
      call: {
        telefono: '',
        callId: '',
        extension: String(d.extension || d.valExtension || ''),
        tipoNumero: '',
        origen: String(d.origen || 'POSTMESSAGE'),
        evento: 'FIN',
      },
    }
  }

  if (!esLlamada(d)) return null

  const rawTel = String(d.telefono || d.numero || d.ani || '')
  const analisis = analizarTelefonoCc(rawTel)
  // Prefijo planta 50300 sin dígitos suficientes aún → esperar ANI completo
  if (analisis.tipo === 'INVALIDO') return null

  const telefono = normalizarTelefonoCc(rawTel)
  if (!telefono || telefono.length < 7) return null

  const origen = String(d.origen || 'POSTMESSAGE')
  if (esAniDePrueba(telefono, origen)) return null

  return {
    call: {
      telefono,
      callId: String(d.callId || d.codigo || d.txtCodigo || d.call_id || ''),
      extension: String(d.extension || d.valExtension || d.ext || ''),
      tipoNumero:
        String(d.tipoNumero || d.tipo_numero || '') ||
        (analisis.troncalIntl || analisis.tipo === 'INTERNACIONAL' ? 'INTERNACIONAL' : ''),
      origen,
      evento: evento || 'INICIO',
      estadoAgente: estadoAgenteDesdePayload(d),
      tipoPausa: tipoPausaDesdePayload(d),
      estadoDesdeMs: estadoDesdeMsDesdePayload(d),
      cola: colaDesdePayload(d),
    },
  }
}

type Options = {
  enabled?: boolean
  /** ms antes de marcar `probed` si no llega señal de la extensión (default 3500). */
  probeMs?: number
  onCallStart?: (call: DmsCallPayload) => void
  onCallEnd?: () => void
  /** Pausa o disponible avisados sin llamada (`MTPS_AGENT_STATE`). */
  onAgentState?: (state: DmsAgentState) => void
}

/**
 * Escucha postMessage del content-crm y diagnostica extensión + pestaña DMS.
 */
export function useDmsBridge(options: Options = {}) {
  const { enabled = true, probeMs = 3500, onCallStart, onCallEnd, onAgentState } = options
  const [status, setStatus] = useState<DmsBridgeStatus>({
    extension: false,
    dmsTab: false,
    enabled: true,
    probed: false,
    version: null,
  })
  const [lastCall, setLastCall] = useState<DmsCallPayload | null>(null)
  const startRef = useRef(onCallStart)
  const endRef = useRef(onCallEnd)
  const agentRef = useRef(onAgentState)
  startRef.current = onCallStart
  endRef.current = onCallEnd
  agentRef.current = onAgentState

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    function marcarExtension() {
      setStatus((s) => (s.extension ? s : { ...s, extension: true }))
    }

    if (leerMarcaDom()) marcarExtension()

    const mo = new MutationObserver(() => {
      if (leerMarcaDom()) marcarExtension()
    })
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-mtps-bridge'],
    })

    function onReady(ev: Event) {
      const detail = (ev as CustomEvent<{ version?: string }>).detail
      const version =
        detail && typeof detail.version === 'string' ? detail.version.trim() : ''
      setStatus((prev) => ({
        ...prev,
        extension: true,
        version: version || prev.version || null,
        probed: version ? true : prev.probed,
      }))
    }

    function onMessage(ev: MessageEvent) {
      const parsed = parseDmsMessage(ev.data)
      if (!parsed) return

      if (parsed.status) {
        setStatus((prev) => ({
          ...prev,
          extension: parsed.status!.extension,
          dmsTab: parsed.status!.dmsTab,
          enabled: parsed.status!.enabled,
          version: parsed.status!.version ?? prev.version ?? null,
          probed: true,
        }))
        return
      }

      if (parsed.agentState) {
        agentRef.current?.(parsed.agentState)
        return
      }

      if (parsed.fin) {
        setLastCall(null)
        endRef.current?.()
        return
      }

      if (parsed.call) {
        setLastCall(parsed.call)
        setStatus((s) => ({
          ...s,
          extension:
            s.extension ||
            String(parsed.call!.origen).toUpperCase().includes('EXTENSION'),
          probed: true,
        }))
        startRef.current?.(parsed.call)
      }
    }

    window.addEventListener('message', onMessage)
    window.addEventListener('mtps-bridge-ready', onReady)

    // Solicita status si la extensión ya está (content-crm publica cada 2 s;
    // el ping ayuda a forzar un ciclo en CRM legacy; aquí no hace daño).
    try {
      window.postMessage({ tipo: 'MTPS_BRIDGE_PING' }, '*')
    } catch {
      /* ignore */
    }

    const probeTimer = window.setTimeout(() => {
      setStatus((s) => {
        if (s.probed) return s
        const ext = s.extension || leerMarcaDom()
        return { ...s, extension: ext, probed: true }
      })
    }, probeMs)

    // Re-chequeo periódico de la marca DOM (por si el content script llega tarde)
    const pollDom = window.setInterval(() => {
      if (leerMarcaDom()) marcarExtension()
    }, 1500)

    return () => {
      mo.disconnect()
      window.removeEventListener('message', onMessage)
      window.removeEventListener('mtps-bridge-ready', onReady)
      window.clearTimeout(probeTimer)
      window.clearInterval(pollDom)
    }
  }, [enabled, probeMs])

  return {
    status,
    lastCall,
    listo: bridgeListo(status),
  }
}
