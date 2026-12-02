/**
 * Dispara captura de desempeño planta a horas fijas (o manual).
 * Preferencia: extensión MTPS-Bridge (fetch LAN). Fallback: fetch directo (solo HTTP/LAN).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  guardarSnapshotDesempenoCc,
  listarSnapshotsDesempenoDiaCc,
  slotPendienteParaCapturarAhora,
  existeSnapshotDesempenoCc,
  type DesempenoSnapshotCc,
  type SlotDesempenoId,
  type FuenteDesempenoCc,
} from '../api/desempenoSnapshotsCc'
import { fechaSvHoy } from '../api/llamadasDiaCc'
import { parseDesempenoHtmlCc } from '../lib/desempenoPlantaCc'

const BRIDGE_TIMEOUT_MS = 12000
const NO_BRIDGE_TIMEOUT_MS = 3500
const AUTO_FAIL_COOLDOWN_MS = 5 * 60_000

type BridgeResult = {
  ok: boolean
  html?: string
  metricas?: ReturnType<typeof parseDesempenoHtmlCc> extends infer R
    ? R extends { metricas: infer M }
      ? M
      : never
    : never
  rangoDatos?: string
  url?: string
  error?: string
}

function pedirHtmlAlBridge(url: string): Promise<BridgeResult> {
  return new Promise((resolve) => {
    const requestId = `des-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const bridgeEnDom =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-mtps-bridge') === '1'
    const timeoutMs = bridgeEnDom ? BRIDGE_TIMEOUT_MS : NO_BRIDGE_TIMEOUT_MS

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
          url: d.url ? String(d.url) : undefined,
        })
      } else {
        finish({ ok: false, error: String(d.error || 'Bridge sin datos de planta') })
      }
    }
    const timer = window.setTimeout(() => {
      finish({
        ok: false,
        error: bridgeEnDom
          ? 'Timeout bridge (verifique conexión LAN a planta)'
          : 'Extensión MTPS-Bridge no detectada en esta pestaña',
      })
    }, timeoutMs)
    window.addEventListener('message', onMsg)
    window.postMessage(
      {
        tipo: 'MTPS_REQUEST_DESEMPENO',
        requestId,
        ...(url.trim() ? { url: url.trim() } : {}),
      },
      '*'
    )
  })
}

async function fetchHtmlDirecto(url: string): Promise<string> {
  const target = url.trim()
  if (!target) throw new Error('Sin URL directa configurada')
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    /^http:/i.test(target)
  ) {
    throw new Error('Bloqueo Mixed Content (HTTPS → HTTP LAN requiere MTPS-Bridge)')
  }
  const res = await fetch(target, { credentials: 'omit', cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

export type DesempenoSnapshotSchedulerState = {
  hoySnaps: DesempenoSnapshotCc[]
  status: string | null
  busy: boolean
  capturar: (
    slot: SlotDesempenoId,
    slotLabel: string,
    modo: 'auto' | 'manual'
  ) => Promise<{ ok: boolean; created?: boolean; skipped?: string; error?: string }>
  refreshLista: () => Promise<void>
}

export function useDesempenoSnapshotSchedulerCc(opts: {
  enabled: boolean
  urlDesempeno: string
  capturadoPor: string
}): DesempenoSnapshotSchedulerState {
  const { enabled, urlDesempeno, capturadoPor } = opts
  const [hoySnaps, setHoySnaps] = useState<DesempenoSnapshotCc[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const hoySnapsRef = useRef<DesempenoSnapshotCc[]>([])
  const loadedFechaRef = useRef<string | null>(null)
  const failCooldownRef = useRef<Map<string, number>>(new Map())

  const refreshLista = useCallback(async () => {
    const hoy = fechaSvHoy()
    try {
      const rows = await listarSnapshotsDesempenoDiaCc(hoy)
      hoySnapsRef.current = rows
      loadedFechaRef.current = hoy
      setHoySnaps(rows)
    } catch {
      /* rules / offline */
    }
  }, [])

  const capturar = useCallback(
    async (slot: SlotDesempenoId, slotLabel: string, modo: 'auto' | 'manual') => {
      if (!capturadoPor.trim()) {
        setStatus('Falta usuario autenticado para guardar snapshot')
        return { ok: false as const }
      }
      if (inFlight.current) return { ok: false as const, skipped: 'busy' as const }
      inFlight.current = true
      setBusy(true)
      setStatus(modo === 'auto' ? `Capturando slot ${slotLabel}…` : 'Captura manual…')

      const fechaHoy = fechaSvHoy()
      try {
        if (modo === 'auto') {
          const ya = await existeSnapshotDesempenoCc(fechaHoy, slot)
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
        let urlFuente = urlDesempeno.trim() || 'bridge:cmstat'

        const bridge = await pedirHtmlAlBridge(urlDesempeno)
        if (bridge.ok) {
          html = bridge.html
          metricas = bridge.metricas
          rangoDatos = bridge.rangoDatos
          if (bridge.url) urlFuente = bridge.url
          fuente = modo === 'manual' ? 'manual' : 'bridge'
        } else {
          try {
            html = await fetchHtmlDirecto(urlDesempeno)
            fuente = modo === 'manual' ? 'manual' : 'fetch'
          } catch {
            throw new Error(
              bridge.error ||
                'No se pudo leer planta (MTPS-Bridge v1.4.1 en LAN o URL HTTPS)'
            )
          }
        }

        const result = await guardarSnapshotDesempenoCc({
          fecha: fechaHoy,
          slot,
          slotLabel,
          capturadoPor,
          fuente,
          urlFuente,
          html,
          metricas,
          rangoDatos,
          soloSiNuevo: modo === 'auto',
        })

        failCooldownRef.current.delete(`${fechaHoy}_${slot}`)
        setStatus(
          result.created
            ? `Guardado ${slotLabel} · ${result.snapshot.metricas.totalLlamadas} llamadas`
            : `Slot ${slotLabel} ya existía`
        )
        await refreshLista()
        return { ok: true as const, created: result.created }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        if (modo === 'auto') {
          failCooldownRef.current.set(`${fechaHoy}_${slot}`, Date.now())
        }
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
    if (!enabled || !capturadoPor.trim()) return
    let cancelled = false

    const tick = async () => {
      const hoy = fechaSvHoy()
      if (loadedFechaRef.current !== hoy) {
        await refreshLista()
      }
      if (cancelled) return
      const slot = slotPendienteParaCapturarAhora(hoySnapsRef.current, 12)
      if (!slot) return
      const key = `${hoy}_${slot.id}`
      const lastFail = failCooldownRef.current.get(key) || 0
      if (Date.now() - lastFail < AUTO_FAIL_COOLDOWN_MS) return
      void capturar(slot.id, slot.label, 'auto')
    }

    void tick()
    const id = window.setInterval(() => {
      void tick()
    }, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [enabled, capturadoPor, refreshLista, capturar])

  return {
    hoySnaps,
    status,
    busy,
    capturar,
    refreshLista,
  }
}
