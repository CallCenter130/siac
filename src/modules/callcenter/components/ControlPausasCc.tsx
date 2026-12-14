import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useCatalogoPausasCc } from '@/modules/pausas/hooks/useConfigPausas'
import {
  catalogoActivoPausasCc,
  calcularExcedidoSeg,
  clasesBadgePausaCc,
  duracionPausaSeg,
  esPausaBloqueanteCc,
  fmtDuracionSeg,
  fmtHoraSv,
  getDefinicionPausaCc,
  esPausaEfectivaCc,
  estadoBolsaPausaCc,
  bolsaDeRegistroCc,
  textoBolsaFraccionCc,
  fmtLimiteMinMmSs,
  textoBolsaPausaCc,
  validarMinutosSolicitadosBolsa,
  sugerenciaMinutosBolsa,
  maxMinutosSolicitablesBolsa,
  etiquetaAutorizacionPausaCc,
  nombreAutorizadorPausaCc,
  pausaPendienteCc,
  puedeAutorizarPausaCc,
  puedeIniciarPausaCc,
  requiereAutorizacionPausaCc,
  type DefinicionPausaCc,
  type PausaRegistroCc,
  type TipoPausaCc,
} from '../lib/pausasCc'
import { finalizarPausaCc, iniciarPausaCc } from '../api/pausasCc'
import { ModalMisPausasCc } from './ModalMisPausasCc'

type Props = {
  agenteEmail: string
  pausaActiva: PausaRegistroCc | null
  pausasHoy: PausaRegistroCc[]
  onIniciada?: (pausa: PausaRegistroCc) => void
  onFinalizada?: () => void
}

/**
 * Botón en barra de Call Center para activar/desactivar pausas operativas y estados de calificación.
 */
export function ControlPausasCc({
  agenteEmail,
  pausaActiva,
  pausasHoy,
  onIniciada,
  onFinalizada,
}: Props) {
  // Quien autoriza/rechaza se muestra con su nombre registrado (respaldo: usuario del correo).
  const { directorio: dirNombres } = useDirectorioNombresColaboradores()
  const [abierto, setAbierto] = useState(false)
  const [seleccionada, setSeleccionada] = useState<DefinicionPausaCc | null>(null)
  const [detalle, setDetalle] = useState('')
  const [minutos, setMinutos] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const auth = useAuth()
  // Catálogo del Administrador de pausas (configPausas/CC); sin documento = catálogo de fábrica.
  const versionCatalogo = useCatalogoPausasCc()
  const esSupervisor = puedeAutorizarPausaCc(auth.profile?.roles)
  const pendiente = useMemo(() => pausaPendienteCc(pausasHoy), [pausasHoy])
  const [aviso, setAviso] = useState<{ tono: 'ok' | 'error'; texto: string } | null>(null)
  const [historialAbierto, setHistorialAbierto] = useState(false)
  // Solicitudes que este navegador vio pendientes: al resolverse (mismo listener) avisamos el resultado.
  const vistasPendientes = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (pendiente) vistasPendientes.current.add(pendiente.id)
    for (const r of pausasHoy) {
      if (!vistasPendientes.current.has(r.id) || (r.authEstado === 'PENDIENTE' && !r.endedAt)) {
        continue
      }
      if (r.authEstado === 'AUTORIZADA') {
        vistasPendientes.current.delete(r.id)
        setAviso({
          tono: 'ok',
          texto: `${r.label} autorizado por ${r.autorizadoPorEmail ? nombreAutorizadorPausaCc(r.autorizadoPorEmail, dirNombres) : 'tu supervisor'}. La pausa ya inició.`,
        })
      } else if (r.authEstado === 'RECHAZADA') {
        vistasPendientes.current.delete(r.id)
        setAviso({
          tono: 'error',
          texto: `${r.label} rechazado por ${r.autorizadoPorEmail ? nombreAutorizadorPausaCc(r.autorizadoPorEmail, dirNombres) : 'tu supervisor'}${
            r.rechazoMotivo ? `: ${r.rechazoMotivo}` : '.'
          }`,
        })
      } else if (r.authEstado === 'CANCELADA') {
        vistasPendientes.current.delete(r.id)
      }
    }
  }, [pausasHoy, pendiente])

  useEffect(() => {
    if (!pausaActiva && !abierto) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [pausaActiva, abierto])

  useEffect(() => {
    if (!abierto) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setAbierto(false)
        setSeleccionada(null)
        setErr(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [abierto, busy])

  const durActivaSeg = useMemo(
    () => (pausaActiva ? duracionPausaSeg(pausaActiva, nowMs) : 0),
    [pausaActiva, nowMs]
  )
  const excedidoActivaSeg = useMemo(
    () =>
      pausaActiva ? calcularExcedidoSeg(durActivaSeg, pausaActiva.limiteMin) : 0,
    [pausaActiva, durActivaSeg]
  )
  // Bolsa diaria (Descanso): usado / restante de los 30 min, contando esta fracción en curso.
  const bolsaActiva = useMemo(
    () =>
      pausaActiva && typeof pausaActiva.bolsaDiariaMin === 'number' && pausaActiva.bolsaDiariaMin > 0
        ? estadoBolsaPausaCc(pausasHoy, pausaActiva.tipo, nowMs, pausaActiva.bolsaDiariaMin)
        : null,
    [pausaActiva, pausasHoy, nowMs]
  )

  const seleccionConBolsa =
    !!seleccionada && typeof seleccionada.bolsaDiariaMin === 'number' && seleccionada.bolsaDiariaMin > 0
  const bolsaSel = useMemo(
    () => (seleccionConBolsa && seleccionada ? estadoBolsaPausaCc(pausasHoy, seleccionada.codigo, nowMs) : null),
    [seleccionConBolsa, seleccionada, pausasHoy, nowMs]
  )
  const maxMinutosSel = maxMinutosSolicitablesBolsa(bolsaSel?.restanteSeg ?? 0)

  const pausasOperativas = useMemo(
    () => {
      void versionCatalogo // se recalcula cuando cambia configPausas/CC
      return catalogoActivoPausasCc().filter((d) => d.categoria === 'PAUSA')
    },
    [versionCatalogo]
  )
  const calificaciones = useMemo(
    () => {
      void versionCatalogo // se recalcula cuando cambia configPausas/CC
      return catalogoActivoPausasCc().filter((d) => d.categoria === 'CALIFICACION')
    },
    [versionCatalogo]
  )

  async function activar(def: DefinicionPausaCc, textoDetalle?: string, minutosSolicitados?: string) {
    setErr(null)
    const conBolsa = typeof def.bolsaDiariaMin === 'number' && def.bolsaDiariaMin > 0
    if (conBolsa) {
      const bolsa = estadoBolsaPausaCc(pausasHoy, def.codigo)
      const v = validarMinutosSolicitadosBolsa(minutosSolicitados, bolsa?.restanteSeg ?? 0)
      if (!v.ok) {
        setErr(v.motivo || 'Indica cuántos minutos durará el descanso.')
        return
      }
    }
    if (def.requiereDetalle && !String(textoDetalle || '').trim()) {
      setErr(
        def.codigo === 'CAPACITACION'
          ? 'Indica el tema de la capacitación.'
          : def.codigo === 'MISION_OFICIAL'
            ? 'Indica la descripción de la misión oficial.'
            : `Indica el detalle de «${def.label}».`
      )
      return
    }
    setBusy(true)
    try {
      const creada = await iniciarPausaCc({
        agenteEmail,
        tipo: def.codigo as TipoPausaCc,
        detalle: textoDetalle,
        autoAutoriza: esSupervisor,
        ...(conBolsa ? { minutosSolicitados: Number(String(minutosSolicitados).trim()) } : {}),
      })
      setAbierto(false)
      setSeleccionada(null)
      setDetalle('')
      setMinutos('')
      if (creada.authEstado === 'PENDIENTE') {
        setAviso({
          tono: 'ok',
          texto: `${creada.label}: solicitud enviada. Pendiente de autorización del supervisor.`,
        })
      } else {
        onIniciada?.(creada)
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo activar la pausa.')
    } finally {
      setBusy(false)
    }
  }

  async function finalizar() {
    if (!pausaActiva) return
    setErr(null)
    setBusy(true)
    try {
      await finalizarPausaCc({
        pausaId: pausaActiva.id,
        cerradoPorEmail: agenteEmail,
      })
      setAbierto(false)
      onFinalizada?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo finalizar la pausa.')
    } finally {
      setBusy(false)
    }
  }

  async function cancelarSolicitud() {
    if (!pendiente) return
    setErr(null)
    setBusy(true)
    try {
      await finalizarPausaCc({ pausaId: pendiente.id, cerradoPorEmail: agenteEmail })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo cancelar la solicitud.')
    } finally {
      setBusy(false)
    }
  }

  const tiempoTotalHoySeg = useMemo(
    () =>
      pausasHoy
        .filter(esPausaEfectivaCc)
        .reduce((acc, r) => acc + duracionPausaSeg(r, nowMs), 0),
    [pausasHoy, nowMs]
  )

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {pendiente ? (
          <span
            role="status"
            className="inline-flex animate-pulse items-center gap-1.5 rounded border border-amber-400 bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950"
            title="Tu supervisor debe autorizar esta pausa antes de que inicie. Puedes seguir trabajando."
          >
            ⏳ {pendiente.label}: pendiente de autorización
            <button
              type="button"
              disabled={busy}
              onClick={() => void cancelarSolicitud()}
              className="rounded border border-amber-500 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
            >
              Cancelar solicitud
            </button>
          </span>
        ) : null}
        {aviso ? (
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${
              aviso.tono === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            {aviso.texto}
            <button
              type="button"
              onClick={() => setAviso(null)}
              className="text-[10px] underline"
              aria-label="Cerrar aviso"
            >
              Entendido
            </button>
          </span>
        ) : null}
        {pausaActiva ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold tabular-nums ${clasesBadgePausaCc(
                pausaActiva,
                excedidoActivaSeg > 0
              )}`}
            >
              <span>{pausaActiva.estadoAgenteActivo}</span>
              <span className="font-mono">
                {fmtDuracionSeg(durActivaSeg)}
                {pausaActiva.limiteMin != null
                  ? ` / ${fmtLimiteMinMmSs(pausaActiva.limiteMin)}`
                  : ''}
              </span>
              {excedidoActivaSeg > 0 ? (
                <span className="rounded bg-white/20 px-1 text-[10px] uppercase">
                  +{fmtDuracionSeg(excedidoActivaSeg)}
                </span>
              ) : null}
            </span>
            {bolsaActiva ? (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold tabular-nums text-amber-950">
                {textoBolsaPausaCc(bolsaActiva)}
              </span>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void finalizar()}
              className="rounded border border-mtps-navy bg-mtps-navy px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-mtps-navy-mid disabled:opacity-50"
            >
              {busy
                ? 'Finalizando…'
                : esPausaBloqueanteCc(pausaActiva)
                  ? 'Finalizar pausa'
                  : `Finalizar ${getDefinicionPausaCc(pausaActiva.tipo).shortLabel}`}
            </button>
            <button
              type="button"
              onClick={() => {
                setErr(null)
                setSeleccionada(null)
                setAbierto(true)
              }}
              className="rounded border border-mtps-line bg-white px-2.5 py-1 text-xs font-medium text-mtps-navy hover:bg-mtps-mist"
            >
              Cambiar / Ver hoy
            </button>
            <button
              type="button"
              onClick={() => setHistorialAbierto(true)}
              className="rounded border border-mtps-line bg-white px-2.5 py-1 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
            >
              Mis pausas
            </button>
          </div>
        ) : (
          <>
          <button
            type="button"
            onClick={() => {
              setErr(null)
              setSeleccionada(null)
              setDetalle('')
              setAbierto(true)
            }}
            className="inline-flex items-center gap-1.5 rounded border border-[#113d91] bg-[#113d91] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0e3277]"
          >
            <span>Pausas / Estado</span>
            {pausasHoy.length > 0 ? (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                {pausasHoy.length} hoy
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setHistorialAbierto(true)}
            className="inline-flex items-center gap-1.5 rounded border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy transition hover:bg-mtps-mist"
          >
            Mis pausas
          </button>
          </>
        )}
      </div>

      {abierto ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-pausas-cc"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-mtps-line bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-mtps-line bg-mtps-navy px-4 py-3 text-white">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
                  Call Center 130 · Control de pausas y calificación
                </p>
                <h2 id="titulo-modal-pausas-cc" className="font-display text-base font-bold">
                  {pausaActiva
                    ? `Estado actual: ${pausaActiva.estadoAgenteActivo}`
                    : 'Activar pausa o estado operativo'}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setAbierto(false)
                  setSeleccionada(null)
                  setErr(null)
                }}
                className="rounded px-2 py-1 text-xs font-semibold text-white/80 hover:bg-white/15 hover:text-white"
              >
                Cerrar
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {err ? (
                <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
                  {err}
                </p>
              ) : null}

              {pausaActiva ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 px-3 py-2.5">
                  <div className="text-xs text-amber-950">
                    <p className="font-bold">
                      {pausaActiva.label} ({pausaActiva.estadoAgenteActivo})
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      Inicio: {fmtHoraSv(pausaActiva.startedAt)} · Transcurrido:{' '}
                      <strong className="font-mono">{fmtDuracionSeg(durActivaSeg)}</strong>
                      {pausaActiva.detalle ? ` · ${pausaActiva.detalle}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void finalizar()}
                    className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
                  >
                    {busy ? 'Finalizando…' : 'Finalizar actual'}
                  </button>
                </div>
              ) : null}

              {seleccionada ? (
                <form
                  className="space-y-3 rounded border border-mtps-line bg-mtps-mist/40 p-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void activar(seleccionada, detalle, minutos)
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-mtps-navy">{seleccionada.label}</p>
                      <p className="text-xs text-slate-600">{seleccionada.descripcion}</p>
                    </div>
                    <button
                      type="button"
                      className="text-xs text-slate-600 underline hover:text-mtps-navy"
                      onClick={() => {
                        setSeleccionada(null)
                        setDetalle('')
                        setErr(null)
                      }}
                    >
                      Volver
                    </button>
                  </div>
                  {seleccionConBolsa ? (
                    <label className="block text-xs">
                      <span className="font-semibold text-mtps-navy">¿Cuántos minutos durará el descanso? *</span>
                      <input
                        id="pausa-minutos-solicitados"
                        name="pausa-minutos-solicitados"
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={1}
                        max={maxMinutosSel || undefined}
                        autoFocus
                        required
                        value={minutos}
                        onChange={(e) => setMinutos(e.target.value)}
                        className="mt-1 w-32 rounded border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-mtps-navy"
                      />
                      <span className="mt-1 block text-[11px] text-slate-600">
                        Te quedan {fmtDuracionSeg(bolsaSel?.restanteSeg ?? 0)} de {bolsaSel?.bolsaMin ?? 30} min hoy.
                        Puedes pedir de 1 a {maxMinutosSel} min. Si terminas antes, lo que no uses sigue disponible.
                      </span>
                    </label>
                  ) : null}
                  {seleccionada.requiereDetalle || seleccionada.permiteDetalleOpcional || !seleccionConBolsa ? (
                  <label className="block text-xs">
                    <span className="font-semibold text-mtps-navy">
                      {seleccionada.detalleLabel || 'Detalle / observación'}
                    </span>
                    <input
                      type="text"
                      autoFocus={!seleccionConBolsa}
                      required={seleccionada.requiereDetalle}
                      value={detalle}
                      onChange={(e) => setDetalle(e.target.value)}
                      placeholder={seleccionada.detallePlaceholder || ''}
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-mtps-navy"
                    />
                  </label>
                  ) : null}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSeleccionada(null)
                        setDetalle('')
                      }}
                      className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-mtps-navy px-4 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
                    >
                      {busy ? 'Activando…' : `Iniciar ${seleccionada.label}`}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <section>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">
                        Pausas operativas (bloquean el formulario hasta finalizar)
                      </h3>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {pausasOperativas.map((def) => {
                        const cuota = puedeIniciarPausaCc(pausasHoy, def.codigo)
                        const esMismaActiva = pausaActiva?.tipo === def.codigo
                        const pideAuth = requiereAutorizacionPausaCc(def.codigo) && !esSupervisor
                        const yaPendiente = pendiente?.tipo === def.codigo
                        return (
                          <button
                            key={def.codigo}
                            type="button"
                            disabled={busy || !cuota.ok || esMismaActiva || yaPendiente}
                            onClick={() => {
                              setErr(null)
                              const bolsaDef = typeof def.bolsaDiariaMin === 'number' && def.bolsaDiariaMin > 0
                              if (def.requiereDetalle || def.permiteDetalleOpcional || bolsaDef) {
                                setSeleccionada(def)
                                setDetalle('')
                                setMinutos(
                                  bolsaDef ? String(sugerenciaMinutosBolsa(cuota.bolsa?.restanteSeg ?? 0) || '') : ''
                                )
                              } else {
                                void activar(def)
                              }
                            }}
                            className="flex flex-col items-start justify-between rounded border border-mtps-line bg-white p-3 text-left transition hover:border-mtps-navy/50 hover:bg-mtps-mist/30 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="text-sm font-bold text-mtps-navy">{def.label}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700">
                                {cuota.bolsa
                                  ? `Bolsa ${fmtDuracionSeg(cuota.bolsa.usadoSeg)} / ${String(cuota.bolsa.bolsaMin).padStart(2, '0')}:00`
                                  : def.duracionMaxMin != null
                                    ? `${def.duracionMaxMin} min`
                                    : 'Duración abierta'}
                                {cuota.bolsa
                                  ? ` · restan ${fmtDuracionSeg(cuota.bolsa.restanteSeg)}`
                                  : def.maxPorDia != null
                                    ? ` · ${cuota.usados}/${def.maxPorDia}`
                                    : cuota.usados > 0
                                      ? ` · ${cuota.usados} hoy`
                                      : ''}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-slate-600">
                              {!cuota.ok ? cuota.motivo : def.descripcion}
                            </p>
                            {cuota.ok && cuota.excedeCantidad ? (
                              <p className="mt-1 text-[10px] font-semibold text-rose-700">
                                Ya usaste las {def.maxPorDia} permitidas hoy: esta quedará registrada como excedida.
                              </p>
                            ) : null}
                            {pideAuth && cuota.ok ? (
                              <p className="mt-1 text-[10px] font-semibold text-amber-800">
                                {yaPendiente
                                  ? '⏳ Pendiente de autorización'
                                  : 'Se envía como solicitud: inicia cuando el supervisor la autorice.'}
                              </p>
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
                      Calificación (activas como «en llamada», sin bloquear el formulario)
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {calificaciones.map((def) => {
                        const esMismaActiva = pausaActiva?.tipo === def.codigo
                        return (
                          <button
                            key={def.codigo}
                            type="button"
                            disabled={busy || esMismaActiva}
                            onClick={() => {
                              setErr(null)
                              void activar(def)
                            }}
                            className="flex flex-col items-start justify-between rounded border border-sky-200 bg-sky-50/50 p-3 text-left transition hover:border-sky-400 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="text-sm font-bold text-mtps-navy">{def.label}</span>
                              <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                {def.estadoAgenteActivo}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-slate-600">
                              {def.descripcion}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                </>
              )}

              <section className="border-t border-mtps-line pt-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wide text-mtps-navy/75">
                    Tus registros de hoy ({pausasHoy.length})
                  </span>
                  <span className="font-mono font-semibold text-mtps-navy">
                    Total hoy: {fmtDuracionSeg(tiempoTotalHoySeg)}
                  </span>
                </div>
                {pausasHoy.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aún no registras pausas o estados de calificación hoy.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded border border-mtps-line">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-mtps-mist/70 text-[10px] uppercase text-slate-600">
                        <tr>
                          <th className="px-2 py-1">Pausa / Estado</th>
                          <th className="px-2 py-1">Detalle</th>
                          <th className="px-2 py-1">Inicio</th>
                          <th className="px-2 py-1">Fin</th>
                          <th className="px-2 py-1 text-right">Duración</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pausasHoy.map((r) => {
                          const dur = duracionPausaSeg(r, nowMs)
                          const exc = calcularExcedidoSeg(dur, r.limiteMin)
                          const def = getDefinicionPausaCc(r.tipo)
                          return (
                            <tr key={r.id} className="border-t border-mtps-line/60">
                              <td className="px-2 py-1 font-medium text-mtps-navy">
                                {r.label || def.label}
                                {r.authEstado ? (
                                  <span className="block text-[10px] font-normal text-slate-500">
                                    {etiquetaAutorizacionPausaCc(r, dirNombres)}
                                  </span>
                                ) : null}
                              </td>
                              <td className="max-w-[10rem] truncate px-2 py-1 text-slate-600">
                                {r.detalle || '—'}
                              </td>
                              <td className="px-2 py-1 font-mono tabular-nums">
                                {fmtHoraSv(r.startedAt)}
                              </td>
                              <td className="px-2 py-1 font-mono tabular-nums">
                                {r.endedAt ? fmtHoraSv(r.endedAt) : 'En curso'}
                              </td>
                              <td
                                className={`px-2 py-1 text-right font-mono tabular-nums ${
                                  exc > 0 ? 'font-bold text-rose-700' : ''
                                }`}
                              >
                                {fmtDuracionSeg(dur)}
                                {exc > 0 ? ` (+${fmtDuracionSeg(exc)})` : ''}
                                {r.excedeCantidad ? (
                                  <span className="block font-sans text-[10px] font-semibold text-rose-700">
                                    Superó la cantidad diaria
                                  </span>
                                ) : null}
                                {bolsaDeRegistroCc(r, nowMs) ? (
                                  <span className="block font-sans text-[10px] font-normal text-slate-600">
                                    {typeof r.minutosSolicitados === 'number' ? `Solicitaste ${r.minutosSolicitados} min · ` : ''}
                                    {textoBolsaFraccionCc(bolsaDeRegistroCc(r, nowMs)!)}
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : null}

      {historialAbierto ? (
        <ModalMisPausasCc
          agenteEmail={agenteEmail}
          pausasHoy={pausasHoy}
          onCerrar={() => setHistorialAbierto(false)}
        />
      ) : null}
    </>
  )
}
