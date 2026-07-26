import { useState } from 'react'
import type { Sede, SedeTipo } from '@/types/siac'
import { upsertSede } from '../api/catalog'
import { EstadoLabel } from './EstadoLabel'

const TIPO_LABEL: Record<SedeTipo, string> = {
  CENTRAL: 'Central',
  REGIONAL: 'Regional',
  DEPARTAMENTAL: 'Departamental',
}

const TIPO_CLASS: Record<SedeTipo, string> = {
  CENTRAL: 'bg-emerald-100 text-emerald-800',
  REGIONAL: 'bg-sky-100 text-sky-800',
  DEPARTAMENTAL: 'bg-slate-100 text-slate-700',
}

type SedesPanelProps = {
  sedes: Sede[]
  loading: boolean
  error: string | null
  canWrite: boolean
  onReload: () => void
}

export function SedesPanel({ sedes, loading, error, canWrite, onReload }: SedesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [orden, setOrden] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  function startEdit(s: Sede) {
    setEditingId(s.sedeId)
    setNombre(s.nombre)
    setOrden(s.orden != null ? String(s.orden) : '')
    setMsg(null)
  }

  async function saveEdit(s: Sede) {
    setBusy(true)
    setMsg(null)
    try {
      await upsertSede({
        ...s,
        nombre: nombre.trim() || s.nombre,
        orden: orden.trim() === '' ? s.orden : Number(orden),
      })
      setEditingId(null)
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar sede')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActivo(s: Sede) {
    setBusy(true)
    setMsg(null)
    try {
      await upsertSede({ ...s, activo: !s.activo })
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar estado')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando sedes…</p>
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
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm text-slate-600">
          Catálogo Firestore <code className="text-xs">sedes</code> · {sedes.length} registros
        </p>
        <button
          type="button"
          onClick={onReload}
          className="text-sm text-emerald-700 hover:underline"
        >
          Actualizar
        </button>
      </div>
      {msg ? <p className="text-sm text-red-700">{msg}</p> : null}
      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Nombre</th>
              <th className="px-3 py-2 font-medium">Tipo</th>
              <th className="px-3 py-2 font-medium">Depto.</th>
              <th className="px-3 py-2 font-medium">Orden</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {canWrite ? <th className="px-3 py-2 font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {sedes.map((s) => {
              const editing = editingId === s.sedeId
              return (
                <tr key={s.sedeId} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono text-xs">{s.sedeId}</td>
                  <td className="px-3 py-2">
                    {editing ? (
                      <input
                        className="w-full min-w-[12rem] rounded border border-slate-300 px-2 py-1"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        disabled={busy}
                      />
                    ) : (
                      s.nombre
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${TIPO_CLASS[s.tipo]}`}
                    >
                      {TIPO_LABEL[s.tipo]}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{s.departamentoGeo || '—'}</td>
                  <td className="px-3 py-2">
                    {editing ? (
                      <input
                        className="w-16 rounded border border-slate-300 px-2 py-1"
                        value={orden}
                        onChange={(e) => setOrden(e.target.value)}
                        disabled={busy}
                        inputMode="numeric"
                      />
                    ) : (
                      s.orden ?? '—'
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <EstadoLabel activo={s.activo} />
                  </td>
                  {canWrite ? (
                    <td className="px-3 py-2 space-x-2 whitespace-nowrap">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            className="text-emerald-700 hover:underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => void saveEdit(s)}
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            className="text-slate-500 hover:underline"
                            disabled={busy}
                            onClick={() => setEditingId(null)}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="text-emerald-700 hover:underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => startEdit(s)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="text-slate-600 hover:underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => void toggleActivo(s)}
                          >
                            {s.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        </>
                      )}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        Baja lógica = desactivar. Alta de nuevas sedes: seed / iteración posterior.
      </p>
    </div>
  )
}
