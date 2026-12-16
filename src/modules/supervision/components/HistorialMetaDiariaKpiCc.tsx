/**
 * KPI semanal — «Meta diaria registrada por día»: la meta que debía alcanzar cada colaborador cada día,
 * tal como quedó guardada al cierre de ese día (inmutable). Hoy se muestra en vivo.
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { etiquetaDiaCorto } from '@/modules/callcenter/lib/informeSemanalCc'
import {
  ETIQUETA_ESTADO_DIA_META_CC,
  estadoDiaMetaCc,
  etiquetaOrigenCierreCc,
  idAgenteMetaCc,
  type AgenteMetaCerradaCc,
  type DiaMetaCerradaCc,
} from '@/modules/callcenter/lib/kpiMetaDiariaCc'

export function HistorialMetaDiariaKpiCc(props: {
  fechas: readonly string[]
  hoy: string
  dias: ReadonlyMap<string, DiaMetaCerradaCc>
  agentes: ReadonlyMap<string, AgenteMetaCerradaCc>
  colaboradores: ReadonlyArray<{ email: string; nombre: string }>
  metaVigenteDia: number
  cargado: boolean
  cerradosAhora: readonly string[]
}) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const { fechas, hoy, dias, agentes, colaboradores, metaVigenteDia } = props
  const cerrados = new Set(dias.keys())
  const visibles = fechas.filter((f) => f <= hoy)
  const cols = colaboradores.map((c) => ({ ...c, email: c.email.trim().toLowerCase() }))
  return (
    <section className="border border-mtps-line bg-white" aria-label="Meta diaria registrada por día">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
        <span>Meta diaria registrada por día (historial de cierre)</span>
        <span className="font-normal normal-case text-slate-600">
          Cada día se guarda al terminar (después de las 23:59 SV) y ya no cambia.
        </span>
      </div>
      <p className="border-b border-mtps-line/60 px-3 py-1.5 text-[11px] text-slate-600">
        Los días pasados muestran la meta que regía ese día, guardada al cierre. Si un día pasado no tiene
        registro se indica «Sin registro · calculada con valores vigentes». Hoy se muestra en vivo y se guarda
        al cierre del día. Un recálculo posterior no modifica el historial.
        {props.cerradosAhora.length
          ? ` Se cerraron ahora por respaldo: ${props.cerradosAhora.join(', ')}.`
          : ''}
      </p>
      {!props.cargado ? (
        <p className="px-3 py-3 text-sm text-slate-500">Cargando historial…</p>
      ) : visibles.length === 0 ? (
        <p className="px-3 py-3 text-sm text-slate-500">Sin días en el rango.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
              <tr className="border-b border-mtps-line">
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Meta del día</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2">Ventana / insumos</th>
                {cols.map((c) => (
                  <th key={c.email} className="px-3 py-2 text-right" title={c.email}>
                    {nombreColaborador({ email: c.email, nombreGuardado: c.nombre })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => {
                const est = estadoDiaMetaCc(f, hoy, cerrados)
                const d = dias.get(f)
                const metaDia = est === 'registrada' && d ? d.metaDia : metaVigenteDia
                return (
                  <tr key={f} className={`border-b border-mtps-line/60 ${est === 'sin_registro' ? 'bg-amber-50/50' : ''}`}>
                    <td className="px-3 py-2 font-medium tabular-nums">{etiquetaDiaCorto(f)}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-mtps-navy">{metaDia}</td>
                    <td className="px-3 py-2">
                      {est === 'registrada' && d ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-900">
                          {ETIQUETA_ESTADO_DIA_META_CC.registrada} · {etiquetaOrigenCierreCc(d.origen, d.cerradoTarde)}
                        </span>
                      ) : est === 'hoy_en_vivo' ? (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-900">
                          {ETIQUETA_ESTADO_DIA_META_CC.hoy_en_vivo}
                        </span>
                      ) : (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-950">
                          {ETIQUETA_ESTADO_DIA_META_CC.sin_registro}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {d
                        ? `${d.insumos?.descripcionVentana || ''} · ${d.insumos?.fuente || ''} · divisor ${d.insumos?.agentesActivos ?? '—'} · piso ${d.insumos?.pisoGestionesDia ?? '—'}`
                        : '—'}
                    </td>
                    {cols.map((c) => {
                      if (est === 'registrada' && d) {
                        const a = agentes.get(idAgenteMetaCc(f, c.email))
                        const v = a ? a.metaAjustadaDia : d.metaDia
                        return (
                          <td key={c.email} className="px-3 py-2 text-right tabular-nums" title={a && a.minutosNoLinea > 0 ? `${a.minutosNoLinea} min fuera de línea · ${a.gestiones} gestiones` : undefined}>
                            {v}
                            {a ? <span className="text-slate-400"> / {a.gestiones}</span> : null}
                          </td>
                        )
                      }
                      return (
                        <td key={c.email} className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {metaVigenteDia}*
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="px-3 py-1.5 text-[11px] text-slate-500">
            Columnas por colaborador: meta ajustada del día / gestiones de ese día. * Valor vigente (hoy en vivo o día sin registro).
          </p>
        </div>
      )}
    </section>
  )
}
