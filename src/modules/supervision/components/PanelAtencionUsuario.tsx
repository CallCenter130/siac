/**
 * Supervisión — Atención al Usuario (Ventanilla / ATUS).
 * Mismo patrón que PanelKpiSemanalCc: rango, Consultar, tarjetas, tablas y CSV.
 * Solo cifras agregadas: sin nombres, documentos ni datos de contacto de visitantes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDireccionesSede } from '@/modules/presencial/hooks/useCatalogoPresencial'
import { formatDuracionMs } from '@/modules/presencial/lib/tiemposTurno'
import {
  REPORTE_MAX_DIAS,
  agregarReporteAtencionUsuario,
  csvReporteAtencionUsuario,
  fechaSvDe,
  normalizarRangoReporte,
  resumirColasRu,
  type FilaConteo,
  type RangoReporte,
  type ReporteAtencionUsuario,
} from '@/modules/atus/lib/reporteAtencionUsuario'
import {
  fetchFichasDeGestiones,
  fetchGestionesAtusRango,
  fetchMetricsDiasSede,
} from '../api/reporteAtencionUsuario'

type Props = {
  sedeId: string
  sedeNombre: string
}

function hoySv(): string {
  return fechaSvDe(new Date())
}

function mensajeError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  if (/permission|insufficient|Missing/i.test(m)) {
    return 'Firestore rechazó la lectura de gestiones. Revise su rol y sede, o que las reglas e índices vigentes estén publicados.'
  }
  if (/index/i.test(m)) {
    return 'Falta el índice de gestiones por sede y fecha. Publique los índices de Firestore.'
  }
  return m
}

function descargar(nombre: string, contenido: string) {
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

export function PanelAtencionUsuario({ sedeId, sedeNombre }: Props) {
  const hoy = hoySv()
  const { colas } = useDireccionesSede(sedeId)
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [rango, setRango] = useState<RangoReporte>({ desde: hoy, hasta: hoy })
  const [reporte, setReporte] = useState<ReporteAtencionUsuario | null>(null)
  const [metricas, setMetricas] = useState<Awaited<ReturnType<typeof fetchMetricsDiasSede>>>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const generacion = useRef(0)

  const cargar = useCallback(async () => {
    if (!sedeId) return
    const r = normalizarRangoReporte(desde, hasta, hoySv())
    setDesde(r.desde)
    setHasta(r.hasta)
    const mia = ++generacion.current
    setBusy(true)
    setErr(null)
    try {
      const gestiones = await fetchGestionesAtusRango(sedeId, r)
      const [{ fichas, truncado }, dias] = await Promise.all([
        fetchFichasDeGestiones(gestiones),
        fetchMetricsDiasSede(sedeId, r),
      ])
      if (mia !== generacion.current) return
      setReporte(agregarReporteAtencionUsuario(gestiones, fichas, r, { fichasTruncadas: truncado }))
      setMetricas(dias)
      setRango(r)
    } catch (e) {
      if (mia === generacion.current) setErr(mensajeError(e))
    } finally {
      if (mia === generacion.current) setBusy(false)
    }
  }, [sedeId, desde, hasta])

  useEffect(() => {
    setReporte(null)
    setMetricas([])
    void cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recargar al cambiar de sede, no en cada tecla de fecha
  }, [sedeId])

  const colasRu = useMemo(() => resumirColasRu(metricas, colas), [metricas, colas])
  const nombreCola = useMemo(() => {
    const m = new Map(colas.map((c) => [c.colaId, c.nombre]))
    return (id: string) => m.get(id) || id
  }, [colas])

  const exportCsv = () => {
    if (!reporte) return
    descargar(
      `atencion-usuario-${sedeId}-${rango.desde}_${rango.hasta}.csv`,
      csvReporteAtencionUsuario(reporte, rango, sedeNombre || sedeId, colasRu)
    )
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Atención al Usuario · Ventanilla
          </h2>
          <p className="text-sm text-slate-500">
            {sedeNombre || sedeId} · hasta {REPORTE_MAX_DIAS} días · {rango.desde} → {rango.hasta} ·
            solo cifras, sin datos de visitantes
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Desde</span>
            <input
              id="panelatencionusuario-desde"
              name="panelatencionusuario-desde"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={desde}
              max={hoy}
              onChange={(e) => setDesde(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Hasta</span>
            <input
              id="panelatencionusuario-hasta"
              name="panelatencionusuario-hasta"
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
            disabled={busy || !sedeId}
            onClick={() => void cargar()}
          >
            {busy ? 'Cargando…' : 'Consultar'}
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            disabled={busy || !reporte}
            onClick={exportCsv}
          >
            Export CSV
          </button>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p>
      ) : null}

      {reporte ? (
        <>
          <div className="flex flex-wrap gap-2 text-sm">
            <Chip label="Gestiones" valor={reporte.totalGestiones} />
            <Chip label="Visitantes únicos" valor={reporte.visitantesUnicos} />
            <Chip label="Nuevos en el rango" valor={reporte.visitantesNuevos} />
            <Chip label="Recurrentes" valor={reporte.visitantesRecurrentes} />
            {reporte.sinFicha > 0 ? (
              <span className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-950">
                Sin ficha leída {reporte.sinFicha}
              </span>
            ) : null}
          </div>

          {reporte.fichasTruncadas ? (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Hay más visitantes que el tope de lectura de fichas. Sexo, característica, país y
              nuevos/recurrentes cubren solo una parte. Acorte el rango para el detalle completo.
            </p>
          ) : null}

          <section className="border border-mtps-line bg-white">
            <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
              Cola Registro de Usuario · turnos del rango
            </div>
            {colasRu.length === 0 ? (
              <p className="px-3 py-4 text-sm text-slate-500">
                Sin métricas de turnos de Registro de Usuario en el rango.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-2">Cola</th>
                      <th className="px-3 py-2 text-right">Emitidos</th>
                      <th className="px-3 py-2 text-right">Finalizados</th>
                      <th className="px-3 py-2 text-right">Reencolados</th>
                      <th className="px-3 py-2 text-right">No presentados</th>
                      <th className="px-3 py-2 text-right">AWT</th>
                      <th className="px-3 py-2 text-right">AST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {colasRu.map((c) => (
                      <tr key={c.colaId} className="border-b border-mtps-line/60">
                        <td className="px-3 py-2 font-medium text-mtps-navy">{nombreCola(c.colaId)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.emitidos}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.finalizados}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.reencolados}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.noPresentados}</td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                          {formatDuracionMs(c.awtMs)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                          {formatDuracionMs(c.astMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <TablaConteo titulo="Gestiones por día" filas={reporte.porDia} vacio="Sin gestiones." />
            <TablaConteo titulo="Tipo de trámite" filas={reporte.porTramite} vacio="Sin gestiones." />
            <TablaConteo titulo="Dirección visitada" filas={reporte.porDireccion} vacio="Sin gestiones." />
            <TablaConteo titulo="Institución de procedencia" filas={reporte.porInstitucion} vacio="Sin gestiones." />
            <TablaConteo titulo="Tipo de audiencia" filas={reporte.porAudiencia} vacio="Sin audiencias." />
            <TablaConteo
              titulo="Tipo de correspondencia"
              filas={reporte.porCorrespondencia}
              vacio="Sin correspondencia."
            />
            <TablaConteo titulo="Tipo de documento del visitante" filas={reporte.porTipoDoc} vacio="Sin visitantes." />
            <TablaConteo titulo="Sexo" filas={reporte.porSexo} vacio="Sin visitantes." />
            <TablaConteo titulo="Característica" filas={reporte.porCaracteristica} vacio="Sin visitantes." />
            <TablaConteo titulo="País del documento" filas={reporte.porPais} vacio="Sin visitantes." />
            <TablaConteo titulo="Agente" filas={reporte.porAgente} vacio="Sin gestiones." />
          </div>
        </>
      ) : busy ? null : (
        <p className="text-sm text-slate-500">Elija el rango y pulse Consultar.</p>
      )}
    </div>
  )
}

function Chip({ label, valor }: { label: string; valor: number }) {
  return (
    <span className="rounded border border-mtps-line bg-white px-2.5 py-1 font-semibold text-mtps-navy">
      {label} {valor}
    </span>
  )
}

function TablaConteo({
  titulo,
  filas,
  vacio,
}: {
  titulo: string
  filas: FilaConteo[]
  vacio: string
}) {
  return (
    <section className="border border-mtps-line bg-white">
      <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
        {titulo}
      </div>
      {filas.length === 0 ? (
        <p className="px-3 py-4 text-sm text-slate-500">{vacio}</p>
      ) : (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave || f.etiqueta} className="border-b border-mtps-line/60">
                  <td className="px-3 py-1.5">{f.etiqueta}</td>
                  <td className="px-3 py-1.5 text-right font-bold tabular-nums">{f.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
