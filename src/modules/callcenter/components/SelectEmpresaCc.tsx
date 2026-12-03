import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { armarPatronoNoRegistrado } from '../lib/validacionEmpresaInspeccionCc'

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
  patronoNoRegistrado?: boolean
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
 * - Si no está en el catálogo, permite el alta manual (patrono no registrado):
 *   el nombre es obligatorio; el DUI/NIT es opcional.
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
  const noRegistrado = Boolean(value?.patronoNoRegistrado)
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

  const esNatural = Boolean(personeria && personeria.toUpperCase().includes('NATURAL'))
  const placeholder = esNatural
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
      patronoNoRegistrado: false,
    })
    setQ('')
    cerrarLista()
  }

  function registrarNoRegistrado() {
    if (!q.trim() || disabled) return
    onChange(
      armarPatronoNoRegistrado({
        texto: q,
        comercial: comercialActual,
        personeria,
      })
    )
    setQ('')
    cerrarLista()
  }

  function limpiar() {
    onChange(null)
    setQ('')
    setFocused(false)
  }

  const mostrarLista = focused && !disabled
  const puedeRegistrarManual = Boolean(q.trim()) && !disabled

  const botonManual = puedeRegistrarManual ? (
    <button
      type="button"
      className="rounded border border-mtps-navy px-2.5 py-1 text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist/50"
      onMouseDown={(e) => e.preventDefault()}
      onClick={registrarNoRegistrado}
    >
      Registrar como patrono no registrado
    </button>
  ) : null

  return (
    <div className="space-y-1.5 text-sm">
      <span className="siac-field-label">
        {esNatural ? 'Patrono / razón social / DUI *' : 'Patrono / razón social / NIT *'}
      </span>
      {tieneValor && !focused ? (
        <div className="mt-1 flex flex-wrap items-start gap-2">
          <span
            className={`inline-flex max-w-full flex-col gap-0.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              noRegistrado
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-mtps-navy/30 bg-mtps-mist/40 text-mtps-navy'
            }`}
            title={empresaCodActual || patronoActual || nombreActual}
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
            {noRegistrado ? (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                Patrono no registrado
              </span>
            ) : null}
            {patronoActual ? (
              <span className="text-[10px] font-normal leading-tight text-slate-600">
                {esNatural ? `DUI: ${patronoActual}` : `NIT: ${patronoActual}`}
              </span>
            ) : noRegistrado ? (
              <span className="text-[10px] font-normal leading-tight text-slate-600">
                {esNatural ? 'DUI no indicado' : 'NIT no indicado'}
              </span>
            ) : null}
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
                if (puedeRegistrarManual && filtradas.length === 0) {
                  registrarNoRegistrado()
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
                if (puedeRegistrarManual) registrarNoRegistrado()
              }
            }}
            placeholder={placeholder}
            disabled={disabled}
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
                  ? 'Catálogo sin opciones. Puede registrar el patrono a mano.'
                  : q.trim()
                    ? 'Sin coincidencias en el catálogo.'
                    : 'No hay más opciones disponibles.'}
              </p>
              {botonManual}
            </div>
          ) : null}
          {mostrarLista && filtradas.length > 0 && botonManual ? (
            <div className="space-y-1">
              <p className="text-[11px] text-slate-500">
                Si el empleador no aparece en la lista, regístrelo como patrono no registrado.
              </p>
              {botonManual}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
