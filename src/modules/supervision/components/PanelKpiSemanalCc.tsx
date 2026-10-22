/**
 * Supervisión CC — KPI semanal vs umbrales (CC-PCD-KPI-001).
 * Reutiliza snapshots planta + gestiones + llamadas (sin scrapear iframe).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchGestionesRangoCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  listarSnapshotsDesempenoDiaCc,
  type DesempenoSnapshotCc,
} from '@/modules/callcenter/api/desempenoSnapshotsCc'
import {
  fechaSvHoy,
  fetchLlamadasRangoEquipoCc,
  resumirLlamadasDia,
  type LlamadaDiaCc,
  type ResumenLlamadasDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'
import {
  loadSiacOperativo,
  SIAC_OPERATIVO_DEFAULTS,
  type SiacKpiUmbralesCc,
} from '@/modules/mantenimiento/api/siacOperativo'
import { fechasEntre } from '../api/productividad'

const MAX_DIAS = 7

type FilaAgente = {
  email: string
  nombre: string
  gestiones: number
  gestionesDiaProm: number
  llamadas: ResumenLlamadasDiaCc
  bajoUmbral: boolean
}

type FilaPlanta = {
  fecha: string
  snap: DesempenoSnapshotCc | null
  alertas: string[]
}

function lunesSemanaSv(hoy: string): string {
  const d = new Date(`${hoy}T12:00:00`)
  const day = d.getDay() // 0=dom
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d.toISOString().slice(0, 10)
}

function normalizarRango(desde: string, hasta: string, hoy: string): { desde: string; hasta: string } {
  let a = desde || hoy
  let b = hasta || hoy
  if (a > hoy) a = hoy
  if (b > hoy) b = hoy
  if (a > b) [a, b] = [b, a]
  const fechas = fechasEntre(a, b)
  if (fechas.length > MAX_DIAS) {
    a = fechas[fechas.length - MAX_DIAS]
  }
  return { desde: a, hasta: b }
}

function pickUltimoSnap(snaps: DesempenoSnapshotCc[]): DesempenoSnapshotCc | null {
  if (!snaps.length) return null
  return [...snaps].sort((a, b) => b.slot.localeCompare(a.slot))[0] ?? null
}

function evaluarPlanta(snap: DesempenoSnapshotCc, u: SiacKpiUmbralesCc): string[] {
  const m = snap.metricas
  const alertas: string[] = []
  if (m.tmoSeg > u.tmoSegMax) alertas.push(`TMO ${m.tmoSeg}s > ${u.tmoSegMax}`)
  if (m.nivelServicioPct < u.nivelServicioPctMin)
    alertas.push(`NS ${m.nivelServicioPct}% < ${u.nivelServicioPctMin}`)
  if (m.accesibilidadPct < u.accesibilidadPctMin)
    alertas.push(`Acc ${m.accesibilidadPct}% < ${u.accesibilidadPctMin}`)
  if (m.ocupacionPct > u.ocupacionPctMax)
    alertas.push(`Ocup ${m.ocupacionPct}% > ${u.ocupacionPctMax}`)
  return alertas
}

function csvEscape(v: string | number): string {
  const s = String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function PanelKpiSemanalCc() {
  const hoy = fechaSvHoy()
  const [desde, setDesde] = useState(() => lunesSemanaSv(hoy))
  const [hasta, setHasta] = useState(hoy)
  const [umbrales, setUmbrales] = useState<SiacKpiUmbralesCc>(
    SIAC_OPERATIVO_DEFAULTS.kpiUmbralesCc
  )
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [llamadas, setLlamadas] = useState<LlamadaDiaCc[]>([])
  const [snapsPorDia, setSnapsPorDia] = useState<Record<string, DesempenoSnapshotCc[]>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rango, setRango] = useState({ desde: lunesSemanaSv(hoy), hasta: hoy })

  const cargar = useCallback(async () => {
    const r = normalizarRango(desde, hasta, hoy)
    setDesde(r.desde)
    setHasta(r.hasta)
    setBusy(true)
    setErr(null)
    try {
      const cfg = await loadSiacOperativo().catch(() => null)
      if (cfg) setUmbrales(cfg.kpiUmbralesCc)
      const fechas = fechasEntre(r.desde, r.hasta)
      const [gest, rows, snapsList] = await Promise.all([
        fetchGestionesRangoCc(r.desde, r.hasta, fechas),
        fetchLlamadasRangoEquipoCc(fechas),
        Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
      ])
      setRanking(gest)
      setLlamadas(rows)
      const map: Record<string, DesempenoSnapshotCc[]> = {}
      fechas.forEach((f, i) => {
        map[f] = snapsList[i] || []
      })
      setSnapsPorDia(map)
      setRango(r)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [desde, hasta, hoy])

  useEffect(() => {
    void cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const dias = useMemo(
    () => fechasEntre(rango.desde, rango.hasta).length || 1,
    [rango.desde, rango.hasta]
  )

  const filasPlanta: FilaPlanta[] = useMemo(() => {
    return fechasEntre(rango.desde, rango.hasta).map((fecha) => {
      const snap = pickUltimoSnap(snapsPorDia[fecha] || [])
      return {
        fecha,
        snap,
        alertas: snap ? evaluarPlanta(snap, umbrales) : ['Sin snapshot'],
      }
    })
  }, [rango, snapsPorDia, umbrales])

  const filasAgente: FilaAgente[] = useMemo(() => {
    const byEmail = new Map<string, LlamadaDiaCc[]>()
    for (const l of llamadas) {
      const e = l.agenteEmail.trim().toLowerCase()
      if (!byEmail.has(e)) byEmail.set(e, [])
      byEmail.get(e)!.push(l)
    }
    return rankingGestionesDia(ranking.porAgente).map((row) => {
      const ll = resumirLlamadasDia(byEmail.get(row.email) || [])
      const prom = row.count / dias
      return {
        email: row.email,
        nombre: row.nombre,
        gestiones: row.count,
        gestionesDiaProm: Math.round(prom * 10) / 10,
        llamadas: ll,
        bajoUmbral: prom < umbrales.gestionesDiaMin,
      }
    })
  }, [llamadas, ranking.porAgente, dias, umbrales.gestionesDiaMin])

  const alertasPlanta = filasPlanta.filter((f) => f.alertas.length > 0 && f.snap).length
  const bajoGest = filasAgente.filter((f) => f.bajoUmbral).length

  const exportCsv = () => {
    const lines: string[] = []
    lines.push('tipo,fecha_o_agente,metrica,valor,alerta')
    for (const f of filasPlanta) {
      if (!f.snap) {
        lines.push(['planta', f.fecha, 'snapshot', '', 'Sin snapshot'].map(csvEscape).join(','))
        continue
      }
      const m = f.snap.metricas
      lines.push(
        ['planta', f.fecha, 'tmoSeg', m.tmoSeg, f.alertas.find((a) => a.startsWith('TMO')) || '']
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'nivelServicioPct',
          m.nivelServicioPct,
          f.alertas.find((a) => a.startsWith('NS')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'accesibilidadPct',
          m.accesibilidadPct,
          f.alertas.find((a) => a.startsWith('Acc')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'ocupacionPct',
          m.ocupacionPct,
          f.alertas.find((a) => a.startsWith('Ocup')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
    }
    for (const a of filasAgente) {
      lines.push(
        [
          'agente',
          a.email,
          'gestiones',
          a.gestiones,
          a.bajoUmbral ? `prom ${a.gestionesDiaProm} < ${umbrales.gestionesDiaMin}` : '',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        ['agente', a.email, 'contestadas', a.llamadas.contestadas, ''].map(csvEscape).join(',')
      )
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const el = document.createElement('a')
    el.href = url
    el.download = `kpi-cc-${rango.desde}_${rango.hasta}.csv`
    el.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            KPI semanal · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Hasta {MAX_DIAS} días · umbrales desde Mantenimiento → Operativo ·{' '}
            {rango.desde} → {rango.hasta}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Desde</span>
            <input id="panelkpisemanalcc-desde" name="panelkpisemanalcc-desde"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={desde}
              max={hoy}
              onChange={(e) => setDesde(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Hasta</span>
            <input id="panelkpisemanalcc-hasta" name="panelkpisemanalcc-hasta"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={hasta}
              max={hoy}
              min={desde}
              onChange={(e) => setHasta(e.target.value || hoy)}
            />
          </label>
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
            onClick={() => void cargar()}
          >
            {busy ? 'Cargando…' : 'Consultar'}
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            disabled={busy || (!filasPlanta.length && !filasAgente.length)}
            onClick={exportCsv}
          >
            Export CSV
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded border border-mtps-line bg-white px-2.5 py-1 font-semibold text-mtps-navy">
          Gestiones {ranking.total}
        </span>
        <span
          className={`rounded border px-2.5 py-1 font-semibold ${
            alertasPlanta
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          Días planta en alerta {alertasPlanta}
        </span>
        <span
          className={`rounded border px-2.5 py-1 font-semibold ${
            bajoGest
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          Agentes bajo gestiones/día {bajoGest}
        </span>
        <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
          TMO≤{umbrales.tmoSegMax}s · NS≥{umbrales.nivelServicioPctMin}% · Acc≥
          {umbrales.accesibilidadPctMin}% · Ocup≤{umbrales.ocupacionPctMax}% · Gest≥
          {umbrales.gestionesDiaMin}/día
        </span>
      </div>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Planta · último snapshot del día vs umbrales
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
              <tr className="border-b border-mtps-line">
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Slot</th>
                <th className="px-3 py-2 text-right">TMO</th>
                <th className="px-3 py-2 text-right">NS %</th>
                <th className="px-3 py-2 text-right">Acc %</th>
                <th className="px-3 py-2 text-right">Ocup %</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filasPlanta.map((f) => (
                <tr key={f.fecha} className="border-b border-mtps-line/60">
                  <td className="px-3 py-2 font-medium tabular-nums">{f.fecha}</td>
                  <td className="px-3 py-2">{f.snap?.slotLabel || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {f.snap ? f.snap.metricas.tmoSeg : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {f.snap ? f.snap.metricas.nivelServicioPct : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {f.snap ? f.snap.metricas.accesibilidadPct : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {f.snap ? f.snap.metricas.ocupacionPct : '—'}
                  </td>
                  <td className="px-3 py-2">
                    {f.alertas.length === 0 ? (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-900">
                        OK
                      </span>
                    ) : (
                      <span
                        className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-950"
                        title={f.alertas.join(' · ')}
                      >
                        {f.alertas.join(' · ')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Agentes · gestiones y llamadas en el rango
        </div>
        {filasAgente.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin gestiones en el rango.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Agente</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                  <th className="px-3 py-2 text-right">Prom/día</th>
                  <th className="px-3 py-2 text-right">Cont.</th>
                  <th className="px-3 py-2 text-right">No cont.</th>
                  <th className="px-3 py-2 text-right">Perdidas</th>
                  <th className="px-3 py-2">Umbral</th>
                </tr>
              </thead>
              <tbody>
                {filasAgente.map((a) => (
                  <tr
                    key={a.email}
                    className={`border-b border-mtps-line/60 ${a.bajoUmbral ? 'bg-amber-50/70' : ''}`}
                  >
                    <td className="px-3 py-2">
                      <span className="block font-medium text-mtps-navy">{a.nombre}</span>
                      <span className="block text-xs text-slate-500">{a.email}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{a.gestiones}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.gestionesDiaProm}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.contestadas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.noContestadas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.perdidas}</td>
                    <td className="px-3 py-2">
                      {a.bajoUmbral ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-950">
                          Bajo
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-900">
                          OK
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
