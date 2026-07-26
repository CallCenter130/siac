import type { ListaMaestraDoc, ListasMeta } from '@/types/siac'
import { EstadoLabel } from './EstadoLabel'

type ListasPanelProps = {
  meta: ListasMeta | null
  listas: ListaMaestraDoc[]
  loading: boolean
  error: string | null
  onReload: () => void
}

export function ListasPanel({ meta, listas, loading, error, onReload }: ListasPanelProps) {
  if (loading) {
    return <p className="text-sm text-slate-500">Cargando listas…</p>
  }
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" className="mt-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  const categorias = Array.from(new Set(listas.map((l) => l.codCategoria))).sort()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <div>
          <p>
            Versión publicada: <strong>{meta?.version ?? '—'}</strong>
          </p>
          <p className="text-slate-600">
            {meta?.publishedAt ? `Última: ${meta.publishedAt}` : 'Sin publicación'}
            {meta?.publishedBy ? ` · ${meta.publishedBy}` : ''}
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-emerald-700 hover:underline">
          Actualizar
        </button>
      </div>

      <p className="text-sm text-slate-600">
        {listas.length} ítems en Firestore · categorías: {categorias.join(', ') || '—'}
      </p>

      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Categoría</th>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Lista</th>
              <th className="px-3 py-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {listas
              .slice()
              .sort(
                (a, b) =>
                  a.codCategoria.localeCompare(b.codCategoria) || a.orden - b.orden,
              )
              .map((row) => (
                <tr key={`${row.codCategoria}_${row.codLista}`} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono text-xs">{row.codCategoria}</td>
                  <td className="px-3 py-2 font-mono text-xs">{row.codLista}</td>
                  <td className="px-3 py-2">{row.lista}</td>
                  <td className="px-3 py-2">
                    <EstadoLabel activo={row.activo} />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Edición en Sheet <code>SIAC_LISTAS_MAESTRAS</code>. Publicar: GAS →{' '}
        <code>publicarListasMaestras</code> (doc 26).
      </p>
    </div>
  )
}
