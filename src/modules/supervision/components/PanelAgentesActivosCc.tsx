import { useEffect, useMemo, useState } from 'react'
import { subscribeGestionesDiaCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  fechaSvHoy,
  subscribeLlamadasDiaEquipoCc,
  type LlamadaDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'

function fmtElapsed(startedAt: string, nowMs: number): string {
  const t = Date.parse(startedAt)
  if (!Number.isFinite(t) || t <= 0) return '—'
  const seg = Math.max(0, Math.floor((nowMs - t) / 1000))
  const m = Math.floor(seg / 60)
  const s = seg % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Supervisión CC — quién tiene llamada abierta hoy + ranking gestiones.
 * No usa presence SIAC (no hay heartbeat CC); “En llamada” = ccLlamadasDia sin endedAt.
 */
export function PanelAgentesActivosCc() {
  const hoy = fechaSvHoy()
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [llamadas, setLlamadas] = useState<LlamadaDiaCc[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setErr(null)
      },
      (e) => setErr(e.message),
      hoy
    )
  }, [hoy])

  useEffect(() => {
    return subscribeLlamadasDiaEquipoCc(
      (rows) => {
        setLlamadas(rows)
        setErr(null)
      },
      (e) => setErr(e.message),
      hoy
    )
  }, [hoy])

  const abiertas = useMemo(
    () => llamadas.filter((l) => !l.endedAt),
    [llamadas]
  )
  const enLlamadaEmails = useMemo(
    () => new Set(abiertas.map((l) => l.agenteEmail.trim().toLowerCase())),
    [abiertas]
  )
  const filasRanking = useMemo(
    () => rankingGestionesDia(ranking.porAgente),
    [ranking.porAgente]
  )

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Agentes activos · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Día {hoy} · en llamada = registro SIAC (<code>ccLlamadasDia</code>) sin cerrar. Estado
            softphone planta (disponible/pausa) pendiente de Bridge/API; por ahora abra planta en
            pestaña desde el Tablero o Supervisor V3.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-950">
            En llamada {abiertas.length}
          </span>
          <span className="rounded border border-mtps-line bg-white px-2.5 py-1 font-semibold text-mtps-navy">
            Gestiones {ranking.total}
          </span>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          En llamada ahora
        </div>
        {abiertas.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Nadie con llamada abierta en SIAC.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Agente</th>
                  <th className="px-3 py-2">Teléfono</th>
                  <th className="px-3 py-2">Ext.</th>
                  <th className="px-3 py-2">Fase</th>
                  <th className="px-3 py-2 text-right">Tiempo</th>
                </tr>
              </thead>
              <tbody>
                {abiertas.map((l) => (
                  <tr key={l.id} className="border-b border-mtps-line/60">
                    <td className="px-3 py-2 font-medium text-mtps-navy">{l.agenteEmail}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">{l.telefono || '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{l.extension || '—'}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                          l.atendidaUi
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-sky-100 text-sky-950'
                        }`}
                      >
                        {l.atendidaUi ? 'Atendiendo' : 'Entrante'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {fmtElapsed(l.startedAt, nowMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Equipo · gestiones del día
        </div>
        {filasRanking.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin gestiones registradas hoy.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="w-10 px-3 py-2">#</th>
                  <th className="px-3 py-2">Colaborador</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                </tr>
              </thead>
              <tbody>
                {filasRanking.map((row, i) => {
                  const activo = enLlamadaEmails.has(row.email)
                  return (
                    <tr
                      key={row.email}
                      className={`border-b border-mtps-line/60 ${activo ? 'bg-emerald-50/80' : ''}`}
                    >
                      <td className="px-3 py-2 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="block font-medium text-mtps-navy">{row.nombre}</span>
                        <span className="block text-xs text-slate-500">{row.email}</span>
                      </td>
                      <td className="px-3 py-2">
                        {activo ? (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                            En llamada
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right text-base font-bold tabular-nums text-mtps-navy">
                        {row.count}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
