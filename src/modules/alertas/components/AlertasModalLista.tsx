import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '@/core'
import { FichaPersonalModal } from '@/app/layout/FichaPersonalModal'
import { useAlertasSiac } from '../hooks/useAlertasSiac'
import type { SiacAlertaVista } from '../types'

type Props = {
  onClose: () => void
}

export function AlertasModalLista({ onClose }: Props) {
  const auth = useAuth()
  const nav = useNavigate()
  const { alertas, markAllVistas, markVista, markAtendida } = useAlertasSiac()
  const [fichaOpen, setFichaOpen] = useState(false)

  function onSelect(a: SiacAlertaVista) {
    if (a.requireAck || a.accion.tipo === 'confirmar_lectura') {
      // El acuse lo gestiona el modal bloqueante; no marcar como leída aquí.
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
        <ul className="max-h-[min(70vh,28rem)] overflow-y-auto">
          {alertas.length === 0 ? (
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
