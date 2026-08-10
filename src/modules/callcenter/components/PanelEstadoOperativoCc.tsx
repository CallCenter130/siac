import { normalizarTelefonoCc } from '../lib/identidadCc'
import { metaFaseLlamada, type EstadoLlamadaCc } from '../lib/faseLlamadaCc'

type Props = {
  llamada: EstadoLlamadaCc
  onMarcarAtendiendo?: () => void
}

/**
 * Compacto para columna derecha (espacio sobre «Mis registros»).
 * Estado de llamada + leyenda de estados al cerrar captura.
 */
export function PanelEstadoOperativoCc({ llamada, onMarcarAtendiendo }: Props) {
  const fase = metaFaseLlamada(llamada.fase || 'DISPONIBLE')
  const tel =
    normalizarTelefonoCc(llamada.telefono) || llamada.telefono.trim() || ''

  return (
    <div className="grid shrink-0 gap-2">
      <div
        role="status"
        aria-live="assertive"
        className={`rounded-lg border-2 px-2.5 py-2 ${fase.className} ${
          fase.pulse ? 'animate-pulse ring-2 ring-amber-300/70' : ''
        }`}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
          Estado de la llamada
        </p>
        <p className="text-sm font-bold leading-tight">{fase.label}</p>
        <p className="mt-0.5 text-[10px] leading-snug opacity-90">{fase.hint}</p>
        {llamada.enCurso && tel ? (
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{tel}</p>
        ) : null}
        {llamada.fase === 'ENTRANTE' && onMarcarAtendiendo ? (
          <button
            type="button"
            className="mt-1.5 w-full rounded-md bg-amber-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-950"
            onClick={onMarcarAtendiendo}
          >
            Estoy atendiendo
          </button>
        ) : null}
      </div>

      <div className="rounded-lg border border-mtps-line bg-white px-2.5 py-2 text-[10px] leading-snug text-slate-600">
        <p className="font-semibold uppercase tracking-wide text-mtps-navy/70">
          Estados al cerrar captura
        </p>
        <ul className="mt-1 space-y-0.5">
          <li>
            <span className="font-semibold text-slate-800">Cerrada</span> — atendida
            (default)
          </li>
          <li>
            <span className="font-semibold text-amber-900">Abierta</span> — sigue en oficina
          </li>
          <li>
            <span className="font-semibold text-sky-900">Derivada presencial</span> — cita +
            correo
          </li>
          <li>
            <span className="font-semibold text-slate-700">En proceso</span> — manual del
            agente
          </li>
        </ul>
      </div>
    </div>
  )
}
