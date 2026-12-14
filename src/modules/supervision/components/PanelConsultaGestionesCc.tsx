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
  etiquetaPanelConsultaCc,
  planConsultaGestionesCc,
  type FilaGestionConsultaCc,
  type SeccionDetalleConsultaCc,
} from '@/modules/callcenter/lib/consultaGestionesCc'


function Campo({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/65">{etiqueta}</dt>
      <dd className="break-words text-sm text-mtps-ink">{valor}</dd>
    </div>
  )
}

function Chip({ texto, cod }: { texto: string; cod?: string }) {
  return (
    <li
      title={cod ? `Código ${cod}` : undefined}
      className="rounded-full border border-mtps-line bg-mtps-mist/60 px-2.5 py-0.5 text-xs font-medium text-mtps-navy"
    >
      {texto}
    </li>
  )
}

function Bloque({ seccion }: { seccion: SeccionDetalleConsultaCc }) {
  return (
    <section className="rounded border border-mtps-line bg-white p-3">
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">{seccion.titulo}</h4>
      {seccion.grupos.length > 0 ? (
        <div className="mb-2 space-y-2">
          {seccion.grupos.map((g) => (
            <div key={g.titulo}>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                {g.titulo} <span className="font-normal">({g.chips.length})</span>
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {g.chips.map((c) => (
                  <Chip key={c.texto} texto={c.texto} cod={c.cod} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {seccion.notas.map((n) => (
        <p key={n} className="mb-2 text-xs italic text-slate-600">
          {n}
        </p>
      ))}
      {seccion.campos.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
          {seccion.campos.map(([k, v]) => (
            <Campo key={k} etiqueta={k} valor={v} />
          ))}
        </dl>
      ) : null}
    </section>
  )
}

function Encabezado({ fila }: { fila: FilaGestionConsultaCc }) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const pares: Array<[string, string]> = [
    ['Fecha y hora', [fila.dia, fila.hora].filter(Boolean).join(' ')],
    ['Servicio', fila.tipoServicio || etiquetaPanelConsultaCc(fila.detalle.panel)],
    ['Canal', fila.canal],
    ['Colaborador', nombreColaborador({ email: fila.colaboradorEmail, nombreGuardado: fila.colaborador })],
    ['Usuario', fila.nombreUsuario],
    ['Documento', fila.documento],
    ['Id llamada (planta)', fila.callId],
    ['Tiempo de captura', fila.tiempoCaptura],
  ].filter(([, v]) => v) as Array<[string, string]>
  return (
    <section className="rounded border border-mtps-line bg-mtps-mist/40 p-3">
      <h3 className="mb-2 font-mono text-sm font-bold text-mtps-navy">{fila.ticket}</h3>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        {pares.map(([k, v]) => (
          <Campo key={k} etiqueta={k} valor={v} />
        ))}
      </dl>
    </section>
  )
}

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
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Detalle de la gestión
          </p>
          <Encabezado fila={actual} />
          {actual.detalle.secciones.length > 0 ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {actual.detalle.secciones.map((sec) => (
                <div key={sec.clave} className={sec.grupos.length > 0 ? 'lg:col-span-2' : ''}>
                  <Bloque seccion={sec} />
                </div>
              ))}
            </div>
          ) : null}
          {actual.detalle.textos.length > 0 ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {actual.detalle.textos.map((t) => (
                <section key={t.clave} className="rounded border border-mtps-line bg-white p-3">
                  <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                    {t.titulo}
                  </h4>
                  <p className="whitespace-pre-wrap break-words text-sm">{t.texto}</p>
                </section>
              ))}
            </div>
          ) : (
            <p className="rounded border border-dashed border-mtps-line bg-white px-3 py-2 text-xs text-slate-600">
              {actual.detalle.resumenAutomatico
                ? 'Esta gestión de conmutador no lleva comentarios: el formulario solo los pide cuando el tipo de llamada es OTRO.'
                : 'Esta gestión no tiene comentarios registrados.'}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
