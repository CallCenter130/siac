type Props = {
  onDeAcuerdo: () => void
  onCancelar: () => void
}

/**
 * Confirmación al elegir CONMUTADOR + NO CONTESTA:
 * no hubo contacto → se limpian datos capturados por el agente.
 */
export function ModalNoContestaCc({ onDeAcuerdo, onCancelar }: Props) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-no-contesta-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-mtps-line bg-white shadow-xl">
        <div className="border-b border-mtps-line px-4 py-3">
          <h2 id="cc-no-contesta-title" className="text-sm font-semibold text-mtps-navy">
            No contesta
          </h2>
        </div>
        <div className="space-y-3 px-4 py-4 text-sm text-slate-700">
          <p>
            Los datos en el formulario se borrarán ya que la opción{' '}
            <strong>NO CONTESTA</strong> indica que no ha tenido contacto con el usuario.
          </p>
          <p className="text-[11px] leading-snug text-slate-500">
            Se conservarán el teléfono, el registro anónimo, el tipo de servicio, el tipo de
            llamada y los datos de sistema.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-mtps-line bg-mtps-mist/20 px-4 py-3">
          <button
            type="button"
            className="rounded-lg border border-mtps-line bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-50"
            onClick={onCancelar}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="rounded-lg bg-mtps-navy px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-mtps-navy-mid"
            onClick={onDeAcuerdo}
          >
            De acuerdo
          </button>
        </div>
      </div>
    </div>
  )
}
