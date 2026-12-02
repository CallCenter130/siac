import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { canAccessBuzonesCc, useAuth } from '@/core'
import { subscribeGestionesDiaCc } from '../api/gestionesDiaCc'
import {
  fechaSvHoy,
  fetchLlamadasDiaAgente,
  resumirLlamadasDia,
  type ResumenLlamadasDiaCc,
} from '../api/llamadasDiaCc'
import {
  fetchMetaKpiColaboradorCc,
  type MetaKpiColaboradorLiveCc,
} from '../api/metaKpiDiaCc'
import { conteoCeroBuzon } from '../lib/buzonDiaCc'
import {
  etiquetaFechaRanking,
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'
import type { BuzonDiaCc } from '../api/buzonDiaCc'

type Props = {
  agenteEmail: string
  refreshToken?: number
  buzonDia?: BuzonDiaCc | null
}

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

function Tile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: Tone
}) {
  const tones: Record<Tone, string> = {
    ok: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-950',
    warn: 'border-amber-200/80 bg-amber-50/90 text-amber-950',
    bad: 'border-rose-200/80 bg-rose-50/90 text-rose-950',
    info: 'border-sky-200/80 bg-sky-50/90 text-sky-950',
    neutral: 'border-mtps-line bg-mtps-mist/40 text-mtps-ink',
  }
  return (
    <div
      className={`flex min-w-0 flex-col items-center justify-center rounded border px-1 py-1 ${tones[tone]}`}
    >
      <span className="text-sm font-bold tabular-nums leading-none sm:text-base">{value}</span>
      <span className="mt-0.5 max-w-full truncate text-center text-[9px] font-semibold uppercase leading-tight tracking-wide opacity-75">
        {label}
      </span>
    </div>
  )
}

function Section({
  title,
  children,
  cols,
}: {
  title: string
  children: ReactNode
  cols: 3 | 6
}) {
  return (
    <div className="border-b border-mtps-line px-2 py-1.5">
      <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
        {title}
      </p>
      <div
        className={`grid gap-1 ${cols === 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3'}`}
      >
        {children}
      </div>
    </div>
  )
}

function tonoCount(count: number, max: number): string {
  if (max <= 0) return 'bg-emerald-50 text-emerald-950'
  const r = count / max
  if (r >= 0.85) return 'bg-emerald-700 text-white'
  if (r >= 0.55) return 'bg-emerald-500 text-white'
  if (r >= 0.3) return 'bg-emerald-200 text-emerald-950'
  return 'bg-emerald-50 text-emerald-950'
}

/**
 * Columna derecha — métricas del día (llamadas + correos si CORREO_CC) y ranking de gestiones.
 */
export function PanelHistorialAgenteCc({
  agenteEmail,
  refreshToken = 0,
  buzonDia,
}: Props) {
  const auth = useAuth()
  const showCorreos = canAccessBuzonesCc(auth.profile?.roles)
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(fechaSvHoy()))
  const [resumenLlamadas, setResumenLlamadas] = useState<ResumenLlamadasDiaCc>({
    contestadas: 0,
    noContestadas: 0,
    perdidas: 0,
    total: 0,
  })
  const [metaKpi, setMetaKpi] = useState<MetaKpiColaboradorLiveCc | null>(null)
  const [rankingErr, setRankingErr] = useState<string | null>(null)
  const hoy = fechaSvHoy()
  const cero = conteoCeroBuzon()
  const pend = buzonDia?.pendientes ?? cero
  const yo = agenteEmail.trim().toLowerCase()

  const loadLlamadas = useCallback(async () => {
    if (!agenteEmail.trim()) {
      setResumenLlamadas({ contestadas: 0, noContestadas: 0, perdidas: 0, total: 0 })
      return
    }
    try {
      const llamadas = await fetchLlamadasDiaAgente(agenteEmail, hoy, 100).catch(() => [])
      setResumenLlamadas(resumirLlamadasDia(llamadas))
    } catch {
      // Las llamadas son independientes del ranking.
    }
  }, [agenteEmail, hoy])

  useEffect(() => {
    void loadLlamadas()
  }, [loadLlamadas, refreshToken])

  useEffect(() => {
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setRankingErr(null)
      },
      (e) => setRankingErr(e.message),
      hoy,
    )
  }, [hoy])

  useEffect(() => {
    let cancelled = false
    void fetchMetaKpiColaboradorCc({
      hoy,
      gestionesHoy: ranking,
    })
      .then((res) => {
        if (!cancelled) setMetaKpi(res)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [hoy, ranking])

  const filas = useMemo(() => rankingGestionesDia(ranking.porAgente), [ranking.porAgente])
  const misGestionesHoy = useMemo(
    () => filas.find((f) => f.email === yo)?.count ?? 0,
    [filas, yo]
  )
  const maxCount = filas[0]?.count ?? 0
  const fechaLabel = etiquetaFechaRanking(hoy)
  const metaDia = metaKpi?.metaPorAgenteDia ?? 0
  const pctKpi =
    metaDia > 0 ? Math.min(100, Math.round((misGestionesHoy / metaDia) * 100)) : 0
  const cumpleKpi = metaDia > 0 && misGestionesHoy >= metaDia
  const faltanKpi =
    metaDia > 0 ? Math.max(0, Math.ceil((metaDia - misGestionesHoy) * 10) / 10) : 0

  return (
    <div className="flex h-full min-h-0 flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-2.5 py-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Hoy
        </p>
        <p className="truncate font-mono text-[10px] text-slate-500">
          {agenteEmail || '—'} · {hoy}
        </p>
      </div>

      {/* KPI exigido al colaborador */}
      <div className="border-b border-mtps-line bg-mtps-mist/35 px-2.5 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wide text-mtps-navy">
            KPI exigido hoy
          </span>
          <span className="text-sm font-bold tabular-nums text-mtps-navy">
            {metaKpi ? `${metaDia} gest./día` : 'Calculando…'}
          </span>
        </div>
        {metaKpi ? (
          <>
            <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-slate-600">
                Tu avance:{' '}
                <strong className={cumpleKpi ? 'text-emerald-800' : 'text-mtps-navy'}>
                  {misGestionesHoy}
                </strong>{' '}
                / {metaDia} ({Math.round((misGestionesHoy / Math.max(1, metaDia)) * 100)}%)
              </span>
              <span
                className={`font-semibold ${
                  cumpleKpi ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {cumpleKpi ? 'Cumplido' : `Faltan ${faltanKpi}`}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all ${
                  cumpleKpi ? 'bg-emerald-600' : 'bg-mtps-navy'
                }`}
                style={{ width: `${pctKpi}%` }}
              />
            </div>
            <p className="mt-1 truncate text-[9px] text-slate-500" title={metaKpi.etiquetaModo}>
              {metaKpi.etiquetaModo} · {metaKpi.fuente}
            </p>
          </>
        ) : null}
      </div>

      {showCorreos ? (
        <div className="border-b border-mtps-line px-2 py-1.5">
          <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
            Correos · recibidos (inicio)
          </p>
          <div className="grid grid-cols-3 gap-1">
            <Tile label="Total" value={(buzonDia?.carga ?? cero).total} tone="info" />
            <Tile label="Asesoría" value={(buzonDia?.carga ?? cero).asesoria} tone="neutral" />
            <Tile label="Buzón" value={(buzonDia?.carga ?? cero).buzon} tone="neutral" />
          </div>
          <p className="mb-1 mt-2 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
            Correos · gestionados
          </p>
          <div className="grid grid-cols-3 gap-1">
            <Tile label="Total" value={(buzonDia?.gestionados ?? cero).total} tone="ok" />
            <Tile label="Asesoría" value={(buzonDia?.gestionados ?? cero).asesoria} tone="ok" />
            <Tile label="Buzón" value={(buzonDia?.gestionados ?? cero).buzon} tone="ok" />
          </div>
          <p className="mt-1.5 text-[9px] leading-snug text-slate-500">
            Pendiente {pend.total} · Asesoría {pend.asesoria} · Buzón {pend.buzon}
            {buzonDia?.nuevos
              ? ` · Nuevos hoy ${buzonDia.nuevos.total} · Acarreo ${buzonDia.acarreo.total}`
              : ''}
          </p>
        </div>
      ) : null}

      <Section title="Llamadas" cols={3}>
        <Tile label="Contestó" value={resumenLlamadas.contestadas} tone="ok" />
        <Tile label="No cont." value={resumenLlamadas.noContestadas} tone="warn" />
        <Tile label="Perdidas" value={resumenLlamadas.perdidas} tone="bad" />
      </Section>

      <div className="mt-3 flex min-h-0 flex-1 flex-col px-2 pt-1">
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
          Ranking diario
        </p>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-mtps-line">
          <div className="flex items-center justify-between gap-2 bg-mtps-navy px-2.5 py-1.5 text-white">
            <p className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wide">
              Gestiones · {fechaLabel}
            </p>
            <p className="shrink-0 text-lg font-bold tabular-nums leading-none">{ranking.total}</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {rankingErr ? (
              <p className="border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-900">
                {rankingErr}
              </p>
            ) : filas.length === 0 ? (
              <p className="px-2 py-2 text-[11px] leading-snug text-slate-500">
                Sin gestiones del equipo hoy. El total y el ranking suben al finalizar cada captura.
              </p>
            ) : (
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-white text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="w-6 px-1.5 py-1 font-semibold">#</th>
                  <th className="px-1 py-1 font-semibold">Colaborador</th>
                  <th className="w-12 px-1.5 py-1 text-right font-semibold">Gestiones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((row, i) => {
                  const esYo = row.email === yo
                  return (
                    <tr
                      key={row.email}
                      className={`border-b border-mtps-line/70 ${
                        esYo ? 'bg-mtps-mist/50 font-semibold' : ''
                      }`}
                    >
                      <td className="px-1.5 py-1 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="max-w-0 truncate px-1 py-1 uppercase text-mtps-ink" title={row.nombre}>
                        {row.nombre}
                      </td>
                      <td className="px-1 py-0.5 text-right">
                        <span
                          className={`inline-block min-w-[2.25rem] rounded px-1.5 py-0.5 text-center text-[12px] font-bold tabular-nums ${tonoCount(row.count, maxCount)}`}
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
        </div>
      </div>
    </div>
  )
}
