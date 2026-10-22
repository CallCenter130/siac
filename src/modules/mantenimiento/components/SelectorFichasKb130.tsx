import { useEffect, useId, useMemo, useState } from 'react'
import { fetchKbPublicado, type KbPublicado } from '@/modules/conocimiento/api/kbPublicado'

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function tramiteCodDePublicado(p: KbPublicado): string {
  const snap = p.ficha && typeof p.ficha === 'object' ? p.ficha : {}
  return String(snap.tramiteCod || '').trim().toUpperCase()
}

type BaseProps = {
  tramiteCod?: string
  disabled?: boolean
  /** Si true, prioriza fichas cuyo tramiteCod coincide; siempre permite ver todas. */
  sugerirPorTramite?: boolean
  /** Fichas ya vinculadas como LIST_MOTIV bajo el paraguas — no seleccionables en paso 1. */
  excluirServicioIds?: Set<string>
  excluirNombres?: Set<string>
}

type SingleProps = BaseProps & {
  multiple?: false
  value: string
  onChange: (servicioId: string) => void
}

type MultiProps = BaseProps & {
  multiple: true
  value: string[]
  onChange: (servicioIds: string[]) => void
}

type Props = SingleProps | MultiProps

/**
 * Selector visual de fichas VIGENTES (kbPublicado) para operativo 130.
 * Sustituye escribir servicioId a mano.
 */
export function SelectorFichasKb130(props: Props) {
  const instanceId = useId()
  const {
    tramiteCod,
    disabled,
    sugerirPorTramite = true,
    excluirServicioIds,
    excluirNombres,
  } = props
  const [rows, setRows] = useState<KbPublicado[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [soloTramite, setSoloTramite] = useState(Boolean(tramiteCod?.trim() && sugerirPorTramite))

  useEffect(() => {
    let vivo = true
    setLoading(true)
    setError('')
    fetchKbPublicado()
      .then((p) => {
        if (!vivo) return
        setRows(p)
      })
      .catch((e: unknown) => {
        if (!vivo) return
        setError(e instanceof Error ? e.message : 'No se pudieron cargar fichas de Conocimiento')
        setRows([])
      })
      .finally(() => {
        if (vivo) setLoading(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  const cod = String(tramiteCod || '').trim().toUpperCase()

  const filtradas = useMemo(() => {
    const needle = fold(q)
    let base = rows.filter((r) => {
      if (excluirServicioIds?.has(r.servicioId)) return false
      const fn = fold(r.nombre)
      if (fn && excluirNombres?.has(fn)) return false
      return true
    })
    if (soloTramite && cod) {
      const matched = base.filter((r) => tramiteCodDePublicado(r) === cod)
      base = matched.length ? matched : base
    }
    if (!needle) return base
    return base.filter((r) => {
      const hay = `${r.nombre} ${r.servicioId} ${r.direccionNombre} ${tramiteCodDePublicado(r)}`
      return fold(hay).includes(needle)
    })
  }, [rows, q, soloTramite, cod, excluirServicioIds, excluirNombres])

  const excluidasCount = useMemo(() => {
    if (!excluirServicioIds?.size && !excluirNombres?.size) return 0
    return rows.filter((r) => {
      if (excluirServicioIds?.has(r.servicioId)) return true
      const fn = fold(r.nombre)
      return Boolean(fn && excluirNombres?.has(fn))
    }).length
  }, [rows, excluirServicioIds, excluirNombres])

  const selectedSet = useMemo(() => {
    if (props.multiple) return new Set(props.value)
    return new Set(props.value ? [props.value] : [])
  }, [props])

  function toggle(id: string) {
    if (disabled) return
    if (props.multiple) {
      const next = new Set(props.value)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      props.onChange(Array.from(next))
    } else {
      props.onChange(props.value === id ? '' : id)
    }
  }

  if (loading) {
    return <p className="text-xs text-slate-500">Cargando fichas publicadas (Conocimiento)…</p>
  }

  if (error) {
    return (
      <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-950">
        {error}. Publique fichas VIGENTE en Conocimiento para seleccionarlas aquí.
      </p>
    )
  }

  if (!rows.length) {
    return (
      <p className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
        No hay fichas VIGENTES en Conocimiento. Publique al menos una ficha para usar el selector.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input id={`${instanceId}-q`} name={`${instanceId}-q`}
          type="search"
          className="min-w-[12rem] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          placeholder="Buscar ficha por nombre o servicioId…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={disabled}
        />
        {cod && sugerirPorTramite ? (
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <input id={`${instanceId}-solotramite`} name={`${instanceId}-solotramite`}
              type="checkbox"
              checked={soloTramite}
              onChange={(e) => setSoloTramite(e.target.checked)}
              disabled={disabled}
            />
            Solo fichas con tramiteCod {cod}
          </label>
        ) : null}
      </div>
      <ul className="max-h-44 space-y-1 overflow-y-auto rounded border border-slate-200 bg-white p-1">
        {filtradas.map((r) => {
          const checked = selectedSet.has(r.servicioId)
          const tc = tramiteCodDePublicado(r)
          return (
            <li key={r.servicioId}>
              <label
                className={`flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50 ${
                  checked ? 'bg-emerald-50 ring-1 ring-emerald-200' : ''
                }`}
              >
                <input id={`${instanceId}-checked-${r.servicioId}`} name={`${instanceId}-checked-${r.servicioId}`}
                  type={props.multiple ? 'checkbox' : 'radio'}
                 
                  checked={checked}
                  onChange={() => toggle(r.servicioId)}
                  disabled={disabled}
                  className="mt-0.5"
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{r.nombre}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                    {r.servicioId}
                    {tc ? ` · ${tc}` : ''}
                    {r.direccionNombre ? ` · ${r.direccionNombre}` : ''}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
        {!filtradas.length ? (
          <li className="px-2 py-2 text-xs text-slate-500">Sin coincidencias.</li>
        ) : null}
      </ul>
      {excluidasCount > 0 ? (
        <p className="text-[10px] text-slate-500">
          {excluidasCount} ficha(s) oculta(s): ya vinculada(s) como LIST_MOTIV bajo este paraguas.
        </p>
      ) : null}
      {props.multiple && props.value.length ? (
        <p className="text-[10px] text-slate-500">
          {props.value.length} ficha(s) seleccionada(s) para modal Trámite/Normativa.
        </p>
      ) : null}
    </div>
  )
}
