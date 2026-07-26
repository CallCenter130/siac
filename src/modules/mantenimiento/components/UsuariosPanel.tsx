import { useMemo, useState } from 'react'
import { SIAC_ROLES } from '@/core'
import type { Sede, SiacUserProfile } from '@/types/siac'
import { upsertUser } from '../api/usersDevices'
import { EstadoLabel } from './EstadoLabel'

type UsuariosPanelProps = {
  sedes: Sede[]
  users: SiacUserProfile[]
  loading: boolean
  error: string | null
  canWrite: boolean
  onReload: () => void
}

export function UsuariosPanel({
  sedes,
  users,
  loading,
  error,
  canWrite,
  onReload,
}: UsuariosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [uid, setUid] = useState('')
  const [email, setEmail] = useState('')
  const [roles, setRoles] = useState<string[]>(['VENTANILLA'])
  const [sedeIds, setSedeIds] = useState<string[]>([])
  const [editing, setEditing] = useState<string | null>(null)

  const sorted = useMemo(
    () => users.slice().sort((a, b) => a.email.localeCompare(b.email)),
    [users]
  )

  function toggleRole(role: string) {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]))
  }

  function toggleSede(sedeId: string) {
    setSedeIds((prev) =>
      prev.includes(sedeId) ? prev.filter((s) => s !== sedeId) : [...prev, sedeId]
    )
  }

  function startEdit(u: SiacUserProfile) {
    setEditing(u.uid)
    setUid(u.uid)
    setEmail(u.email)
    setRoles([...u.roles])
    setSedeIds([...(u.sedeIds || [])])
    setMsg(null)
  }

  function resetForm() {
    setEditing(null)
    setUid('')
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
  }

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      await upsertUser({
        uid: uid.trim(),
        email: email.trim().toLowerCase(),
        roles,
        sedeIds,
        unidadIds: [],
        colaIds: [],
        activo: true,
      })
      resetForm()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  async function setActivo(u: SiacUserProfile, activo: boolean) {
    setBusy(true)
    setMsg(null)
    try {
      await upsertUser({ ...u, activo })
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar estado')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Cargando usuarios…</p>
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
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm text-slate-600">
          Perfiles <code className="text-xs">users</code> · {users.length} · solo dominio{' '}
          <code>@mtps.gob.sv</code>
        </p>
        <button type="button" onClick={onReload} className="text-sm text-emerald-700 hover:underline">
          Actualizar
        </button>
      </div>
      {msg ? <p className="text-sm text-red-700">{msg}</p> : null}

      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Roles</th>
              <th className="px-3 py-2">Sedes</th>
              <th className="px-3 py-2">Estado</th>
              {canWrite ? <th className="px-3 py-2">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((u) => (
              <tr key={u.uid} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  {u.email}
                  <div className="font-mono text-[10px] text-slate-400">{u.uid}</div>
                </td>
                <td className="px-3 py-2 text-xs">{u.roles.join(', ') || '—'}</td>
                <td className="px-3 py-2 text-xs">{u.sedeIds?.join(', ') || '—'}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={u.activo !== false} />
                </td>
                {canWrite ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      className="text-emerald-700 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => startEdit(u)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-slate-600 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void setActivo(u, u.activo === false)}
                    >
                      {u.activo === false ? 'Activar' : 'Desactivar'}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 5 : 4} className="px-3 py-3 text-slate-500">
                  Sin usuarios. Alta con uid de Auth (tras primer login) o seed:root.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <form
          className="space-y-3 border-t border-slate-100 pt-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <p className="text-xs font-medium text-slate-600">
            {editing ? `Editar ${editing}` : 'Alta / merge usuario'}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              className="min-w-[14rem] rounded border border-slate-300 px-2 py-1 font-mono text-xs"
              placeholder="uid Firebase Auth"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              disabled={busy || !!editing}
              required
            />
            <input
              className="min-w-[14rem] rounded border border-slate-300 px-2 py-1"
              placeholder="correo@mtps.gob.sv"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              required
            />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-500">Roles</p>
            <div className="flex flex-wrap gap-2">
              {SIAC_ROLES.map((r) => (
                <label key={r} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={roles.includes(r)}
                    onChange={() => toggleRole(r)}
                    disabled={busy}
                  />
                  {r}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-500">Sedes</p>
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
              {sedes.map((s) => (
                <label key={s.sedeId} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={sedeIds.includes(s.sedeId)}
                    onChange={() => toggleSede(s.sedeId)}
                    disabled={busy}
                  />
                  {s.sedeId}
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-800 disabled:opacity-50"
              disabled={busy}
            >
              Guardar
            </button>
            {editing ? (
              <button type="button" className="text-slate-600 underline" onClick={resetForm}>
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  )
}
