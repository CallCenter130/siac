import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import type { ListaMaestraDoc, ListasMeta, OrgUnidad, Sede } from '@/types/siac'
import { deleteListaMaestra, fetchOrgUnidades, upsertListaMaestra } from '../api/catalog'
import { EstadoLabel } from './EstadoLabel'

type ListasPanelProps = {
  meta: ListasMeta | null
  listas: ListaMaestraDoc[]
  sedes: Sede[]
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function ListasPanel({
  meta,
  listas,
  sedes,
  loading,
  error,
  canWrite,
  currentEmail,
  onReload,
}: ListasPanelProps) {
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const [msg, setMsg] = useState<string | null>(null)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [codCategoria, setCodCategoria] = useState('')
  const [categoria, setCategoria] = useState('')
  const [codLista, setCodLista] = useState('')
  const [lista, setLista] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [valorExtra, setValorExtra] = useState('')
  const [direccionVinculada, setDireccionVinculada] = useState('')
  const [unidadId, setUnidadId] = useState('')
  const [orden, setOrden] = useState('0')
  const [sedeId, setSedeId] = useState('')
  /** Unidades para relacionar por nombre (regla UX: nunca pedir el código FK). */
  const [unidades, setUnidades] = useState<OrgUnidad[]>([])

  useEffect(() => {
    if (!showForm) return
    // `fetchOrgUnidades` va por caché compartida del catálogo: no agrega lecturas.
    let cancelado = false
    void fetchOrgUnidades()
      .then((rows) => {
        if (!cancelado) setUnidades(rows)
      })
      .catch(() => undefined)
    return () => {
      cancelado = true
    }
  }, [showForm])

  /** Direcciones publicadas en LIST_DIREC: fuente de «dirección vinculada». */
  const opcionesDireccion = useMemo(
    () =>
      listas
        .filter((l) => l.codCategoria === 'LIST_DIREC' && l.activo !== false)
        .sort((a, b) => a.orden - b.orden || a.lista.localeCompare(b.lista)),
    [listas]
  )

  const direccionesOrg = useMemo(
    () => unidades.filter((u) => u.tipo === 'DIRECCION' && u.activo !== false),
    [unidades]
  )

  const sorted = useMemo(
    () =>
      listas
        .slice()
        .sort(
          (a, b) =>
            a.codCategoria.localeCompare(b.codCategoria) ||
            a.orden - b.orden ||
            a.codLista.localeCompare(b.codLista)
        ),
    [listas]
  )

  const categoriasExistentes = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of listas) {
      if (!map.has(l.codCategoria)) map.set(l.codCategoria, l.categoria || l.codCategoria)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [listas])

  const sedeNombre = useMemo(() => {
    const m = new Map(sedes.map((s) => [s.sedeId, s.nombre]))
    return (id?: string) => (id ? m.get(id) || id : '—')
  }, [sedes])

  function rowKey(r: ListaMaestraDoc) {
    return `${r.codCategoria}_${r.codLista}`
  }

  function resetForm() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    setShowForm(false)
  }

  function startCreate() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(r: ListaMaestraDoc) {
    setEditingKey(rowKey(r))
    setCodCategoria(r.codCategoria)
    setCategoria(r.categoria)
    setCodLista(r.codLista)
    setLista(r.lista)
    setDescripcion(r.descripcion || '')
    setValorExtra(r.valorExtra || '')
    setDireccionVinculada(r.direccionVinculada || '')
    setUnidadId(r.unidadId || '')
    setOrden(String(r.orden ?? 0))
    setSedeId(r.sedeId || '')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
    const catCode = codCategoria.trim().toUpperCase()
    const listCode = codLista.trim().toUpperCase()
    if (!catCode || !listCode || !lista.trim()) {
      setMsg('Completa categoría, código y nombre de lista')
      return
    }
    await run(async () => {
      const existing = listas.find((x) => rowKey(x) === `${catCode}_${listCode}`)
      await upsertListaMaestra(
        {
          codCategoria: catCode,
          categoria: categoria.trim() || catCode,
          codLista: listCode,
          lista: lista.trim(),
          descripcion: descripcion.trim() || undefined,
          valorExtra: valorExtra.trim() || undefined,
          direccionVinculada: direccionVinculada.trim() || undefined,
          unidadId: unidadId.trim() || undefined,
          orden: Number(orden) || 0,
          activo: existing ? existing.activo !== false : true,
          sedeId: sedeId || undefined,
        },
        currentEmail
      )
      resetForm()
      setMsg('Lista guardada')
    })
  }

  async function toggleActivo(r: ListaMaestraDoc) {
    await run(async () => {
      await upsertListaMaestra({ ...r, activo: !r.activo }, currentEmail)
    })
  }

  async function remove(r: ListaMaestraDoc) {
    const ok = await confirm(`¿Eliminar «${r.lista}» (${r.codCategoria}/${r.codLista})?\nSe borrará de Firestore.`, {
      title: 'Eliminar registro',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await deleteListaMaestra(r.codCategoria, r.codLista, currentEmail)
      if (editingKey === rowKey(r)) resetForm()
    })
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando listas…</p>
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
          <h2 className="siac-section-title">Listas maestras</h2>
          <p className="text-sm font-medium text-slate-600">
            {listas.length} ítems · v{meta?.version ?? '—'}
            {meta?.publishedAt ? ` · ${meta.publishedAt}` : ''}
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-sm font-semibold text-mtps-navy hover:underline">
          Actualizar
        </button>
      </div>

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      {canWrite && showForm ? (
        <form
          id="lista-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editingKey ? 'Editar ítem de lista' : 'Nuevo ítem de lista'}
            </p>
            {editingKey ? (
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
                Cancelar edición
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Cód. categoría</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                list="lista-categorias"
                placeholder="TIPOS_DOC"
                value={codCategoria}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase()
                  setCodCategoria(v)
                  const known = categoriasExistentes.find(([c]) => c === v)
                  if (known) setCategoria(known[1])
                }}
                disabled={busy || !!editingKey}
                required
              />
              <datalist id="lista-categorias">
                {categoriasExistentes.map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nombre categoría</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Tipos de documento"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Cód. lista</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                placeholder="DUI"
                value={codLista}
                onChange={(e) => setCodLista(e.target.value.toUpperCase())}
                disabled={busy || !!editingKey}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nombre lista</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Documento único de identidad"
                value={lista}
                onChange={(e) => setLista(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Descripción</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Opcional"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Valor extra</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="VISITA | AUDIENCIA | CORRESPONDENCIA"
                value={valorExtra}
                onChange={(e) => setValorExtra(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Dirección que atiende el trámite</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={direccionVinculada}
                onChange={(e) => setDireccionVinculada(e.target.value)}
                disabled={busy}
              >
                <option value="">El agente la elige al registrar</option>
                {opcionesDireccion.map((d) => (
                  <option key={d.codLista} value={d.codLista}>
                    {d.lista}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Unidad organizativa (solo LIST_DIREC)</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={unidadId}
                onChange={(e) => setUnidadId(e.target.value)}
                disabled={busy}
              >
                <option value="">Sin vincular</option>
                {direccionesOrg.map((u) => (
                  <option key={u.unidadId} value={u.unidadId}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Orden</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                type="number"
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-2">
              <span className="siac-field-label">Sede (opcional)</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                disabled={busy}
              >
                <option value="">Nacional (todas)</option>
                {sedes.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingKey ? 'Guardar cambios' : 'Guardar ítem'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Categoría</th>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Lista</th>
              <th className="px-3 py-2 font-medium">Extra / vínculo</th>
              <th className="px-3 py-2 font-medium">Sede</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {canWrite ? <th className="px-3 py-2 font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={rowKey(row)} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <div className="font-medium">{row.categoria || row.codCategoria}</div>
                  <div className="font-mono text-xs text-slate-400">{row.codCategoria}</div>
                </td>
                <td className="px-3 py-2 font-mono text-xs">{row.codLista}</td>
                <td className="px-3 py-2">
                  {row.lista}
                  {row.descripcion ? (
                    <div className="text-xs text-slate-500">{row.descripcion}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                  {[
                    row.valorExtra,
                    row.direccionVinculada ? `→${row.direccionVinculada}` : null,
                    row.unidadId || null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </td>
                <td className="px-3 py-2 text-xs text-slate-600">{sedeNombre(row.sedeId)}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={row.activo} />
                </td>
                {canWrite ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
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
                  </td>
                ) : null}
              </tr>
            ))}
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} className="px-3 py-3 text-slate-500">
                  Sin listas. Crea el primer ítem arriba.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        También puedes publicar desde Sheet <code>SIAC_LISTAS_MAESTRAS</code> (GAS → Publicar
        listas). Los cambios en Mant. incrementan <code>listasMeta.version</code>. Catálogo STT:{' '}
        hoja <code>SERVICIOS</code> + menú <strong>Publicar servicios</strong> (F1.2 · puente{' '}
        <code>tramiteCod</code> ↔ <code>LIST_TRAM</code>).
      </p>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo ítem de lista" onClick={startCreate}>
          + Lista
        </button>
      ) : null}
    </div>
  )
}
