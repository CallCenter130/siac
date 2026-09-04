import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useIdentity, useUiCopy } from '@/core'
import type { ColaState, TurnoPublico } from '@/types/turnos'
import { TURNO_ESTADOS_TERMINALES } from '@/types/turnos'
import { MtpsLogo } from '@/modules/shared-ui'
import { subscribeColaState, subscribeTurnoPublico } from '../api/turnos'
import { useAlertaFilaConsulta } from '../hooks/useAlertaFilaConsulta'
import { sonarDing } from '../hooks/useLocucion'

/**
 * Fila virtual en móvil (`/consulta?t={turnoId}`), sin sesión.
 *
 * Modelo reactivo igual que la TV: dos listeners sobre documentos que ya son públicos
 * (`turnosPublicos/{turnoId}` y `colaState/{sede}_{cola}`). No hay sondeo: solo llegan datos
 * cuando un agente mueve la fila. Al alcanzar un estado terminal se cierran los listeners,
 * así que el consumo queda acotado a la espera real del ciudadano.
 *
 * El primer listener existe para seguir al turno si el agente ATUS lo reencola a otra cola:
 * cuando `colaId` cambia, la suscripción a `colaState` se rehace hacia la cola nueva.
 */

type Fase = 'cargando' | 'espera' | 'llamado' | 'atendiendo' | 'cerrado' | 'inexistente'

function faseDe(turno: TurnoPublico | null): Fase {
  if (!turno) return 'inexistente'
  if (TURNO_ESTADOS_TERMINALES.includes(turno.estado)) return 'cerrado'
  if (turno.estado === 'ATENDIENDO') return 'atendiendo'
  if (turno.estado === 'LLAMADO') return 'llamado'
  return 'espera'
}

export function ConsultaTurnoPage() {
  const { identity } = useIdentity()
  const { t } = useUiCopy()
  const [params] = useSearchParams()
  const turnoId = (params.get('t') || '').trim()

  const [turno, setTurno] = useState<TurnoPublico | null>(null)
  const [estadoCola, setEstadoCola] = useState<ColaState | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [alertaSonora, setAlertaSonora] = useState(false)

  const fase = cargando ? 'cargando' : faseDe(turno)
  const terminal = fase === 'cerrado'

  // Listener 1: la proyección del turno. Se cierra solo al llegar a estado terminal.
  useEffect(() => {
    if (!turnoId) {
      setCargando(false)
      return
    }
    const stop = subscribeTurnoPublico(
      turnoId,
      (t) => {
        setTurno(t)
        setCargando(false)
      },
      (err) => {
        setError(err.message)
        setCargando(false)
      }
    )
    return stop
  }, [turnoId])

  const sedeId = turno?.sedeId
  const colaId = turno?.colaId

  // Listener 2: la fila de la cola donde está el turno ahora. Si lo reencolan, `colaId`
  // cambia y este efecto se vuelve a montar apuntando a la cola nueva.
  useEffect(() => {
    if (!sedeId || !colaId || terminal) {
      setEstadoCola(null)
      return
    }
    const stop = subscribeColaState(
      sedeId,
      colaId,
      (e) => setEstadoCola(e),
      (err) => setError(err.message)
    )
    return stop
  }, [sedeId, colaId, terminal])

  const posicion = useMemo(() => {
    if (!turno || !estadoCola) return null
    const idx = estadoCola.espera.findIndex((e) => e.turnoId === turno.turnoId)
    return idx < 0 ? null : idx
  }, [turno, estadoCola])

  const llamandoAhora = estadoCola?.llamando?.codigo || null
  const enFilaActiva = fase === 'espera' || fase === 'llamado'

  useAlertaFilaConsulta({
    fase,
    posicion,
    habilitado: alertaSonora && enFilaActiva,
  })

  function activarAlertaSonora() {
    setAlertaSonora(true)
    void sonarDing(0.55, 'campana', 0.4)
    try {
      navigator.vibrate?.(80)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-mtps-mist">
      <header className="bg-mtps-navy px-4 py-3">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <MtpsLogo className="h-9" variant="dark" />
          <p className="min-w-0 truncate font-display text-sm font-bold leading-tight text-white">
            {identity.nombreOficial || 'Sistema Integral de Atención al Ciudadano'}
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 p-4">
        {!turnoId ? (
          <section className="rounded-2xl border border-mtps-line bg-white p-6 text-center shadow-sm">
            <h1 className="font-display text-lg font-bold text-mtps-navy">Consulta de turno</h1>
            <p className="mt-2 text-sm text-slate-600">
              Escanee el código QR de su ticket para seguir su turno desde este teléfono.
            </p>
          </section>
        ) : null}

        {turnoId && fase === 'cargando' ? (
          <p className="rounded-2xl border border-mtps-line bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            Consultando su turno…
          </p>
        ) : null}

        {turnoId && fase === 'inexistente' ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
            <p className="text-sm font-semibold text-amber-950">No encontramos este turno.</p>
            <p className="mt-2 text-sm text-amber-900">
              Puede que sea de un día anterior. Consulte con un agente de Atención al Usuario.
            </p>
          </section>
        ) : null}

        {turno && fase !== 'cargando' && fase !== 'inexistente' ? (
          <section className="rounded-2xl border border-mtps-line bg-white p-6 text-center shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Su turno</p>
            <p className="my-2 font-display text-6xl font-bold text-mtps-navy">{turno.codigo}</p>

            {turno.prioridad ? (
              <p className="mb-3 inline-block rounded bg-mtps-priority/10 px-3 py-1 text-xs font-bold text-mtps-priority">
                Atención preferencial
              </p>
            ) : null}

            {fase === 'llamado' ? (
              <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 px-4 py-4">
                <p className="font-display text-xl font-bold text-emerald-900">
                  ¡Es su turno! Acérquese
                </p>
                {turno.puestoEtiqueta ? (
                  <p className="mt-1 text-base font-semibold text-emerald-900">
                    {turno.puestoEtiqueta}
                  </p>
                ) : null}
              </div>
            ) : null}

            {fase === 'atendiendo' ? (
              <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-950">
                Está siendo atendido.
              </p>
            ) : null}

            {fase === 'espera' ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-mtps-mist px-4 py-4">
                  <p className="text-xs uppercase tracking-wide text-slate-500">
                    Personas antes que usted
                  </p>
                  <p className="font-display text-4xl font-bold text-mtps-navy">
                    {posicion === null ? '—' : posicion}
                  </p>
                </div>
                {posicion !== null && posicion <= 2 && posicion >= 1 ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                    <p className="font-semibold">Prepárese: faltan pocos turnos</p>
                    <p className="mt-1 text-[13px] leading-snug">
                      Quedan {posicion === 1 ? '1 persona' : `${posicion} personas`} antes que usted.
                      Manténgase cerca de la zona de atención.
                    </p>
                  </div>
                ) : null}
                {llamandoAhora ? (
                  <p className="text-sm text-slate-600">
                    Llamando ahora: <strong className="text-mtps-navy">{llamandoAhora}</strong>
                  </p>
                ) : null}
              </div>
            ) : null}

            {fase === 'cerrado' ? (
              <p className="rounded-xl border border-mtps-line bg-slate-50 px-4 py-3 text-sm text-slate-700">
                Esta atención ya finalizó. Gracias por su visita.
              </p>
            ) : null}

            {turno.zonaLabel || turno.edificio ? (
              <p className="mt-4 text-sm text-mtps-ink">
                <span className="text-slate-500">Diríjase a: </span>
                <strong>
                  {turno.zonaLabel || `Edificio ${turno.edificio} · Nivel ${turno.nivel}`}
                </strong>
              </p>
            ) : null}

            {!terminal && (fase === 'espera' || fase === 'llamado') ? (
              <div className="mt-4 space-y-2 rounded-xl border border-mtps-line bg-slate-50 px-3 py-3 text-left text-xs leading-relaxed text-slate-600">
                <p className="font-semibold text-mtps-navy">Alerta audible de su turno</p>
                <p>
                  Al activarla, recibirá un aviso sonoro (y vibración, si el teléfono lo permite)
                  cuando falten <strong>2 turnos</strong> y otra vez al ser <strong>llamado</strong>.
                </p>
                <p className="text-slate-500">
                  Si el teléfono está bloqueado, en silencio o con esta pestaña en segundo plano,
                  es posible que <strong>no oiga</strong> el sonido. Deje esta pantalla abierta y el
                  volumen activo.
                </p>
                {alertaSonora ? (
                  <p className="rounded-lg bg-emerald-50 px-2.5 py-2 font-medium text-emerald-900">
                    Alerta sonora activada. Escuchará el aviso al acercarse su turno.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={activarAlertaSonora}
                    className="w-full rounded-lg bg-mtps-navy px-3 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy/90"
                  >
                    Activar alerta sonora
                  </button>
                )}
              </div>
            ) : null}

            {!terminal ? (
              <p className="mt-4 text-xs text-slate-400">
                Esta pantalla se actualiza sola. No hace falta recargarla.
              </p>
            ) : null}
          </section>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}
      </main>

      <footer className="px-4 py-4 text-center text-xs text-slate-500">
        {t('app.ministerio', 'Ministerio de Trabajo y Previsión Social')}
      </footer>
    </div>
  )
}
