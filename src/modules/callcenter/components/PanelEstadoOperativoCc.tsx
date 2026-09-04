import { normalizarTelefonoCc } from '../lib/identidadCc'
import { metaFaseLlamada, type EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'
import { correosDeEstadoCierre } from '../lib/correosPorEstadoCierreCc'

type Props = {
  llamada: EstadoLlamadaCc
  onMarcarAtendiendo?: () => void
}

/**
 * Compacto para columna derecha (espacio sobre «Mis registros»).
 * Estado de llamada + leyenda de estados al cerrar captura (correos: cuándo / a quién / qué).
 */
export function PanelEstadoOperativoCc({ llamada, onMarcarAtendiendo }: Props) {
  const fase = metaFaseLlamada(llamada.fase || 'DISPONIBLE')
  const tel =
    normalizarTelefonoCc(llamada.telefono) || llamada.telefono.trim() || ''
  const { opciones: estadosCierre } = useEstadosCierreCc()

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
        <p className="mt-0.5 text-[9px] text-slate-500">
          Correos automáticos al finalizar (cuándo · a quién · qué)
        </p>
        <ul className="mt-1.5 space-y-2">
          {estadosCierre.map((e) => {
            const mail = correosDeEstadoCierre(e.codigo)
            return (
              <li
                key={e.codigo}
                className="rounded border border-slate-100 bg-slate-50/80 px-1.5 py-1"
              >
                <p className="font-semibold text-slate-800">
                  {e.label}
                  <span className="ml-1 font-mono text-[9px] font-normal text-slate-400">
                    {e.codigo}
                  </span>
                </p>
                {e.descripcion ? (
                  <p className="text-[9px] text-slate-500">{e.descripcion}</p>
                ) : null}
                {mail ? (
                  <dl className="mt-1 space-y-0.5 text-[9px] leading-snug text-slate-700">
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">Cuándo: </dt>
                      <dd className="inline">{mail.cuando}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">A quién: </dt>
                      <dd className="inline">{mail.aQuien}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">Qué: </dt>
                      <dd className="inline">{mail.que}</dd>
                    </div>
                  </dl>
                ) : null}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
