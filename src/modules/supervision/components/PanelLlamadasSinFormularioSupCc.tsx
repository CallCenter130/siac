/**
 * Supervisión CC — Llamadas sin formulario (SOLO LECTURA).
 * Lista las llamadas contestadas que no tienen formulario, con conteo por colaborador.
 * No registra, no edita y no vincula nada: el registro lo hace el colaborador en su captura.
 * No lee nada hasta que se pulsa «Consultar».
 */
import { useMemo, useState, type FormEvent } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import {
  fmtDuracionLlamadaCc,
  fmtFechaHoraLlamadaCc,
} from '@/modules/callcenter/lib/llamadasSinFormularioCc'
import { cargarLlamadasSinFormularioSupCc } from '../api/llamadasSinFormularioSupCc'
import {
  ETIQUETA_PERIODO_LLAMADAS_SIN_FORM_SUP,
  calcularLlamadasSinFormularioSupCc,
  filtrarPorColaboradorSupCc,
  fmtFechaYmdSup,
  rangoConsultaLlamadasSinFormSup,
  type PeriodoLlamadasSinFormSup,
  type ResultadoLlamadasSinFormSup,
} from '../lib/llamadasSinFormularioSupCc'

const PERIODOS: PeriodoLlamadasSinFormSup[] = ['hoy', 'ciclo-actual', 'ciclo-anterior', 'rango']

export function PanelLlamadasSinFormularioSupCc() {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const hoy = fechaSvHoy()
  const [periodo, setPeriodo] = useState<PeriodoLlamadasSinFormSup>('ciclo-actual')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [colaborador, setColaborador] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [avisos, setAvisos] = useState<string[]>([])
  const [resultado, setResultado] = useState<ResultadoLlamadasSinFormSup | null>(null)
  const [rangoMostrado, setRangoMostrado] = useState<{ desde: string; hasta: string } | null>(null)

  const consultar = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    const rango = rangoConsultaLlamadasSinFormSup(periodo, fechaSvHoy(), desde, hasta)
    if (!rango.ok) {
      setErr(rango.error)
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const carga = await cargarLlamadasSinFormularioSupCc(rango.fechas)
      setResultado(
        calcularLlamadasSinFormularioSupCc(carga.llamadas, carga.gestiones, { fechas: rango.fechas })
      )
      setAvisos(carga.avisos)
      setRangoMostrado({ desde: rango.desde, hasta: rango.hasta })
      setColaborador('')
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : String(ex)
      setErr(
        /permission|insufficient/i.test(m)
          ? 'Firestore rechazó la lectura. Verifique que su perfil sea de supervisión del Call Center.'
          : m
      )
      setResultado(null)
    } finally {
      setBusy(false)
    }
  }

  const vista = useMemo(
    () => (resultado ? filtrarPorColaboradorSupCc(resultado, colaborador) : null),
    [resultado, colaborador]
  )
  const opciones = useMemo(() => {
    const lista = (resultado?.porColaborador || []).map((c) => ({
      email: c.agenteEmail,
      nombre: nombreColaborador({ email: c.agenteEmail }) || c.agenteEmail,
    }))
    return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [resultado, nombreColaborador])
  const nombre = (email: string) => nombreColaborador({ email }) || '—'

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Llamadas sin formulario · Call Center
        </h2>
        <p className="text-sm text-slate-500">
          Solo lectura. Llamadas contestadas que no tienen su formulario, con el mismo
          emparejamiento que usa el colaborador. Semanas en ciclo jueves a miércoles.
        </p>
      </header>

      <form
        onSubmit={(e) => void consultar(e)}
        className="flex flex-wrap items-end gap-3 rounded border border-mtps-line bg-white p-3"
      >
        <label className="text-xs font-semibold text-mtps-navy">
          Período
          <select
            id="llamadas-sin-form-periodo"
            className="mt-1 block rounded border border-mtps-line px-2 py-1.5 text-sm font-normal"
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value as PeriodoLlamadasSinFormSup)}
          >
            {PERIODOS.map((p) => (
              <option key={p} value={p}>
                {ETIQUETA_PERIODO_LLAMADAS_SIN_FORM_SUP[p]}
              </option>
            ))}
          </select>
        </label>
        {periodo === 'rango' ? (
          <>
            <label className="text-xs font-semibold text-mtps-navy">
              Desde
              <input
                id="llamadas-sin-form-desde"
                type="date"
                max={hoy}
                className="mt-1 block rounded border border-mtps-line px-2 py-1.5 text-sm font-normal"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
              />
            </label>
            <label className="text-xs font-semibold text-mtps-navy">
              Hasta
              <input
                id="llamadas-sin-form-hasta"
                type="date"
                max={hoy}
                className="mt-1 block rounded border border-mtps-line px-2 py-1.5 text-sm font-normal"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
              />
            </label>
          </>
        ) : null}
        <label className="min-w-[14rem] text-xs font-semibold text-mtps-navy">
          Colaborador
          <select
            id="llamadas-sin-form-colaborador"
            className="mt-1 block w-full rounded border border-mtps-line px-2 py-1.5 text-sm font-normal"
            value={colaborador}
            onChange={(e) => setColaborador(e.target.value)}
            disabled={!resultado}
          >
            <option value="">Todos</option>
            {opciones.map((o) => (
              <option key={o.email} value={o.email}>
                {o.nombre}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-mtps-navy px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Consultando…' : 'Consultar'}
        </button>
      </form>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p>
      ) : null}
      {avisos.map((a) => (
        <p key={a} className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {a}
        </p>
      ))}

      {!resultado && !err ? (
        <p className="rounded border border-mtps-line bg-white px-3 py-3 text-sm text-slate-600">
          Elija el período y pulse «Consultar». No se carga nada hasta entonces.
        </p>
      ) : null}

      {vista && rangoMostrado ? (
        <>
          <p className="text-sm text-mtps-navy">
            Del <strong>{fmtFechaYmdSup(rangoMostrado.desde)}</strong> al{' '}
            <strong>{fmtFechaYmdSup(rangoMostrado.hasta)}</strong>: {vista.totalSinFormulario}{' '}
            llamada(s) sin formulario de {vista.totalContestadas} contestada(s).
          </p>

          <section className="overflow-x-auto rounded border border-mtps-line bg-white">
            <h3 className="border-b border-mtps-line bg-mtps-mist/40 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
              Por colaborador
            </h3>
            {vista.porColaborador.length === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-600">No hay llamadas contestadas en el período.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-mtps-mist/60 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
                  <tr>
                    <th className="px-2 py-1.5">Colaborador</th>
                    <th className="px-2 py-1.5 text-right">Contestadas</th>
                    <th className="px-2 py-1.5 text-right">Con formulario</th>
                    <th className="px-2 py-1.5 text-right">Sin formulario</th>
                  </tr>
                </thead>
                <tbody>
                  {vista.porColaborador.map((c) => (
                    <tr
                      key={c.agenteEmail}
                      className="cursor-pointer border-t border-mtps-line/70 hover:bg-mtps-mist/40"
                      onClick={() => setColaborador(c.agenteEmail === colaborador ? '' : c.agenteEmail)}
                      title="Filtrar por este colaborador"
                    >
                      <td className="px-2 py-1.5">{nombre(c.agenteEmail)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{c.contestadas}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{c.conFormulario}</td>
                      <td
                        className={`px-2 py-1.5 text-right font-semibold tabular-nums ${
                          c.sinFormulario > 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {c.sinFormulario}
                        {c.enCaptura > 0 ? (
                          <span className="ml-1 font-normal text-amber-700" title="Terminaron hace menos de 7 minutos">
                            ({c.enCaptura} en captura)
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="overflow-x-auto rounded border border-mtps-line bg-white">
            <h3 className="border-b border-mtps-line bg-mtps-mist/40 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
              Detalle de llamadas sin formulario ({vista.filas.length})
            </h3>
            {vista.filas.length === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-600">
                No hay llamadas sin formulario en el período seleccionado.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-mtps-mist/60 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
                  <tr>
                    {['Inicio', 'Colaborador', 'Teléfono', 'Duración', 'Extensión', 'Id de llamada', 'Estado'].map(
                      (h) => (
                        <th key={h} className="whitespace-nowrap px-2 py-1.5">
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {vista.filas.map((f) => (
                    <tr key={f.id} className="border-t border-mtps-line/70">
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        {fmtFechaHoraLlamadaCc(f.startedAt)}
                      </td>
                      <td className="px-2 py-1.5">{nombre(f.agenteEmail)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono">{f.telefono || '—'}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        {fmtDuracionLlamadaCc(f.duracionSeg)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono">{f.extension || '—'}</td>
                      <td className="max-w-[12rem] truncate px-2 py-1.5 font-mono" title={f.callId}>
                        {f.callId || '—'}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        {f.enCaptura ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                            En captura (&lt; 7 min)
                          </span>
                        ) : (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-900">Sin formulario</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
