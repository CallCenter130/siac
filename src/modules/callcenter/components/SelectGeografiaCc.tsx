import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ListaMaestraDoc } from '../../../types/siac'
import {
  agruparDistritosCc,
  distritosCcDesdeListas,
  etiquetaGeoVinculo,
  filtrarDistritosCc,
  type GeoDistritoCc,
  type GeoVinculoCc,
} from '../lib/geografiaCc'

const fieldDefault =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

export type { GeoVinculoCc }

type Props = {
  value: string
  vinculo?: GeoVinculoCc | null
  onChange: (distrito: string, vinculo?: GeoVinculoCc) => void
  listas: ListaMaestraDoc[] | undefined
  label?: string
  required?: boolean
  className?: string
  fieldClassName?: string
}

/**
 * Distrito con búsqueda agrupada: Departamento → Municipio → Distrito.
 * UX: al posicionarse abre la lista; al elegir se cierra.
 * Scroll: línea 1 departamento sticky; línea 2 municipio sticky debajo (se sustituye
 * al pasar al siguiente municipio / departamento).
 * Al guardar gestiones usar geoId + nombre corto (ver geografiaCc.ts).
 */
export function SelectGeografiaCc({
  value,
  vinculo = null,
  onChange,
  listas,
  label = 'Distrito *',
  required = false,
  className = '',
  fieldClassName = fieldDefault,
}: Props) {
  const fieldId = useId()
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const distritos = useMemo(() => distritosCcDesdeListas(listas), [listas])
  const catalogoSv = distritos.length > 0 && distritos[0]?.catalogoSv === true

  useEffect(() => {
    if (!value) setQ('')
  }, [value])

  const filtrados = useMemo(() => filtrarDistritosCc(distritos, q), [distritos, q])
  const grupos = useMemo(
    () => (catalogoSv ? agruparDistritosCc(filtrados) : []),
    [catalogoSv, filtrados]
  )

  function emitir(item: GeoDistritoCc) {
    const vinculoOut: GeoVinculoCc = {
      geoId: item.geoId,
      distrito: item.distrito,
      municipio: item.municipio,
      departamento: item.departamento,
      regionIso: item.regionIso,
      labelLista: item.labelLista,
    }
    onChange(item.distrito, item.catalogoSv ? vinculoOut : undefined)
    setQ('')
    setAbierto(false)
    inputRef.current?.blur()
  }

  function limpiar() {
    onChange('', undefined)
    setQ('')
    setAbierto(false)
  }

  const mostrarSugerencias = abierto && !value
  const subtituloSeleccion = vinculo
    ? [vinculo.municipio, vinculo.departamento].filter(Boolean).join(' · ')
    : ''

  return (
    <div className={`space-y-1.5 text-sm ${className}`}>
      <span className="siac-field-label">{label}</span>
      {value ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className="inline-flex max-w-full flex-col gap-0.5 rounded-full border border-mtps-navy/30 bg-mtps-mist/40 px-2.5 py-1 text-xs font-medium text-mtps-navy"
            title={vinculo?.geoId || etiquetaGeoVinculo(vinculo)}
          >
            <span className="flex items-center gap-1">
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
            {subtituloSeleccion ? (
              <span className="text-[10px] font-normal leading-tight text-slate-600">
                {subtituloSeleccion}
              </span>
            ) : null}
          </span>
          <button
            type="button"
            className="text-[11px] font-medium text-mtps-navy hover:underline"
            onClick={() => {
              setQ('')
              setAbierto(false)
              onChange('', undefined)
              window.setTimeout(() => inputRef.current?.focus(), 0)
            }}
          >
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <input id={fieldId} name={fieldId}
            ref={inputRef}
            className={fieldClassName}
            value={q}
            required={required && !value}
            onChange={(e) => {
              setQ(e.target.value)
              setAbierto(true)
            }}
            onFocus={() => setAbierto(true)}
            onBlur={() => {
              window.setTimeout(() => setAbierto(false), 150)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (filtrados[0]) emitir(filtrados[0])
              }
              if (e.key === 'Escape') {
                setAbierto(false)
                setQ('')
                inputRef.current?.blur()
              }
            }}
            placeholder={
              catalogoSv
                ? 'Posicione para ver la lista o escriba para filtrar…'
                : 'Posicione o filtre un distrito del catálogo…'
            }
            autoComplete="off"
          />
          {mostrarSugerencias && catalogoSv && grupos.length > 0 ? (
            <ul className="max-h-56 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
              {grupos.map((g) => (
                <li key={g.departamento}>
                  {/* Línea 1: departamento fijo al hacer scroll dentro de la lista */}
                  <p className="sticky top-0 z-20 border-b border-mtps-line bg-mtps-mist px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-mtps-navy shadow-sm">
                    {g.departamento}
                  </p>
                  {g.municipios.map((m) => (
                    <div key={`${g.departamento}|${m.municipio}`}>
                      {/* Línea 2: municipio fijo debajo del departamento; se sustituye al pasar al siguiente */}
                      <p className="sticky top-8 z-10 border-b border-slate-200 bg-slate-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-700 shadow-sm">
                        {m.municipio}
                      </p>
                      {m.distritos.map((d) => (
                        <button
                          key={d.geoId || d.distrito}
                          type="button"
                          className="block w-full border-b border-slate-100 px-3 py-2 text-left last:border-b-0 hover:bg-mtps-mist/50"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => emitir(d)}
                        >
                          <span className="font-medium text-mtps-ink">{d.distrito}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          ) : null}
          {mostrarSugerencias && !catalogoSv && filtrados.length > 0 ? (
            <ul className="max-h-44 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
              {filtrados.map((d) => (
                <li key={d.labelLista || d.distrito}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => emitir(d)}
                  >
                    <span className="font-medium">{d.labelLista || d.distrito}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {mostrarSugerencias && filtrados.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              {q.trim()
                ? 'Sin coincidencias en el catálogo. Elija un distrito de la lista.'
                : 'Catálogo de distritos vacío.'}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
