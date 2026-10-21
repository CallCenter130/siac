/**
 * Dispara captura de desempeño planta a horas fijas (o manual).
 * Preferencia: extensión MTPS-Bridge (fetch LAN). Fallback: fetch directo (solo HTTP/LAN).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  guardarSnapshotDesempenoCc,
  listarSnapshotsDesempenoDiaCc,
  slotActivoAhora,
  existeSnapshotDesempenoCc,
  type DesempenoSnapshotCc,
  type SlotDesempenoId,
  type FuenteDesempenoCc,
} from '../api/desempenoSnapshotsCc'
import { fechaSvHoy } from '../api/llamadasDiaCc'
import { parseDesempenoHtmlCc } from '../lib/desempenoPlantaCc'

const BRIDGE_TIMEOUT_MS = 12000

type BridgeResult = {
  ok: boolean
  html?: string
  metricas?: ReturnType<typeof parseDesempenoHtmlCc> extends infer R
    ? R extends { metricas: infer M }
      ? M
      : never
    : never
  rangoDatos?: string
  error?: string
}

function pedirHtmlAlBridge(url: string): Promise<BridgeResult> {
  return new Promise((resolve) => {
    const requestId = `des-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    let done = false
    const finish = (r: BridgeResult) => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      window.removeEventListener('message', onMsg)
      resolve(r)
    }
    const onMsg = (ev: MessageEvent) => {
      const d = ev.data
      if (!d || typeof d !== 'object') return
      if (d.tipo !== 'MTPS_DESEMPENO_RESULT') return
      if (d.requestId && d.requestId !== requestId) return
      if (d.ok && (d.html || d.metricas)) {
        finish({
          ok: true,
          html: d.html ? String(d.html) : undefined,
          metricas: d.metricas,
          rangoDatos: d.rangoDatos ? String(d.rangoDatos) : undefined,
        })
      } else {
        finish({ ok: false, error: String(d.error || 'Bridge sin datos de planta') })
      }
    }
    const timer = window.setTimeout(() => {
      finish({ ok: false, error: 'Timeout bridge (¿extensión recargada v1.4.1?)' })
    }, BRIDGE_TIMEOUT_MS)
    window.addEventListener('message', onMsg)
    window.postMessage(
      { tipo: 'MTPS_REQUEST_DESEMPENO', requestId, url },
      '*'
    )
  })
}

async function fetchHtmlDirecto(url: string): Promise<string> {
  const res = await fetch(url, { credentials: 'omit', cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

export function useDesempenoSnapshotSchedulerCc(opts: {
  enabled: boolean
  urlDesempeno: string
  capturadoPor: string
}) {
  const { enabled, urlDesempeno, capturadoPor } = opts
  const [hoySnaps, setHoySnaps] = useState<DesempenoSnapshotCc[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  const refreshLista = useCallback(async () => {
    try {
      const rows = await listarSnapshotsDesempenoDiaCc(fechaSvHoy())
      setHoySnaps(rows)
    } catch {
      /* rules / offline */
    }
  }, [])

  const capturar = useCallback(
    async (slot: SlotDesempenoId, slotLabel: string, modo: 'auto' | 'manual') => {
      if (!urlDesempeno.trim() || !capturadoPor.trim()) {
        setStatus('Falta URL desempeño o usuario')
        return { ok: false as const }
      }
      if (inFlight.current) return { ok: false as const, skipped: 'busy' as const }
      inFlight.current = true
      setBusy(true)
      setStatus(modo === 'auto' ? `Capturando slot ${slotLabel}…` : 'Captura manual…')

      try {
        if (modo === 'auto') {
          const ya = await existeSnapshotDesempenoCc(fechaSvHoy(), slot)
          if (ya) {
            setStatus(`Slot ${slotLabel} ya guardado`)
            await refreshLista()
            return { ok: true as const, created: false }
          }
        }

        let fuente: FuenteDesempenoCc = modo === 'manual' ? 'manual' : 'bridge'
        let html: string | undefined
        let metricas
        let rangoDatos: string | undefined

        const bridge = await pedirHtmlAlBridge(urlDesempeno)
        if (bridge.ok) {
          html = bridge.html
          metricas = bridge.metricas
          rangoDatos = bridge.rangoDatos
          fuente = 'bridge'
        } else {
          try {
            html = await fetchHtmlDirecto(urlDesempeno)
            fuente = modo === 'manual' ? 'manual' : 'fetch'
          } catch {
            throw new Error(
              bridge.error ||
                'No se pudo leer planta (bridge v1.4.1 en LAN o Tablero en red MTPS)'
            )
          }
        }

        const result = await guardarSnapshotDesempenoCc({
          slot,
          slotLabel,
          capturadoPor,
          fuente,
          urlFuente: urlDesempeno,
          html,
          metricas,
          rangoDatos,
          soloSiNuevo: modo === 'auto',
        })

        setStatus(
          result.created
            ? `Guardado ${slotLabel} · ${result.snapshot.metricas.totalLlamadas} llamadas`
            : `Slot ${slotLabel} ya existía`
        )
        await refreshLista()
        return { ok: true as const, created: result.created }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setStatus(msg)
        return { ok: false as const, error: msg }
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    [urlDesempeno, capturadoPor, refreshLista]
  )

  useEffect(() => {
    if (!enabled) return
    void refreshLista()
  }, [enabled, refreshLista])

  useEffect(() => {
    if (!enabled || !urlDesempeno) return
    const tick = () => {
      const slot = slotActivoAhora(12)
      if (!slot) return
      void capturar(slot.id, slot.label, 'auto')
    }
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [enabled, urlDesempeno, capturar])

  return {
    hoySnaps,
    status,
    busy,
    capturar,
    refreshLista,
  }
}
