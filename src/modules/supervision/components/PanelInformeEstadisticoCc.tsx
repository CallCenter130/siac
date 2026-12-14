/**
 * Supervisión CC — Informe estadístico DA (Excel cuadros 1–5).
 * Fuente: gestiones CALLCENTER del mes (mismo criterio que DB_DatosCCSIAC).
 * Flujo: primero vista previa; descarga Excel aparte.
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

function totalIndicador(r: { total?: number; hombres: number; mujeres: number; sinDato: number }) {
  if (typeof r.total === 'number' && Number.isFinite(r.total)) return r.total
  return r.hombres + r.mujeres + r.sinDato
}

export function PanelInformeEstadisticoCc() {
  const hoy = fechaSvHoy()
  const def = mesAnterior(hoy)
  const [anio, setAnio] = useState(def.anio)
  const [mes, setMes] = useState(def.mes)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [informe, setInforme] = useState<InformeEstadisticoDa | null>(null)
  const [verTodos, setVerTodos] = useState(false)

  const anios = useMemo(() => {
    const y = Number(hoy.slice(0, 4))
    return [y, y - 1, y - 2]
  }, [hoy])

  const cargarVistaPrevia = useCallback(async () => {
    setBusy(true)
    setErr(null)
    setInforme(null)
    try {
      const inf = await generarInformeEstadisticoDaMes(anio, mes)
      setInforme(inf)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setInforme(null)
    } finally {
      setBusy(false)
    }
  }, [anio, mes])

  const descargarExcel = useCallback(() => {
    if (!informe) return
    try {
      descargarExcelInformeEstadisticoDa(informe)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [informe])

  const preview = useMemo(() => {
    if (!informe) return []
    if (verTodos) return informe.indicadores
    return informe.indicadores.filter((i) => [1, 2, 3, 4, 5, 29, 34, 40, 62, 63].includes(i.n))
  }, [informe, verTodos])

  const efiMes =
    informe?.eficienciaMes?.ok && informe.eficienciaMes.eficiencia != null
      ? informe.eficienciaMes.eficiencia
      : informe?.eficiencia?.mes?.ok
        ? informe.eficiencia.mes.eficiencia
        : null

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Informe estadístico DA · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Revise la vista previa y, si está correcto, descargue el Excel DA (cuadros 1–5,
            Hombres/Mujeres) — mismo criterio que <code className="text-xs">DB_DatosCCSIAC</code>.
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
              onChange={(e) => {
                setMes(Number(e.target.value))
                setInforme(null)
              }}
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
              onChange={(e) => {
                setAnio(Number(e.target.value))
                setInforme(null)
              }}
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
            onClick={() => void cargarVistaPrevia()}
          >
            {busy ? 'Cargando…' : 'Ver vista previa'}
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy bg-white px-4 py-2 text-sm font-semibold text-mtps-navy disabled:opacity-40"
            disabled={busy || !informe}
            onClick={descargarExcel}
            title={!informe ? 'Primero genere la vista previa' : 'Descargar Excel DA'}
          >
            Descargar Excel
          </button>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{err}</p>
      ) : null}

      {informe ? (
        <div className="rounded border border-mtps-line bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              {informe.mesNombre} {informe.anio} · {informe.filasUsadas} gestiones · Oficina{' '}
              {informe.oficina}
              {efiMes != null ? (
                <>
                  {' '}
                  · Eficiencia mes:{' '}
                  <span className="font-medium tabular-nums">
                    {String(efiMes).replace('.', ',')}
                  </span>
                </>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => setVerTodos((v) => !v)}
              >
                {verTodos ? 'Ver indicadores clave' : 'Ver todos (63)'}
              </button>
              <button
                type="button"
                className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white"
                onClick={descargarExcel}
              >
                Descargar Excel
              </button>
            </div>
          </div>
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
                  <tr
                    key={r.n}
                    className={`border-b border-slate-100 ${r.n === 1 || r.esTotal ? 'bg-slate-50/70 font-semibold' : ''}`}
                  >
                    <td className="py-1.5 pr-3 tabular-nums text-slate-500">{r.n}</td>
                    <td className="py-1.5 pr-3">{r.etiqueta}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.hombres}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.mujeres}</td>
                    <td className="py-1.5 text-right tabular-nums font-medium">
                      {totalIndicador(r)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {informe.eficiencia?.ok && informe.eficiencia.filas.length ? (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mtps-navy">
                Eficiencia · {informe.anio}
              </h3>
              <div className="overflow-x-auto">
                <table className="min-w-[16rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-1.5 pr-6">Mes</th>
                      <th className="py-1.5 pr-6 text-right">Completadas</th>
                      <th className="py-1.5 pr-6 text-right">Total</th>
                      <th className="py-1.5 text-right">Eficiencia %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {informe.eficiencia.filas.map((f) => (
                      <tr
                        key={f.mes}
                        className={`border-b border-slate-100 ${
                          f.mes === informe.mes ? 'bg-mtps-mist/60 font-medium' : ''
                        }`}
                      >
                        <td className="py-1.5 pr-6 capitalize">{f.mesNombre}</td>
                        <td className="py-1.5 pr-6 text-right tabular-nums">{f.completadas}</td>
                        <td className="py-1.5 pr-6 text-right tabular-nums">{f.total}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {String(f.eficiencia).replace('.', ',')}
                        </td>
                      </tr>
                    ))}
                    {informe.eficiencia.total ? (
                      <tr className="border-t border-slate-300 font-semibold">
                        <td className="py-1.5 pr-6">Total</td>
                        <td className="py-1.5 pr-6 text-right tabular-nums">
                          {informe.eficiencia.total.completadas}
                        </td>
                        <td className="py-1.5 pr-6 text-right tabular-nums">
                          {informe.eficiencia.total.total}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {String(informe.eficiencia.total.eficiencia).replace('.', ',')}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {informe.eficienciaMes?.diasConDatos != null && informe.eficienciaMes.diasMes ? (
                <p
                  className={
                    'mt-1 text-xs ' +
                    (informe.eficienciaMes.diasConDatos < informe.eficienciaMes.diasMes
                      ? 'text-amber-800'
                      : 'text-slate-500')
                  }
                >
                  {informe.mesNombre} {informe.anio}: {informe.eficienciaMes.completadas} completadas de{' '}
                  {informe.eficienciaMes.total} llamadas · datos de planta en{' '}
                  {informe.eficienciaMes.diasConDatos} de {informe.eficienciaMes.diasMes} días
                  {informe.eficienciaMes.primerDia && informe.eficienciaMes.ultimoDia
                    ? ' (' + informe.eficienciaMes.primerDia + ' a ' + informe.eficienciaMes.ultimoDia + ')'
                    : ''}
                  {informe.eficienciaMes.diasConDatos < informe.eficienciaMes.diasMes
                    ? '. Hay días del mes sin registros en tbl_transacciones (fines de semana, feriados o días sin carga de planta).'
                    : '.'}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-slate-400">
                Eficiencia = completadas (COMPLETADA, CONTESTADA, ANSWERED) ÷ total de llamadas × 100 (tbl_transacciones), por mes
                calendario completo (día 1 al último día). El Excel lleva solo la eficiencia del
                mes elegido bajo el año.
              </p>
            </div>
          ) : informe.eficiencia?.message || informe.eficienciaMes?.message ? (
            <p className="mt-3 text-xs text-amber-800">
              Eficiencia: {informe.eficiencia?.message || informe.eficienciaMes?.message}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-slate-400">
            {verTodos
              ? 'Vista previa completa (63 indicadores DA). Coincide exactamente con el Excel.'
              : 'Vista previa (indicadores clave, incluye línea 4 Grabaciones). El Excel incluye los 63 indicadores DA.'}
          </p>
        </div>
      ) : (
        <p className="rounded border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
          Elija mes/año y pulse <strong>Ver vista previa</strong>. Cuando los números estén bien,
          use <strong>Descargar Excel</strong>.
        </p>
      )}
    </div>
  )
}
