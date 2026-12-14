/**
 * Control de pausas del agente en Ventanilla / Toma Turno.
 * Catálogo, límites y autorización salen de `configPausas/{VENTANILLA|TOMA_TURNO}`.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AgentAssignment } from '@/types/turnos'
import {
  bolsaDeRegistroCc,
  calcularExcedidoSeg,
  duracionPausaSeg,
  fmtDuracionSeg,
  fmtHoraSv,
  fmtLimiteMinMmSs,
  textoBolsaFraccionCc,
  sugerenciaMinutosBolsa,
  validarMinutosSolicitadosBolsa,
  maxMinutosSolicitablesBolsa,
} from '../../callcenter/lib/pausasCc'
import {
  finalizarPausaPresencial,
  iniciarPausaPresencial,
  sincronizarDisponibilidadPropia,
} from '../api/pausasPresencial'
import { useConfigPausas } from '../hooks/useConfigPausas'
import type { usePausasPresencialAgente } from '../hooks/usePausasPresencialAgente'
import { AREA_PAUSA_LABEL, ROLES_AUTORIZA_ELEGIBLES, type TipoPausaConfig } from '../lib/configPausas'
import {
  puedeIniciarPausaPresencial,
  sincronizacionDisponibilidad,
  type AreaPresencial,
} from '../lib/pausasPresencial'

type Props = {
  uid: string
  email: string
  roles: readonly string[] | undefined
  area: AreaPresencial
  sedeId: string
  colaId: string
  puestoEtiqueta: string
  assignment: AgentAssignment | null
  pausas: ReturnType<typeof usePausasPresencialAgente>
  /** Hay un turno en mano: no se puede iniciar una pausa. */
  turnoEnMano: boolean
}

function useTick(activo: boolean): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    const id = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activo])
  return ahora
}

export function ControlPausasPresencial(props: Props) {
  const { uid, email, area, pausas } = props
  const { cfg } = useConfigPausas(area)
  const [abierto, setAbierto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [detalleDe, setDetalleDe] = useState<string | null>(null)
  const [detalle, setDetalle] = useState('')
  const [minutosDe, setMinutosDe] = useState<string | null>(null)
  const [minutos, setMinutos] = useState('')
  const ahora = useTick(Boolean(pausas.propia || pausas.impuesta || pausas.pendiente))

  const autoAutoriza = useMemo(
    () =>
      !!props.roles?.some(
        (r) => cfg.autorizanRoles.includes(r) && ROLES_AUTORIZA_ELEGIBLES[area].includes(r)
      ),
    [props.roles, cfg.autorizanRoles, area]
  )
  const tipos = useMemo(() => cfg.tipos.filter((t) => t.activo && t.categoria === 'PAUSA'), [cfg.tipos])

  // Refleja la pausa propia en la asignación (Supervisión ve «Pausado»). Nunca toca una impuesta.
  const ultimaSync = useRef('')
  useEffect(() => {
    const accion = sincronizacionDisponibilidad(uid, pausas.propia, props.assignment)
    if (!accion) {
      ultimaSync.current = ''
      return
    }
    const clave = `${accion}:${pausas.propia?.id || ''}`
    if (ultimaSync.current === clave) return
    ultimaSync.current = clave
    void sincronizarDisponibilidadPropia({ uid, email, accion, pausaId: pausas.propia?.id }).catch(() => {
      /* reglas sin desplegar o sin asignación: el bloqueo local sigue funcionando */
    })
  }, [uid, email, pausas.propia, props.assignment])

  async function iniciar(t: TipoPausaConfig, textoDetalle?: string, minutosSolicitados?: string) {
    setErr(null)
    const conBolsa = typeof t.bolsaDiariaMin === 'number' && t.bolsaDiariaMin > 0
    if (conBolsa && minutosSolicitados === undefined) {
      const c = puedeIniciarPausaPresencial(pausas.rows, t, area)
      setMinutosDe(t.codigo)
      setMinutos(String(sugerenciaMinutosBolsa(c.bolsa?.restanteSeg ?? 0) || ''))
      return
    }
    if (conBolsa) {
      const c = puedeIniciarPausaPresencial(pausas.rows, t, area)
      const v = validarMinutosSolicitadosBolsa(minutosSolicitados, c.bolsa?.restanteSeg ?? 0)
      if (!v.ok) {
        setErr(v.motivo || 'Indique cuántos minutos durará el descanso.')
        return
      }
    }
    if (t.requiereDetalle && !String(textoDetalle || '').trim()) {
      setDetalleDe(t.codigo)
      return
    }
    setBusy(true)
    try {
      await iniciarPausaPresencial({
        uid,
        email,
        area,
        sedeId: props.sedeId,
        colaId: props.colaId,
        puestoEtiqueta: props.puestoEtiqueta,
        tipo: t,
        detalle: textoDetalle,
        autoAutoriza,
        ...(conBolsa ? { minutosSolicitados: Number(String(minutosSolicitados).trim()) } : {}),
      })
      setAbierto(false)
      setDetalleDe(null)
      setDetalle('')
      setMinutosDe(null)
      setMinutos('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function finalizar(pausaId: string) {
    setBusy(true)
    setErr(null)
    try {
      await finalizarPausaPresencial({ pausaId, cerradoPorEmail: email })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const vigente = pausas.impuesta || pausas.propia
  const durSeg = vigente ? duracionPausaSeg(vigente, ahora) : 0
  const excSeg = vigente ? calcularExcedidoSeg(durSeg, vigente.limiteMin) : 0

  return (
    <section className="rounded border border-mtps-line bg-white p-2 text-xs" aria-label="Pausas">
      {pausas.impuesta ? (
        <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-amber-950">
          <strong>Pausa impuesta por Supervisión</strong> desde {fmtHoraSv(pausas.impuesta.startedAt)} (
          {fmtDuracionSeg(durSeg)}). Solo Supervisión puede reactivarlo.
        </p>
      ) : pausas.propia ? (
        <div
          className={`flex flex-wrap items-center gap-2 rounded border px-2 py-1.5 ${
            excSeg > 0 ? 'border-rose-400 bg-rose-50 text-rose-900' : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <span>
            <strong>En {pausas.propia.label.toLowerCase()}</strong> · {fmtDuracionSeg(durSeg)}
            {pausas.propia.limiteMin != null
              ? ` / ${fmtLimiteMinMmSs(pausas.propia.limiteMin)}${bolsaDeRegistroCc(pausas.propia, ahora) ? ' disponibles' : ''}`
              : ''}
            {excSeg > 0 ? ` · excedida ${fmtDuracionSeg(excSeg)}` : ''}
            {bolsaDeRegistroCc(pausas.propia, ahora) ? (
              <span className="block text-[10px] font-semibold">
                {textoBolsaFraccionCc(bolsaDeRegistroCc(pausas.propia, ahora)!)}
              </span>
            ) : null}
          </span>
          <button
            type="button"
            disabled={busy}
            className="ml-auto rounded bg-mtps-navy px-2 py-1 font-semibold text-white disabled:opacity-40"
            onClick={() => void finalizar(pausas.propia!.id)}
          >
            Finalizar pausa
          </button>
        </div>
      ) : pausas.pendiente ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-sky-300 bg-sky-50 px-2 py-1.5 text-sky-950">
          <span>
            Solicitud de <strong>{pausas.pendiente.label}</strong> esperando autorización (
            {fmtDuracionSeg(duracionPausaSeg({ startedAt: pausas.pendiente.solicitadoEn || pausas.pendiente.startedAt }, ahora))}
            ).
          </span>
          <button
            type="button"
            disabled={busy}
            className="ml-auto rounded border border-sky-400 px-2 py-1 font-semibold disabled:opacity-40"
            onClick={() => void finalizar(pausas.pendiente!.id)}
          >
            Cancelar solicitud
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || props.turnoEnMano || tipos.length === 0}
            title={props.turnoEnMano ? 'Termine el turno en mano antes de pausar' : AREA_PAUSA_LABEL[area]}
            className="rounded bg-amber-600 px-3 py-1.5 font-semibold uppercase tracking-wide text-white disabled:opacity-40"
            onClick={() => setAbierto((v) => !v)}
          >
            Pausa
          </button>
          <span className="text-slate-500">Registre sus pausas: Supervisión las ve en vivo.</span>
        </div>
      )}

      {abierto && !vigente && !pausas.pendiente ? (
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {tipos.map((t) => {
            const cuota = puedeIniciarPausaPresencial(pausas.rows, t, area)
            return (
              <li key={t.codigo} className="rounded border border-mtps-line p-1.5">
                <button
                  type="button"
                  disabled={busy || !cuota.ok}
                  title={cuota.motivo || t.descripcion}
                  className="w-full text-left font-semibold text-mtps-navy disabled:opacity-40"
                  onClick={() => void iniciar(t)}
                >
                  {t.label}
                  {t.requiereAutorizacion && !autoAutoriza ? ' · pide autorización' : ''}
                </button>
                <span className="block text-[11px] text-slate-500">
                  {cuota.bolsa ? (
                    <>
                      Bolsa de {cuota.bolsa.bolsaMin} min · usados {fmtDuracionSeg(cuota.bolsa.usadoSeg)} · restan{' '}
                      {fmtDuracionSeg(cuota.bolsa.restanteSeg)}
                    </>
                  ) : (
                    <>
                      {t.duracionMaxMin != null ? `${t.duracionMaxMin} min` : 'Sin límite de tiempo'} ·{' '}
                      {cuota.maximo != null ? `${cuota.usados}/${cuota.maximo} hoy` : `${cuota.usados} hoy`}
                    </>
                  )}
                </span>
                {cuota.ok && cuota.excedeCantidad ? (
                  <span className="block text-[11px] font-semibold text-rose-700">
                    Ya usó las {t.maxPorDia} permitidas hoy: esta quedará registrada como excedida.
                  </span>
                ) : null}
                {minutosDe === t.codigo ? (
                  <span className="mt-1 flex flex-wrap items-center gap-1">
                    <label htmlFor={`pausa-minutos-${t.codigo}`} className="text-[11px] font-semibold text-mtps-navy">
                      Minutos que durará *
                    </label>
                    <input
                      id={`pausa-minutos-${t.codigo}`}
                      name={`pausa-minutos-${t.codigo}`}
                      type="number"
                      inputMode="numeric"
                      step={1}
                      min={1}
                      max={maxMinutosSolicitablesBolsa(cuota.bolsa?.restanteSeg ?? 0) || undefined}
                      className="w-16 rounded border border-slate-300 px-1 py-0.5"
                      value={minutos}
                      onChange={(e) => setMinutos(e.target.value)}
                    />
                    <span className="text-[10px] text-slate-500">
                      de 1 a {maxMinutosSolicitablesBolsa(cuota.bolsa?.restanteSeg ?? 0)} min
                    </span>
                    <button
                      type="button"
                      disabled={busy || !minutos.trim()}
                      className="rounded bg-mtps-navy px-2 text-white disabled:opacity-40"
                      onClick={() => void iniciar(t, undefined, minutos)}
                    >
                      {t.requiereAutorizacion && !autoAutoriza ? 'Solicitar' : 'Iniciar'}
                    </button>
                  </span>
                ) : null}
                {detalleDe === t.codigo ? (
                  <span className="mt-1 flex gap-1">
                    <input
                      id={`pausa-detalle-${t.codigo}`}
                      name={`pausa-detalle-${t.codigo}`}
                      className="min-w-0 flex-1 rounded border border-slate-300 px-1 py-0.5"
                      placeholder={t.detalleLabel || 'Detalle'}
                      value={detalle}
                      maxLength={300}
                      onChange={(e) => setDetalle(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={busy || !detalle.trim()}
                      className="rounded bg-mtps-navy px-2 text-white disabled:opacity-40"
                      onClick={() => void iniciar(t, detalle, minutosDe === t.codigo ? minutos : undefined)}
                    >
                      Iniciar
                    </button>
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {err || pausas.error ? <p className="mt-1 text-rose-700">{err || pausas.error}</p> : null}
    </section>
  )
}
