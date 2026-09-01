import { useEffect, useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import {
  opcionesListaConFallback,
  listasPorCategoria,
} from '@/modules/mantenimiento/lib/catalogoUnificado'
import { CC_CAT_DISTRITO, CC_DISTRITOS } from '../lib/catalogosCc'

const fieldDefault =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

export type GeoVinculoCc = {
  distrito: string
  municipio: string
  departamento: string
  label: string
}

type Props = {
  value: string
  onChange: (distritoLabel: string, vinculo?: GeoVinculoCc) => void
  listas: ListaMaestraDoc[] | undefined
  label?: string
  required?: boolean
  className?: string
  fieldClassName?: string
}

function metaDistrito(row: ListaMaestraDoc): { municipio: string; departamento: string } {
  const parts = (row.valorExtra || '').split('|')
  return {
    municipio: (parts[0] || '').trim(),
    departamento: (parts[1] || row.descripcion || '').trim(),
  }
}

function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/**
 * Distrito con búsqueda tipo trámite: al escribir muestra coincidencias y se elige una.
 * Municipio/departamento salen de valorExtra (sin mostrarlos).
 */
export function SelectGeografiaCc({
  value,
  onChange,
  listas,
  label = 'Distrito *',
  required = false,
  className = '',
  fieldClassName = fieldDefault,
}: Props) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)

  const opcDistritos = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_DISTRITO, CC_DISTRITOS),
    [listas]
  )
  const disRows = useMemo(
    () => listasPorCategoria(listas || [], CC_CAT_DISTRITO),
    [listas]
  )

  useEffect(() => {
    if (!value) setQ('')
  }, [value])

  const filtradas = useMemo(() => {
    const needle = normalizar(q)
    if (!needle) return opcDistritos.slice(0, 100)
    return opcDistritos
      .filter(
        (o) =>
          normalizar(o.label).includes(needle) ||
          normalizar(o.value).includes(needle)
      )
      .slice(0, 100)
  }, [opcDistritos, q])

  function emitir(labelDistrito: string) {
    const hit = disRows.find(
      (r) => r.lista === labelDistrito || r.descripcion === labelDistrito
    )
    if (hit) {
      const m = metaDistrito(hit)
      onChange(labelDistrito, {
        distrito: hit.descripcion || labelDistrito,
        municipio: m.municipio,
        departamento: m.departamento,
        label: hit.lista,
      })
    } else {
      onChange(labelDistrito, {
        distrito: labelDistrito,
        municipio: '',
        departamento: '',
        label: labelDistrito,
      })
    }
    setQ('')
    setAbierto(false)
  }

  function limpiar() {
    onChange('', undefined)
    setQ('')
    setAbierto(false)
  }

  const mostrarSugerencias = abierto && !value

  return (
    <div className={`space-y-1.5 text-sm ${className}`}>
      <span className="siac-field-label">{label}</span>
      {value ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-mtps-navy/30 bg-mtps-mist/40 px-2.5 py-1 text-xs font-medium text-mtps-navy">
            {value}
            <button
              type="button"
              className="font-bold text-slate-500 hover:text-red-700"
              aria-label={`Quitar ${value}`}
              onClick={limpiar}
            >
              ×
            </button>
          </span>
          <button
            type="button"
            className="text-[11px] font-medium text-mtps-navy hover:underline"
            onClick={() => {
              setQ('')
              setAbierto(true)
              onChange('', undefined)
            }}
          >
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <input
            className={fieldClassName}
            value={q}
            required={required && !value}
            onChange={(e) => {
              setQ(e.target.value)
              setAbierto(true)
            }}
            onFocus={() => setAbierto(true)}
            onBlur={() => {
              // Delay para permitir click en sugerencia
              window.setTimeout(() => setAbierto(false), 150)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (filtradas[0]) emitir(filtradas[0].label)
              }
              if (e.key === 'Escape') {
                setAbierto(false)
                setQ('')
              }
            }}
            placeholder={
              opcDistritos.length
                ? 'Escriba el distrito (enfoque para ver la lista)…'
                : 'Escriba distrito (catálogo vacío)'
            }
            autoComplete="off"
          />
          {mostrarSugerencias && filtradas.length > 0 ? (
            <ul className="max-h-44 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
              {filtradas.map((o) => (
                <li key={o.value}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => emitir(o.label)}
                  >
                    <span className="font-medium">{o.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {mostrarSugerencias && filtradas.length === 0 && q.trim().length >= 1 ? (
            <p className="text-[11px] text-slate-500">Sin coincidencias. Pruebe otra palabra.</p>
          ) : null}
        </>
      )}
    </div>
  )
}
