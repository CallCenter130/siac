import { evaluarCompletitud } from '../lib/completitudKb'
import type { KbFicha } from '@/types/conocimiento'
import { etiquetaEstadoKb } from '@/types/conocimiento'

type Props = {
  fichas: KbFicha[]
  dirNombre: (id: string) => string
  onOpen: (ficha: KbFicha) => void
}

export function CompletitudPanel({ fichas, dirNombre, onOpen }: Props) {
  if (!fichas.length) {
    return <p className="text-sm text-slate-500">Aún no hay fichas en tu alcance.</p>
  }

  const grupos = new Map<string, KbFicha[]>()
  for (const f of fichas) {
    const k = f.direccionId || '—'
    const list = grupos.get(k) || []
    list.push(f)
    grupos.set(k, list)
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Matriz §19: bloques obligatorios para enviar a revisión y publicar. Lo recomendado no
        bloquea, pero baja la calidad de la ficha en llamada.
      </p>
      {[...grupos.entries()].map(([dirId, list]) => {
        const evals = list.map((f) => ({ f, c: evaluarCompletitud(f) }))
        const listos = evals.filter((x) => x.c.listaParaPublicar).length
        return (
          <section key={dirId} className="overflow-x-auto rounded border border-mtps-line bg-white p-4">
            <h2 className="mb-2 text-sm font-semibold text-mtps-navy">
              {dirNombre(dirId)}{' '}
              <span className="font-normal text-slate-500">
                · {listos}/{list.length} listas para publicar
              </span>
            </h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-mtps-line text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Servicio</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 pr-3">Obligatorios</th>
                  <th className="py-2 pr-3">Falta</th>
                  <th className="py-2"> </th>
                </tr>
              </thead>
              <tbody>
                {evals.map(({ f, c }) => (
                  <tr key={f.servicioId} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-mtps-navy">{f.nombre}</td>
                    <td className="py-2 pr-3">{etiquetaEstadoKb(f.estado)}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={
                          c.pct === 100
                            ? 'font-semibold text-emerald-800'
                            : c.pct >= 50
                              ? 'text-amber-800'
                              : 'text-red-800'
                        }
                      >
                        {c.obligatoriosOk}/{c.obligatoriosTotal} ({c.pct}%)
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-600">
                      {c.items
                        .filter((i) => i.nivel === 'obligatorio' && !i.ok)
                        .map((i) => i.label)
                        .join('; ') || '—'}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        className="text-xs font-semibold text-mtps-navy underline"
                        onClick={() => onOpen(f)}
                      >
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}
