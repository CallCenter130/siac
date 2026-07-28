import { useMemo, useState } from 'react'
import { ROADMAP, ROADMAP_ACTUALIZADO, type RoadmapEstado } from '../roadmap'

const ESTADO_LABEL: Record<RoadmapEstado, string> = {
  hecho: 'Hecho',
  'en-progreso': 'En progreso',
  pendiente: 'Pendiente',
  diferido: 'Diferido',
  opcional: 'Opcional',
}

const ESTADO_CLASS: Record<RoadmapEstado, string> = {
  hecho: 'bg-emerald-100 text-emerald-800',
  'en-progreso': 'bg-sky-100 text-sky-800',
  pendiente: 'bg-slate-100 text-slate-600',
  diferido: 'bg-amber-100 text-amber-800',
  opcional: 'bg-purple-100 text-purple-800',
}

function EstadoBadge({ estado }: { estado: RoadmapEstado }) {
  return (
    <span className={`inline-block shrink-0 rounded px-2 py-0.5 text-xs font-medium ${ESTADO_CLASS[estado]}`}>
      {ESTADO_LABEL[estado]}
    </span>
  )
}

export function RoadmapPanel() {
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({ F0: true })

  const totales = useMemo(() => {
    let hechas = 0
    let total = 0
    for (const fase of ROADMAP) {
      for (const t of fase.tareas) {
        total += 1
        if (t.estado === 'hecho') hechas += 1
      }
    }
    return { hechas, total, pct: total ? Math.round((hechas / total) * 100) : 0 }
  }, [])

  function toggle(id: string) {
    setAbiertas((a) => ({ ...a, [id]: !a[id] }))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Roadmap SIAC</h2>
          <p className="text-sm text-slate-600">
            Plan completo por fases — estado real del sistema, sin tener que preguntar. Última actualización:{' '}
            {ROADMAP_ACTUALIZADO}.
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-mtps-navy">{totales.pct}%</p>
          <p className="text-xs text-slate-500">
            {totales.hechas} de {totales.total} tareas hechas
          </p>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-mtps-navy transition-all" style={{ width: `${totales.pct}%` }} />
      </div>

      <div className="space-y-3">
        {ROADMAP.map((fase) => {
          const hechas = fase.tareas.filter((t) => t.estado === 'hecho').length
          const total = fase.tareas.length
          const pct = total ? Math.round((hechas / total) * 100) : 0
          const abierta = !!abiertas[fase.id]
          return (
            <div key={fase.id} className="overflow-hidden rounded border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => toggle(fase.id)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50"
              >
                <div>
                  <p className="font-bold text-mtps-navy">
                    <span className="mr-2 inline-block w-4 text-slate-400">{abierta ? '▾' : '▸'}</span>
                    {fase.nombre}
                  </p>
                  <p className="ml-6 text-xs text-slate-500">{fase.resumen}</p>
                </div>
                <div className="ml-6 flex items-center gap-2 sm:ml-0">
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${pct === 100 ? 'bg-emerald-500' : 'bg-mtps-navy'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="whitespace-nowrap text-xs font-medium text-slate-500">
                    {hechas}/{total}
                  </span>
                </div>
              </button>
              {abierta ? (
                <div className="border-t border-slate-100">
                  <table className="min-w-full text-left text-sm">
                    <tbody>
                      {fase.tareas.map((t) => (
                        <tr key={t.id} className="border-t border-slate-100 align-top first:border-t-0">
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-slate-500">{t.id}</td>
                          <td className="px-3 py-2 text-sm text-slate-800">
                            {t.tarea}
                            {t.detalle ? <div className="mt-0.5 text-xs text-slate-500">{t.detalle}</div> : null}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <EstadoBadge estado={t.estado} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <p className="text-xs text-slate-400">
        Fuente: <code>docs/13-plan-de-trabajo.md</code> + <code>docs/TRACKING-F0.md</code> (evidencia técnica
        detallada por tarea).
      </p>
    </div>
  )
}
