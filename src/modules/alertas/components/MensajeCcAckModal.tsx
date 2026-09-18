import type { SiacAlertaVista } from '../types'

type Props = {
  alerta: SiacAlertaVista
  pendientesCount: number
  busy?: boolean
  onConfirm: () => void
}

/** Modal bloqueante: mensaje Call Center hasta Confirmar lectura. */
export function MensajeCcAckModal({ alerta, pendientesCount, busy, onConfirm }: Props) {
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4"
      role="presentation"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mensaje-cc-ack-title"
        className="w-full max-w-lg border border-mtps-line bg-white shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-mtps-line bg-mtps-paper px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/70">
            Mensaje Call Center
            {pendientesCount > 1 ? ` · ${pendientesCount} pendientes` : ''}
          </p>
          <h2 id="mensaje-cc-ack-title" className="mt-1 text-lg font-bold text-mtps-navy">
            {alerta.titulo}
          </h2>
        </div>
        <div className="max-h-[min(50vh,20rem)] overflow-y-auto px-4 py-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{alerta.mensaje}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mtps-line bg-mtps-mist/40 px-4 py-3">
          <p className="text-xs text-slate-600">
            Debe confirmar la lectura. Quedará registro con su usuario.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onConfirm()
            }}
            className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Registrando…' : 'Confirmar lectura'}
          </button>
        </div>
      </div>
    </div>
  )
}
