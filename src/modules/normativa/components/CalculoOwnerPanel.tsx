import { useCallback, useState } from 'react'
import { fmtMoney } from '../lib/calculadoraLaboral'
import {
  listarCalculosLiquidacion,
  reporteCalculosLiquidacion,
  type FilaCalculoLiquidacion,
  type ReporteCalculoLiquidacion,
} from '../lib/calculoLiquidacionApi'

/** Historial Base / consolidado / gráficos — solo OWNER (ROOT). */
export function CalculoOwnerPanel() {
  const [q, setQ] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [filas, setFilas] = useState<FilaCalculoLiquidacion[]>([])
  const [reporte, setReporte] = useState<ReporteCalculoLiquidacion[]>([])
  const [msg, setMsg] = useState('')
  const [cargando, setCargando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    setMsg('')
    try {
      const [lista, rep] = await Promise.all([
        listarCalculosLiquidacion({ q, desde, hasta }),
        reporteCalculosLiquidacion({ desde, hasta }),
      ])
      if (!lista.success) {
        setMsg(lista.message || 'No se pudo leer el historial.')
        setFilas([])
      } else {
        setFilas(lista.filas || [])
      }
      if (rep.success) setReporte(rep.filas || [])
      else if (!lista.success) {
        /* mensaje ya puesto */
      } else if (rep.message) {
        setMsg(rep.message)
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Error al consultar Sheets.')
      setFilas([])
      setReporte([])
    } finally {
      setCargando(false)
    }
  }, [q, desde, hasta])

  const maxMonto = Math.max(1, ...reporte.map((r) => r.montoHombres + r.montoMujeres))

  const [vista, setVista] = useState<'base' | 'consolidado' | 'grf'>('base')

  return (
    <section className="space-y-3">
      <p className="text-[11px] text-slate-600">
        Historial de liquidaciones en Google Sheets. Visible solo para OWNER. Equivale a las hojas
        Base, Consolidado, Gráfico1 y GRF Cálculos realizados del cuadro Call Center.
      </p>
      <div className="flex flex-wrap gap-1 border border-mtps-line bg-mtps-paper p-1">
        {(
          [
            { id: 'base' as const, label: 'Base' },
            { id: 'consolidado' as const, label: 'Consolidado' },
            { id: 'grf' as const, label: 'GRF' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setVista(t.id)}
            className={`px-3 py-1.5 text-xs font-medium ${
              vista === t.id
                ? 'bg-mtps-navy text-white'
                : 'text-mtps-navy hover:bg-mtps-mist'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="text-[10px] font-semibold uppercase text-mtps-navy/70">Buscar</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nombre, empresa, DUI…"
            className="mt-1 border border-mtps-line bg-white px-2 py-1.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold uppercase text-mtps-navy/70">Desde</span>
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="mt-1 border border-mtps-line bg-white px-2 py-1.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold uppercase text-mtps-navy/70">Hasta</span>
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="mt-1 border border-mtps-line bg-white px-2 py-1.5 text-sm"
          />
        </label>
        <button
          type="button"
          disabled={cargando}
          onClick={() => void cargar()}
          className="border border-mtps-navy bg-mtps-navy px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {cargando ? 'Cargando…' : 'Consultar'}
        </button>
      </div>
      {msg ? <p className="text-[11px] text-rose-700">{msg}</p> : null}

      {vista === 'base' ? (
        filas.length ? (
          <div className="overflow-x-auto">
            <h4 className="mb-2 text-xs font-semibold uppercase text-mtps-navy/80">Base</h4>
            <table className="min-w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-mtps-line bg-white text-mtps-navy">
                  <th className="px-2 py-1">No.</th>
                  <th className="px-2 py-1">Nombre</th>
                  <th className="px-2 py-1">Empresa</th>
                  <th className="px-2 py-1">Motivo</th>
                  <th className="px-2 py-1">Salario</th>
                  <th className="px-2 py-1">Total</th>
                  <th className="px-2 py-1">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={`${f.no}-${f.dui}-${f.fechaCalculo}`} className="border-b border-mtps-line/60">
                    <td className="px-2 py-1 font-mono">{f.no}</td>
                    <td className="px-2 py-1">{f.nombre}</td>
                    <td className="px-2 py-1">{f.empresa}</td>
                    <td className="px-2 py-1">{f.decreto || f.motivo}</td>
                    <td className="px-2 py-1 font-mono">{fmtMoney(f.salario)}</td>
                    <td className="px-2 py-1 font-mono">{fmtMoney(f.montoTotal)}</td>
                    <td className="px-2 py-1">{f.fechaCalculo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">Consulte para ver el historial Base.</p>
        )
      ) : null}

      {vista === 'consolidado' || vista === 'grf' ? (
        reporte.length ? (
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase text-mtps-navy/80">
              {vista === 'grf' ? 'GRF · montos por sector' : 'Consolidado'}
            </h4>
            <ul className="space-y-2">
              {reporte.map((r) => {
                const total = r.montoHombres + r.montoMujeres
                const pct = Math.round((total / maxMonto) * 100)
                return (
                  <li key={r.sector} className="border border-mtps-line bg-white px-3 py-2">
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-medium text-mtps-navy">{r.sector}</span>
                      <span className="font-mono tabular-nums">{fmtMoney(total)}</span>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Hombres {r.hombres} · {fmtMoney(r.montoHombres)} · Mujeres {r.mujeres} ·{' '}
                      {fmtMoney(r.montoMujeres)}
                    </p>
                    <div className="mt-1 h-2 w-full bg-slate-100">
                      <div className="h-2 bg-mtps-navy" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">Consulte para ver consolidado / GRF.</p>
        )
      ) : null}
    </section>
  )
}
