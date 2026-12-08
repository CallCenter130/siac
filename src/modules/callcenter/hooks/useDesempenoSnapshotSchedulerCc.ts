/**
 * Captura del tablero de desempeño de planta (cmstat):
 *  - cada 15 min (06:00–19:00 SV) → `ccDesempenoCapturas` + resumen `ccDesempenoDia`;
 *  - los 5 cortes fijos (06/09/13/15/18) → `ccDesempenoSnapshots`, con los mismos datos.
 * Solo corre en sesiones ROOT / ADMIN / JEFE_CC / SUPERVISOR_CC (nunca colaboradores).
 * Escritor único: cada bucket se reserva con una transacción antes de consultar la planta,
 * así varias sesiones de jefatura abiertas generan una sola consulta por bucket.
 * Preferencia: extensión MTPS-Bridge (fetch LAN en segundo plano, sin abrir pestañas).
 * Fallback: fetch directo (solo HTTP/LAN).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { hasAnyRole, useAuth } from '@/core'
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
import {
  horaSvAhora,
  minutoSvAhora,
  parseDesempenoHtmlCc,
  type MetricasDesempenoCc,
} from '../lib/desempenoPlantaCc'
import {
  completarCapturaDesempenoCc,
  reservarCapturaDesempenoCc,
} from '../api/desempenoCapturasCc'
import {
  bucketCapturaPlantaCc,
  ROLES_CAPTURA_PLANTA_CC,
} from '../lib/kpiPlantaRealCc'

const BRIDGE_TIMEOUT_MS = 12000
const NO_BRIDGE_TIMEOUT_MS = 3500
const AUTO_FAIL_COOLDOWN_MS = 5 * 60_000
/** Si otra sesión tiene el bucket reservado, reintentar (su reserva vence a los 3 min). */
const EN_CURSO_RETRY_MS = 60_000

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
  /** true si la sesión tiene rol para capturar planta (jefe / supervisor CC o superior). */
  permitido: boolean
  /** Última captura de 15 min hecha por esta sesión (hora HH:MM). */
  ultimaCaptura15: { hora: string; metricas: MetricasDesempenoCc } | null
  capturar: (
    slot: SlotDesempenoId,
    slotLabel: string,
    modo: 'auto' | 'manual'
  ) => Promise<{ ok: boolean; created?: boolean; skipped?: string; error?: string }>
  refreshLista: () => Promise<void>
}

type LecturaPlanta = {
  metricas: MetricasDesempenoCc
  rangoDatos?: string
  fuente: FuenteDesempenoCc
  urlFuente: string
  html?: string
}

async function leerPlanta(urlDesempeno: string, modo: 'auto' | 'manual'): Promise<LecturaPlanta> {
  let urlFuente = urlDesempeno.trim() || 'bridge:cmstat'
  const bridge = await pedirHtmlAlBridge(urlDesempeno)
  let html: string | undefined
  let metricas: MetricasDesempenoCc | undefined
  let rangoDatos: string | undefined
  let fuente: FuenteDesempenoCc = modo === 'manual' ? 'manual' : 'bridge'
  if (bridge.ok) {
    html = bridge.html
    metricas = bridge.metricas
    rangoDatos = bridge.rangoDatos
    if (bridge.url) urlFuente = bridge.url
  } else {
    try {
      html = await fetchHtmlDirecto(urlDesempeno)
      fuente = modo === 'manual' ? 'manual' : 'fetch'
    } catch {
      throw new Error(
        bridge.error || 'No se pudo leer planta (MTPS-Bridge 1.5.0 en LAN o URL HTTPS)'
      )
    }
  }
  if (!metricas && html) {
    const parsed = parseDesempenoHtmlCc(html)
    if (!parsed) throw new Error('No se pudieron leer métricas del HTML de planta')
    metricas = parsed.metricas
    if (!rangoDatos && parsed.rangoDatos) rangoDatos = String(parsed.rangoDatos).trim()
  }
  if (!metricas) throw new Error('Faltan métricas de desempeño')
  return { metricas, rangoDatos, fuente, urlFuente, html }
}

export function useDesempenoSnapshotSchedulerCc(opts: {
  enabled: boolean
  urlDesempeno: string
  capturadoPor: string
}): DesempenoSnapshotSchedulerState {
  const { urlDesempeno, capturadoPor } = opts
  const auth = useAuth()
  const permitido = hasAnyRole(auth.profile?.roles || [], [...ROLES_CAPTURA_PLANTA_CC])
  // Nunca captura en sesiones de colaborador, aunque la pantalla pida `enabled`.
  const enabled = opts.enabled && permitido
  const [hoySnaps, setHoySnaps] = useState<DesempenoSnapshotCc[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ultimaCaptura15, setUltimaCaptura15] =
    useState<DesempenoSnapshotSchedulerState['ultimaCaptura15']>(null)
  const inFlight = useRef(false)
  const hoySnapsRef = useRef<DesempenoSnapshotCc[]>([])
  const loadedFechaRef = useRef<string | null>(null)
  const failCooldownRef = useRef<Map<string, number>>(new Map())
  const bucketHechoRef = useRef<string>('')
  const sesionIdRef = useRef(
    `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  )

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
      if (!permitido) {
        setStatus('Solo jefatura o supervisión de Call Center captura datos de planta')
        return { ok: false as const, skipped: 'rol' as const }
      }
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

        const lect = await leerPlanta(urlDesempeno, modo)
        const result = await guardarSnapshotDesempenoCc({
          fecha: fechaHoy,
          slot,
          slotLabel,
          capturadoPor,
          fuente: lect.fuente,
          urlFuente: lect.urlFuente,
          metricas: lect.metricas,
          rangoDatos: lect.rangoDatos,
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
    [urlDesempeno, capturadoPor, refreshLista, permitido]
  )

  /** Captura de 15 min con reserva (escritor único) + corte fijo pendiente con los mismos datos. */
  const capturarBucket = useCallback(
    async (fecha: string, bucket: { id: string; label: string }) => {
      const key = `${fecha}_${bucket.id}`
      if (inFlight.current) return
      inFlight.current = true
      setBusy(true)
      try {
        const email = capturadoPor.trim().toLowerCase()
        const reserva = await reservarCapturaDesempenoCc({
          fecha,
          bucket: bucket.id,
          hora: bucket.label,
          email,
          sesionId: sesionIdRef.current,
        })
        if (reserva === 'ya-capturada') {
          bucketHechoRef.current = key
          return
        }
        if (reserva === 'en-curso') {
          failCooldownRef.current.set(`b_${key}`, Date.now() - AUTO_FAIL_COOLDOWN_MS + EN_CURSO_RETRY_MS)
          return
        }
        setStatus(`Capturando planta ${bucket.label}…`)
        const lect = await leerPlanta(urlDesempeno, 'auto')
        await completarCapturaDesempenoCc({
          fecha,
          bucket: bucket.id,
          hora: bucket.label,
          email,
          sesionId: sesionIdRef.current,
          metricas: lect.metricas,
          rangoDatos: lect.rangoDatos,
          fuente: lect.fuente,
          urlFuente: lect.urlFuente,
        })
        bucketHechoRef.current = key
        failCooldownRef.current.delete(`b_${key}`)
        setUltimaCaptura15({ hora: bucket.label, metricas: lect.metricas })
        setStatus(`Captura ${bucket.label} · ${lect.metricas.totalLlamadas} llamadas`)

        // Corte fijo pendiente (06/09/13/15/18): se guarda con la misma lectura, sin otra consulta.
        const slot = slotPendienteParaCapturarAhora(hoySnapsRef.current, 12)
        if (slot) {
          await guardarSnapshotDesempenoCc({
            fecha,
            slot: slot.id,
            slotLabel: slot.label,
            capturadoPor: email,
            fuente: lect.fuente,
            urlFuente: lect.urlFuente,
            metricas: lect.metricas,
            rangoDatos: lect.rangoDatos,
            soloSiNuevo: true,
          }).catch(() => undefined)
          await refreshLista()
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        failCooldownRef.current.set(`b_${key}`, Date.now())
        setStatus(msg)
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    [capturadoPor, urlDesempeno, refreshLista]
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
      const bucket = bucketCapturaPlantaCc(horaSvAhora(), minutoSvAhora())
      if (bucket) {
        const key = `${hoy}_${bucket.id}`
        if (bucketHechoRef.current !== key) {
          const lastFail = failCooldownRef.current.get(`b_${key}`) || 0
          if (Date.now() - lastFail >= AUTO_FAIL_COOLDOWN_MS) {
            await capturarBucket(hoy, bucket)
          }
          return
        }
      }
      // Recuperación de un corte fijo que quedó sin guardar (p. ej. sesión abierta tarde).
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
  }, [enabled, capturadoPor, refreshLista, capturar, capturarBucket])

  return {
    hoySnaps,
    status,
    busy,
    permitido,
    ultimaCaptura15,
    capturar,
    refreshLista,
  }
}
