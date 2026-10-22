import { useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import type { IdentityDoc, UiCopyDoc } from '@/types/cms'
import { deleteUiCopy, seedMissingUiCopy, upsertUiCopy } from '../api/cms'
import { EstadoLabel } from './EstadoLabel'

type CopyRow = UiCopyDoc & { readOnly?: boolean }

type CopyPanelProps = {
  copy: UiCopyDoc[]
  /** Identidad publicada — se derivan filas de solo lectura (nombreOficial/acronimo/eslogan). */
  identity: IdentityDoc
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

/** Refleja Identificación (Identidad) como filas de solo lectura — se edita solo en Identidad. */
function buildIdentityRows(identity: IdentityDoc): CopyRow[] {
  const rows: CopyRow[] = [
    {
      clave: 'identidad.nombreOficial',
      modulo: 'identidad',
      valor: identity.nombreOficial || '(vacío)',
      descripcion: 'Nombre oficial del sistema — editar en Mantenimiento → Identidad',
      activo: true,
      readOnly: true,
    },
    {
      clave: 'identidad.acronimo',
      modulo: 'identidad',
      valor: identity.acronimo || '(vacío)',
      descripcion: 'Acrónimo del sistema — editar en Mantenimiento → Identidad',
      activo: true,
      readOnly: true,
    },
  ]
  if (identity.eslogan) {
    rows.push({
      clave: 'identidad.eslogan',
      modulo: 'identidad',
      valor: identity.eslogan,
      descripcion: 'Eslogan — editar en Mantenimiento → Identidad',
      activo: true,
      readOnly: true,
    })
  }
  return rows
}

export function CopyPanel({ copy, identity, loading, error, canWrite, currentEmail, onReload }: CopyPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [clave, setClave] = useState('')
  const [modulo, setModulo] = useState('')
  const [valor, setValor] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [filtroModulo, setFiltroModulo] = useState('')
  const confirm = useConfirm()

  const allRows = useMemo<CopyRow[]>(() => [...buildIdentityRows(identity), ...copy], [identity, copy])

  const sorted = useMemo(
    () => allRows.slice().sort((a, b) => a.modulo.localeCompare(b.modulo) || a.clave.localeCompare(b.clave)),
    [allRows]
  )

  const modulos = useMemo(() => {
    const set = new Set(allRows.map((c) => c.modulo).filter(Boolean))
    return Array.from(set).sort()
  }, [allRows])

  const visibles = useMemo(
    () => (filtroModulo ? sorted.filter((c) => c.modulo === filtroModulo) : sorted),
    [sorted, filtroModulo]
  )

  function resetForm() {
    setEditingKey(null)
    setClave('')
    setModulo('')
    setValor('')
    setDescripcion('')
    setShowForm(false)
  }

  function startCreate() {
    resetForm()
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('copy-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(row: UiCopyDoc) {
    setEditingKey(row.clave)
    setClave(row.clave)
    setModulo(row.modulo)
    setValor(row.valor)
    setDescripcion(row.descripcion || '')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('copy-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const claveTrim = clave.trim()
    const moduloTrim = modulo.trim() || 'app'
    if (!claveTrim || !valor.trim()) {
      setMsg('Completa clave y valor')
      return
    }
    await run(async () => {
      const existing = copy.find((c) => c.clave === claveTrim)
      await upsertUiCopy(
        {
          clave: claveTrim,
          modulo: moduloTrim,
          valor: valor.trim(),
          descripcion: descripcion.trim() || undefined,
          activo: existing ? existing.activo !== false : true,
        },
        currentEmail
      )
      resetForm()
      setMsg('Texto guardado')
    })
  }

  async function toggleActivo(row: UiCopyDoc) {
    await run(async () => {
      await upsertUiCopy({ ...row, activo: !row.activo }, currentEmail)
    })
  }

  async function remove(row: UiCopyDoc) {
    const ok = await confirm(`¿Eliminar el texto «${row.clave}»?\nLa app volverá a mostrar el valor por defecto.`, {
      title: 'Eliminar texto',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await deleteUiCopy(row.clave)
      if (editingKey === row.clave) resetForm()
    })
  }

  async function importarDefaults() {
    await run(async () => {
      const n = await seedMissingUiCopy(copy, currentEmail)
      setMsg(n > 0 ? `Se importaron ${n} texto(s) por defecto` : 'No hay textos nuevos por importar')
    })
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando textos…</p>
  }
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" className="mt-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Textos (UI Copy)</h2>
          <p className="text-sm font-medium text-slate-600">
            {copy.length} claves editables · {allRows.length - copy.length} desde Identidad (solo lectura)
          </p>
        </div>
        <div className="flex items-center gap-3">
          {canWrite ? (
            <button
              type="button"
              onClick={() => void importarDefaults()}
              disabled={busy}
              className="text-sm font-semibold text-mtps-navy hover:underline disabled:opacity-50"
            >
              Importar valores actuales
            </button>
          ) : null}
          <button type="button" onClick={onReload} className="text-sm font-semibold text-mtps-navy hover:underline">
            Actualizar
          </button>
        </div>
      </div>

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      {canWrite && showForm ? (
        <form
          id="copy-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">{editingKey ? 'Editar texto' : 'Nuevo texto'}</p>
            <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
              Cerrar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Clave</span>
              <input id="copypanel-clave" name="copypanel-clave"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                list="copy-modulos-datalist"
                placeholder="modulo.clave"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                disabled={busy || !!editingKey}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Módulo</span>
              <input id="copypanel-modulo" name="copypanel-modulo"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                list="copy-modulos-datalist"
                placeholder="app / login / home…"
                value={modulo}
                onChange={(e) => setModulo(e.target.value)}
                disabled={busy}
              />
              <datalist id="copy-modulos-datalist">
                {modulos.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-2">
              <span className="siac-field-label">Descripción (para el panel, opcional)</span>
              <input id="copypanel-descripcion" name="copypanel-descripcion"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Dónde se usa este texto"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-4">
              <span className="siac-field-label">Valor</span>
              <textarea id="copypanel-valor" name="copypanel-valor"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                rows={3}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                disabled={busy}
                required
              />
            </label>
          </div>

          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingKey ? 'Guardar cambios' : 'Guardar texto'}
          </button>
        </form>
      ) : null}

      {modulos.length > 1 ? (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setFiltroModulo('')}
            className={`rounded-full px-3 py-1 text-xs ${
              filtroModulo === '' ? 'bg-mtps-navy text-white' : 'bg-white text-slate-600 hover:bg-mtps-mist'
            }`}
          >
            Todos
          </button>
          {modulos.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFiltroModulo(m)}
              className={`rounded-full px-3 py-1 text-xs ${
                filtroModulo === m ? 'bg-mtps-navy text-white' : 'bg-white text-slate-600 hover:bg-mtps-mist'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Módulo</th>
              <th className="px-3 py-2 font-medium">Clave</th>
              <th className="px-3 py-2 font-medium">Valor</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {canWrite ? <th className="px-3 py-2 font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {visibles.map((row) => (
              <tr key={row.clave} className={`border-t border-slate-100 align-top ${row.readOnly ? 'bg-slate-50/60' : ''}`}>
                <td className="px-3 py-2 text-xs text-slate-600">{row.modulo}</td>
                <td className="px-3 py-2 font-mono text-xs">{row.clave}</td>
                <td className="px-3 py-2">
                  <div className="max-w-md truncate" title={row.valor}>
                    {row.valor}
                  </div>
                  {row.descripcion ? (
                    <div className="text-xs text-slate-500">{row.descripcion}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2">
                  {row.readOnly ? (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
                      Solo lectura
                    </span>
                  ) : (
                    <EstadoLabel activo={row.activo} />
                  )}
                </td>
                {canWrite ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    {row.readOnly ? (
                      <span className="text-xs text-slate-400">Editar en Identidad</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => startEdit(row)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => void toggleActivo(row)}
                        >
                          {row.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="text-xs text-red-700 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => void remove(row)}
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
            {visibles.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 5 : 4} className="px-3 py-3 text-slate-500">
                  Sin textos aún. Usa "Importar valores actuales" o crea uno con el botón +.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Los textos inactivos o inexistentes muestran el valor por defecto del código (sin romper la UI). Las filas
        del módulo <strong>identidad</strong> son de solo lectura aquí — se editan en Mantenimiento → Identidad y
        se publican con su propio flujo de borrador/versión.
      </p>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo texto" onClick={startCreate}>
          + Texto
        </button>
      ) : null}
    </div>
  )
}
