import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { ModalFichaTramiteCc } from './ModalFichaTramiteCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

function foldBusqueda(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

type Props = {
  label: string
  tramites: string[]
  /** Códigos LIST_TRAM (mismo orden que tramites). Opcional en lecturas legacy. */
  tramitesCod?: string[]
  opciones: ListaMaestraDoc[]
  max?: number
  placeholder?: string
  emptyHint?: string
  catalogoVacioHint?: string
  /** Botones Trámite / Normativa (LIST_TRAM y motivos de consulta). */
  mostrarFichaTramite?: boolean
  /** Selección fija: oculta buscador y quitar, pero conserva Trámite / Normativa. */
  soloLectura?: boolean
  onChange: (tramites: string[], tramitesCod: string[]) => void
}

/**
 * Multi-select de trámites con filtro (LIST_TRAM / catálogo CC).
 * UX acordada: al posicionarse abre la lista; al elegir una opción se cierra;
 * hay que volver a enfocar el campo para agregar otra.
 * Persiste nombre + código para resolver oficina (LIST_TRAM → LIST_DIREC).
 */
export function SelectTramitesCc({
  label,
  tramites,
  tramitesCod = [],
  opciones,
  max = 5,
  placeholder,
  emptyHint,
  catalogoVacioHint,
  mostrarFichaTramite = false,
  soloLectura = false,
  onChange,
}: Props) {
  const fieldId = useId()
  const [q, setQ] = useState('')
  const [activo, setActivo] = useState(0)
  const [modal, setModal] = useState<'tramite' | 'normativa' | null>(null)
  const [focused, setFocused] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const codes = useMemo(() => {
    const out = [...tramitesCod]
    while (out.length < tramites.length) out.push('')
    return out.slice(0, tramites.length)
  }, [tramites, tramitesCod])

  useEffect(() => {
    if (!tramites.length) {
      setActivo(0)
      setModal(null)
      return
    }
    setActivo((i) => Math.min(i, tramites.length - 1))
  }, [tramites.length])

  useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current)
    }
  }, [])

  const seleccionados = useMemo(() => {
    const names = new Set(tramites.map((t) => t.toUpperCase()))
    const cods = new Set(codes.map((c) => c.toUpperCase()).filter(Boolean))
    return { names, cods }
  }, [tramites, codes])

  const filtradas = useMemo(() => {
    const needle = foldBusqueda(q)
    const base = opciones.filter((o) => {
      if (o.activo === false) return false
      const n = String(o.lista || '').toUpperCase()
      const c = String(o.codLista || '').toUpperCase()
      if (seleccionados.names.has(n)) return false
      if (c && seleccionados.cods.has(c)) return false
      return true
    })
    if (!needle) return base.slice(0, 100)
    return base
      .filter((o) => {
        const hay = `${o.lista} ${o.codLista} ${o.direccionVinculada || ''}`
        return foldBusqueda(hay).includes(needle)
      })
      .slice(0, 100)
  }, [opciones, q, seleccionados])

  const mostrarLista = focused && filtradas.length > 0

  function cerrarLista() {
    if (blurTimer.current) {
      clearTimeout(blurTimer.current)
      blurTimer.current = null
    }
    setFocused(false)
    inputRef.current?.blur()
  }

  function onFocusCampo() {
    if (blurTimer.current) {
      clearTimeout(blurTimer.current)
      blurTimer.current = null
    }
    setFocused(true)
  }

  function onBlurCampo() {
    if (blurTimer.current) clearTimeout(blurTimer.current)
    blurTimer.current = setTimeout(() => setFocused(false), 150)
  }

  function add(nombre: string, cod: string) {
    const n = nombre.trim().toUpperCase()
    const c = cod.trim().toUpperCase()
    if (!n) return
    const enCatalogo = opciones.some((o) => {
      if (o.activo === false) return false
      const lista = String(o.lista || '')
        .trim()
        .toUpperCase()
      const codigo = String(o.codLista || '')
        .trim()
        .toUpperCase()
      if (lista === n) return true
      if (c && codigo === c) return true
      return false
    })
    if (!enCatalogo) return
    if (tramites.map((t) => t.toUpperCase()).includes(n)) {
      setQ('')
      cerrarLista()
      return
    }
    if (tramites.length >= max) return
    onChange([...tramites, n], [...codes, c])
    setActivo(tramites.length)
    setQ('')
    cerrarLista()
  }

  function remove(idx: number) {
    onChange(
      tramites.filter((_, i) => i !== idx),
      codes.filter((_, i) => i !== idx)
    )
  }

  return (
    <div className="space-y-2">
      {soloLectura ? (
        <p className="text-sm">
          <span className="siac-field-label">{label}</span>
        </p>
      ) : (
        <label className="block text-sm">
          <span className="siac-field-label">{label}</span>
          <input id={fieldId} name={fieldId}
            ref={inputRef}
            className={field}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={onFocusCampo}
            onBlur={onBlurCampo}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setQ('')
                cerrarLista()
                return
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                // Solo opciones del catálogo (Enter = primera coincidencia filtrada).
                if (filtradas[0]) add(filtradas[0].lista, filtradas[0].codLista)
              }
            }}
            placeholder={
              placeholder ||
              (opciones.length
                ? 'Posicione para ver la lista o escriba para filtrar…'
                : catalogoVacioHint || 'Catálogo vacío: no hay opciones para seleccionar')
            }
            disabled={tramites.length >= max || opciones.length === 0}
          />
        </label>
      )}
      {!soloLectura && mostrarLista ? (
        <ul className="max-h-40 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
          {filtradas.map((o) => {
            const estado = (o.descripcion || '').toLowerCase()
            const badgeCls =
              estado === 'vigente'
                ? 'bg-emerald-100 text-emerald-800'
                : estado === 'aprobado'
                ? 'bg-purple-100 text-purple-800'
                : estado === 'revisión' || estado === 'revision'
                ? 'bg-blue-100 text-blue-800'
                : estado === 'observado'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-amber-100 text-amber-800'
            const esCat = o.codCategoria.startsWith('KB_')
            return (
              <li key={`${o.codCategoria}_${o.codLista}`}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add(o.lista, o.codLista)}
                >
                  <span className="font-medium">{o.lista}</span>
                  <span className="ml-2 font-mono text-[10px] text-slate-500">
                    {o.codLista}
                  </span>
                  {o.direccionVinculada ? (
                    <span className="ml-2 text-[10px] text-slate-500">{o.direccionVinculada}</span>
                  ) : null}
                  {esCat && estado ? (
                    <span className={`ml-2 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${badgeCls}`}>
                      {estado}
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
      {!soloLectura && focused && filtradas.length === 0 ? (
        <p className="text-[11px] text-slate-500">
          {opciones.length === 0
            ? 'Catálogo sin opciones. No se puede agregar texto libre.'
            : q.trim()
              ? 'Sin coincidencias en el catálogo. Elija un valor de la lista.'
              : tramites.length >= max
                ? `Máximo ${max} seleccionados.`
                : 'No hay más opciones disponibles.'}
        </p>
      ) : null}
      {tramites.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {tramites.map((t, i) => (
            <li
              key={`${t}-${i}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
                mostrarFichaTramite && i === activo
                  ? 'border-mtps-navy bg-mtps-navy/10 text-mtps-navy'
                  : 'border-mtps-navy/30 bg-mtps-mist/40'
              }`}
            >
              {mostrarFichaTramite ? (
                <button type="button" className="text-left" onClick={() => setActivo(i)}>
                  {t}
                  {codes[i] ? (
                    <span className="ml-1 font-mono text-[10px] text-slate-500">({codes[i]})</span>
                  ) : null}
                </button>
              ) : (
                <>
                  {t}
                  {codes[i] ? (
                    <span className="font-mono text-[10px] text-slate-500">({codes[i]})</span>
                  ) : null}
                </>
              )}
              {!soloLectura ? (
                <button
                  type="button"
                  className="font-bold text-slate-500 hover:text-red-700"
                  aria-label={`Quitar ${t}`}
                  onClick={() => remove(i)}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-slate-500">
          {emptyHint || `Ningún trámite seleccionado (máx. ${max}).`}
        </p>
      )}
      {mostrarFichaTramite && tramites.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-white hover:bg-mtps-navy-mid"
            onClick={() => setModal('tramite')}
          >
            Trámite
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-mtps-navy hover:bg-mtps-mist/50"
            onClick={() => setModal('normativa')}
          >
            Normativa
          </button>
          {tramites.length > 1 ? (
            <span className="text-[11px] text-slate-500">Sobre: {tramites[activo]}</span>
          ) : null}
        </div>
      ) : null}
      {modal && tramites[activo] ? (
        <ModalFichaTramiteCc
          modo={modal}
          codigo={codes[activo] || ''}
          nombre={tramites[activo]}
          onCerrar={() => setModal(null)}
        />
      ) : null}
    </div>
  )
}
