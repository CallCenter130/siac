import { useMemo, useState } from 'react'
import type { Cola, OrgUnidad, Sede, Servicio } from '@/types/siac'
import { upsertCola, upsertSedeServicio, upsertServicio } from '../api/catalog'
import { useOrgCatalog, useSedeOperativa } from '../hooks/useOrg'
import { EstadoLabel } from './EstadoLabel'

type OrgColasPanelProps = {
  sedes: Sede[]
  canWrite: boolean
}

export function OrgColasPanel({ sedes, canWrite }: OrgColasPanelProps) {
  const [sedeId, setSedeId] = useState(
    sedes.find((s) => s.sedeId === 'SS-CENTRAL')?.sedeId || sedes[0]?.sedeId || ''
  )
  const org = useOrgCatalog()
  const op = useSedeOperativa(sedeId)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const [srvId, setSrvId] = useState('')
  const [srvNombre, setSrvNombre] = useState('')
  const [srvUnidad, setSrvUnidad] = useState('')

  const [colaId, setColaId] = useState('')
  const [colaNombre, setColaNombre] = useState('')
  const [colaPrefijo, setColaPrefijo] = useState('')
  const [colaModo, setColaModo] = useState<Cola['modoAtencion']>('VENTANILLA')

  const [dispServicio, setDispServicio] = useState('')
  const [dispCola, setDispCola] = useState('')

  const servicioById = useMemo(() => {
    const m = new Map<string, Servicio>()
    org.servicios.forEach((s) => m.set(s.servicioId, s))
    return m
  }, [org.servicios])

  const unidadById = useMemo(() => {
    const m = new Map<string, OrgUnidad>()
    org.unidades.forEach((u) => m.set(u.unidadId, u))
    return m
  }, [org.unidades])

  const direcciones = org.unidades.filter((u) => u.tipo === 'DIRECCION')

  function reloadAll() {
    org.reload()
    op.reload()
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      reloadAll()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-slate-500">Sede</span>
          <select
            className="rounded border border-slate-300 px-2 py-1.5"
            value={sedeId}
            onChange={(e) => setSedeId(e.target.value)}
          >
            {sedes.map((s) => (
              <option key={s.sedeId} value={s.sedeId}>
                {s.sedeId} — {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="text-sm text-emerald-700 hover:underline"
          onClick={reloadAll}
        >
          Actualizar
        </button>
      </div>

      {(org.error || op.error || msg) && (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {msg || org.error || op.error}
        </p>
      )}

      {(org.loading || op.loading) && <p className="text-sm text-slate-500">Cargando…</p>}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-800">Árbol orgánico (nacional)</h2>
        {direcciones.length === 0 && !org.loading ? (
          <p className="text-sm text-amber-800">
            Sin <code>orgUnidades</code>. Ejecuta seed F0.5b (
            <code>npm run seed:f05b</code> o Action <strong>Seed Firestore F0.5b</strong>).
          </p>
        ) : (
          <ul className="space-y-3 text-sm">
            {direcciones.map((dir) => {
              const jefs = org.unidades.filter((u) => u.parentId === dir.unidadId)
              const serviciosDir = org.servicios.filter((s) => s.unidadId === dir.unidadId)
              return (
                <li key={dir.unidadId} className="rounded border border-slate-200 p-3">
                  <p className="font-medium">
                    <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs">DIRECCIÓN</span>
                    {dir.nombre}{' '}
                    <span className="font-mono text-xs text-slate-500">{dir.unidadId}</span>
                  </p>
                  {serviciosDir.length > 0 && (
                    <ul className="mt-2 space-y-1 pl-4 text-slate-700">
                      {serviciosDir.map((s) => (
                        <li key={s.servicioId} className="flex flex-wrap items-center gap-2">
                          <span>
                            · {s.nombre}{' '}
                            <span className="font-mono text-xs text-slate-400">{s.servicioId}</span>
                            {!s.activo ? (
                              <span className="ml-1 text-xs text-slate-400">(inactivo)</span>
                            ) : null}
                          </span>
                          {canWrite ? (
                            <button
                              type="button"
                              className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
                              disabled={busy}
                              onClick={() =>
                                void run(() => upsertServicio({ ...s, activo: !s.activo }))
                              }
                            >
                              {s.activo ? 'Desactivar' : 'Activar'}
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {jefs.map((j) => {
                    const srvs = org.servicios.filter((s) => s.unidadId === j.unidadId)
                    return (
                      <div key={j.unidadId} className="mt-3 border-l-2 border-emerald-200 pl-3">
                        <p>
                          <span className="mr-2 rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-800">
                            JEFATURA
                          </span>
                          {j.nombre}{' '}
                          <span className="font-mono text-xs text-slate-500">{j.unidadId}</span>
                        </p>
                        <ul className="mt-1 space-y-1 pl-2 text-slate-700">
                          {srvs.map((s) => (
                            <li key={s.servicioId} className="flex flex-wrap items-center gap-2">
                              <span>
                                · {s.nombre}{' '}
                                <span className="font-mono text-xs text-slate-400">{s.servicioId}</span>
                                {!s.activo ? (
                                  <span className="ml-1 text-xs text-slate-400">(inactivo)</span>
                                ) : null}
                              </span>
                              {canWrite ? (
                                <button
                                  type="button"
                                  className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
                                  disabled={busy}
                                  onClick={() =>
                                    void run(() => upsertServicio({ ...s, activo: !s.activo }))
                                  }
                                >
                                  {s.activo ? 'Desactivar' : 'Activar'}
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </li>
              )
            })}
          </ul>
        )}

        {canWrite ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              const id = srvId.trim().toUpperCase()
              const unidadId = srvUnidad || org.unidades[0]?.unidadId
              if (!id || !srvNombre.trim() || !unidadId) {
                setMsg('Servicio: id, nombre y unidad requeridos')
                return
              }
              void run(async () => {
                await upsertServicio({
                  servicioId: id,
                  unidadId,
                  nombre: srvNombre.trim(),
                  activo: true,
                })
                setSrvId('')
                setSrvNombre('')
              })
            }}
          >
            <p className="w-full text-xs font-medium text-slate-600">Alta servicio</p>
            <input
              className="rounded border border-slate-300 px-2 py-1 font-mono text-xs"
              placeholder="SRV-…"
              value={srvId}
              onChange={(e) => setSrvId(e.target.value)}
              disabled={busy}
            />
            <input
              className="min-w-[12rem] rounded border border-slate-300 px-2 py-1"
              placeholder="Nombre"
              value={srvNombre}
              onChange={(e) => setSrvNombre(e.target.value)}
              disabled={busy}
            />
            <select
              className="rounded border border-slate-300 px-2 py-1"
              value={srvUnidad || org.unidades[0]?.unidadId || ''}
              onChange={(e) => setSrvUnidad(e.target.value)}
              disabled={busy}
            >
              {org.unidades.map((u) => (
                <option key={u.unidadId} value={u.unidadId}>
                  {u.unidadId} — {u.nombre}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded bg-emerald-700 px-3 py-1 text-white hover:bg-emerald-800 disabled:opacity-50"
              disabled={busy}
            >
              Guardar servicio
            </button>
          </form>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-800">Colas en {sedeId || '—'}</h2>
        <div className="overflow-x-auto rounded border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Cola</th>
                <th className="px-3 py-2">Prefijo</th>
                <th className="px-3 py-2">Modo</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2">Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {op.colas.map((c) => (
                <tr key={c.colaId} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    {c.nombre}{' '}
                    <span className="font-mono text-xs text-slate-400">{c.colaId}</span>
                  </td>
                  <td className="px-3 py-2 font-mono">{c.prefijoTicket}</td>
                  <td className="px-3 py-2">{c.modoAtencion}</td>
                  <td className="px-3 py-2">
                    <EstadoLabel activo={c.activo} />
                  </td>
                  {canWrite ? (
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void run(() => upsertCola({ ...c, activo: !c.activo }))}
                      >
                        {c.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {!op.loading && op.colas.length === 0 ? (
                <tr>
                  <td colSpan={canWrite ? 5 : 4} className="px-3 py-3 text-slate-500">
                    Sin colas para esta sede.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {canWrite && sedeId ? (
          <form
            className="flex flex-wrap items-end gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              const id = colaId.trim().toUpperCase()
              const pref = colaPrefijo.trim().toUpperCase()
              if (!id || !colaNombre.trim() || !pref) {
                setMsg('Cola: id, nombre y prefijo requeridos')
                return
              }
              void run(async () => {
                await upsertCola({
                  colaId: id,
                  sedeId,
                  codigo: pref,
                  nombre: colaNombre.trim(),
                  prefijoTicket: pref,
                  modoAtencion: colaModo,
                  activo: true,
                })
                setColaId('')
                setColaNombre('')
                setColaPrefijo('')
              })
            }}
          >
            <p className="w-full text-xs font-medium text-slate-600">Alta cola en sede</p>
            <input
              className="rounded border border-slate-300 px-2 py-1 font-mono text-xs"
              placeholder="COLA-…"
              value={colaId}
              onChange={(e) => setColaId(e.target.value)}
              disabled={busy}
            />
            <input
              className="min-w-[10rem] rounded border border-slate-300 px-2 py-1"
              placeholder="Nombre"
              value={colaNombre}
              onChange={(e) => setColaNombre(e.target.value)}
              disabled={busy}
            />
            <input
              className="w-16 rounded border border-slate-300 px-2 py-1 font-mono"
              placeholder="A"
              value={colaPrefijo}
              onChange={(e) => setColaPrefijo(e.target.value)}
              disabled={busy}
              maxLength={4}
            />
            <select
              className="rounded border border-slate-300 px-2 py-1"
              value={colaModo}
              onChange={(e) => setColaModo(e.target.value as Cola['modoAtencion'])}
              disabled={busy}
            >
              <option value="VENTANILLA">VENTANILLA</option>
              <option value="COLAB_INTEGRAL">COLAB_INTEGRAL</option>
              <option value="MIXTO">MIXTO</option>
            </select>
            <button
              type="submit"
              className="rounded bg-emerald-700 px-3 py-1 text-white hover:bg-emerald-800 disabled:opacity-50"
              disabled={busy}
            >
              Guardar cola
            </button>
          </form>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-800">
          Disposición servicios → cola ({sedeId || '—'})
        </h2>
        <div className="overflow-x-auto rounded border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Servicio</th>
                <th className="px-3 py-2">Unidad</th>
                <th className="px-3 py-2">Cola</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2">Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {op.disposicion.map((d) => {
                const srv = servicioById.get(d.servicioId)
                const uni = srv ? unidadById.get(srv.unidadId) : undefined
                return (
                  <tr key={`${d.sedeId}_${d.servicioId}`} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      {srv?.nombre || d.servicioId}
                      <div className="font-mono text-xs text-slate-400">{d.servicioId}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{uni?.nombre || srv?.unidadId || '—'}</td>
                    <td className="px-3 py-2">
                      {canWrite ? (
                        <select
                          className="rounded border border-slate-300 px-1 py-0.5 font-mono text-xs"
                          value={d.colaId}
                          disabled={busy}
                          onChange={(e) =>
                            void run(() =>
                              upsertSedeServicio({ ...d, colaId: e.target.value })
                            )
                          }
                        >
                          {op.colas.map((c) => (
                            <option key={c.colaId} value={c.colaId}>
                              {c.colaId}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-mono text-xs">{d.colaId}</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <EstadoLabel activo={d.activo} />
                    </td>
                    {canWrite ? (
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() =>
                            void run(() => upsertSedeServicio({ ...d, activo: !d.activo }))
                          }
                        >
                          {d.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
              {!op.loading && op.disposicion.length === 0 ? (
                <tr>
                  <td colSpan={canWrite ? 5 : 4} className="px-3 py-3 text-slate-500">
                    Sin disposición en esta sede.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {canWrite && sedeId ? (
          <form
            className="flex flex-wrap items-end gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              if (!dispServicio || !dispCola) {
                setMsg('Disposición: elige servicio y cola')
                return
              }
              void run(async () => {
                await upsertSedeServicio({
                  sedeId,
                  servicioId: dispServicio,
                  colaId: dispCola,
                  activo: true,
                })
                setDispServicio('')
                setDispCola('')
              })
            }}
          >
            <p className="w-full text-xs font-medium text-slate-600">
              Activar servicio en esta sede → cola
            </p>
            <select
              className="rounded border border-slate-300 px-2 py-1"
              value={dispServicio}
              onChange={(e) => setDispServicio(e.target.value)}
              disabled={busy}
            >
              <option value="">Servicio…</option>
              {org.servicios.map((s) => (
                <option key={s.servicioId} value={s.servicioId}>
                  {s.servicioId} — {s.nombre}
                </option>
              ))}
            </select>
            <select
              className="rounded border border-slate-300 px-2 py-1"
              value={dispCola}
              onChange={(e) => setDispCola(e.target.value)}
              disabled={busy}
            >
              <option value="">Cola…</option>
              {op.colas.map((c) => (
                <option key={c.colaId} value={c.colaId}>
                  {c.colaId} — {c.nombre}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded bg-emerald-700 px-3 py-1 text-white hover:bg-emerald-800 disabled:opacity-50"
              disabled={busy}
            >
              Guardar disposición
            </button>
          </form>
        ) : null}

        <p className="text-xs text-slate-500">
          Correlativo de ticket = prefijo de la <strong>cola</strong> (no del servicio). Baja =
          desactivar (sin borrar docs).
        </p>
      </section>
    </div>
  )
}
