/**
 * Supervisión CC — Consulta de gestiones por usuario.
 * Arranca vacía y no lee nada hasta que se escribe un teléfono, correo o usuario
 * y se pulsa «Consultar». Sin totales. Máx. 50 filas por consulta; el detalle
 * se muestra con los datos ya cargados (sin lecturas extra).
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useEffect, useState, type FormEvent } from 'react'
import { consultarGestionesUsuarioCc } from '@/modules/callcenter/api/consultaGestionesCc'
import {
  ETIQUETA_TIPO_BUSQUEDA_CC,
  detectarTipoBusquedaConsultaCc,
  LIMITE_CONSULTA_GESTIONES_CC,
  planConsultaGestionesCc,
  type FilaGestionConsultaCc,
} from '@/modules/callcenter/lib/consultaGestionesCc'
import { DetalleGestionSoloLecturaCc } from './DetalleGestionSoloLecturaCc'
import { ModalEvaluacionVinculadaCc } from './ModalEvaluacionVinculadaCc'


export function PanelConsultaGestionesCc({
  consultaInicial,
}: {
  /** Búsqueda que llega desde Pendientes (p. ej. «@colaborador»): se escribe y se consulta una vez. */
  consultaInicial?: { texto: string; n: number } | null
}) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const [texto, setTexto] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [filas, setFilas] = useState<FilaGestionConsultaCc[] | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [evaluar, setEvaluar] = useState<string | null>(null)

  const consultar = async (e?: FormEvent, textoForzado?: string) => {
    e?.preventDefault()
    if (busy) return
    const plan = planConsultaGestionesCc(textoForzado ?? texto)
    if (!plan.ok) {
      setErr(plan.error)
      setFilas(null)
      setSel(null)
      return
    }
    setBusy(true)
    setErr(null)
    setSel(null)
    try {
      const res = await consultarGestionesUsuarioCc(plan.consultas)
      setFilas(res)
      setSel(res[0]?.id ?? null)
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : String(ex)
      setErr(
        /index/i.test(m)
          ? 'Falta un índice de Firestore para esta consulta. Pida a TI desplegar los índices.'
          : m
      )
      setFilas(null)
    } finally {
      setBusy(false)
    }
  }

  const nInicial = consultaInicial?.n
  const textoInicial = consultaInicial?.texto
  useEffect(() => {
    if (!nInicial || !textoInicial) return
    setTexto(textoInicial)
    void consultar(undefined, textoInicial)
    // Solo cuando llega una consulta nueva desde Pendientes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nInicial])

  const limpiar = () => {
    setTexto('')
    setFilas(null)
    setErr(null)
    setSel(null)
  }

  const actual = filas?.find((f) => f.id === sel) ?? null
  const tipoDetectado = detectarTipoBusquedaConsultaCc(texto)

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Consulta de gestiones · Call Center
        </h2>
        <p className="text-sm text-slate-500">
          Escriba el teléfono, el correo o el usuario y pulse «Consultar». No se carga nada hasta
          entonces.
        </p>
      </header>

      <form
        onSubmit={(e) => void consultar(e)}
        className="flex flex-wrap items-end gap-3 rounded border border-mtps-line bg-white p-3"
      >
        <label className="min-w-[16rem] flex-1 text-xs font-semibold text-mtps-navy">
          Buscar
          <input
            className="mt-1 block w-full rounded border border-mtps-line px-2 py-1.5 text-sm font-normal"
            value={texto}
            placeholder="Teléfono, correo, @colaborador, ticket CC_ o DUI"
            onChange={(e) => {
              setTexto(e.target.value)
              setErr(null)
            }}
            autoComplete="off"
            aria-describedby="consulta-gestiones-deteccion"
          />
          <span
            id="consulta-gestiones-deteccion"
            className="mt-1 block text-[11px] font-normal text-slate-600"
            aria-live="polite"
          >
            {texto.trim()
              ? tipoDetectado
                ? `Buscando por: ${ETIQUETA_TIPO_BUSQUEDA_CC[tipoDetectado]}`
                : 'No se reconoce el dato. Use teléfono, correo, @colaborador, ticket CC_ o DUI.'
              : 'El tipo se detecta solo: teléfono, correo, @colaborador, ticket CC_… o DUI.'}
          </span>
        </label>
        <button
          type="submit"
          disabled={busy || !texto.trim()}
          className="rounded bg-mtps-navy px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Consultando…' : 'Consultar'}
        </button>
        {filas !== null || texto ? (
          <button
            type="button"
            onClick={limpiar}
            className="rounded border border-mtps-line px-3 py-1.5 text-sm text-mtps-navy hover:bg-mtps-mist"
          >
            Limpiar
          </button>
        ) : null}
      </form>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p>
      ) : null}

      {filas !== null && filas.length === 0 && !err ? (
        <p className="rounded border border-mtps-line bg-white px-3 py-3 text-sm text-slate-600">
          No hay gestiones registradas para ese dato.
        </p>
      ) : null}

      {filas && filas.length > 0 ? (
        <>
          <div className="overflow-x-auto rounded border border-mtps-line bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-mtps-mist/60 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
                <tr>
                  {[
                    'Ticket',
                    'Día gestión',
                    'Hora',
                    'Tel. usuario',
                    'Tipo servicio',
                    'Tipo contacto',
                    'Colaborador',
                    'Nombre usuario',
                    'Servicio',
                    'Empresa denunciada',
                  ].map((h) => (
                    <th key={h} className="whitespace-nowrap px-2 py-1.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSel(f.id)}
                    className={`cursor-pointer border-t border-mtps-line/70 hover:bg-mtps-mist/40 ${
                      f.id === sel ? 'bg-sky-50 font-semibold' : ''
                    }`}
                  >
                    <td className="max-w-[10rem] truncate px-2 py-1.5 font-mono" title={f.ticket}>
                      {f.ticket}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5">{f.dia}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{f.hora}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{f.telefono || '—'}</td>
                    <td className="px-2 py-1.5">{f.tipoServicio || '—'}</td>
                    <td className="px-2 py-1.5">{f.tipoContacto || '—'}</td>
                    <td className="px-2 py-1.5" title={nombreColaborador({ email: f.colaboradorEmail, nombreGuardado: f.colaborador })}>{nombreColaborador({ email: f.colaboradorEmail, nombreGuardado: f.colaborador }) || '—'}</td>
                    <td className="px-2 py-1.5">{f.nombreUsuario || '—'}</td>
                    <td className="max-w-[14rem] truncate px-2 py-1.5" title={f.servicio}>
                      {f.servicio || '—'}
                    </td>
                    <td className="max-w-[14rem] truncate px-2 py-1.5" title={f.empresa}>
                      {f.empresa || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filas.length >= LIMITE_CONSULTA_GESTIONES_CC ? (
            <p className="text-xs text-slate-500">
              Se muestran las {LIMITE_CONSULTA_GESTIONES_CC} gestiones más recientes.
            </p>
          ) : null}
        </>
      ) : null}

      {actual ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEvaluar(actual.id)}
              className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white"
              title="Abre el formulario QA ya cargado con esta gestión; la evaluación queda vinculada a ella"
            >
              Evaluar calidad de esta gestión
            </button>
          </div>
          <DetalleGestionSoloLecturaCc fila={actual} />
        </div>
      ) : null}
      {evaluar ? (
        <ModalEvaluacionVinculadaCc gestionId={evaluar} origen="GESTION" onCerrar={() => setEvaluar(null)} />
      ) : null}
    </div>
  )
}
