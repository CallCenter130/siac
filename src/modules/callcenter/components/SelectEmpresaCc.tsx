import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'

const fieldDefault =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

function foldBusqueda(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

function normalizarTexto(s: string): string {
  return String(s || '').trim().toUpperCase()
}

export type EmpresaCcValue = {
  patrono?: string
  nombre?: string
  comercial?: string
  empresaCod?: string
}

type Props = {
  value: EmpresaCcValue | null
  opciones: ListaMaestraDoc[]
  personeria?: string
  onChange: (empresa: EmpresaCcValue | null) => void
  disabled?: boolean
}

/**
 * Typeahead de empleador/patrono para inspección.
 * - Busca por nombre y por código estable (NIT/DUI / codLista).
 * - Al seleccionar una opción, normaliza patrono + nombre canónico.
 * - Permite un escape provisional con texto digitado solo si la ficha ya tiene patrono y nombre.
 */
export function SelectEmpresaCc({
  value,
  opciones,
  personeria,
  onChange,
  disabled = false,
}: Props) {
  const fieldId = useId()
  const [q, setQ] = useState('')
  const [focused, setFocused] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const patronoActual = normalizarTexto(value?.patrono || '')
  const nombreActual = String(value?.nombre || '').trim()
  const empresaCodActual = normalizarTexto(value?.empresaCod || patronoActual)
  const comercialActual = String(value?.comercial || '').trim()
  const tieneValor = Boolean(patronoActual || nombreActual)

  useEffect(() => {
    if (!tieneValor) setQ('')
  }, [tieneValor])

  useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current)
    }
  }, [])

  const seleccionados = useMemo(() => {
    const nombres = new Set([nombreActual].filter(Boolean).map((s) => foldBusqueda(s)))
    const cods = new Set([patronoActual, empresaCodActual].filter(Boolean).map((s) => foldBusqueda(s)))
    return { nombres, cods }
  }, [nombreActual, patronoActual, empresaCodActual])

  const filtradas = useMemo(() => {
    const needle = foldBusqueda(q)
    const base = opciones.filter((o) => {
      if (o.activo === false) return false
      const lista = String(o.lista || '').trim()
      const cod = normalizarTexto(o.codLista || '')
      const desc = String(o.descripcion || '').trim()
      const extra = String(o.valorExtra || '').trim()
      const nombres = `${lista} ${desc} ${extra}`.trim()
      if (seleccionados.nombres.has(foldBusqueda(lista)) || seleccionados.cods.has(foldBusqueda(cod))) {
        return false
      }
      if (!needle) return true
      return foldBusqueda(`${lista} ${cod} ${nombres}`).includes(needle)
    })
    return base.slice(0, 80)
  }, [opciones, q, seleccionados])

  const placeholder = personeria && personeria.toUpperCase().includes('NATURAL')
    ? 'Posicione para ver la lista o escriba nombre / DUI…'
    : 'Posicione para ver la lista o escriba razón social / NIT…'

  function cerrarLista() {
    if (blurTimer.current) {
      clearTimeout(blurTimer.current)
      blurTimer.current = null
    }
    setFocused(false)
    inputRef.current?.blur()
  }

  function emitir(op: ListaMaestraDoc) {
    const patrono = normalizarTexto(op.codLista)
    const nombre = String(op.lista || '').trim()
    const comercial = String(op.valorExtra || op.descripcion || '').trim()
    onChange({
      patrono,
      nombre,
      comercial: comercial || undefined,
      empresaCod: patrono,
    })
    setQ('')
    cerrarLista()
  }

  function usarTextoDigitado() {
    if (!q.trim() || disabled) return
    if (!tieneValor) return
    const texto = normalizarTexto(q)
    onChange({
      patrono: texto,
      nombre: texto,
      comercial: comercialActual || undefined,
      empresaCod: empresaCodActual || texto,
    })
    setQ('')
    cerrarLista()
  }

  function limpiar() {
    onChange(null)
    setQ('')
    setFocused(false)
  }

  const mostrarLista = focused && !disabled
  const puedeUsarTextoDigitado = Boolean(q.trim()) && tieneValor

  return (
    <div className="space-y-1.5 text-sm">
      <span className="siac-field-label">
        {personeria && personeria.toUpperCase().includes('NATURAL')
          ? 'Patrono / razón social / DUI *'
          : 'Patrono / razón social / NIT *'}
      </span>
      {tieneValor && !focused ? (
        <div className="mt-1 flex flex-wrap items-start gap-2">
          <span
            className="inline-flex max-w-full flex-col gap-0.5 rounded-full border border-mtps-navy/30 bg-mtps-mist/40 px-2.5 py-1 text-xs font-medium text-mtps-navy"
            title={empresaCodActual || patronoActual}
          >
            <span className="flex items-center gap-1">
              <span className="max-w-[18rem] truncate">{nombreActual || patronoActual}</span>
              {!disabled ? (
                <button
                  type="button"
                  className="font-bold text-slate-500 hover:text-red-700"
                  aria-label={`Quitar ${nombreActual || patronoActual}`}
                  onClick={limpiar}
                >
                  ×
                </button>
              ) : null}
            </span>
            <span className="text-[10px] font-normal leading-tight text-slate-600">
              {personeria && personeria.toUpperCase().includes('NATURAL')
                ? `DUI: ${patronoActual}`
                : `NIT: ${patronoActual}`}
            </span>
            {comercialActual ? (
              <span className="text-[10px] font-normal leading-tight text-slate-600">
                Comercial: {comercialActual}
              </span>
            ) : null}
          </span>
          {!disabled ? (
            <button
              type="button"
              className="text-[11px] font-medium text-mtps-navy hover:underline"
              onClick={() => {
                setQ('')
                setFocused(true)
                window.setTimeout(() => inputRef.current?.focus(), 0)
              }}
            >
              Cambiar
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <input
            id={fieldId}
            name={fieldId}
            ref={inputRef}
            className={fieldDefault}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setFocused(true)
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              if (blurTimer.current) clearTimeout(blurTimer.current)
              blurTimer.current = setTimeout(() => setFocused(false), 150)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                if (puedeUsarTextoDigitado) {
                  usarTextoDigitado()
                  return
                }
                setQ('')
                cerrarLista()
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                if (filtradas[0]) {
                  emitir(filtradas[0])
                  return
                }
                if (puedeUsarTextoDigitado) usarTextoDigitado()
              }
            }}
            placeholder={placeholder}
            disabled={disabled || opciones.length === 0}
            autoComplete="off"
          />
          {mostrarLista && filtradas.length > 0 ? (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
              {filtradas.map((o) => {
                const desc = String(o.descripcion || '').trim()
                const extra = String(o.valorExtra || '').trim()
                return (
                  <li key={`${o.codCategoria}_${o.codLista}`}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => emitir(o)}
                    >
                      <span className="font-medium">{o.lista}</span>
                      <span className="ml-2 font-mono text-[10px] text-slate-500">{o.codLista}</span>
                      {desc ? (
                        <span className="ml-2 text-[10px] text-slate-500">{desc}</span>
                      ) : null}
                      {extra ? (
                        <span className="ml-2 text-[10px] text-slate-500">{extra}</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : null}
          {mostrarLista && filtradas.length === 0 ? (
            <div className="space-y-1">
              <p className="text-[11px] text-slate-500">
                {opciones.length === 0
                  ? 'Catálogo sin opciones. No se puede agregar texto libre.'
                  : q.trim()
                    ? 'Sin coincidencias en el catálogo.'
                    : 'No hay más opciones disponibles.'}
              </p>
              {puedeUsarTextoDigitado ? (
                <button
                  type="button"
                  className="rounded border border-mtps-navy px-2.5 py-1 text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist/50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={usarTextoDigitado}
                >
                  Usar texto digitado
                </button>
              ) : q.trim() ? (
                <p className="text-[11px] text-amber-800">
                  Para guardar texto libre primero debe existir una alta provisional con patrono y nombre.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
