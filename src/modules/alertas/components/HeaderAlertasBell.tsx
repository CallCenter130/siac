import { useState } from 'react'
import { conteoCampanita } from '../lib/solicitudesPausaCampanita'
import { useAlertasSiac } from '../hooks/useAlertasSiac'
import { AlertasModalLista } from './AlertasModalLista'

/** Campana en header: blanca; con alertas no leídas o solicitudes de pausa → color cintillo + contador. */
export function HeaderAlertasBell() {
  const { alertas, noVistas, markAllVistas, solicitudesPausaPendientes } = useAlertasSiac()
  const [open, setOpen] = useState(false)
  const pendientesPausa = solicitudesPausaPendientes.length
  const badge = conteoCampanita(noVistas, pendientesPausa)
  const hasUnread = badge > 0
  const hasAny = alertas.length > 0 || pendientesPausa > 0

  function toggle() {
    setOpen((v) => {
      const next = !v
      if (next) markAllVistas()
      return next
    })
  }

  const aria =
    pendientesPausa > 0
      ? `Alertas (${pendientesPausa} solicitud${pendientesPausa === 1 ? '' : 'es'} de pausa pendiente${pendientesPausa === 1 ? '' : 's'}${noVistas > 0 ? `, ${noVistas} sin leer` : ''})`
      : hasAny
        ? `Alertas (${noVistas} sin leer)`
        : 'Alertas'

  return (
    <div className="relative flex shrink-0 items-center">
      <button
        type="button"
        onClick={toggle}
        className={`relative rounded p-2 transition ${
          hasUnread || open
            ? 'bg-amber-500 text-amber-950 hover:bg-amber-400'
            : 'text-white hover:bg-white/15'
        }`}
        aria-label={aria}
        aria-expanded={open}
        title={
          pendientesPausa > 0
            ? `${pendientesPausa} solicitud${pendientesPausa === 1 ? '' : 'es'} de pausa pendiente${pendientesPausa === 1 ? '' : 's'}`
            : 'Alertas'
        }
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden
        >
          <path d="M12 22a2.25 2.25 0 0 0 2.25-2.25h-4.5A2.25 2.25 0 0 0 12 22Zm6.75-6.75V11a6.75 6.75 0 0 0-5.25-6.57V3.75a1.5 1.5 0 1 0-3 0v.68A6.75 6.75 0 0 0 5.25 11v4.25L3.75 16.5v.75h16.5v-.75l-1.5-1.5Z" />
        </svg>
        {hasUnread ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </button>
      {open ? <AlertasModalLista onClose={() => setOpen(false)} /> : null}
    </div>
  )
}
