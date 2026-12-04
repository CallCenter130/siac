import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import type { PatronoRegistradoCc } from '../api/patronosCc'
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
  /** ROWID del patrono no registrado (referencia `ccPatronos/{rowId}`). */
  patronoRowId?: string
  /** Solo al reutilizar un patrono registrado: datos para completar campos vacíos. */
  prefill?: {
    nombreDueno?: string
    personeria?: string
    direccion?: string
    sector?: string
    clasificacion?: string
    telefonoEmpresa?: string
    emailEmpresa?: string
  }
}

type Props = {
  value: EmpresaCcValue | null
  opciones: ListaMaestraDoc[]
  /** Patronos no registrados ya guardados (se pueden reutilizar y completar). */
  registrados?: PatronoRegistradoCc[]
  personeria?: string
  onChange: (empresa: EmpresaCcValue | null) => void
  disabled?: boolean
}

/**
 * Typeahead de patrono para inspección.
 * - Acepta una empresa del catálogo, la razón social escrita a mano o el nombre del dueño.
 * - El texto escrito se acepta tal cual, sin elegir de la lista: queda como patrono no
 *   registrado con un ROWID único y se guarda con la solicitud.
 * - El NIT/DUI es opcional (el denunciante normalmente lo desconoce).
 */
export function SelectEmpresaCc({
  value,
  opciones,
  registrados = [],
  personeria,
  onChange,
  disabled = false,
}: Props) {
  const fieldId = useId()
  const [q, setQ] = useState('')
  const [focused, setFocused] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  /** ROWID del texto libre que se está escribiendo (se reutiliza en cada tecla). */
  const rowIdSesion = useRef<string | null>(null)

  const patronoActual = normalizarTexto(value?.patrono || '')
  const nombreActual = String(value?.nombre || '').trim()
  const empresaCodActual = normalizarTexto(value?.empresaCod || patronoActual)
  const comercialActual = String(value?.comercial || '').trim()
  const noRegistrado = Boolean(value?.patronoNoRegistrado)
  const tieneValor = Boolean(patronoActual || nombreActual)

  useEffect(() => {
    if (!tieneValor) {
      setQ('')
      rowIdSesion.current = null
    }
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

  const filtradosRegistrados = useMemo(() => {
    const needle = foldBusqueda(q)
    if (!needle) return []
    return registrados
      .filter((r) => r.rowId !== value?.patronoRowId)
      .filter((r) =>
        foldBusqueda(`${r.nombre} ${r.nombreDueno} ${r.comercial} ${r.patrono}`).includes(needle)
      )
      .slice(0, 20)
  }, [registrados, q, value?.patronoRowId])

  const placeholder =
    'Escriba la razón social o el nombre del dueño (o elija de la lista)…'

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
    rowIdSesion.current = null
    setQ('')
    cerrarLista()
  }

  function emitirRegistrado(r: PatronoRegistradoCc) {
    onChange({
      patrono: r.patrono,
      nombre: r.nombre || r.nombreDueno,
      comercial: r.comercial || undefined,
      empresaCod: r.patrono,
      patronoNoRegistrado: true,
      patronoRowId: r.rowId,
      prefill: {
        nombreDueno: r.nombreDueno || undefined,
        personeria: r.personeria || undefined,
        direccion: r.direccion || undefined,
        sector: r.sector || undefined,
        clasificacion: r.clasificacion || undefined,
        telefonoEmpresa: r.telefonoEmpresa || undefined,
        emailEmpresa: r.emailEmpresa || undefined,
      },
    })
    rowIdSesion.current = null
    setQ('')
    cerrarLista()
  }

  /** Cada tecla guarda el texto libre como patrono no registrado (no hay que «confirmar»). */
  function escribir(texto: string) {
    setQ(texto)
    setFocused(true)
    if (!texto.trim()) {
      if (rowIdSesion.current) {
        rowIdSesion.current = null
        onChange(null)
      }
      return
    }
    const armado = armarPatronoNoRegistrado({
      texto,
      comercial: comercialActual,
      personeria,
      patronoRowId: rowIdSesion.current || undefined,
    })
    rowIdSesion.current = armado.patronoRowId || null
    onChange(armado)
  }

  function limpiar() {
    onChange(null)
    rowIdSesion.current = null
    setQ('')
    setFocused(false)
  }

  const mostrarLista = focused && !disabled
  const hayTexto = Boolean(q.trim())

  return (
    <div className="space-y-1.5 text-sm">
      <span className="siac-field-label">
        Patrono / razón social o nombre del dueño *{' '}
        <span className="font-normal text-slate-500">(NIT/DUI opcional)</span>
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
                {value?.patronoRowId ? ` · ROWID ${value.patronoRowId}` : ''}
              </span>
            ) : null}
            {patronoActual ? (
              <span className="text-[10px] font-normal leading-tight text-slate-600">
                {noRegistrado ? `NIT/DUI: ${patronoActual}` : `Cód.: ${patronoActual}`}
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
                rowIdSesion.current = null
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
            onChange={(e) => escribir(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              if (blurTimer.current) clearTimeout(blurTimer.current)
              blurTimer.current = setTimeout(() => setFocused(false), 150)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                cerrarLista()
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                const exacta = filtradas.find(
                  (o) => foldBusqueda(o.lista) === foldBusqueda(q)
                )
                if (exacta) {
                  emitir(exacta)
                  return
                }
                cerrarLista()
              }
            }}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
          />
          {mostrarLista && (filtradas.length > 0 || filtradosRegistrados.length > 0) ? (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-mtps-line bg-white text-sm shadow-sm">
              {filtradosRegistrados.map((r) => (
                <li key={`reg_${r.rowId}`}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-mtps-mist/50"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => emitirRegistrado(r)}
                  >
                    <span className="font-medium">{r.nombre || r.nombreDueno}</span>
                    <span className="ml-2 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-900">
                      No registrado
                    </span>
                    {r.patrono ? (
                      <span className="ml-2 font-mono text-[10px] text-slate-500">{r.patrono}</span>
                    ) : null}
                  </button>
                </li>
              ))}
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
          {mostrarLista && hayTexto ? (
            <p className="text-[11px] text-slate-500">
              Si no está en la lista, siga escribiendo: se guardará como «{q.trim().toUpperCase()}»
              (patrono no registrado). No necesita NIT ni DUI.
            </p>
          ) : null}
          {mostrarLista && !hayTexto && opciones.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Catálogo sin opciones. Escriba la razón social o el nombre del dueño.
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
