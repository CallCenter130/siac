import type { ServicioDisponible } from '../hooks/useCatalogoPresencial'

type BotoneraServiciosProps = {
  servicios: ServicioDisponible[]
  loading?: boolean
  error?: string | null
  disabled?: boolean
  /** true = leyenda «destino tras registro»; false = turno directo */
  requiereRegistro?: boolean
  leyendaRegistro?: string
  leyendaDirecto?: string
  emptyMessage?: string
  onSelect: (servicio: ServicioDisponible) => void
}

/**
 * Botonera de servicios del kiosco / ATUS-SIAC.
 * Extraída de KioscoPage para reutilizar en recepción ATUS.
 */
export function BotoneraServicios({
  servicios,
  loading,
  error,
  disabled,
  requiereRegistro = false,
  leyendaRegistro = 'Destino tras registro · mismo número',
  leyendaDirecto = 'Turno directo a esta cola',
  emptyMessage = 'Esta sede aún no tiene servicios disponibles.',
  onSelect,
}: BotoneraServiciosProps) {
  if (loading) {
    return <p className="text-sm text-slate-500">Cargando servicios…</p>
  }
  if (error) {
    return (
      <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>
    )
  }
  if (!servicios.length) {
    return (
      <div className="siac-form-panel">
        <p className="text-sm text-slate-600">{emptyMessage}</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {servicios.map((s) => (
        <button
          key={s.servicioId}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(s)}
          className="rounded-lg border border-mtps-line bg-mtps-paper p-5 text-left shadow-sm transition hover:border-mtps-navy hover:shadow disabled:opacity-50"
        >
          <p className="text-xl font-semibold text-mtps-navy">{s.nombre}</p>
          {s.descripcion ? <p className="mt-1 text-sm text-slate-600">{s.descripcion}</p> : null}
          <p className="mt-2 text-xs uppercase tracking-wide text-slate-400">
            {s.cola.nombre}
            {s.cola.zonaLabel ? ` · ${s.cola.zonaLabel}` : ''}
          </p>
          {requiereRegistro ? (
            <p className="mt-2 text-xs font-medium text-amber-800">{leyendaRegistro}</p>
          ) : (
            <p className="mt-2 text-xs font-medium text-emerald-800">{leyendaDirecto}</p>
          )}
        </button>
      ))}
    </div>
  )
}
