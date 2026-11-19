/**
 * Supervisión CC — Solicitudes de inspección (detalle + dashboard).
 * Periodo desde–hasta; default = hoy. Solo tipoServicio con INSPECCION.
 */
import { useCallback, useMemo, useState } from 'react'
import {
  generarInformeSolicitudInspeccion,
  generarInformeSolicitudInspeccionDesdeSheet,
  syncSolicitudInspeccionSheet,
} from '@/modules/callcenter/api/informeSolicitudInspeccionCc'
import { descargarExcelSolicitudInspeccion } from '@/modules/callcenter/lib/excelSolicitudInspeccionCc'
import type { InformeSolicitudInspeccion } from '@/modules/callcenter/lib/informeSolicitudInspeccionCc'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'

export function PanelSolicitudInspeccionCc() {
  const hoy = fechaSvHoy()
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [busy, setBusy] = useState(false)
  const [fsBusy, setFsBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [syncMsg, setSyncMsg] = useState<string | null>(null)
  const [informe, setInforme] = useState<InformeSolicitudInspeccion | null>(null)

  const cargar = useCallback(async () => {
    setBusy(true)
    setErr(null)
    setSyncMsg(null)
    setInforme(null)
    try {
      const inf = await generarInformeSolicitudInspeccionDesdeSheet(desde, hasta)
      setInforme(inf)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [desde, hasta])

  const descargar = useCallback(() => {
    if (!informe) return
    descargarExcelSolicitudInspeccion(informe)
  }, [informe])

  const regenerarDesdeFirestore = useCallback(async () => {
    setFsBusy(true)
    setErr(null)
    setSyncMsg(null)
    setInforme(null)
    try {
      const inf = await generarInformeSolicitudInspeccion(desde, hasta)
      setInforme(inf)
      const r = await syncSolicitudInspeccionSheet(inf)
      setSyncMsg(
        r.ok
          ? r.message || `Firestore → Sheet · ${r.filas ?? inf.filas.length} filas del periodo`
          : r.message || 'Informe FS listo; no se pudo sincronizar Sheet'
      )
      if (!r.ok) setErr(r.message || 'No se pudo sincronizar el Sheet tras leer Firestore')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setFsBusy(false)
    }
  }, [desde, hasta])

  const d = informe?.dashboard
  const preview = useMemo(() => (informe ? informe.filas.slice(0, 50) : []), [informe])

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Solicitudes de inspección · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Vista previa desde Google Sheet (append diario GAS). Anónimas y especiales incluidas.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Desde</span>
            <input
              id="panelsolicitudinspeccioncc-desde"
              name="panelsolicitudinspeccioncc-desde"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value)
                setInforme(null)
              }}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Hasta</span>
            <input
              id="panelsolicitudinspeccioncc-hasta"
              name="panelsolicitudinspeccioncc-hasta"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={hasta}
              onChange={(e) => {
                setHasta(e.target.value)
                setInforme(null)
              }}
            />
          </label>
          <button
            type="button"
            className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void cargar()}
          >
            {busy ? 'Cargando…' : 'Ver vista previa'}
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy bg-white px-4 py-2 text-sm font-semibold text-mtps-navy disabled:opacity-40"
            disabled={busy || !informe}
            onClick={descargar}
          >
            Descargar Excel
          </button>
          <button
            type="button"
            className="rounded border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
            disabled={busy || fsBusy}
            onClick={() => void regenerarDesdeFirestore()}
            title="Backfill: lee Firestore del periodo y reemplaza esas fechas en el Sheet"
          >
            {fsBusy ? 'Regenerando…' : 'Regenerar desde Firestore'}
          </button>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{err}</p>
      ) : null}
      {syncMsg ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {syncMsg}
        </p>
      ) : null}

      {!informe ? (
        <p className="rounded border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
          Elija el periodo y pulse <strong>Ver vista previa</strong> (lee el Sheet). Use{' '}
          <strong>Regenerar desde Firestore</strong> solo para backfill administrativo.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded border border-mtps-line bg-white p-3">
              <p className="text-xs uppercase text-slate-500">Total</p>
              <p className="text-2xl font-semibold tabular-nums text-mtps-navy">{d?.totales.total}</p>
              <p className="text-xs text-slate-500">
                H {d?.totales.hombres} · M {d?.totales.mujeres}
              </p>
            </div>
            <div className="rounded border border-mtps-line bg-white p-3">
              <p className="text-xs uppercase text-slate-500">Anónimas</p>
              <p className="text-2xl font-semibold tabular-nums">{d?.anonimas}</p>
              <p className="text-xs text-slate-500">
                Proporcionó {d?.anonimo.proporciono.total}
              </p>
            </div>
            <div className="rounded border border-mtps-line bg-white p-3">
              <p className="text-xs uppercase text-slate-500">Especiales</p>
              <p className="text-2xl font-semibold tabular-nums">{d?.especiales}</p>
            </div>
            <div className="rounded border border-mtps-line bg-white p-3">
              <p className="text-xs uppercase text-slate-500">Periodo</p>
              <p className="text-sm font-medium">
                {informe.desde} → {informe.hasta}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded border border-mtps-line bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold uppercase text-mtps-navy">
                Por departamento
              </h3>
              <div className="max-h-64 overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-slate-500">
                      <th className="py-1 pr-2">Departamento</th>
                      <th className="py-1 pr-2 text-right">H</th>
                      <th className="py-1 pr-2 text-right">M</th>
                      <th className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(d?.porDepartamento || []).map((r) => (
                      <tr key={r.departamento} className="border-b border-slate-100">
                        <td className="py-1 pr-2">{r.departamento}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{r.hombres}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{r.mujeres}</td>
                        <td className="py-1 text-right tabular-nums font-medium">{r.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="rounded border border-mtps-line bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold uppercase text-mtps-navy">
                Top empresas
              </h3>
              <div className="max-h-64 overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-slate-500">
                      <th className="py-1 pr-2">Empresa</th>
                      <th className="py-1 text-right">Solicitudes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(d?.topEmpresas || []).map((r) => (
                      <tr key={r.empresa} className="border-b border-slate-100">
                        <td className="py-1 pr-2">{r.empresa}</td>
                        <td className="py-1 text-right tabular-nums font-medium">
                          {r.solicitudes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="rounded border border-mtps-line bg-white p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase text-mtps-navy">
                Detalle ({informe.filas.length})
              </h3>
              <p className="text-xs text-slate-400">Mostrando hasta 50 filas en pantalla</p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[10px] uppercase text-slate-500">
                    <th className="py-1 pr-2">COR</th>
                    <th className="py-1 pr-2">Fecha</th>
                    <th className="py-1 pr-2">Ticket</th>
                    <th className="py-1 pr-2">Nombre</th>
                    <th className="py-1 pr-2">Sexo</th>
                    <th className="py-1 pr-2">Empresa</th>
                    <th className="py-1 pr-2">Depto</th>
                    <th className="py-1 pr-2">Anónimo</th>
                    <th className="py-1">Servicios</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r) => (
                    <tr key={String(r.gestionId || r.COR)} className="border-b border-slate-100">
                      <td className="py-1 pr-2 tabular-nums">{r.COR}</td>
                      <td className="py-1 pr-2 whitespace-nowrap">{r.FECHA_GESTION}</td>
                      <td className="py-1 pr-2 font-mono">{r.TICKET}</td>
                      <td className="py-1 pr-2">{r['NOMBRE COMPLETO']}</td>
                      <td className="py-1 pr-2">{r.SEXO}</td>
                      <td className="py-1 pr-2">{r['EMPRESA DENUNCIADA']}</td>
                      <td className="py-1 pr-2">{r['DEPARTAMENTO EMPRESA']}</td>
                      <td className="py-1 pr-2">{r.ANONIMO}</td>
                      <td className="py-1 max-w-[14rem] truncate" title={String(r.SERVICIOS)}>
                        {r.SERVICIOS}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
