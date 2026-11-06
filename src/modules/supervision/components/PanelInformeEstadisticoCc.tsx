/**
 * Supervisión CC — Informe estadístico DA (Excel cuadros 1–5).
 * Fuente: gestiones CALLCENTER del mes (mismo criterio que DB_DatosCCSIAC).
 */
import { useCallback, useMemo, useState } from 'react'
import { generarInformeEstadisticoDaMes } from '@/modules/callcenter/api/informeEstadisticoDaCc'
import { descargarExcelInformeEstadisticoDa } from '@/modules/callcenter/lib/excelInformeEstadisticoDaCc'
import {
  mesNombreDa,
  type InformeEstadisticoDa,
} from '@/modules/callcenter/lib/informeEstadisticoDaCc'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'

function mesAnterior(hoy: string): { anio: number; mes: number } {
  const [y, m] = hoy.split('-').map(Number)
  if (m === 1) return { anio: y - 1, mes: 12 }
  return { anio: y, mes: m - 1 }
}

export function PanelInformeEstadisticoCc() {
  const hoy = fechaSvHoy()
  const def = mesAnterior(hoy)
  const [anio, setAnio] = useState(def.anio)
  const [mes, setMes] = useState(def.mes)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [informe, setInforme] = useState<InformeEstadisticoDa | null>(null)

  const anios = useMemo(() => {
    const y = Number(hoy.slice(0, 4))
    return [y, y - 1, y - 2]
  }, [hoy])

  const generar = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const inf = await generarInformeEstadisticoDaMes(anio, mes)
      setInforme(inf)
      descargarExcelInformeEstadisticoDa(inf)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setInforme(null)
    } finally {
      setBusy(false)
    }
  }, [anio, mes])

  const preview = useMemo(() => {
    if (!informe) return []
    return informe.indicadores.filter((i) => [1, 2, 3, 5, 29, 34, 40, 62, 63].includes(i.n))
  }, [informe])

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Informe estadístico DA · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Genera el Excel de Dirección Administrativa (cuadros 1–5, Hombres/Mujeres) desde gestiones
            SIAC del mes — mismo criterio que la hoja <code className="text-xs">DB_DatosCCSIAC</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Mes</span>
            <select
              id="panelinformeestadisticocc-mes"
              name="panelinformeestadisticocc-mes"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {mesNombreDa(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Año</span>
            <select
              id="panelinformeestadisticocc-anio"
              name="panelinformeestadisticocc-anio"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
            >
              {anios.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void generar()}
          >
            {busy ? 'Generando…' : 'Descargar Excel DA'}
          </button>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{err}</p>
      ) : null}

      {informe ? (
        <div className="rounded border border-mtps-line bg-white p-4">
          <p className="mb-1 text-sm text-slate-600">
            {informe.mesNombre} {informe.anio} · {informe.filasUsadas} gestiones · Oficina{' '}
            {informe.oficina}
          </p>
          {informe.eficienciaMes?.ok ? (
            <p className="mb-3 text-sm font-semibold text-mtps-navy">
              Eficiencia mensual:{' '}
              <span className="tabular-nums">
                {String(informe.eficienciaMes.eficiencia).replace('.', ',')}
              </span>
              {informe.eficienciaMes.total ? (
                <span className="ml-2 font-normal text-slate-500">
                  ({informe.eficienciaMes.completadas}/{informe.eficienciaMes.total} completadas)
                </span>
              ) : null}
            </p>
          ) : informe.eficienciaMes?.message ? (
            <p className="mb-3 text-xs text-amber-800">Eficiencia: {informe.eficienciaMes.message}</p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-1.5 pr-3">N</th>
                  <th className="py-1.5 pr-3">Indicador</th>
                  <th className="py-1.5 pr-3 text-right">H</th>
                  <th className="py-1.5 pr-3 text-right">M</th>
                  <th className="py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((r) => (
                  <tr key={r.n} className="border-b border-slate-100">
                    <td className="py-1.5 pr-3 tabular-nums text-slate-500">{r.n}</td>
                    <td className="py-1.5 pr-3">{r.etiqueta}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.hombres}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.mujeres}</td>
                    <td className="py-1.5 text-right tabular-nums font-medium">
                      {r.hombres + r.mujeres}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Vista previa (indicadores clave). El Excel incluye los 63 indicadores DA y la eficiencia
            del mes bajo el año.
          </p>
        </div>
      ) : (
        <p className="rounded border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
          Elija mes/año y pulse <strong>Descargar Excel DA</strong>. Se lee Firestore (gestiones del
          mes) y se descarga el archivo con membrete Dirección Administrativa.
        </p>
      )}
    </div>
  )
}
