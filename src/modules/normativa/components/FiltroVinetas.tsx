import type { FuenteFiltro } from '../lib/parseCodigoTrabajo'

type Opcion = { id: FuenteFiltro; label: string }

export function FiltroVinetas({
  opciones,
  valor,
  onChange,
  ariaLabel,
}: {
  opciones: Opcion[]
  valor: FuenteFiltro
  onChange: (id: FuenteFiltro) => void
  ariaLabel: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="mb-2 flex flex-wrap items-center text-[12.5px] leading-none text-black"
    >
      {opciones.map((f, i) => {
        const on = valor === f.id
        return (
          <span key={f.id} className="inline-flex items-center">
            {i > 0 ? (
              <span className="px-1.5 font-normal text-black/40" aria-hidden>
                |
              </span>
            ) : null}
            <button
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(f.id)}
              className={`rounded-sm px-0.5 py-0.5 text-black ${
                on ? 'font-bold underline decoration-2 underline-offset-4' : 'font-medium hover:underline'
              }`}
            >
              {f.label}
            </button>
          </span>
        )
      })}
    </div>
  )
}
