import type { CandidatoTelCc } from '../api/ciudadanosCc'

type Props = {
  telefono: string
  candidatos: CandidatoTelCc[]
  onElegir: (c: CandidatoTelCc) => void
  onCerrar: () => void
}

/** Modal multi-hit: varias fichas ATUS/SIAC para el mismo teléfono. */
export function ModalCandidatosTelCc({ telefono, candidatos, onElegir, onCerrar }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-tel-modal-title"
    >
      <div className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-lg border border-mtps-line bg-white shadow-lg">
        <div className="border-b border-mtps-line px-4 py-3">
          <h2 id="cc-tel-modal-title" className="text-sm font-semibold text-mtps-navy">
            Varias fichas para {telefono}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Elija la coincidencia correcta (KEY_ATUS documental ATUS).
          </p>
        </div>
        <ul className="max-h-[55vh] overflow-y-auto divide-y divide-mtps-line">
          {candidatos.map((c) => (
            <li key={c.keyAtus}>
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-mtps-mist/40"
                onClick={() => onElegir(c)}
              >
                <span className="text-sm font-semibold text-slate-900">{c.nombre || '—'}</span>
                <span className="font-mono text-xs text-mtps-navy">{c.keyAtus}</span>
                <span className="text-[11px] text-slate-500">
                  {c.tipoDoc}
                  {c.docNorm} · {c.fuente}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end border-t border-mtps-line px-4 py-2">
          <button
            type="button"
            className="rounded-lg border border-mtps-line px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-mtps-mist/30"
            onClick={onCerrar}
          >
            Cerrar (registrar manual / anónimo)
          </button>
        </div>
      </div>
    </div>
  )
}
