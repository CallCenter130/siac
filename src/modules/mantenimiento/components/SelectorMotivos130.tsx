import { useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { metaOperativoMotivo, tramitePadreDeMotivo } from '@/modules/callcenter/lib/catalogoOperativo130'
import { CC_CAT_MOTIVO } from '@/modules/callcenter/lib/motivosCc'
import { compararListaPorNombre } from '../lib/catalogoUnificado'

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function normDir(d: string | undefined): string {
  return String(d || '').trim().toUpperCase()
}

type Props = {
  listas: ListaMaestraDoc[]
  tramiteCod: string
  /** Dirección del LIST_TRAM (LIST_DIREC) — filtra motivos con la misma direccionVinculada. */
  direccionVinculada?: string
  disabled?: boolean
  onVincular: (motivo: ListaMaestraDoc) => void
  onDesvincular: (motivo: ListaMaestraDoc) => void
  onEditMotivo: (motivo: ListaMaestraDoc) => void
  onVerTodosListMotiv?: () => void
}

/**
 * Lista con checkboxes de LIST_MOTIV para vincular / desvincular al trámite paraguas.
 */
export function SelectorMotivos130({
  listas,
  tramiteCod,
  direccionVinculada,
  disabled,
  onVincular,
  onDesvincular,
  onEditMotivo,
  onVerTodosListMotiv,
}: Props) {
  const [q, setQ] = useState('')
  const [soloVinculados, setSoloVinculados] = useState(false)
  const dir = normDir(direccionVinculada || '')
  const [soloDireccion, setSoloDireccion] = useState(Boolean(dir))

  const cod = String(tramiteCod || '').trim().toUpperCase()

  const todos = useMemo(
    () =>
      listas
        .filter((m) => m.codCategoria === CC_CAT_MOTIVO && m.activo !== false)
        .sort(compararListaPorNombre),
    [listas]
  )

  const porDireccion = useMemo(() => {
    if (!dir) return todos
    return todos.filter((m) => normDir(m.direccionVinculada) === dir)
  }, [todos, dir])

  const filtradas = useMemo(() => {
    const needle = fold(q)
    let base = todos
    if (soloVinculados && cod) {
      base = base.filter((m) => tramitePadreDeMotivo(m) === cod)
    } else if (soloDireccion && dir) {
      base = porDireccion
    }
    if (!needle) return base
    return base.filter((m) => {
      const padre = tramitePadreDeMotivo(m)
      const sid = metaOperativoMotivo(m).servicioIdKb || ''
      const hay = `${m.lista} ${m.codLista} ${padre} ${sid} ${m.direccionVinculada || ''}`
      return fold(hay).includes(needle)
    })
  }, [todos, porDireccion, q, soloVinculados, soloDireccion, cod, dir])

  const vinculadosCount = useMemo(
    () => (cod ? todos.filter((m) => tramitePadreDeMotivo(m) === cod).length : 0),
    [todos, cod]
  )

  if (!cod) {
    return (
      <p className="text-xs text-slate-500">Indique el código LIST_TRAM para listar motivos.</p>
    )
  }

  if (!todos.length) {
    return (
      <div className="space-y-2 rounded border border-amber-200 bg-amber-50 px-2 py-2 text-xs text-amber-950">
        <p>
          No hay filas <strong>LIST_MOTIV</strong> en Firestore. Pulse{' '}
          <strong>Actualizar motivos 130</strong> arriba en esta pantalla.
        </p>
        {onVerTodosListMotiv ? (
          <button
            type="button"
            className="font-medium text-mtps-navy underline"
            onClick={onVerTodosListMotiv}
          >
            Ir a categoría LIST_MOTIV
          </button>
        ) : null}
      </div>
    )
  }

  const vacioPorFiltro = filtradas.length === 0

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input id="selectormotivos130-q" name="selectormotivos130-q"
          type="search"
          className="min-w-[12rem] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          placeholder="Buscar motivo por nombre, código o dirección…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={disabled}
        />
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <input id="selectormotivos130-solovinculados" name="selectormotivos130-solovinculados"
            type="checkbox"
            checked={soloVinculados}
            onChange={(e) => {
              setSoloVinculados(e.target.checked)
              if (e.target.checked) setSoloDireccion(false)
            }}
            disabled={disabled}
          />
          Solo vinculados a {cod}
        </label>
        {dir ? (
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <input id="selectormotivos130-solovinculados-2" name="selectormotivos130-solovinculados-2"
              type="checkbox"
              checked={soloDireccion && !soloVinculados}
              onChange={(e) => {
                setSoloDireccion(e.target.checked)
                if (e.target.checked) setSoloVinculados(false)
              }}
              disabled={disabled}
            />
            Solo Dirección {dir} ({porDireccion.length})
          </label>
        ) : null}
      </div>

      {dir && porDireccion.length > 0 && !soloVinculados && !soloDireccion ? (
        <p className="text-[10px] text-slate-600">
          Tip: marque «Solo Dirección {dir}» para ver motivos de esa Dirección (p. ej. «Centros de
          recreación» → DA).
        </p>
      ) : null}

      <ul className="max-h-52 space-y-1 overflow-y-auto rounded border border-slate-200 bg-white p-1">
        {filtradas.map((m) => {
          const vinculado = tramitePadreDeMotivo(m) === cod
          const padre = tramitePadreDeMotivo(m)
          const sid = metaOperativoMotivo(m).servicioIdKb
          const bloqueado = Boolean(padre && padre !== cod && !vinculado)
          return (
            <li key={m.codLista}>
              <div
                className={`flex items-start gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50 ${
                  vinculado ? 'bg-blue-50 ring-1 ring-blue-200' : ''
                }`}
              >
                <input id={`selectormotivos130-vinculado-${m.codLista}`} name={`selectormotivos130-vinculado-${m.codLista}`}
                  type="checkbox"
                  checked={vinculado}
                  disabled={disabled || bloqueado}
                  title={
                    bloqueado
                      ? `Ya vinculado al trámite ${padre}. Desvincule allí primero.`
                      : undefined
                  }
                  className="mt-0.5"
                  onChange={() => {
                    if (vinculado) onDesvincular(m)
                    else onVincular(m)
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{m.lista}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                    {m.codLista}
                    {m.direccionVinculada ? (
                      <span className="font-semibold text-mtps-navy"> · Dir. {m.direccionVinculada}</span>
                    ) : null}
                    {padre && !vinculado ? ` · padre: ${padre}` : ''}
                    {sid ? ` · KB: ${sid}` : ''}
                  </span>
                </span>
                <button
                  type="button"
                  className="shrink-0 text-[10px] font-medium text-mtps-navy underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => onEditMotivo(m)}
                >
                  Editar
                </button>
              </div>
            </li>
          )
        })}
        {vacioPorFiltro ? (
          <li className="space-y-1 px-2 py-2 text-xs text-slate-600">
            <p className="font-medium text-amber-900">Sin coincidencias con el filtro actual.</p>
            {soloVinculados ? (
              <p>
                Desmarque «Solo vinculados a {cod}» para ver todos los motivos disponibles (
                {todos.length} en LIST_MOTIV).
              </p>
            ) : null}
            {soloDireccion && dir && !porDireccion.length ? (
              <p>
                No hay motivos con Dirección <strong>{dir}</strong>. Edítelos en LIST_MOTIV o use
                «Actualizar motivos 130».
              </p>
            ) : null}
            {q ? (
              <button
                type="button"
                className="text-mtps-navy underline"
                onClick={() => setQ('')}
              >
                Limpiar búsqueda
              </button>
            ) : null}
          </li>
        ) : null}
      </ul>

      <p className="text-[10px] text-slate-500">
        {vinculadosCount} motivo(s) vinculado(s) a <strong>{cod}</strong> · {todos.length} motivo(s)
        en LIST_MOTIV total.
        {onVerTodosListMotiv ? (
          <>
            {' '}
            <button type="button" className="text-mtps-navy underline" onClick={onVerTodosListMotiv}>
              Ver tabla LIST_MOTIV
            </button>
          </>
        ) : null}
      </p>
    </div>
  )
}
