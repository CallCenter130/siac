/**
 * Supervisión CC → «Pendientes»: tareas del día del supervisor con hora límite.
 * Lo vencido sale en rojo, lo próximo en ámbar y lo hecho en verde (se deduce de los datos).
 * También incluye el seguimiento de calidad: gestiones que pasaron del tiempo objetivo de captura.
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useState, type ReactNode } from 'react'
import { CC_TIEMPO_OBJETIVO_CAPTURA_MIN } from '@/modules/callcenter/lib/tiempoCapturaCc'
import {
  consultaColaboradorSup,
  duracionLargaSup,
  ETIQUETA_ESTADO_TAREA_SUP,
  hhmmSvDeMs,
  type EstadoTareaSup,
  type TareaSup,
} from '../lib/pendientesSupervisorCc'
import type { EstadoPendientesSup } from '../hooks/usePendientesSupervisorCc'
import { SeccionAlertasJefaturaSup } from './AlertasJefaturaSupCc'
import { ModalEvaluacionVinculadaCc } from './ModalEvaluacionVinculadaCc'
import { BotonQuitarAlertaSup, BotonReactivarAlertaSup, NotaAlertaQuitadaSup } from './QuitarAlertaSupCc'
import {
  idAlertaQuitadaSup,
  type AlertaQuitadaSup,
  objetivoTareaListaSup,
} from '../lib/alertasQuitadasSupCc'

const ESTILO_ESTADO: Record<EstadoTareaSup, { caja: string; chip: string; icono: string }> = {
  vencida: { caja: 'border-red-400 bg-red-50', chip: 'bg-red-600 text-white', icono: '⛔' },
  proxima: { caja: 'border-amber-400 bg-amber-50', chip: 'bg-amber-500 text-white', icono: '⏰' },
  pendiente: { caja: 'border-mtps-line bg-white', chip: 'bg-slate-200 text-slate-800', icono: '•' },
  hecha: { caja: 'border-emerald-300 bg-emerald-50/60', chip: 'bg-emerald-600 text-white', icono: '✓' },
}

function FilaTarea({
  t,
  onIr,
  onMarcar,
  extra,
}: {
  t: TareaSup
  onIr: (pestana: string) => void
  onMarcar?: (t: TareaSup) => void
  /** Botón «Quitar alerta» (solo jefatura). */
  extra?: ReactNode
}) {
  const e = ESTILO_ESTADO[t.estado]
  return (
    <li className={`rounded border-l-4 border px-3 py-2 ${e.caja} ${t.estado === 'vencida' ? 'ring-1 ring-red-300' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="text-sm">{e.icono}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${e.chip}`}>
          {ETIQUETA_ESTADO_TAREA_SUP[t.estado]}
        </span>
        <span className={`text-sm font-semibold ${t.estado === 'vencida' ? 'text-red-800' : 'text-mtps-navy'}`}>
          {t.titulo}
        </span>
        {t.horaLimite ? (
          <span className="text-xs text-slate-600">
            {t.estado === 'vencida' ? 'venció a las' : 'hasta las'} <strong>{t.horaLimite}</strong>
          </span>
        ) : null}
        {t.progreso ? <span className="text-xs font-medium text-slate-700">· {t.progreso}</span> : null}
      </div>
      <p className="mt-1 text-xs text-slate-700">{t.detalle}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {t.estado !== 'hecha' || !t.manual ? (
          <button
            type="button"
            onClick={() => onIr(t.pestana)}
            className="rounded border border-mtps-navy px-2 py-0.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
          >
            {t.pestana === 'pendientes' ? 'Ver abajo' : 'Ir a resolver'}
          </button>
        ) : null}
        {t.manual && onMarcar ? (
          <button
            type="button"
            onClick={() => onMarcar(t)}
            className="rounded border border-emerald-600 px-2 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            {t.estado === 'hecha' ? 'Desmarcar' : t.id === 'gestiones-largas' ? 'Ya las revisé' : t.id.startsWith('revision-jefatura:') ? 'Marcar como verificada' : 'Marcar como hecha'}
          </button>
        ) : null}
        {extra}
        <span className="text-[11px] text-slate-500">{t.accion}</span>
      </div>
    </li>
  )
}

export function PanelPendientesSupCc({
  estado,
  onIrPestana,
  onAbrirColaborador,
  onVerEficiencia,
}: {
  estado: EstadoPendientesSup
  onIrPestana: (pestana: string) => void
  onAbrirColaborador: (consulta: string) => void
  /** Jefatura: abre «Eficiencia supervisores» filtrada. */
  onVerEficiencia?: (supervisorEmail: string, desde: string, hasta: string) => void
}) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const { tareas, resumen, gruposLargos, totalLargas, avisos, errorMarca, cargando, cargada, ultimaCargaMs, marcas, marcar, recargar } = estado
  const [verHechas, setVerHechas] = useState(false)
  const [verQuitadas, setVerQuitadas] = useState(false)
  const [evaluarGestion, setEvaluarGestion] = useState<string | null>(null)
  const esJef = estado.esJefatura
  const quitarDe = (t: TareaSup) =>
    esJef && t.estado === 'vencida' ? (
      <BotonQuitarAlertaSup objetivo={objetivoTareaListaSup(t, estado.hoy, estado.yoEmail)} onGuardar={estado.guardarQuitada} />
    ) : null
  const quitadasActivas = estado.quitadas
    .filter((q) => q.activa)
    .sort((a, b) => b.quitadaEn.localeCompare(a.quitadaEn))
  const activas = tareas.filter((t) => t.estado !== 'hecha')
  const alertasJef = estado.alertasJefatura
  const hechas = tareas.filter((t) => t.estado === 'hecha')

  const alMarcar = (t: TareaSup) => {
    if (t.id.startsWith('revision-jefatura:')) {
      estado.marcarRevision(t.id, t.estado !== 'hecha')
    } else if (t.id === 'gestiones-largas') {
      marcar(t.id, t.estado === 'hecha' ? null : totalLargas)
    } else {
      marcar(t.id, t.estado === 'hecha' ? null : Date.now())
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Pendientes del supervisor · hoy
          </h2>
          <p className="text-sm text-slate-500">
            Lo vencido sale en rojo. Se actualiza solo cada 10 min
            {ultimaCargaMs ? ` (última lectura ${hhmmSvDeMs(ultimaCargaMs)})` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void recargar()}
          disabled={cargando}
          className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
        >
          {cargando ? 'Actualizando…' : 'Actualizar ahora'}
        </button>
      </header>

      {!cargada ? (
        <p className="rounded border border-mtps-line bg-white px-3 py-3 text-sm text-slate-600">Cargando pendientes…</p>
      ) : (
        <>
          <p
            className={`rounded border px-3 py-2 text-sm font-semibold ${
              resumen.vencidas > 0
                ? 'border-red-400 bg-red-50 text-red-900'
                : resumen.proximas > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-900'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            }`}
            role="status"
          >
            {resumen.vencidas > 0
              ? `${resumen.vencidas} vencida(s) · ${resumen.proximas} próxima(s) · ${resumen.pendientes} pendiente(s) · ${resumen.hechas} hecha(s)`
              : resumen.accionables > 0
                ? `${resumen.proximas} próxima(s) · ${resumen.pendientes} pendiente(s) · ${resumen.hechas} hecha(s)`
                : `Al día: ${resumen.hechas} hecha(s) · ${resumen.pendientes} pendiente(s) por llegar su hora`}
          </p>

          {errorMarca ? (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900">{errorMarca}</p>
          ) : null}

          {avisos.map((a) => (
            <p key={a} className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
              {a}
            </p>
          ))}

          {onVerEficiencia ? (
            <SeccionAlertasJefaturaSup alertas={alertasJef} avisos={estado.avisosJefatura} onVerEficiencia={onVerEficiencia} onGuardarQuitada={estado.guardarQuitada} />
          ) : null}

          <ul className="space-y-2">
            {activas.map((t) => (
              <FilaTarea key={t.id} t={t} onIr={onIrPestana} onMarcar={t.manual ? alMarcar : undefined} extra={quitarDe(t)} />
            ))}
          </ul>

          {hechas.length > 0 ? (
            <div>
              <button
                type="button"
                onClick={() => setVerHechas((v) => !v)}
                className="text-xs font-semibold text-mtps-navy underline"
              >
                {verHechas ? 'Ocultar' : 'Ver'} las {hechas.length} hechas
              </button>
              {verHechas ? (
                <ul className="mt-2 space-y-2">
                  {hechas.map((t) => (
                    <FilaTarea key={t.id} t={t} onIr={onIrPestana} onMarcar={t.manual ? alMarcar : undefined} />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {esJef && quitadasActivas.length > 0 ? (
            <div className="rounded border border-slate-300 bg-white p-2">
              <button
                type="button"
                onClick={() => setVerQuitadas((v) => !v)}
                className="text-xs font-semibold text-mtps-navy underline"
              >
                {verQuitadas ? 'Ocultar' : 'Ver'} alertas quitadas por la jefatura ({quitadasActivas.length})
              </button>
              {verQuitadas ? (
                <ul className="mt-2 space-y-1">
                  {quitadasActivas.map((q: AlertaQuitadaSup) => (
                    <li key={idAlertaQuitadaSup(q.fecha, q.tareaId, q.supervisorEmail)} className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono">
                        {q.fecha} · {q.tareaId}
                        {q.supervisorEmail ? ` · ${nombreColaborador({ email: q.supervisorEmail })}` : ' · equipo'}
                      </span>
                      <NotaAlertaQuitadaSup alerta={q} />
                      <BotonReactivarAlertaSup alerta={q} onGuardar={estado.guardarQuitada} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <section className="rounded border border-mtps-line bg-white p-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-mtps-navy">
              Seguimiento de calidad · captura de más de {CC_TIEMPO_OBJETIVO_CAPTURA_MIN} min (hoy)
            </h3>
            {gruposLargos.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">
                Hoy ninguna gestión del Call Center pasó del tiempo objetivo. Las gestiones anteriores a la función de tiempo no
                tienen dato.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-mtps-mist/60 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
                    <tr>
                      <th className="px-2 py-1.5">Colaborador</th>
                      <th className="px-2 py-1.5">Gestiones largas</th>
                      <th className="px-2 py-1.5">Más larga</th>
                      <th className="px-2 py-1.5">Promedio</th>
                      <th className="px-2 py-1.5">Detalle (hora · ticket · duración)</th>
                      <th className="px-2 py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {gruposLargos.map((g) => (
                      <tr key={g.agenteEmail} className="border-t border-mtps-line/70 align-top">
                        <td className="px-2 py-1.5 font-semibold">{g.nombre}</td>
                        <td className="px-2 py-1.5">{g.cantidad}</td>
                        <td className="px-2 py-1.5">{duracionLargaSup(g.maxSeg)}</td>
                        <td className="px-2 py-1.5">{duracionLargaSup(g.promedioSeg)}</td>
                        <td className="px-2 py-1.5">
                          <ul className="space-y-0.5">
                            {g.gestiones.map((x) => (
                              <li key={x.id} className="font-mono">
                                {Number.isFinite(Date.parse(x.registradoEn)) ? hhmmSvDeMs(Date.parse(x.registradoEn)) : '--:--'} ·{' '}
                                {x.ticket} · {duracionLargaSup(x.duracionCapturaSeg)}{' '}
                                <button
                                  type="button"
                                  onClick={() => setEvaluarGestion(x.id)}
                                  className="ml-1 rounded border border-mtps-navy px-1.5 py-0 font-sans text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist"
                                  title="Ver el formulario original y evaluar la calidad de esta gestión (QA vinculada)"
                                >
                                  Evaluar calidad
                                </button>
                              </li>
                            ))}
                          </ul>
                          {g.cantidad > g.gestiones.length ? (
                            <p className="mt-0.5 text-[11px] text-slate-500">y {g.cantidad - g.gestiones.length} más.</p>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => onAbrirColaborador(consultaColaboradorSup(g.agenteEmail))}
                            className="whitespace-nowrap rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist"
                            title="Abre Consulta de gestiones con las últimas 50 de este colaborador"
                          >
                            Abrir en Consulta
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-[11px] text-slate-500">
                  {marcas['gestiones-largas'] != null
                    ? `Marcadas como revisadas: ${marcas['gestiones-largas']} de ${totalLargas}.`
                    : 'Cuando las revise, pulse «Ya las revisé» en la tarea de arriba.'}
                </p>
              </div>
            )}
          </section>
        </>
      )}
      {evaluarGestion ? (
        <ModalEvaluacionVinculadaCc gestionId={evaluarGestion} origen="GESTION" onCerrar={() => setEvaluarGestion(null)} />
      ) : null}
    </div>
  )
}

/** Franja compacta que se ve en todas las pestañas de Call Center cuando hay algo que atender. */
export function BannerPendientesSupCc({
  estado,
  onVer,
}: {
  estado: EstadoPendientesSup
  onVer: () => void
}) {
  const { resumen, tareas, cargada, alertasJefatura } = estado
  const alertasJefe = alertasJefatura?.total ?? 0
  if ((!cargada || resumen.accionables === 0) && alertasJefe === 0) return null
  const rojas = tareas.filter((t) => t.estado === 'vencida')
  const lista = (rojas.length ? rojas : tareas.filter((t) => t.estado === 'proxima')).slice(0, 3)
  const critico = resumen.vencidas > 0 || alertasJefe > 0
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-2 rounded border px-3 py-2 text-sm ${
        critico ? 'border-red-400 bg-red-50 text-red-900' : 'border-amber-400 bg-amber-50 text-amber-900'
      }`}
    >
      {cargada && resumen.accionables > 0 ? (
        <>
          <strong>
            {resumen.vencidas > 0 ? `${resumen.vencidas} pendiente(s) vencido(s)` : `${resumen.proximas} pendiente(s) próximo(s)`}
          </strong>
          <span className="min-w-0 flex-1 truncate">
            {lista.map((t) => t.titulo).join(' · ')}
            {resumen.accionables > lista.length ? ' · …' : ''}
          </span>
        </>
      ) : null}
      {alertasJefe > 0 ? (
        <strong className="rounded border border-red-500 bg-white px-2 py-0.5">
          Jefatura: {alertasJefe} supervisor(es) requiere(n) atención
        </strong>
      ) : null}
      <button
        type="button"
        onClick={onVer}
        className="ml-auto rounded border border-current px-2 py-0.5 text-xs font-semibold hover:bg-white/60"
      >
        Ver pendientes
      </button>
    </div>
  )
}
