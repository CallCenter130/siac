import { useId } from 'react'
import { useColasActivas, useSedesActivas } from '../hooks/useCatalogoPresencial'

type SelectorSedeColaProps = {
  sedeId: string
  colaId?: string
  onSede: (sedeId: string) => void
  onCola?: (colaId: string) => void
  /** Limita las opciones al alcance del usuario (`sedeIds`/`colaIds` del perfil). Vacío = sin límite. */
  sedesPermitidas?: string[]
  colasPermitidas?: string[]
  conCola?: boolean
}

/**
 * Selección manual de sede/cola para kiosco y ventanilla.
 *
 * Es el puente mientras `DEVICE_GATE_ENABLED=false`: en preproducción cada kiosco llegará
 * vinculado por `?d=` a un dispositivo con su sede, y esto pasa a ser solo un respaldo.
 * La TV no lo usa: se ubica por zona (edificio + nivel), no por cola (doc 23 §9.4).
 */
export function SelectorSedeCola({
  sedeId,
  colaId = '',
  onSede,
  onCola,
  sedesPermitidas,
  colasPermitidas,
  conCola = true,
}: SelectorSedeColaProps) {
  const instanceId = useId()
  const { sedes, loading: sedesLoading, error: sedesError } = useSedesActivas()
  const { colas, loading: colasLoading } = useColasActivas(conCola ? sedeId : '')

  const sedesVisibles = sedesPermitidas?.length
    ? sedes.filter((s) => sedesPermitidas.includes(s.sedeId))
    : sedes
  const colasVisibles = colasPermitidas?.length
    ? colas.filter((c) => colasPermitidas.includes(c.colaId))
    : colas

  const selectClass = 'rounded border border-slate-300 bg-white px-2 py-1.5 text-sm'
  const labelClass = 'siac-field-label'

  return (
    <div className="flex flex-wrap items-end gap-3">
      {sedesError ? <p className="w-full text-xs text-red-700">{sedesError}</p> : null}
      <label className="text-sm">
        <span className={labelClass}>Sede</span>
        <select id={`${instanceId}-sedeid`} name={`${instanceId}-sedeid`}
          className={selectClass}
          value={sedeId}
          onChange={(e) => {
            onSede(e.target.value)
            onCola?.('')
          }}
          disabled={sedesLoading}
        >
          <option value="">{sedesLoading ? 'Cargando…' : 'Selecciona una sede'}</option>
          {sedesVisibles.map((s) => (
            <option key={s.sedeId} value={s.sedeId}>
              {s.nombre}
            </option>
          ))}
        </select>
      </label>

      {conCola && onCola ? (
        <label className="text-sm">
          <span className={labelClass}>Cola</span>
          <select id={`${instanceId}-colaid`} name={`${instanceId}-colaid`}
            className={selectClass}
            value={colaId}
            onChange={(e) => onCola(e.target.value)}
            disabled={!sedeId || colasLoading}
          >
            <option value="">{colasLoading ? 'Cargando…' : 'Selecciona una cola'}</option>
            {colasVisibles.map((c) => (
              <option key={c.colaId} value={c.colaId}>
                {c.nombre} ({c.prefijoTicket})
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  )
}
