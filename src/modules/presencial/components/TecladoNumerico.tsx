type TecladoNumericoProps = {
  onDigito: (d: string) => void
  onBorrar: () => void
  onLimpiar: () => void
  onEnter: () => void
  disabled?: boolean
  /** Deshabilita Enter (p. ej. DUI vacío). */
  enterDisabled?: boolean
}

const FILAS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['borrar', '0', 'enter'],
] as const

/**
 * Teclado táctil del kiosco (digitación de DUI sin teclado físico del SO).
 * El lector PDF417 sigue escribiendo en el input oculto / enfocado.
 */
export function TecladoNumerico({
  onDigito,
  onBorrar,
  onLimpiar,
  onEnter,
  disabled,
  enterDisabled,
}: TecladoNumericoProps) {
  return (
    <div className="select-none" aria-label="Teclado numérico">
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          disabled={disabled}
          onClick={onLimpiar}
          className="rounded px-3 py-1 text-sm font-medium text-slate-600 underline disabled:opacity-40"
        >
          Limpiar
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {FILAS.flat().map((tecla) => {
          if (tecla === 'borrar') {
            return (
              <button
                key={tecla}
                type="button"
                disabled={disabled}
                onClick={onBorrar}
                className="rounded-lg border border-mtps-line bg-slate-100 py-4 text-lg font-semibold text-mtps-navy active:bg-slate-200 disabled:opacity-40"
                aria-label="Borrar"
              >
                ⌫
              </button>
            )
          }
          if (tecla === 'enter') {
            return (
              <button
                key={tecla}
                type="button"
                disabled={disabled || enterDisabled}
                onClick={onEnter}
                className="rounded-lg bg-mtps-navy py-4 text-base font-bold text-white active:bg-mtps-navy-mid disabled:opacity-40"
              >
                OK
              </button>
            )
          }
          return (
            <button
              key={tecla}
              type="button"
              disabled={disabled}
              onClick={() => onDigito(tecla)}
              className="rounded-lg border border-mtps-line bg-mtps-paper py-4 font-display text-2xl font-bold text-mtps-navy shadow-sm active:bg-mtps-mist disabled:opacity-40"
            >
              {tecla}
            </button>
          )
        })}
      </div>
    </div>
  )
}
