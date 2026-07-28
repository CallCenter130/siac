import { useMemo, useState } from 'react'
import { SIAC_ROLES } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type { Sede, SiacUserProfile } from '@/types/siac'
import { deleteUserProfile, upsertUser } from '../api/usersDevices'
import { EstadoLabel } from './EstadoLabel'

type UsuariosPanelProps = {
  sedes: Sede[]
  users: SiacUserProfile[]
  loading: boolean
  error: string | null
  canWrite: boolean
  canDelete: boolean
  currentUid?: string
  currentEmail?: string
  onReload: () => void
}

export function UsuariosPanel({
  sedes,
  users,
  loading,
  error,
  canWrite,
  canDelete,
  currentUid,
  currentEmail,
  onReload,
}: UsuariosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const confirm = useConfirm()
  const [uid, setUid] = useState('')
  const [email, setEmail] = useState('')
  const [roles, setRoles] = useState<string[]>(['VENTANILLA'])
  const [sedeIds, setSedeIds] = useState<string[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const sorted = useMemo(
    () => users.slice().sort((a, b) => a.email.localeCompare(b.email)),
    [users]
  )

  const sedeNombre = useMemo(() => {
    const m = new Map(sedes.map((s) => [s.sedeId, s.nombre]))
    return (ids: string[] | undefined) =>
      ids?.length ? ids.map((id) => m.get(id) || id).join(', ') : '—'
  }, [sedes])

  function toggleRole(role: string) {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]))
  }

  function toggleSede(sedeId: string) {
    setSedeIds((prev) =>
      prev.includes(sedeId) ? prev.filter((s) => s !== sedeId) : [...prev, sedeId]
    )
  }

  function resetForm() {
    setEditing(null)
    setUid('')
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
    setShowForm(false)
  }

  function startCreate() {
    setEditing(null)
    setUid('')
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('usuario-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(u: SiacUserProfile) {
    setEditing(u.uid)
    setUid(u.uid)
    setEmail(u.email)
    setRoles([...u.roles])
    setSedeIds([...(u.sedeIds || [])])
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('usuario-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    await run(async () => {
      const prev = editing ? users.find((u) => u.uid === editing) : undefined
      await upsertUser(
        {
          uid: uid.trim(),
          email: email.trim().toLowerCase(),
          roles,
          sedeIds,
          unidadIds: prev?.unidadIds || [],
          colaIds: prev?.colaIds || [],
          activo: prev ? prev.activo !== false : true,
        },
        currentEmail
      )
      resetForm()
      setMsg('Usuario guardado')
    })
  }

  async function setActivo(u: SiacUserProfile, activo: boolean) {
    await run(async () => {
      await upsertUser({ ...u, activo }, currentEmail)
    })
  }

  async function removeUser(u: SiacUserProfile) {
    if (!canDelete) {
      setMsg('Solo ROOT puede eliminar usuarios')
      return
    }
    if (currentUid && u.uid === currentUid) {
      setMsg('No puedes eliminar tu propio perfil')
      return
    }
    const ok = await confirm(
      `¿Eliminar el perfil de ${u.email}?\n\nSe borra users/{uid} en Firestore. La cuenta de Firebase Auth no se elimina.`,
      { title: 'Eliminar usuario', confirmLabel: 'Eliminar', danger: true }
    )
    if (!ok) return
    await run(async () => {
      await deleteUserProfile(u.uid, currentEmail)
      if (editing === u.uid) resetForm()
      setMsg(`Eliminado: ${u.email}`)
    })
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

  const showActions = canWrite || canDelete

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Usuarios</h2>
          <p className="text-sm font-medium text-slate-600">
            {users.length} perfiles · dominio <code>@mtps.gob.sv</code>
            {canDelete ? ' · eliminar solo ROOT' : ''}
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
          id="usuario-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editing ? 'Editar usuario' : 'Nuevo usuario'}
            </p>
            {editing ? (
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
                Cancelar edición
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="siac-field-label">UID Firebase Auth</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                placeholder="uid tras primer login"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                disabled={busy || !!editing}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Correo</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="correo@mtps.gob.sv"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                required
              />
            </label>
          </div>

          <fieldset>
            <legend className="siac-field-label">Roles</legend>
            <div className="flex flex-wrap gap-3">
              {SIAC_ROLES.map((r) => (
                <label key={r} className="inline-flex items-center gap-1.5 text-sm font-medium">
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
          </fieldset>

          <fieldset>
            <legend className="siac-field-label">Sedes</legend>
            <div className="flex max-h-32 flex-wrap gap-3 overflow-y-auto rounded border border-slate-200 bg-white p-2">
              {sedes.map((s) => (
                <label key={s.sedeId} className="inline-flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={sedeIds.includes(s.sedeId)}
                    onChange={() => toggleSede(s.sedeId)}
                    disabled={busy}
                  />
                  {s.nombre}
                </label>
              ))}
              {sedes.length === 0 ? (
                <p className="text-xs text-slate-500">No hay sedes cargadas.</p>
              ) : null}
            </div>
          </fieldset>

          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editing ? 'Guardar cambios' : 'Guardar usuario'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Roles</th>
              <th className="px-3 py-2">Sedes</th>
              <th className="px-3 py-2">Estado</th>
              {showActions ? <th className="px-3 py-2">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((u) => (
              <tr key={u.uid} className="border-t border-slate-100">
                <td className="px-3 py-2">{u.email}</td>
                <td className="px-3 py-2 text-xs">{u.roles.join(', ') || '—'}</td>
                <td className="px-3 py-2 text-xs">{sedeNombre(u.sedeIds)}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={u.activo !== false} />
                </td>
                {showActions ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    {canWrite ? (
                      <>
                        <button
                          type="button"
                          className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => startEdit(u)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => void setActivo(u, u.activo === false)}
                        >
                          {u.activo === false ? 'Activar' : 'Desactivar'}
                        </button>
                      </>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        className="text-xs text-red-700 hover:underline disabled:opacity-50"
                        disabled={busy || (!!currentUid && u.uid === currentUid)}
                        title={
                          currentUid && u.uid === currentUid
                            ? 'No puedes eliminarte a ti mismo'
                            : 'Eliminar perfil Firestore (solo ROOT)'
                        }
                        onClick={() => void removeUser(u)}
                      >
                        Eliminar
                      </button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={showActions ? 5 : 4} className="px-3 py-3 text-slate-500">
                  Sin usuarios. Alta con uid de Auth (tras primer login) o seed:root.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo usuario" onClick={startCreate}>
          + Usuario
        </button>
      ) : null}
    </div>
  )
}
