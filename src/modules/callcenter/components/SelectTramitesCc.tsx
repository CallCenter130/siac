import { useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type Props = {
  label: string
  tramites: string[]
  /** Códigos LIST_TRAM (mismo orden que tramites). Opcional en lecturas legacy. */
  tramitesCod?: string[]
  opciones: ListaMaestraDoc[]
  max?: number
  onChange: (tramites: string[], tramitesCod: string[]) => void
}

/**
 * Multi-select de trámites con filtro (LIST_TRAM / catálogo CC).
 * Persiste nombre + código para resolver oficina (LIST_TRAM → LIST_DIREC).
 */
export function SelectTramitesCc({
  label,
  tramites,
  tramitesCod = [],
  opciones,
  max = 5,
  onChange,
}: Props) {
  const [q, setQ] = useState('')
  const codes = useMemo(() => {
    const out = [...tramitesCod]
    while (out.length < tramites.length) out.push('')
    return out.slice(0, tramites.length)
  }, [tramites, tramitesCod])

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const base = opciones.filter((o) => o.activo !== false)
    if (!needle) return base.slice(0, 12)
    return base
      .filter(
        (o) =>
          o.lista.toLowerCase().includes(needle) ||
          o.codLista.toLowerCase().includes(needle)
      )
      .slice(0, 12)
  }, [opciones, q])

  function add(nombre: string, cod: string) {
    const n = nombre.trim().toUpperCase()
    const c = cod.trim().toUpperCase()
    if (!n) return
    if (tramites.map((t) => t.toUpperCase()).includes(n)) {
      setQ('')
      return
    }
    if (tramites.length >= max) return
    onChange([...tramites, n], [...codes, c])
    setQ('')
  }

  function remove(idx: number) {
    onChange(
      tramites.filter((_, i) => i !== idx),
      codes.filter((_, i) => i !== idx)
    )
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        <span className="siac-field-label">{label}</span>
        <input
          className={field}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (filtradas[0]) add(filtradas[0].lista, filtradas[0].codLista)
              else if (q.trim()) add(q, '')
            }
          }}
          placeholder={
            opciones.length
              ? 'Buscar trámite (escriba 2+ letras)…'
              : 'Escriba trámite y Enter (catálogo LIST_TRAM vacío)'
          }
          disabled={tramites.length >= max}
        />
      </label>
      {q.trim().length >= 1 && filtradas.length > 0 ? (
        <ul className="max-h-40 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
          {filtradas.map((o) => (
            <li key={`${o.codCategoria}_${o.codLista}`}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                onClick={() => add(o.lista, o.codLista)}
              >
                <span className="font-medium">{o.lista}</span>
                <span className="ml-2 font-mono text-[10px] text-slate-500">
                  {o.codLista}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {tramites.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {tramites.map((t, i) => (
            <li
              key={`${t}-${i}`}
              className="inline-flex items-center gap-1 rounded-full border border-mtps-navy/30 bg-mtps-mist/40 px-2.5 py-0.5 text-xs"
            >
              {t}
              {codes[i] ? (
                <span className="font-mono text-[10px] text-slate-500">({codes[i]})</span>
              ) : null}
              <button
                type="button"
                className="font-bold text-slate-500 hover:text-red-700"
                aria-label={`Quitar ${t}`}
                onClick={() => remove(i)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-slate-500">Ningún trámite seleccionado (máx. {max}).</p>
      )}
    </div>
  )
}
