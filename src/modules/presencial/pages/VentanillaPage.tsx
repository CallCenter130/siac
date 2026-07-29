import { useEffect, useMemo, useState } from 'react'
import { useAuth, useUiCopy } from '@/core'
import type { Turno } from '@/types/turnos'
import { FormularioAtusSiac } from '@/modules/atus'
import { MaintenanceGate } from '@/modules/shared-ui'
import {
  fetchTurno,
  finalizarAtencion,
  iniciarAtencion,
  llamarSiguiente,
  llamarSiguienteEnColas,
  marcarNoPresentado,
  reencolarTurno,
  rellamarTurno,
} from '../api/turnos'
import { useColaState, useColasState } from '../hooks/useColaState'
import {
  useDireccionesSede,
  usePuestosCola,
  useSedesActivas,
  useSeleccionRecordada,
} from '../hooks/useCatalogoPresencial'

const MAX_FILA_VISIBLE = 12
/** Valor especial del selector de cola: el agente atiende todas las de la dirección. */
const COLA_MIXTO = '__MIXTO__'

function formatDuracion(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Reloj de 1 s para los cronómetros de espera/atención. */
function useTick(activo: boolean): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    const id = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activo])
  return ahora
}

export function VentanillaPage() {
  const auth = useAuth()
  const { t } = useUiCopy()

  const [sedeId, setSedeId] = useSeleccionRecordada('ventanilla.sede', auth.profile?.sedeIds?.[0] || '')
  const [direccionId, setDireccionId] = useSeleccionRecordada('ventanilla.direccion')
  const [colaSel, setColaSel] = useSeleccionRecordada('ventanilla.cola', auth.profile?.colaIds?.[0] || '')
  const [puestoManual, setPuestoManual] = useSeleccionRecordada('ventanilla.puesto')
  const [editandoPuesto, setEditandoPuesto] = useState(false)
  const [reencolarAbierto, setReencolarAbierto] = useState(false)
  const [dirDestino, setDirDestino] = useState('')
  const [colaDestino, setColaDestino] = useState('')

  const { sedes } = useSedesActivas()
  const { direcciones, colas: colasSede, loading: dirLoading, error: dirError } =
    useDireccionesSede(sedeId)

  const direccion = direcciones.find((d) => d.unidadId === direccionId)
  const colasDireccion = useMemo(() => {
    if (!direccion) return []
    const permitidas = auth.hasRole('ROOT', 'ADMIN')
      ? undefined
      : auth.profile?.colaIds
    return permitidas?.length
      ? direccion.colas.filter((c) => permitidas.includes(c.colaId))
      : direccion.colas
  }, [direccion, auth])

  const mixto = colaSel === COLA_MIXTO
  const colaIdsOperacion = mixto
    ? colasDireccion.map((c) => c.colaId)
    : colaSel
      ? [colaSel]
      : []
  const colaIdUnica = mixto ? '' : colaSel

  const { puestos } = usePuestosCola(sedeId, colaIdUnica || colasDireccion[0]?.colaId || '')
  const colaActiva = colasSede.find((c) => c.colaId === colaIdUnica) || colasDireccion[0]

  const puestoEtiqueta = useMemo(() => {
    if (puestoManual.trim()) return puestoManual.trim()
    if (puestos.length === 1) return puestos[0].etiqueta
    if (colaActiva) return `Ventanilla ${colaActiva.prefijoTicket || colaActiva.codigo}`
    if (mixto) return 'Ventanilla mixta'
    return ''
  }, [puestoManual, puestos, colaActiva, mixto])

  const una = useColaState(sedeId, colaIdUnica)
  const varias = useColasState(sedeId, mixto ? colaIdsOperacion : [])
  const estados = useMemo(
    () => (mixto ? varias.estados : una.estado ? [una.estado] : []),
    [mixto, varias.estados, una.estado]
  )
  const loading = mixto ? varias.loading : una.loading
  const error = mixto ? varias.error : una.error

  const enEspera = useMemo(() => {
    return estados
      .flatMap((e) => e.espera.map((item) => ({ ...item, colaId: e.colaId })))
      .sort((a, b) => {
        if (a.prioridad !== b.prioridad) return a.prioridad ? -1 : 1
        return (a.desdeTs || '').localeCompare(b.desdeTs || '')
      })
  }, [estados])

  const [turno, setTurno] = useState<Turno | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const tick = useTick(Boolean(turno))

  const tiempos = useMemo(() => {
    if (!turno) return null
    const llamadoMs = turno.llamadoAt ? Date.parse(turno.llamadoAt) : NaN
    const inicioMs = turno.inicioAtencionAt ? Date.parse(turno.inicioAtencionAt) : NaN
    const yaInicio = !Number.isNaN(inicioMs)

    const esperaTrasLlamadoMs = !Number.isNaN(llamadoMs)
      ? (yaInicio ? inicioMs : tick) - llamadoMs
      : null

    const atencionMs =
      yaInicio && (turno.estado === 'ATENDIENDO' || turno.estado === 'LLAMADO')
        ? tick - inicioMs
        : null

    return { esperaTrasLlamadoMs, atencionMs, yaInicio }
  }, [turno, tick])

  const agente = {
    uid: auth.user?.uid,
    email: auth.user?.email || undefined,
    puestoEtiqueta: puestoEtiqueta || undefined,
  }

  // Recupera el turno en anuncio de cualquiera de las colas que atiende el agente.
  const llamandoId =
    estados.find((e) => e.llamando && !e.llamando.atendiendo)?.llamando?.turnoId ||
    estados.find((e) => e.llamando)?.llamando?.turnoId ||
    ''
  useEffect(() => {
    if (!llamandoId || turno?.turnoId === llamandoId) return
    let cancelled = false
    fetchTurno(llamandoId)
      .then((next) => {
        if (!cancelled && next) setTurno(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [llamandoId, turno?.turnoId])

  async function ejecutar(accion: () => Promise<Turno | null>, exito: string, vacioMsg?: string) {
    if (busy) return
    setBusy(true)
    setMsg(null)
    try {
      const resultado = await accion()
      setTurno(resultado)
      setMsg(
        resultado
          ? exito
          : vacioMsg || t('ventanilla.filaVacia', 'No hay turnos en espera')
      )
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo completar la acción')
    } finally {
      setBusy(false)
    }
  }

  const puedeOperar = Boolean(sedeId && direccionId && colaIdsOperacion.length)
  /** Bloqueado mientras hay turno en mano; se libera al finalizar / reencolar / no presentado. */
  const turnoEnMano = Boolean(turno)
  const botonBase = 'w-full rounded px-4 py-2 text-sm font-semibold transition disabled:opacity-40'

  const sedesVisibles = auth.hasRole('ROOT', 'ADMIN')
    ? sedes
    : sedes.filter((s) => auth.profile?.sedeIds?.includes(s.sedeId))

  function abrirReencolar() {
    const sugerida = turno?.colaDestinoId || ''
    const dirDeSugerida =
      direcciones.find((d) => d.colaIds.includes(sugerida))?.unidadId ||
      direccionId ||
      ''
    setDirDestino(dirDeSugerida)
    setColaDestino(sugerida)
    setReencolarAbierto(true)
  }

  const colasDestino = useMemo(() => {
    const dir = direcciones.find((d) => d.unidadId === dirDestino)
    if (!dir) return colasSede
    return dir.colas
  }, [direcciones, dirDestino, colasSede])

  return (
    <MaintenanceGate bypassRoot>
      <div className="space-y-2">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div>
            <h1 className="font-display text-lg font-bold uppercase leading-tight tracking-wide text-mtps-navy">
              Ventanilla
            </h1>
            <p className="text-xs text-slate-500">Turnos en vivo de la cola seleccionada</p>
          </div>

          <section className="flex-1 rounded-md border border-mtps-line bg-mtps-paper/90 px-3 py-1.5 shadow-sm">
            <div className="flex flex-wrap items-end justify-center gap-3">
              <label className="text-sm">
                <span className="siac-field-label">Sede</span>
                <select
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={sedeId}
                  onChange={(e) => {
                    setSedeId(e.target.value)
                    setDireccionId('')
                    setColaSel('')
                  }}
                >
                  <option value="">Selecciona una sede</option>
                  {sedesVisibles.map((s) => (
                    <option key={s.sedeId} value={s.sedeId}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <span className="siac-field-label">Dirección</span>
                <select
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={direccionId}
                  disabled={!sedeId || dirLoading}
                  onChange={(e) => {
                    setDireccionId(e.target.value)
                    setColaSel('')
                  }}
                >
                  <option value="">{dirLoading ? 'Cargando…' : 'Selecciona una dirección'}</option>
                  {direcciones.map((d) => (
                    <option key={d.unidadId} value={d.unidadId}>
                      {d.nombre}
                      {d.colaIds.length ? ` (${d.colaIds.length})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <span className="siac-field-label">Cola</span>
                <select
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={colaSel}
                  disabled={!direccionId}
                  onChange={(e) => setColaSel(e.target.value)}
                >
                  <option value="">Selecciona una cola</option>
                  {colasDireccion.length > 1 ? (
                    <option value={COLA_MIXTO}>Mixto — todas las colas de la dirección</option>
                  ) : null}
                  {colasDireccion.map((c) => (
                    <option key={c.colaId} value={c.colaId}>
                      {c.nombre} ({c.prefijoTicket})
                    </option>
                  ))}
                </select>
              </label>

              <div className="text-sm">
                <span className="siac-field-label">Puesto / ventanilla</span>
                {editandoPuesto ? (
                  <input
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                    autoFocus
                    value={puestoManual}
                    placeholder={puestoEtiqueta}
                    onChange={(e) => setPuestoManual(e.target.value)}
                    onBlur={() => setEditandoPuesto(false)}
                  />
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="rounded border border-mtps-line bg-mtps-mist/60 px-2.5 py-1 font-semibold text-mtps-navy">
                      {puestoEtiqueta || '—'}
                    </span>
                    <button
                      type="button"
                      className="text-xs text-slate-500 underline hover:text-mtps-navy"
                      onClick={() => setEditandoPuesto(true)}
                    >
                      Cambiar
                    </button>
                  </span>
                )}
              </div>
            </div>
            {dirError ? <p className="mt-1 text-center text-xs text-red-700">{dirError}</p> : null}
          </section>
        </header>

        {!puedeOperar ? (
          <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Selecciona sede, dirección y cola (o mixto) para comenzar a atender.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-4">
            <section className="siac-form-panel space-y-2 p-3 lg:col-span-1">
              <p className="siac-field-label">Turno en atención</p>
              {turno ? (
                <div className="rounded border border-mtps-line bg-white p-4 text-center">
                  <p className="font-display text-5xl font-bold text-mtps-navy">{turno.codigo}</p>
                  <p className="mt-2 text-xs text-slate-600">
                    {turno.estado}
                    {turno.prioridad ? ' · preferencial' : ''}
                    {turno.requiereRegistro ? ' · requiere registro' : ''}
                    {turno.vecesLlamado > 1 ? ` · ${turno.vecesLlamado} llamados` : ''}
                  </p>
                  {turno.ciudadanoKeyAtus ? (
                    <p className="text-xs text-slate-500">Doc. {turno.ciudadanoKeyAtus}</p>
                  ) : turno.ciudadanoDui ? (
                    <p className="text-xs text-slate-500">DUI {turno.ciudadanoDui}</p>
                  ) : null}
                  {turno.requiereRegistro && turno.colaDestinoId ? (
                    <p className="mt-1 text-xs font-medium text-amber-800">
                      Tras registro → reencolar a cola {turno.colaDestinoId}
                      {turno.servicioDestinoId ? ` · ${turno.servicioDestinoId}` : ''}
                    </p>
                  ) : null}

                  {tiempos ? (
                    <div className="mt-3 space-y-1 border-t border-mtps-line pt-2 text-left text-xs">
                      {tiempos.esperaTrasLlamadoMs !== null ? (
                        <p className="flex justify-between gap-2 tabular-nums">
                          <span className="text-slate-500">
                            {tiempos.yaInicio ? 'Respondió al llamado' : 'Espera tras llamado'}
                          </span>
                          <span
                            className={`font-semibold ${
                              tiempos.yaInicio ? 'text-mtps-navy' : 'text-mtps-warning'
                            }`}
                          >
                            {formatDuracion(tiempos.esperaTrasLlamadoMs)}
                          </span>
                        </p>
                      ) : null}
                      {tiempos.atencionMs !== null ? (
                        <p className="flex justify-between gap-2 tabular-nums">
                          <span className="text-slate-500">Tiempo de atención</span>
                          <span className="font-semibold text-mtps-success">
                            {formatDuracion(tiempos.atencionMs)}
                          </span>
                        </p>
                      ) : (
                        <p className="text-slate-400">Atención aún no iniciada</p>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="rounded border border-dashed border-mtps-line p-4 text-center text-xs text-slate-500">
                  {t('ventanilla.sinTurnoActivo', 'Sin turno en atención — llama al siguiente para comenzar.')}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy || turnoEnMano}
                  title={
                    turnoEnMano
                      ? 'Finaliza, reencola o marca no presentado antes de llamar al siguiente'
                      : undefined
                  }
                  onClick={() =>
                    void ejecutar(
                      () =>
                        mixto
                          ? llamarSiguienteEnColas(sedeId, colaIdsOperacion, agente, varias.estados)
                          : llamarSiguiente(sedeId, colaIdUnica, agente),
                      'Turno llamado'
                    )
                  }
                  className={`${botonBase} bg-mtps-navy text-white hover:bg-mtps-navy-mid`}
                >
                  {t('ventanilla.llamarSiguiente', 'Llamar siguiente')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turno}
                  onClick={() => void ejecutar(() => rellamarTurno(turno!.turnoId), 'Anuncio repetido')}
                  className={`${botonBase} border border-mtps-navy text-mtps-navy hover:bg-mtps-navy/5`}
                >
                  {t('ventanilla.rellamar', 'Rellamar')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turno || turno.estado === 'ATENDIENDO'}
                  onClick={() =>
                    void ejecutar(() => iniciarAtencion(turno!.turnoId, agente), 'Atención iniciada')
                  }
                  className={`${botonBase} border border-mtps-navy text-mtps-navy hover:bg-mtps-navy/5`}
                >
                  {t('ventanilla.iniciar', 'Iniciar atención')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turno}
                  onClick={() =>
                    void ejecutar(
                      async () => {
                        await finalizarAtencion(turno!.turnoId, agente)
                        return null
                      },
                      'Atención finalizada',
                      'Atención finalizada — puedes llamar al siguiente'
                    )
                  }
                  className={`${botonBase} bg-mtps-success text-white hover:opacity-90`}
                >
                  {t('ventanilla.finalizar', 'Finalizar atención')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turno}
                  onClick={abrirReencolar}
                  className={`${botonBase} border border-mtps-warning text-mtps-warning hover:bg-mtps-warning/5`}
                >
                  {t('ventanilla.reencolar', 'Reencolar')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turno}
                  onClick={() =>
                    void ejecutar(
                      async () => {
                        await marcarNoPresentado(turno!.turnoId)
                        return null
                      },
                      'Marcado como no presentado',
                      'No se presentó — puedes llamar al siguiente'
                    )
                  }
                  className={`${botonBase} border border-mtps-danger text-mtps-danger hover:bg-mtps-danger/5`}
                >
                  {t('ventanilla.noPresentado', 'No se presentó')}
                </button>
              </div>

              {reencolarAbierto && turno ? (
                <div className="space-y-2 rounded border border-mtps-warning/40 bg-amber-50 p-2">
                  <p className="text-xs font-medium text-amber-900">
                    ¿A dónde enviar el turno {turno.codigo}? Al confirmar, esta ventanilla queda libre
                    para el siguiente.
                  </p>
                  <label className="block text-xs">
                    <span className="mb-0.5 block font-medium text-amber-900">Dirección</span>
                    <select
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      value={dirDestino}
                      onChange={(e) => {
                        setDirDestino(e.target.value)
                        setColaDestino('')
                      }}
                    >
                      <option value="">Toda la sede</option>
                      {direcciones.map((d) => (
                        <option key={d.unidadId} value={d.unidadId}>
                          {d.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="mb-0.5 block font-medium text-amber-900">Cola destino</span>
                    <select
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      value={colaDestino}
                      onChange={(e) => setColaDestino(e.target.value)}
                    >
                      <option value="">Misma cola (vuelve al final)</option>
                      {colasDestino
                        .filter((c) => c.colaId !== turno.colaId)
                        .map((c) => (
                          <option key={c.colaId} value={c.colaId}>
                            {c.nombre} ({c.prefijoTicket})
                            {turno.colaDestinoId === c.colaId ? ' — sugerida' : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="flex-1 rounded bg-mtps-warning px-2 py-1.5 text-xs font-semibold text-white"
                      disabled={busy}
                      onClick={() => {
                        const destinoEfectivo =
                          colaDestino.trim() ||
                          (turno.requiereRegistro && turno.colaDestinoId
                            ? turno.colaDestinoId
                            : '')
                        if (turno.requiereRegistro && turno.colaDestinoId && !destinoEfectivo) {
                          setMsg(
                            'Este turno debe reencolarse a la cola destino del trámite. Elija la cola sugerida.'
                          )
                          return
                        }
                        if (
                          turno.requiereRegistro &&
                          turno.colaDestinoId &&
                          destinoEfectivo === turno.colaId
                        ) {
                          setMsg(
                            'Elija la cola destino del trámite (marcada «sugerida»), no la de Registro.'
                          )
                          return
                        }
                        setReencolarAbierto(false)
                        void ejecutar(
                          async () => {
                            await reencolarTurno(
                              turno.turnoId,
                              destinoEfectivo || undefined
                            )
                            return null
                          },
                          'Turno reencolado',
                          destinoEfectivo && destinoEfectivo !== turno.colaId
                            ? 'Turno enviado a la cola destino — puedes llamar al siguiente'
                            : 'Turno devuelto a la fila — puedes llamar al siguiente'
                        )
                      }}
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      onClick={() => setReencolarAbierto(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : null}

              {msg ? <p className="text-xs text-slate-600">{msg}</p> : null}
              {error ? <p className="text-xs text-red-700">{error}</p> : null}
            </section>

            <section className="siac-form-panel space-y-2 p-3 lg:col-span-2">
              <p className="siac-field-label">Formulario de atención</p>
              {turno &&
              (turno.requiereRegistro ||
                /REG|RU/i.test(turno.colaId) ||
                /registro/i.test(turno.colaId)) ? (
                <FormularioAtusSiac
                  turno={turno}
                  sedeIdInicial={sedeId}
                  currentEmail={auth.user?.email || undefined}
                  canWrite={auth.canAccess('ATUS')}
                  onResuelto={() => {
                    setTurno(null)
                    setMsg('Registro ATUS completado — turno reencolado')
                  }}
                />
              ) : turno ? (
                <div className="flex min-h-[20rem] items-center justify-center rounded border border-dashed border-mtps-line p-4 text-center text-sm text-slate-500">
                  Formulario del servicio «{turno.servicioId}» — pendiente de implementar para esta
                  cola.
                  <br />
                  <span className="mt-2 block text-xs text-slate-400">
                    En modo mixto el formulario cambia según el turno llamado ({turno.colaId}).
                  </span>
                </div>
              ) : (
                <div className="flex min-h-[20rem] items-center justify-center rounded border border-dashed border-mtps-line text-sm text-slate-400">
                  Llame un turno para cargar el formulario de su cola
                </div>
              )}
            </section>

            <aside className="siac-form-panel space-y-2 p-3 lg:col-span-1">
              <p className="siac-field-label">
                En espera {enEspera.length ? `(${enEspera.length})` : ''}
                {mixto ? ' · mixto' : ''}
              </p>
              {loading ? (
                <p className="text-sm text-slate-500">Conectando…</p>
              ) : enEspera.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {t('ventanilla.filaVacia', 'No hay turnos en espera')}
                </p>
              ) : (
                <ul className="space-y-1">
                  {enEspera.slice(0, MAX_FILA_VISIBLE).map((e) => (
                    <li
                      key={e.turnoId}
                      className={`rounded px-2 py-1 font-display text-lg font-bold ${
                        e.prioridad ? 'bg-mtps-priority/10 text-mtps-priority' : 'text-mtps-navy'
                      }`}
                    >
                      {e.codigo}
                      {e.prioridad ? (
                        <span className="ml-2 text-xs font-medium">preferencial</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-mtps-line pt-2 text-xs text-slate-500">
                <p>
                  Emitidos hoy:{' '}
                  {estados.reduce((n, e) => n + (e.totalEmitidos || 0), 0)}
                </p>
                <p>
                  Atendidos hoy:{' '}
                  {estados.reduce((n, e) => n + (e.totalAtendidos || 0), 0)}
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </MaintenanceGate>
  )
}
