import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useAuth } from '@/core'
import {
  SIAC_OPERATIVO_DEFAULTS,
  loadSiacOperativo,
} from '@/modules/mantenimiento/api/siacOperativo'
import { subscribeGestionesDiaCc } from '../api/gestionesDiaCc'
import {
  SLOTS_DESEMPENO_CC,
  slotParaCapturaManual,
  type SlotDesempenoId,
} from '../api/desempenoSnapshotsCc'
import { fechaSvHoy } from '../api/llamadasDiaCc'
import {
  useDesempenoSnapshotSchedulerCc,
  type DesempenoSnapshotSchedulerState,
} from '../hooks/useDesempenoSnapshotSchedulerCc'
import {
  etiquetaFechaRanking,
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'
import {
  PLANTA_FEATURE_GATES,
  resolvePlantaUrls,
  type PlantaUrlsResueltas,
} from '../lib/plantaCc'
import { AvisoFaltaSiacOperativo } from './AvisoFaltaSiacOperativo'

const ZOOM_AGENTES = [
  { label: '65%', value: 0.65 },
  { label: '75%', value: 0.75 },
  { label: '85%', value: 0.85 },
  { label: '100%', value: 1 },
] as const

const ZOOM_DEFAULT = 0.85

function reloadIframe(el: HTMLIFrameElement | null) {
  if (!el) return
  const src = el.src
  el.src = 'about:blank'
  window.setTimeout(() => {
    el.src = src
  }, 30)
}

function tonoCount(count: number, max: number): string {
  if (max <= 0) return 'bg-emerald-50 text-emerald-950'
  const r = count / max
  if (r >= 0.85) return 'bg-emerald-700 text-white'
  if (r >= 0.55) return 'bg-emerald-500 text-white'
  if (r >= 0.3) return 'bg-emerald-200 text-emerald-950'
  return 'bg-emerald-50 text-emerald-950'
}

function defaultsPlanta(): PlantaUrlsResueltas {
  return resolvePlantaUrls({
    dmsAgenteUrl: SIAC_OPERATIVO_DEFAULTS.dmsAgenteUrl,
    tableroDesempenoUrl: SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl,
    tableroAgentesUrl: SIAC_OPERATIVO_DEFAULTS.tableroAgentesUrl,
    plantaUrlCertificada: SIAC_OPERATIVO_DEFAULTS.plantaUrlCertificada,
  })
}

function PanelPlantaExterna({
  titulo,
  url,
  puedeEmbeber,
  alturaClass,
  children,
}: {
  titulo: string
  url: string
  puedeEmbeber: boolean
  alturaClass: string
  children?: ReactNode
}) {
  if (!url.trim()) {
    return (
      <div className={`flex items-center bg-amber-50 px-4 ${alturaClass}`}>
        <AvisoFaltaSiacOperativo />
      </div>
    )
  }
  if (!puedeEmbeber) {
    return (
      <div
        className={`flex flex-col items-start justify-center gap-3 bg-amber-50 px-4 py-6 ${alturaClass}`}
      >
        <p className="text-sm font-semibold text-amber-950">
          Planta · abrir en pestaña (manual)
        </p>
        <p className="max-w-lg text-xs leading-relaxed text-amber-900/90">
          SIAC va por <strong>https://</strong> y la URL certificada aún es HTTP (sin proxy TLS).
          El embed queda pendiente hasta{' '}
          <code className="rounded bg-amber-100 px-0.5">plantaUrlCertificada</code> en HTTPS
          (Mantenimiento). Ranking SIAC, productividad y snapshots cmstat vía Bridge siguen
          activos.
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded bg-mtps-navy px-3 py-2 text-xs font-semibold text-white hover:bg-mtps-navy-mid"
        >
          Abrir {titulo} en pestaña nueva
        </a>
      </div>
    )
  }
  return <>{children}</>
}

/**
 * Tablero híbrido supervisión CC: KPI planta + ranking SIAC + agentes.
 * Snapshots desempeño 06/09/13/15/18 vía bridge (LAN) → Firestore.
 */
export function PanelTableroHibridoCc(props?: {
  snapshotScheduler?: DesempenoSnapshotSchedulerState
}) {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const hoy = fechaSvHoy()
  const [planta, setPlanta] = useState<PlantaUrlsResueltas>(defaultsPlanta)
  /** URL LAN cmstat para Bridge (nunca reescribir a proxy público). */
  const [urlDesempenoLan, setUrlDesempenoLan] = useState(
    SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl
  )
  const [loadingCfg, setLoadingCfg] = useState(true)
  const [clock, setClock] = useState(() => new Date())
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [rankingErr, setRankingErr] = useState<string | null>(null)
  const [zoomAgentes, setZoomAgentes] = useState(ZOOM_DEFAULT)
  const desempenoRef = useRef<HTMLIFrameElement>(null)
  const agentesRef = useRef<HTMLIFrameElement>(null)

  const localScheduler = useDesempenoSnapshotSchedulerCc({
    enabled: !props?.snapshotScheduler && !loadingCfg,
    urlDesempeno: urlDesempenoLan,
    capturadoPor: yo,
  })
  const { hoySnaps, status: snapStatus, busy: snapBusy, capturar } =
    props?.snapshotScheduler ?? localScheduler

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const cfg = await loadSiacOperativo()
        if (cancelled) return
        setUrlDesempenoLan(cfg.tableroDesempenoUrl)
        setPlanta(
          resolvePlantaUrls({
            dmsAgenteUrl: cfg.dmsAgenteUrl,
            tableroDesempenoUrl: cfg.tableroDesempenoUrl,
            tableroAgentesUrl: cfg.tableroAgentesUrl,
            plantaUrlCertificada: cfg.plantaUrlCertificada,
          })
        )
      } catch {
        /* defaults */
      } finally {
        if (!cancelled) setLoadingCfg(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const t = window.setInterval(() => setClock(new Date()), 5000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setRankingErr(null)
      },
      (e) => setRankingErr(e.message),
      hoy
    )
  }, [hoy])

  const refreshPlanta = useCallback(() => {
    reloadIframe(desempenoRef.current)
    reloadIframe(agentesRef.current)
  }, [])

  const onCapturaManual = useCallback(() => {
    const slot = slotParaCapturaManual()
    void capturar(slot.id as SlotDesempenoId, slot.label, 'manual')
  }, [capturar])

  const filas = useMemo(() => rankingGestionesDia(ranking.porAgente), [ranking.porAgente])
  const maxCount = filas[0]?.count ?? 0
  const fechaLabel = etiquetaFechaRanking(hoy)
  const snapBySlot = useMemo(() => {
    const m = new Map(hoySnaps.map((s) => [s.slot, s]))
    return m
  }, [hoySnaps])

  const fechaHora = clock.toLocaleString('es-SV', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

  const modoManual = planta.modo === 'manual_pestana'

  return (
    <div className="-mx-1 flex min-h-[calc(100vh-9rem)] flex-col gap-2 sm:-mx-0">
      <header className="flex flex-wrap items-center justify-between gap-2 border border-mtps-line bg-mtps-navy px-3 py-2 text-white sm:px-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-white/70">
            Herramientas CC-130
          </p>
          <h2 className="font-display text-base font-bold uppercase tracking-wide sm:text-lg">
            Tablero híbrido · supervisión
          </h2>
          <p className="mt-0.5 truncate text-[11px] capitalize text-white/80 sm:text-xs">
            {fechaHora}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded border border-white/25 bg-white/10 px-2 py-1">
            Ranking · {ranking.total}
          </span>
          <span
            className={`rounded border px-2 py-1 ${
              modoManual
                ? 'border-amber-300/60 bg-amber-500/20 text-amber-50'
                : 'border-emerald-300/50 bg-emerald-500/20 text-emerald-50'
            }`}
            title={planta.condicionesPendientes.join(' · ') || 'Embed planta OK'}
          >
            Planta · {modoManual ? 'manual' : 'embed'}
          </span>
          <label className="flex items-center gap-1.5 rounded border border-white/25 bg-white/10 px-2 py-1">
            <span className="text-white/80">Zoom agentes</span>
            <select id="paneltablerohibridocc-zoomagentes" name="paneltablerohibridocc-zoomagentes"
              className="rounded border-0 bg-mtps-navy-mid px-1.5 py-0.5 text-xs font-semibold text-white outline-none"
              value={String(zoomAgentes)}
              onChange={(e) => setZoomAgentes(Number(e.target.value))}
              aria-label="Zoom del panel agentes planta"
            >
              {ZOOM_AGENTES.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={snapBusy || !yo}
            className="rounded bg-amber-500 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-400 disabled:opacity-50"
            onClick={onCapturaManual}
            title="Guarda KPI cmstat en Firestore (slot de la hora actual)"
          >
            {snapBusy ? 'Capturando…' : 'Capturar desempeño'}
          </button>
          {planta.desempeno || planta.agentes ? (
          <button
            type="button"
            className="rounded border border-white/40 px-3 py-1.5 font-semibold text-white hover:bg-white/10"
            onClick={() => {
              if (planta.desempeno) window.open(planta.desempeno, '_blank', 'noopener,noreferrer')
              if (planta.agentes) window.open(planta.agentes, '_blank', 'noopener,noreferrer')
            }}
          >
            Abrir planta (pestañas)
          </button>
          ) : (
            <AvisoFaltaSiacOperativo />
          )}
          {planta.puedeEmbeberDesempeno && planta.puedeEmbeberAgentes ? (
            <button
              type="button"
              className="rounded border border-white/40 px-3 py-1.5 font-semibold text-white hover:bg-white/10"
              onClick={refreshPlanta}
            >
              Recargar planta
            </button>
          ) : null}
        </div>
      </header>

      {modoManual && planta.condicionesPendientes.length > 0 ? (
        <details className="border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <summary className="cursor-pointer font-semibold">
            Condiciones pendientes · embed planta (TLS / proxy)
          </summary>
          <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-amber-900/90">
            {planta.condicionesPendientes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-amber-900/80">
            Ecosistema activo: {PLANTA_FEATURE_GATES.rankingGestiones.id},{' '}
            {PLANTA_FEATURE_GATES.productividadCc.id}, {PLANTA_FEATURE_GATES.snapshotCmstat.id},{' '}
            {PLANTA_FEATURE_GATES.aniBridge.id}. Base configurada:{' '}
            <code className="rounded bg-amber-100 px-0.5">{planta.publicaBase}</code>
          </p>
        </details>
      ) : null}

      {snapStatus ? (
        <p className="border border-mtps-line bg-white px-3 py-1.5 text-xs text-slate-700">
          Snapshot: {snapStatus}
        </p>
      ) : null}

      {loadingCfg ? (
        <p className="border border-mtps-line bg-white px-4 py-6 text-sm text-slate-500">
          Cargando URLs del tablero…
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
          <div className="flex w-full shrink-0 flex-col gap-2 lg:w-[20rem] xl:w-[22rem]">
            <section className="border border-mtps-line bg-white">
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-mtps-line bg-mtps-mist/50 px-2 py-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy">
                  Desempeño planta
                </span>
                <span className="text-[9px] text-slate-500">auto 6·9·13·15·18</span>
              </div>
              <div className="overflow-hidden bg-slate-50" style={{ height: '13.5rem' }}>
                <PanelPlantaExterna
                  titulo="desempeño"
                  url={planta.desempeno}
                  puedeEmbeber={planta.puedeEmbeberDesempeno}
                  alturaClass="h-[13.5rem]"
                >
                  <div
                    style={{
                      width: `${100 / 0.72}%`,
                      height: `${100 / 0.72}%`,
                      transform: 'scale(0.72)',
                      transformOrigin: 'top left',
                    }}
                  >
                    <iframe
                      ref={desempenoRef}
                      title="Dashboard desempeño Call Center"
                      src={planta.desempeno}
                      className="block h-full w-full border-0"
                      style={{ height: '18.75rem', width: '100%' }}
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                </PanelPlantaExterna>
              </div>
              <div className="flex flex-wrap gap-1 border-t border-mtps-line px-2 py-1.5">
                {SLOTS_DESEMPENO_CC.map((s) => {
                  const snap = snapBySlot.get(s.id)
                  return (
                    <span
                      key={s.id}
                      title={
                        snap
                          ? `${snap.metricas.totalLlamadas} ll. · ${snap.capturadoEn}`
                          : `Pendiente ${s.label}`
                      }
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        snap
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {s.label}
                      {snap ? ` · ${snap.metricas.totalLlamadas}` : ''}
                    </span>
                  )
                })}
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col border border-mtps-line bg-white">
              <div className="flex items-center justify-between gap-1 border-b border-mtps-line bg-mtps-mist/50 px-2.5 py-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">
                  Ranking · vivo
                </span>
                <span className="text-[11px] text-slate-500">{fechaLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-2 bg-mtps-navy px-2.5 py-2 text-white">
                <p className="text-xs font-semibold uppercase tracking-wide">Hoy</p>
                <p className="text-2xl font-bold tabular-nums leading-none">{ranking.total}</p>
              </div>
              <div className="min-h-[12rem] flex-1 overflow-y-auto lg:min-h-0">
                {rankingErr ? (
                  <p className="bg-red-50 px-2.5 py-2 text-sm text-red-900">{rankingErr}</p>
                ) : filas.length === 0 ? (
                  <p className="px-2.5 py-4 text-sm text-slate-500">Sin gestiones hoy.</p>
                ) : (
                  <table className="w-full text-left text-[15px] leading-snug">
                    <thead className="sticky top-0 bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                      <tr className="border-b border-mtps-line">
                        <th className="w-7 px-2 py-2">#</th>
                        <th className="px-2 py-2">Colaborador</th>
                        <th className="w-12 px-2 py-2 text-right">Gest.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((row, i) => {
                        const esYo = row.email === yo
                        return (
                          <tr
                            key={row.email}
                            className={`border-b border-mtps-line/60 ${
                              esYo ? 'bg-sky-50 font-semibold' : ''
                            }`}
                            title={`${nombreColaborador({ email: row.email, nombreGuardado: row.nombre })} · ${row.email}`}
                          >
                            <td className="px-2 py-2 tabular-nums text-slate-500">{i + 1}</td>
                            <td className="max-w-0 truncate px-2 py-2 font-medium text-mtps-navy">
                              {nombreColaborador({ email: row.email, nombreGuardado: row.nombre })}
                            </td>
                            <td className="px-2 py-2 text-right">
                              <span
                                className={`inline-block min-w-[2rem] rounded px-1.5 py-0.5 text-center text-sm font-bold tabular-nums ${tonoCount(
                                  row.count,
                                  maxCount
                                )}`}
                              >
                                {row.count}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          <section className="flex min-h-0 min-w-0 flex-1 flex-col border border-mtps-line bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-2 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy">
                Agentes / cola (planta)
              </span>
              <span className="text-[10px] text-slate-500">
                Zoom {Math.round(zoomAgentes * 100)}%
              </span>
            </div>
            <div className="relative min-h-[28rem] flex-1 overflow-auto bg-slate-50 lg:min-h-[calc(100vh-11rem)]">
              <PanelPlantaExterna
                titulo="agentes / cola"
                url={planta.agentes}
                puedeEmbeber={planta.puedeEmbeberAgentes}
                alturaClass="min-h-[28rem] h-full lg:min-h-[calc(100vh-11rem)]"
              >
                <iframe
                  ref={agentesRef}
                  title="Dashboard agentes planta"
                  src={planta.agentes}
                  className="block h-full min-h-[28rem] w-full border-0 bg-slate-50 lg:min-h-[calc(100vh-11rem)]"
                  style={{ zoom: zoomAgentes } as CSSProperties}
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </PanelPlantaExterna>
            </div>
          </section>
        </div>
      )}

      <p className="text-[10px] text-slate-500">
        Capturas KPI de planta cada 15 min + cortes 06 / 09 / 13 / 15 / 18 (solo sesiones de jefatura) — Bridge v1.5.0 en LAN. URL certificada
        en Mantenimiento (hoy HTTP; mañana HTTPS proxy). Recargue la extensión en{' '}
        <code>chrome://extensions</code>.
      </p>
    </div>
  )
}
