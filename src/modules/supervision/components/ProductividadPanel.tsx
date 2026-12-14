import { useEffect, useMemo, useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useAuth } from '@/core'
import { useDireccionesSede } from '@/modules/presencial/hooks/useCatalogoPresencial'
import { useFechaOperativa } from '@/modules/presencial/hooks/useColaState'
import { formatDuracionMs } from '@/modules/presencial/lib/tiemposTurno'
import {
  pdfInformeProductividadConsulta,
  type InformeProductividadDetalle,
} from '@/modules/presencial/lib/pdfInformes'
import { descargarExcelProductividad } from '@/modules/presencial/lib/excelInformes'
import { descargarWordProductividad } from '@/modules/presencial/lib/wordInformes'
import type { MetricsDaily, Turno } from '@/types/turnos'
import { subscribeMetricsDaily } from '../api/metrics'
import {
  PRODUCTIVIDAD_AVISO_DIAS,
  PRODUCTIVIDAD_MAX_DIAS,
  PRODUCTIVIDAD_HIST_MAX_DIAS,
  consultarTurnosProductividad,
  debeUsarHistProductividad,
  etiquetaDocumentoBusqueda,
  formatearDocumentoTurno,
  formatearEstadosTurno,
  nombreBusquedaTurno,
  normalizarDocumentoBusqueda,
  fechasEntre,
  type ProductividadFuente,
} from '../api/productividad'
import {
  TIPOS_DOCUMENTO_ATUS,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'

type Props = {
  sedeId: string
  sedeNombre: string
  lugar: string
  emisorNombre: string
  emisorDireccionId?: string
}

type AgruparPor = 'ninguno' | 'fecha' | 'documento'

type FilaVista =
  | { kind: 'grupo'; key: string; label: string; count: number }
  | { kind: 'turno'; turno: Turno }

function mensajePermiso(err: Error): string {
  const m = err.message || ''
  if (/permission|insufficient|Missing|index/i.test(m)) {
    return `${m} — si pide índice, desplegá firestore.indexes.json (workflow rules/indexes).`
  }
  return m
}

function fmtHoraCorta(iso?: string): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return '—'
  }
}

/** Orden canónico: fecha operativa, luego hora de registro. */
function compararFechaRegistro(a: Turno, b: Turno): number {
  const f = a.fecha.localeCompare(b.fecha)
  if (f !== 0) return f
  return (a.tomadoAt || '').localeCompare(b.tomadoAt || '')
}

function claveDocumento(t: Turno): string {
  return formatearDocumentoTurno(t)
}

export function ProductividadPanel({
  sedeId,
  sedeNombre,
  lugar,
  emisorNombre,
  emisorDireccionId,
}: Props) {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const fechaHoy = useFechaOperativa()
  const { colas, direcciones } = useDireccionesSede(sedeId)

  const [desde, setDesde] = useState(fechaHoy)
  const [hasta, setHasta] = useState(fechaHoy)
  const [colaId, setColaId] = useState('TODOS')
  const [agente, setAgente] = useState('TODOS')
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [documento, setDocumento] = useState('')
  const [agrupar, setAgrupar] = useState<AgruparPor>('ninguno')
  const [busy, setBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [truncado, setTruncado] = useState(false)
  const [fuente, setFuente] = useState<ProductividadFuente | null>(null)
  const [metrics, setMetrics] = useState<MetricsDaily | null>(null)

  useEffect(() => {
    setDesde(fechaHoy)
    setHasta(fechaHoy)
  }, [fechaHoy, sedeId])

  useEffect(() => {
    return subscribeMetricsDaily(sedeId, setMetrics, undefined, fechaHoy)
  }, [sedeId, fechaHoy])

  const direccionNombre = useMemo(() => {
    if (!emisorDireccionId) return direcciones[0]?.nombre || '—'
    const hit = direcciones.find(
      (d) =>
        d.unidadId === emisorDireccionId ||
        (d.aliasUnidadIds || []).includes(emisorDireccionId)
    )
    return hit?.nombre || direcciones[0]?.nombre || '—'
  }, [direcciones, emisorDireccionId])

  const agentesOpts = useMemo(() => {
    const map = new Map<string, string>()
    for (const [uid, m] of Object.entries(metrics?.porAgente || {})) {
      map.set(uid, m.email || uid)
    }
    for (const t of turnos) {
      if (t.atendidoPorUid) {
        map.set(t.atendidoPorUid, t.atendidoPorEmail || t.atendidoPorUid)
      } else if (t.atendidoPorEmail) {
        map.set(t.atendidoPorEmail.toLowerCase(), t.atendidoPorEmail)
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [metrics, turnos])

  const nombreCola = useMemo(() => {
    const map = new Map(colas.map((c) => [c.colaId, c.nombre]))
    return (id: string) => (id === 'TODOS' ? 'Todos' : map.get(id) || id)
  }, [colas])

  const agenteLabel = useMemo(() => {
    if (agente === 'TODOS') return 'Todos'
    const hit = agentesOpts.find(([k]) => k === agente)
    return hit?.[1] || agente
  }, [agente, agentesOpts])

  const docNorm = useMemo(
    () => normalizarDocumentoBusqueda(tipoDoc, documento),
    [tipoDoc, documento]
  )
  const documentoLabel = useMemo(
    () => etiquetaDocumentoBusqueda(tipoDoc, docNorm),
    [tipoDoc, docNorm]
  )

  const busquedaNombre = useMemo(() => {
    if (docNorm) {
      const conNombre = turnos.find((t) => t.ciudadanoNombre?.trim())
      if (conNombre?.ciudadanoNombre) return conNombre.ciudadanoNombre.trim()
      return documentoLabel
    }
    if (agente !== 'TODOS') return agenteLabel
    if (colaId !== 'TODOS') return nombreCola(colaId)
    return 'Consulta general'
  }, [docNorm, documentoLabel, turnos, agente, agenteLabel, colaId, nombreCola])

  const criterios = useMemo(
    () => ({
      sedeNombre: sedeNombre || sedeId,
      desde,
      hasta,
      colaNombre: nombreCola(colaId),
      agenteLabel,
      documentoLabel,
      busquedaNombre,
    }),
    [sedeNombre, sedeId, desde, hasta, nombreCola, colaId, agenteLabel, documentoLabel, busquedaNombre]
  )

  function mapFilas(lista: Turno[]): InformeProductividadDetalle[] {
    return lista.map((t) => ({
      fecha: t.fecha,
      codigo: t.codigo,
      nombre: nombreBusquedaTurno(t, documentoLabel),
      documento: formatearDocumentoTurno(t),
      colaNombre: nombreCola(t.colaId),
      agente: t.atendidoPorEmail || t.atendidoPorUid || '—',
      estado: t.estado,
      tomadoAt: t.tomadoAt,
      llamadoAt: t.llamadoAt,
      inicioAtencionAt: t.inicioAtencionAt,
      finAtencionAt: t.finAtencionAt,
      awtMs: t.esperaTrasLlamadoMs ?? null,
      astMs: t.atencionMs ?? null,
      estadosCadena: formatearEstadosTurno(t.eventos),
    }))
  }

  /** Siempre ordenado por fecha + registro; opcionalmente agrupado. */
  const turnosOrdenados = useMemo(() => {
    const list = turnos.slice().sort(compararFechaRegistro)
    if (agrupar === 'ninguno') return list
    if (agrupar === 'fecha') {
      const porFecha = new Map<string, Turno[]>()
      for (const t of list) {
        const k = t.fecha
        const arr = porFecha.get(k) || []
        arr.push(t)
        porFecha.set(k, arr)
      }
      const out: Turno[] = []
      for (const fecha of Array.from(porFecha.keys()).sort()) {
        out.push(...(porFecha.get(fecha) || []).sort(compararFechaRegistro))
      }
      return out
    }
    // documento
    const porDoc = new Map<string, Turno[]>()
    for (const t of list) {
      const k = claveDocumento(t)
      const arr = porDoc.get(k) || []
      arr.push(t)
      porDoc.set(k, arr)
    }
    const keys = Array.from(porDoc.keys()).sort((a, b) => a.localeCompare(b, 'es'))
    const out: Turno[] = []
    for (const k of keys) {
      out.push(...(porDoc.get(k) || []).sort(compararFechaRegistro))
    }
    return out
  }, [turnos, agrupar])

  const filasVista: FilaVista[] = useMemo(() => {
    if (agrupar === 'ninguno') {
      return turnosOrdenados.map((t) => ({ kind: 'turno' as const, turno: t }))
    }
    const rows: FilaVista[] = []
    let currentKey = ''
    let buffer: Turno[] = []
    const flush = () => {
      if (!buffer.length) return
      const label =
        agrupar === 'fecha'
          ? `Fecha ${currentKey}`
          : `Documento ${currentKey}`
      rows.push({ kind: 'grupo', key: currentKey, label, count: buffer.length })
      for (const t of buffer) rows.push({ kind: 'turno', turno: t })
      buffer = []
    }
    for (const t of turnosOrdenados) {
      const k = agrupar === 'fecha' ? t.fecha : claveDocumento(t)
      if (k !== currentKey) {
        flush()
        currentKey = k
      }
      buffer.push(t)
    }
    flush()
    return rows
  }, [turnosOrdenados, agrupar])

  const filtrosConsulta = useMemo(
    () => ({
      sedeId,
      desde,
      hasta,
      colaId,
      agente,
      tipoDoc,
      documento,
    }),
    [sedeId, desde, hasta, colaId, agente, tipoDoc, documento]
  )

  useEffect(() => {
    setTurnos([])
    setTruncado(false)
    setFuente(null)
  }, [filtrosConsulta])

  const hayResultados = turnos.length > 0
  const exportDisabled = !hayResultados || busy || exportBusy || !sedeId
  const usaraHist = useMemo(() => {
    try {
      return debeUsarHistProductividad(desde, hasta)
    } catch {
      return false
    }
  }, [desde, hasta])

  const diasRangoAviso = useMemo(() => {
    try {
      return fechasEntre(desde, hasta).length
    } catch {
      return 0
    }
  }, [desde, hasta])

  async function consultar() {
    setBusy(true)
    setError(null)
    try {
      const r = await consultarTurnosProductividad(filtrosConsulta)
      setTurnos(r.turnos)
      setTruncado(r.truncado)
      setFuente(r.fuente)
    } catch (e) {
      setTurnos([])
      setFuente(null)
      setError(e instanceof Error ? mensajePermiso(e) : 'Error al consultar')
    } finally {
      setBusy(false)
    }
  }

  async function exportPdf() {
    if (!hayResultados) return
    setExportBusy(true)
    setError(null)
    try {
      await pdfInformeProductividadConsulta({
        lugar,
        emisor: {
          agenteNombre: emisorNombre || auth.user?.email || '—',
          sedeNombre: sedeNombre || sedeId,
          direccionNombre,
        },
        criterios,
        filas: mapFilas(turnosOrdenados),
      })
    } catch (e) {
      setError(e instanceof Error ? mensajePermiso(e) : 'No se pudo generar el PDF')
    } finally {
      setExportBusy(false)
    }
  }

  async function exportExcel() {
    if (!hayResultados) return
    setExportBusy(true)
    setError(null)
    try {
      descargarExcelProductividad({ criterios, filas: mapFilas(turnosOrdenados) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar Excel')
    } finally {
      setExportBusy(false)
    }
  }

  async function exportWord() {
    if (!hayResultados) return
    setExportBusy(true)
    setError(null)
    try {
      await descargarWordProductividad({ criterios, filas: mapFilas(turnosOrdenados) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar Word')
    } finally {
      setExportBusy(false)
    }
  }

  function toggleAgrupar(modo: AgruparPor) {
    setAgrupar((prev) => (prev === modo ? 'ninguno' : modo))
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Productividad
        </h2>
        <p className="text-sm text-slate-600">
          Hasta {PRODUCTIVIDAD_MAX_DIAS} días se consulta Firestore. Si el rango es mayor (máx.{' '}
          {PRODUCTIVIDAD_HIST_MAX_DIAS} días), el informe se genera automáticamente desde
          SIAC_HIST_TURNOS (Sheet / Fin de día).
        </p>
      </header>

      <section className="grid gap-3 rounded border border-mtps-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">
          <span className="siac-field-label">Desde</span>
          <input id="productividadpanel-desde" name="productividadpanel-desde"
            type="date"
            className="w-full rounded border border-slate-300 px-2 py-1.5"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Hasta</span>
          <input id="productividadpanel-hasta" name="productividadpanel-hasta"
            type="date"
            className="w-full rounded border border-slate-300 px-2 py-1.5"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Cola</span>
          <select id="productividadpanel-colaid" name="productividadpanel-colaid"
            className="w-full rounded border border-slate-300 px-2 py-1.5"
            value={colaId}
            onChange={(e) => setColaId(e.target.value)}
          >
            <option value="TODOS">Todos</option>
            {colas.map((c) => (
              <option key={c.colaId} value={c.colaId}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Agente</span>
          <select id="productividadpanel-agente" name="productividadpanel-agente"
            className="w-full rounded border border-slate-300 px-2 py-1.5"
            value={agente}
            onChange={(e) => setAgente(e.target.value)}
          >
            <option value="TODOS">Todos</option>
            {agentesOpts.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Tipo documento</span>
          <select id="productividadpanel-tipodoc" name="productividadpanel-tipodoc"
            className="w-full rounded border border-slate-300 px-2 py-1.5"
            value={tipoDoc}
            onChange={(e) => setTipoDoc(e.target.value as TipoDocumentoAtus)}
          >
            {TIPOS_DOCUMENTO_ATUS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm sm:col-span-2 lg:col-span-1">
          <span className="siac-field-label">Documento de identidad (opcional)</span>
          <input id="productividadpanel-documento" name="productividadpanel-documento"
            type="text"
            className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono"
            placeholder={tipoDoc === 'DUI-' ? '000000000' : 'Número según tipo'}
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void consultar()
              }
            }}
          />
          <span className="mt-0.5 block text-[11px] text-slate-400">
            {TIPOS_DOCUMENTO_ATUS.find((t) => t.value === tipoDoc)?.hint}
            {docNorm ? ` · filtro: ${documentoLabel}` : ' · vacío = todos'}
          </span>
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !sedeId}
          onClick={() => void consultar()}
          className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Consultando…' : 'Consultar'}
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={() => void exportExcel()}
          className="rounded border border-mtps-line bg-white px-3 py-1.5 text-sm font-semibold text-mtps-navy disabled:opacity-40"
        >
          {exportBusy ? '…' : 'Excel'}
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={() => void exportWord()}
          className="rounded border border-mtps-line bg-white px-3 py-1.5 text-sm font-semibold text-mtps-navy disabled:opacity-40"
        >
          {exportBusy ? '…' : 'Word'}
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={() => void exportPdf()}
          className="rounded border border-mtps-line bg-white px-3 py-1.5 text-sm font-semibold text-mtps-navy disabled:opacity-40"
        >
          {exportBusy ? '…' : 'PDF'}
        </button>
        <span className="mx-1 hidden h-5 w-px bg-mtps-line sm:inline-block" aria-hidden />
        <button
          type="button"
          disabled={!hayResultados}
          onClick={() => toggleAgrupar('fecha')}
          className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${
            agrupar === 'fecha'
              ? 'bg-mtps-mist text-mtps-navy ring-1 ring-mtps-navy'
              : 'border border-mtps-line bg-white text-slate-700'
          }`}
        >
          Agrupar por fecha
        </button>
        <button
          type="button"
          disabled={!hayResultados}
          onClick={() => toggleAgrupar('documento')}
          className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${
            agrupar === 'documento'
              ? 'bg-mtps-mist text-mtps-navy ring-1 ring-mtps-navy'
              : 'border border-mtps-line bg-white text-slate-700'
          }`}
        >
          Agrupar por documento
        </button>
      </div>

      {usaraHist ? (
        <p className="rounded border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
          Rango de {diasRangoAviso} días (&gt; {PRODUCTIVIDAD_MAX_DIAS}): la consulta usará
          automáticamente SIAC_HIST_TURNOS (Google Sheet). Máximo {PRODUCTIVIDAD_HIST_MAX_DIAS}{' '}
          días.
        </p>
      ) : diasRangoAviso > PRODUCTIVIDAD_AVISO_DIAS ? (
        <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-950">
          Rango de {diasRangoAviso} días: la consulta puede demorar (1 lectura Firestore por día).
        </p>
      ) : null}

      {fuente === 'hist' && hayResultados ? (
        <p className="rounded border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
          Fuente: SIAC_HIST_TURNOS (histórico Sheet).
        </p>
      ) : null}

      {error ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>
      ) : null}
      {truncado ? (
        <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-950">
          Algunos días alcanzaron el tope de turnos por consulta; el resultado puede estar incompleto.
        </p>
      ) : null}

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <div className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          Resultados · {turnos.length} turno(s)
          {busquedaNombre ? (
            <span className="ml-2 font-normal text-slate-500">· {busquedaNombre}</span>
          ) : null}
          {agrupar !== 'ninguno' ? (
            <span className="ml-2 font-normal text-slate-500">
              · agrupado por {agrupar === 'fecha' ? 'fecha' : 'documento'}
            </span>
          ) : (
            <span className="ml-2 font-normal text-slate-500">· orden: fecha, registro</span>
          )}
        </div>
        <table className="min-w-full text-left text-xs">
          <thead className="bg-mtps-mist/60 text-[10px] uppercase text-slate-500">
            <tr>
              <th className="px-2 py-1.5">Fecha</th>
              <th className="px-2 py-1.5">Registro</th>
              <th className="px-2 py-1.5">Documento</th>
              <th className="px-2 py-1.5">Nombre</th>
              <th className="px-2 py-1.5">Turno</th>
              <th className="px-2 py-1.5">Agente</th>
              <th className="px-2 py-1.5">Cola</th>
              <th className="px-2 py-1.5">Estado</th>
              <th className="px-2 py-1.5">Atención</th>
              <th className="px-2 py-1.5">AWT</th>
              <th className="px-2 py-1.5">AST</th>
              <th className="px-2 py-1.5">Estados</th>
            </tr>
          </thead>
          <tbody>
            {filasVista.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-3 py-4 text-slate-500">
                  Sin resultados. Ajuste filtros y pulse Consultar.
                </td>
              </tr>
            ) : (
              filasVista.map((row) => {
                if (row.kind === 'grupo') {
                  return (
                    <tr key={`g-${row.key}`} className="bg-mtps-mist/50">
                      <td
                        colSpan={12}
                        className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-mtps-navy"
                      >
                        {row.label}
                        <span className="ml-2 font-normal normal-case text-slate-600">
                          ({row.count})
                        </span>
                      </td>
                    </tr>
                  )
                }
                const t = row.turno
                return (
                  <tr key={t.turnoId} className="border-t border-mtps-line/60 align-top">
                    <td className="px-2 py-1.5 whitespace-nowrap">{t.fecha}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{fmtHoraCorta(t.tomadoAt)}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">
                      {formatearDocumentoTurno(t)}
                    </td>
                    <td className="px-2 py-1.5">{nombreBusquedaTurno(t).slice(0, 28)}</td>
                    <td className="px-2 py-1.5 font-mono">{t.codigo}</td>
                    <td className="px-2 py-1.5">
                      {t.atendidoPorEmail ? nombreColaborador({ email: t.atendidoPorEmail }) : (t.atendidoPorUid || '—').slice(0, 24)}
                    </td>
                    <td className="px-2 py-1.5">{nombreCola(t.colaId)}</td>
                    <td className="px-2 py-1.5">{t.estado}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {fmtHoraCorta(t.inicioAtencionAt)}
                      {t.finAtencionAt ? ` → ${fmtHoraCorta(t.finAtencionAt)}` : ''}
                    </td>
                    <td className="px-2 py-1.5 font-mono">
                      {formatDuracionMs(t.esperaTrasLlamadoMs ?? null)}
                    </td>
                    <td className="px-2 py-1.5 font-mono">
                      {formatDuracionMs(t.atencionMs ?? null)}
                    </td>
                    <td className="max-w-[14rem] px-2 py-1.5 text-[10px] text-slate-600">
                      {formatearEstadosTurno(t.eventos)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
