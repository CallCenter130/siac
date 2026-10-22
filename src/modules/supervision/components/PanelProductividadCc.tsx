import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchGestionesRangoCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  fechaSvHoy,
  fetchLlamadasRangoEquipoCc,
  resumirLlamadasDia,
  type LlamadaDiaCc,
  type ResumenLlamadasDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import {
  listarSnapshotsDesempenoDiaCc,
  SLOTS_DESEMPENO_CC,
  type DesempenoSnapshotCc,
} from '@/modules/callcenter/api/desempenoSnapshotsCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'
import { fechasEntre } from '../api/productividad'

/** Tope de días inclusivos por consulta (costo Firestore). */
const MAX_DIAS_CC = 31

type FilaProd = {
  email: string
  nombre: string
  gestiones: number
  llamadas: ResumenLlamadasDiaCc
  abiertas: number
}

function normalizarRango(desde: string, hasta: string, hoy: string): { desde: string; hasta: string } {
  let a = desde || hoy
  let b = hasta || hoy
  if (a > hoy) a = hoy
  if (b > hoy) b = hoy
  if (a > b) [a, b] = [b, a]
  return { desde: a, hasta: b }
}

/**
 * Supervisión CC — productividad por rango desde/hasta: gestiones + llamadas por agente.
 */
export function PanelProductividadCc() {
  const hoy = fechaSvHoy()
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [llamadas, setLlamadas] = useState<LlamadaDiaCc[]>([])
  const [snaps, setSnaps] = useState<DesempenoSnapshotCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rangoAplicado, setRangoAplicado] = useState({ desde: hoy, hasta: hoy })

  const cargar = useCallback(async () => {
    const rango = normalizarRango(desde, hasta, hoy)
    setDesde(rango.desde)
    setHasta(rango.hasta)
    setBusy(true)
    setErr(null)
    try {
      const fechas = fechasEntre(rango.desde, rango.hasta)
      if (fechas.length > MAX_DIAS_CC) {
        throw new Error(`El rango no puede superar ${MAX_DIAS_CC} días (seleccionó ${fechas.length}).`)
      }
      const [gest, rows] = await Promise.all([
        fetchGestionesRangoCc(rango.desde, rango.hasta, fechas),
        fetchLlamadasRangoEquipoCc(fechas),
      ])
      setRanking(gest)
      setLlamadas(rows)
      setRangoAplicado(rango)

      // Snapshots planta: solo si es un día (chips 06/09/13/15/18)
      if (fechas.length === 1) {
        const snapRows = await listarSnapshotsDesempenoDiaCc(fechas[0]).catch(
          () => [] as DesempenoSnapshotCc[]
        )
        setSnaps(snapRows)
      } else {
        setSnaps([])
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [desde, hasta, hoy])

  useEffect(() => {
    void cargar()
    // Carga inicial del día; cambios de rango van con «Consultar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filas: FilaProd[] = useMemo(() => {
    const byEmail = new Map<string, LlamadaDiaCc[]>()
    for (const l of llamadas) {
      const e = l.agenteEmail.trim().toLowerCase()
      if (!e) continue
      const list = byEmail.get(e) || []
      list.push(l)
      byEmail.set(e, list)
    }
    const rankingRows = rankingGestionesDia(ranking.porAgente)
    const emails = new Set<string>([
      ...rankingRows.map((r) => r.email),
      ...byEmail.keys(),
    ])
    const out: FilaProd[] = []
    for (const email of emails) {
      const rank = rankingRows.find((r) => r.email === email)
      const ll = byEmail.get(email) || []
      out.push({
        email,
        nombre: rank?.nombre || email.split('@')[0]?.toUpperCase() || email,
        gestiones: rank?.count || 0,
        llamadas: resumirLlamadasDia(ll),
        abiertas: ll.filter((x) => !x.endedAt).length,
      })
    }
    return out.sort(
      (a, b) =>
        b.gestiones - a.gestiones ||
        b.llamadas.total - a.llamadas.total ||
        a.nombre.localeCompare(b.nombre, 'es')
    )
  }, [ranking.porAgente, llamadas])

  const totLl = useMemo(() => resumirLlamadasDia(llamadas), [llamadas])
  const snapBySlot = useMemo(() => new Map(snaps.map((s) => [s.slot, s])), [snaps])
  const mismoDia = rangoAplicado.desde === rangoAplicado.hasta

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Productividad · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Gestiones + llamadas SIAC (ecosistema) · máximo {MAX_DIAS_CC} días
            {rangoAplicado.desde !== rangoAplicado.hasta
              ? ` · ${rangoAplicado.desde} → ${rangoAplicado.hasta}`
              : ` · ${rangoAplicado.desde}`}
            . Snapshots cmstat del día vía Bridge (no requieren iframe certificado).
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Desde</span>
            <input id="panelproductividadcc-desde" name="panelproductividadcc-desde"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={desde}
              max={hoy}
              onChange={(e) => {
                const v = e.target.value || hoy
                setDesde(v)
                if (v > hasta) setHasta(v)
              }}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Hasta</span>
            <input id="panelproductividadcc-hasta" name="panelproductividadcc-hasta"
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
            {busy ? 'Consultando…' : 'Consultar'}
          </button>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Gestiones" value={ranking.total} />
        <Kpi label="Llamadas cerradas" value={totLl.total} />
        <Kpi label="Contestadas" value={totLl.contestadas} tone="ok" />
        <Kpi label="No cont. / perdidas" value={totLl.noContestadas + totLl.perdidas} tone="warn" />
      </div>

      {mismoDia ? (
        <section className="border border-mtps-line bg-white">
          <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            Snapshots desempeño planta · {rangoAplicado.desde}
          </div>
          <div className="flex flex-wrap gap-1.5 px-3 py-2">
            {SLOTS_DESEMPENO_CC.map((s) => {
              const snap = snapBySlot.get(s.id)
              return (
                <span
                  key={s.id}
                  className={`rounded px-2 py-1 text-xs font-semibold tabular-nums ${
                    snap
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                  title={
                    snap
                      ? `${snap.metricas.totalLlamadas} ll · TMO ${snap.metricas.tmoSeg}s`
                      : 'Sin captura'
                  }
                >
                  {s.label}
                  {snap ? ` · ${snap.metricas.totalLlamadas}` : ''}
                </span>
              )
            })}
          </div>
        </section>
      ) : (
        <p className="text-[11px] text-slate-500">
          Snapshots de planta se muestran solo cuando Desde = Hasta (un día).
        </p>
      )}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Por colaborador
        </div>
        {filas.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin actividad en el rango.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="w-10 px-3 py-2">#</th>
                  <th className="px-3 py-2">Colaborador</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                  <th className="px-3 py-2 text-right">Contestó</th>
                  <th className="px-3 py-2 text-right">No cont.</th>
                  <th className="px-3 py-2 text-right">Perdidas</th>
                  <th className="px-3 py-2 text-right">Abiertas</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr key={f.email} className="border-b border-mtps-line/60">
                    <td className="px-3 py-2 tabular-nums text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2">
                      <span className="block font-medium text-mtps-navy">{f.nombre}</span>
                      <span className="block text-xs text-slate-500">{f.email}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{f.gestiones}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-800">
                      {f.llamadas.contestadas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-amber-800">
                      {f.llamadas.noContestadas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-rose-800">
                      {f.llamadas.perdidas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.abiertas || '—'}</td>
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

function Kpi({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const tones = {
    neutral: 'border-mtps-line bg-white text-mtps-navy',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    warn: 'border-amber-200 bg-amber-50 text-amber-950',
  }
  return (
    <div className={`rounded border px-3 py-2 ${tones[tone]}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-2xl font-bold tabular-nums leading-tight">{value}</p>
    </div>
  )
}
