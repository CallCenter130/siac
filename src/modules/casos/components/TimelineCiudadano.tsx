import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchHistorialCiudadano, type TimelineEvento } from '../api/timeline'
import type { HistorialUnificado } from '@/modules/atus/lib/historialUnificado'

type Props = {
  keyAtus: string | undefined
}

function etiquetaTipo(t: TimelineEvento['tipo']): string {
  if (t === 'TURNO') return 'Turno'
  if (t === 'GESTION') return 'Gestión'
  return 'Caso'
}

function fmtTs(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('es-SV', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/El_Salvador',
    })
  } catch {
    return iso
  }
}

/** Historial unificado del ciudadano: SIAC + ATUS legado, con el origen de cada registro. */
export function TimelineCiudadano({ keyAtus }: Props) {
  const [items, setItems] = useState<TimelineEvento[]>([])
  const [atus, setAtus] = useState<HistorialUnificado['atus'] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  /** Solo el botón Actualizar salta la caché; cambiar de visitante no. */
  const forzarRef = useRef(false)

  const actualizar = useCallback(() => {
    forzarRef.current = true
    setRecarga((n) => n + 1)
  }, [])

  useEffect(() => {
    const id = keyAtus?.trim()
    if (!id) {
      setItems([])
      setAtus(null)
      setError(null)
      return
    }
    let cancel = false
    setLoading(true)
    setError(null)
    const forzar = forzarRef.current
    forzarRef.current = false
    void fetchHistorialCiudadano(id, { forzar })
      .then((r) => {
        if (cancel) return
        setItems(r.eventos as TimelineEvento[])
        setAtus(r.atus)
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
  }, [keyAtus, recarga])

  if (!keyAtus?.trim()) {
    return (
      <p className="text-sm text-slate-500">Identifique al visitante para ver su historial.</p>
    )
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando historial (SIAC y ATUS)…</p>
  }

  if (error) {
    return <p className="text-sm text-amber-800">{error}</p>
  }

  const nAtus = items.filter((e) => e.origen === 'ATUS').length
  const nSiac = items.length - nAtus

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {nSiac} en SIAC · {atus?.estado === 'ok' ? `${nAtus} en ATUS` : 'ATUS sin datos'}
          {atus?.truncado ? ` (ATUS: últimas ${nAtus} de ${atus.total})` : ''}
        </span>
        <button
          type="button"
          className="rounded border border-slate-200 px-2 py-0.5 font-semibold text-mtps-navy hover:bg-slate-50"
          onClick={actualizar}
        >
          Actualizar
        </button>
      </div>

      {atus?.aviso ? (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {atus.aviso}
        </p>
      ) : null}

      {!items.length ? (
        <p className="text-sm text-slate-500">
          Sin turnos, gestiones ni casos registrados para {keyAtus}.
        </p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {items.map((e) => (
            <li
              key={e.id}
              className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-mtps-ink">{e.titulo}</span>
                <span className="text-[11px] tabular-nums text-slate-500">
                  {e.ts ? fmtTs(e.ts) : e.fechaTexto || ''}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
                <span
                  className={
                    e.origen === 'ATUS'
                      ? 'rounded bg-amber-100 px-1.5 py-0.5 text-amber-900'
                      : 'rounded bg-mtps-navy/10 px-1.5 py-0.5 text-mtps-navy'
                  }
                  title={e.origen === 'ATUS' ? 'Registrado en el sistema ATUS' : 'Registrado en SIAC'}
                >
                  {e.origen}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 text-slate-600 ring-1 ring-slate-200">
                  {etiquetaTipo(e.tipo)}
                  {e.canal && e.canal !== e.origen ? ` · ${e.canal}` : ''}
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
      )}
    </div>
  )
}
