import { useEffect, useState } from 'react'
import { fetchTimelineCiudadano, type TimelineEvento } from '../api/timeline'

type Props = {
  keyAtus: string | undefined
}

function etiquetaTipo(t: TimelineEvento['tipo']): string {
  if (t === 'TURNO') return 'STT'
  if (t === 'GESTION') return 'ATUS'
  return 'CASO'
}

function fmtTs(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('es-SV', {
      dateStyle: 'short',
      timeStyle: 'short',
    })
  } catch {
    return iso
  }
}

/** Historial unificado del ciudadano (F1.3). */
export function TimelineCiudadano({ keyAtus }: Props) {
  const [items, setItems] = useState<TimelineEvento[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = keyAtus?.trim()
    if (!id) {
      setItems([])
      setError(null)
      return
    }
    let cancel = false
    setLoading(true)
    setError(null)
    void fetchTimelineCiudadano(id)
      .then((rows) => {
        if (!cancel) setItems(rows)
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : 'No se pudo cargar el historial')
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })
    return () => {
      cancel = true
    }
  }, [keyAtus])

  if (!keyAtus?.trim()) {
    return (
      <p className="text-sm text-slate-500">Identifique al visitante para ver su historial.</p>
    )
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando historial…</p>
  }

  if (error) {
    return <p className="text-sm text-amber-800">{error}</p>
  }

  if (!items.length) {
    return (
      <p className="text-sm text-slate-500">
        Sin turnos, gestiones ni casos registrados para {keyAtus}.
      </p>
    )
  }

  return (
    <ul className="max-h-72 space-y-2 overflow-y-auto">
      {items.map((e) => (
        <li
          key={e.id}
          className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold text-mtps-ink">{e.titulo}</span>
            <span className="text-[11px] tabular-nums text-slate-500">{fmtTs(e.ts)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
            <span className="rounded bg-mtps-navy/10 px-1.5 py-0.5 text-mtps-navy">
              {etiquetaTipo(e.tipo)}
            </span>
            {e.estado ? (
              <span className="rounded bg-white px-1.5 py-0.5 text-slate-600 ring-1 ring-slate-200">
                {e.estado}
              </span>
            ) : null}
          </div>
          {e.detalle ? <p className="mt-1 text-xs text-slate-600">{e.detalle}</p> : null}
        </li>
      ))}
    </ul>
  )
}
