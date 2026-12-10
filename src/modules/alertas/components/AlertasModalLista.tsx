import { useNavigate } from 'react-router-dom'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { FichaPersonalModal } from '@/app/layout/FichaPersonalModal'
import { textoSolicitudBolsaCc, type PausaRegistroCc } from '@/modules/callcenter/lib/pausasCc'
import {
  RUTA_SUPERVISION_AGENTES_CC,
  nombreAgenteSolicitudPausa,
  textoEsperaSolicitudPausa,
} from '../lib/solicitudesPausaCampanita'
import { useAlertasSiac } from '../hooks/useAlertasSiac'
import type { SiacAlertaVista } from '../types'

type Props = {
  onClose: () => void
}

export function AlertasModalLista({ onClose }: Props) {
  const { directorio: directorioNombres } = useDirectorioNombresColaboradores()
  const auth = useAuth()
  const nav = useNavigate()
  const {
    alertas,
    markAllVistas,
    markVista,
    markAtendida,
    solicitarConfirmacion,
    solicitudesPausaPendientes,
    solicitudPausaBusy,
    solicitudPausaError,
    resolverSolicitudPausa,
  } = useAlertasSiac()
  const [fichaOpen, setFichaOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (solicitudesPausaPendientes.length === 0) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [solicitudesPausaPendientes.length])

  function onSelect(a: SiacAlertaVista) {
    if (a.requireAck || a.accion.tipo === 'confirmar_lectura') {
      solicitarConfirmacion(a.id)
      onClose()
      return
    }
    if (a.accion.tipo === 'ficha') {
      markAtendida(a.id, 'Abrió modal de ficha personal')
      setFichaOpen(true)
      return
    }
    if (a.accion.tipo === 'ruta' && a.accion.to) {
      markAtendida(a.id, `Navegó a ${a.accion.to}`)
      onClose()
      nav(a.accion.to)
      return
    }
    markVista(a.id)
  }

  async function onResolver(p: PausaRegistroCc, decision: 'AUTORIZAR' | 'RECHAZAR') {
    let motivo: string | undefined
    if (decision === 'RECHAZAR') {
      const m = window.prompt(
        `Motivo del rechazo para ${nombreAgenteSolicitudPausa(p, directorioNombres)} (opcional):`,
        ''
      )
      if (m === null) return
      motivo = m
    }
    try {
      await resolverSolicitudPausa(p, decision, motivo)
    } catch {
      /* el error queda en solicitudPausaError */
    }
  }

  function irASupervision() {
    onClose()
    nav(RUTA_SUPERVISION_AGENTES_CC)
  }

  const vacio = alertas.length === 0 && solicitudesPausaPendientes.length === 0

  return (
    <>
      <div
        className="fixed inset-0 z-[90] bg-black/40"
        aria-hidden
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Alertas SIAC"
        className="fixed right-3 top-16 z-[91] w-[min(100vw-1.5rem,24rem)] border border-mtps-line bg-white shadow-xl sm:right-6"
      >
        <div className="flex items-center justify-between border-b border-mtps-line bg-mtps-paper px-3 py-2">
          <p className="text-sm font-semibold text-mtps-navy">Alertas</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="text-[11px] font-medium text-mtps-navy underline"
              onClick={() => markAllVistas()}
            >
              Marcar leídas
            </button>
            <button type="button" className="text-[11px] text-slate-500" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
        {solicitudPausaError ? (
          <p className="border-b border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            {solicitudPausaError}
          </p>
        ) : null}
        <ul className="max-h-[min(70vh,28rem)] overflow-y-auto">
          {solicitudesPausaPendientes.length > 0 ? (
            <li className="border-b border-amber-300 bg-amber-50/70">
              <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-100 px-3 py-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-950">
                  Pausas pendientes ({solicitudesPausaPendientes.length})
                </p>
                <button
                  type="button"
                  className="text-[11px] font-medium text-mtps-navy underline"
                  onClick={irASupervision}
                >
                  Ver en Supervisión
                </button>
              </div>
              <ul>
                {solicitudesPausaPendientes.map((p) => {
                  const espera = textoEsperaSolicitudPausa(
                    p.solicitadoEn || p.startedAt,
                    nowMs
                  )
                  return (
                  <li
                    key={p.id}
                    className="border-b border-amber-200/80 px-3 py-2.5 last:border-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-mtps-navy">
                        {nombreAgenteSolicitudPausa(p, directorioNombres)}
                      </p>
                      <span className="shrink-0 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950">
                        {p.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{p.agenteEmail}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Solicitud de {p.label} pendiente de autorización
                      {espera ? ` · ${espera}` : ''}
                      {textoSolicitudBolsaCc(p) ? (
                        <span className="mt-0.5 block font-semibold tabular-nums text-amber-950">
                          {textoSolicitudBolsaCc(p)}
                        </span>
                      ) : null}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={solicitudPausaBusy}
                        onClick={() => void onResolver(p, 'AUTORIZAR')}
                        className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Autorizar
                      </button>
                      <button
                        type="button"
                        disabled={solicitudPausaBusy}
                        onClick={() => void onResolver(p, 'RECHAZAR')}
                        className="rounded border border-rose-400 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50"
                      >
                        Rechazar
                      </button>
                    </div>
                  </li>
                  )
                })}
              </ul>
            </li>
          ) : null}
          {vacio ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500">Sin alertas</li>
          ) : (
            alertas.map((a) => (
              <li key={a.id} className="border-b border-mtps-line/70 last:border-0">
                <button
                  type="button"
                  onClick={() => onSelect(a)}
                  className="w-full px-3 py-3 text-left hover:bg-mtps-mist/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-mtps-navy">{a.titulo}</p>
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {a.requireAck ? 'CC' : a.origen === 'manual' ? 'Manual' : 'Auto'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-mtps-navy/60">{a.seccion}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{a.mensaje}</p>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
      {fichaOpen ? (
        <FichaPersonalModal
          onCompleted={async () => {
            await auth.reloadProfile()
            setFichaOpen(false)
            onClose()
          }}
        />
      ) : null}
    </>
  )
}
