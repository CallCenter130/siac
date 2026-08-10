import { useCallback, useEffect, useState } from 'react'
import { fetchGestionesCcPorKey, type GestionCcDoc } from '../api/gestionesCc'

type Props = {
  keyAtus: string
  refreshToken?: number
  /** Compacto bajo Bridge DMS (columna izquierda). */
  compact?: boolean
  /** Máximo de gestiones a mostrar (default 5 compact / 25 normal). */
  maxItems?: number
}

export function PanelHistorialCc({
  keyAtus,
  refreshToken = 0,
  compact = false,
  maxItems,
}: Props) {
  const [items, setItems] = useState<GestionCcDoc[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const limit = maxItems ?? (compact ? 5 : 25)

  const load = useCallback(async () => {
    const key = keyAtus.trim().toUpperCase()
    if (!key) {
      setItems([])
      return
    }
    setLoading(true)
    setErr(null)
    try {
      setItems(await fetchGestionesCcPorKey(key, limit))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [keyAtus, limit])

  useEffect(() => {
    void load()
  }, [load, refreshToken])

  return (
    <div
      className={`flex flex-col border-mtps-line bg-white ${
        compact
          ? 'min-h-0 border-0'
          : 'h-full border border-mtps-line'
      }`}
    >
      <div className="border-b border-mtps-line px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
          Historial ciudadano
        </p>
        <p className="truncate font-mono text-[11px] text-slate-500">
          {keyAtus || 'Identifique al ciudadano'}
        </p>
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto p-2 ${compact ? 'max-h-48' : ''}`}>
        {!keyAtus ? (
          <p className="px-1 py-3 text-xs text-slate-500">
            Identifique al ciudadano en la captura para ver gestiones previas del 130.
          </p>
        ) : loading ? (
          <p className="text-xs text-slate-500">Cargando…</p>
        ) : err ? (
          <p className="border border-red-200 bg-red-50 px-2 py-2 text-xs text-red-900">{err}</p>
        ) : items.length === 0 ? (
          <p className="px-1 py-3 text-xs text-slate-500">Sin gestiones CC para esta KEY.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((g) => (
              <li
                key={g.gestionId}
                className="rounded border border-mtps-line bg-mtps-mist/20 px-2 py-2 text-xs"
              >
                <p className="font-semibold text-mtps-navy">
                  {g.tipoServicio}
                  {g.prioridad === 'URGENTE' ? ' · URGENTE' : ''}
                </p>
                <p className="text-slate-500">
                  {g.estado} · {g.canal}
                </p>
                <p className="text-slate-500">
                  {g.registradoEn.slice(0, 16).replace('T', ' ')}
                </p>
                <p className={`mt-1 text-mtps-ink/90 ${compact ? 'line-clamp-2' : 'line-clamp-3'}`}>
                  {g.comentarioUsuario}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
