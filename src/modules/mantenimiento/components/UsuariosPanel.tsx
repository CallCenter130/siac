import { useMemo, useState } from 'react'
import {
  assignableRoles,
  canManageUserProfile,
  isReservedRole,
  roleLabel,
  rolesRequierenSede,
} from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type { Sede, SiacDirectoryUser } from '@/types/siac'
import {
  deleteUserInvite,
  deleteUserProfile,
  upsertUser,
  upsertUserInvite,
} from '../api/usersDevices'
import { EstadoLabel } from './EstadoLabel'

type UsuariosPanelProps = {
  sedes: Sede[]
  users: SiacDirectoryUser[]
  loading: boolean
  error: string | null
  canWrite: boolean
  canDelete: boolean
  /** Solo ROOT ve/edita/asigna perfiles ROOT (cuadro operativo). */
  actorIsRoot: boolean
  currentUid?: string
  currentEmail?: string
  onReload: () => void
}

type EditTarget =
  | { mode: 'create' }
  | { mode: 'edit-linked'; uid: string }
  | { mode: 'edit-pending'; email: string }

export function UsuariosPanel({
  sedes,
  users,
  loading,
  error,
  canWrite,
  canDelete,
  actorIsRoot,
  currentUid,
  currentEmail,
  onReload,
}: UsuariosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const confirm = useConfirm()
  const [email, setEmail] = useState('')
  const [roles, setRoles] = useState<string[]>(['VENTANILLA'])
  const [sedeIds, setSedeIds] = useState<string[]>([])
  const [target, setTarget] = useState<EditTarget | null>(null)

  const visibleUsers = useMemo(
    () => users.filter((u) => canManageUserProfile(actorIsRoot, u.roles)),
    [users, actorIsRoot]
  )

  const roleOptions = useMemo(() => assignableRoles(actorIsRoot), [actorIsRoot])

  const sorted = useMemo(
    () =>
      visibleUsers.slice().sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'pending' ? -1 : 1
        return a.email.localeCompare(b.email)
      }),
    [visibleUsers]
  )

  const pendingCount = useMemo(
    () => visibleUsers.filter((u) => u.kind === 'pending').length,
    [visibleUsers]
  )
  const linkedCount = visibleUsers.length - pendingCount

  /** 4 columnas geográficas del wireframe (departamentos mock → sedes reales por departamentoGeo). */
  const { sedeColumns, orphanSedes } = useMemo(() => {
    const cols: { id: string; label: string; deps: string[] }[] = [
      { id: 'centro', label: 'Centro', deps: ['SAN SALVADOR', 'LA LIBERTAD', 'CHALATENANGO'] },
      { id: 'occidente', label: 'Occidente', deps: ['SANTA ANA', 'AHUACHAPAN', 'SONSONATE'] },
      {
        id: 'paracentral',
        label: 'Paracentral',
        deps: ['LA PAZ', 'SAN VICENTE', 'CABAÑAS', 'CUSCATLAN'],
      },
      { id: 'oriente', label: 'Oriente', deps: ['SAN MIGUEL', 'USULUTAN', 'MORAZAN', 'LA UNION'] },
    ]
    const norm = (d: string) =>
      d
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toUpperCase()
        .trim()
    const byDep = new Map<string, Sede[]>()
    for (const s of sedes) {
      const key = norm(s.departamentoGeo || '')
      if (!key) continue
      const list = byDep.get(key) || []
      list.push(s)
      byDep.set(key, list)
    }
    const placed = new Set<string>()
    const sedeColumns = cols.map((c) => {
      const list: Sede[] = []
      for (const dep of c.deps) {
        for (const s of byDep.get(norm(dep)) || []) {
          list.push(s)
          placed.add(s.sedeId)
        }
      }
      list.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || a.nombre.localeCompare(b.nombre))
      return { id: c.id, label: c.label, sedes: list }
    })
    const orphanSedes = sedes
      .filter((s) => !placed.has(s.sedeId))
      .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || a.nombre.localeCompare(b.nombre))
    return { sedeColumns, orphanSedes }
  }, [sedes])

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
    setTarget(null)
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
  }

  function startCreate() {
    setTarget({ mode: 'create' })
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('usuario-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(u: SiacDirectoryUser) {
    if (u.kind === 'pending') {
      setTarget({ mode: 'edit-pending', email: u.email })
    } else {
      setTarget({ mode: 'edit-linked', uid: u.uid })
    }
    setEmail(u.email)
    setRoles([...u.roles])
    setSedeIds([...(u.sedeIds || [])])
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
    if (!target) return
    await run(async () => {
      const normalized = email.trim().toLowerCase()
      if (!roles.length) {
        throw new Error('Seleccioná al menos un rol.')
      }
      // Sin sede, AGENTE SIAC / SUPERVISOR / SEDE ADMIN ven el selector vacío en Ventanilla.
      if (rolesRequierenSede(roles) && sedeIds.length === 0) {
        throw new Error(
          'AGENTE SIAC, SUPERVISOR SIAC y SEDE ADMINISTRADOR requieren al menos una sede asignada.'
        )
      }
      if (target.mode === 'edit-linked') {
        const prev = users.find((u) => u.kind === 'linked' && u.uid === target.uid)
        if (!prev || prev.kind !== 'linked') throw new Error('Usuario no encontrado')
        await upsertUser(
          {
            uid: prev.uid,
            email: normalized,
            roles,
            sedeIds,
            unidadIds: prev.unidadIds || [],
            colaIds: prev.colaIds || [],
            activo: prev.activo !== false,
          },
          currentEmail
        )
        setMsg('Perfil actualizado')
      } else {
        const existsLinked = users.some(
          (u) => u.kind === 'linked' && u.email.toLowerCase() === normalized
        )
        if (target.mode === 'create' && existsLinked) {
          throw new Error('Ese correo ya tiene perfil vinculado. Usá Editar en la tabla.')
        }
        await upsertUserInvite(
          {
            email: normalized,
            roles,
            sedeIds,
            unidadIds: [],
            colaIds: [],
            activo: true,
          },
          currentEmail
        )
        setMsg(
          target.mode === 'create'
            ? 'Invitación guardada. El UID se vinculará al primer inicio de sesión con Google.'
            : 'Invitación actualizada'
        )
      }
      resetForm()
    })
  }

  async function setActivo(u: SiacDirectoryUser, activo: boolean) {
    if (u.kind !== 'linked') {
      setMsg('Activá/desactivá tras el primer login, o eliminá la invitación.')
      return
    }
    await run(async () => {
      await upsertUser({ ...u, activo }, currentEmail)
    })
  }

  async function removeUser(u: SiacDirectoryUser) {
    if (!canDelete) {
      setMsg('Solo ROOT puede eliminar usuarios')
      return
    }
    if (u.kind === 'linked' && currentUid && u.uid === currentUid) {
      setMsg('No puedes eliminar tu propio perfil')
      return
    }
    if (u.kind === 'pending') {
      const ok = await confirm(
        `¿Eliminar la invitación de ${u.email}?\n\nEsa persona no podrá entrar hasta una nueva alta.`,
        { title: 'Eliminar invitación', confirmLabel: 'Eliminar', danger: true }
      )
      if (!ok) return
      await run(async () => {
        await deleteUserInvite(u.email, currentEmail)
        if (target?.mode === 'edit-pending' && target.email === u.email) resetForm()
        setMsg(`Invitación eliminada: ${u.email}`)
      })
      return
    }
    const ok = await confirm(
      `¿Eliminar el perfil de ${u.email}?\n\nSe borra users/{uid} en Firestore. La cuenta de Firebase Auth no se elimina.`,
      { title: 'Eliminar usuario', confirmLabel: 'Eliminar', danger: true }
    )
    if (!ok) return
    await run(async () => {
      await deleteUserProfile(u.uid, currentEmail)
      if (target?.mode === 'edit-linked' && target.uid === u.uid) resetForm()
      setMsg(`Eliminado: ${u.email}`)
    })
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-mtps-line/80 bg-white/80 px-5 py-10 text-center text-sm text-slate-500">
        Cargando directorio de personal…
      </div>
    )
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <p className="font-semibold">No se pudo cargar usuarios</p>
        <p className="mt-1">{error}</p>
        <button type="button" className="mt-3 font-semibold text-mtps-navy underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  const showActions = canWrite || canDelete
  const formOpen = Boolean(target)

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-2xl border border-mtps-navy/10 bg-gradient-to-br from-[#111E60] via-[#1A2A75] to-[#243a8c] px-5 py-6 text-white shadow-sm sm:px-7">
        <div
          className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
              Control de acceso
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Personal SIAC</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              Registrá correo, roles y sedes. El UID de Firebase Auth se genera al primer login con
              Google y se vincula solo — sin copiar códigos a mano.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatChip label="Vinculados" value={linkedCount} />
            <StatChip label="Pendientes" value={pendingCount} accent />
            <button
              type="button"
              onClick={onReload}
              className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur hover:bg-white/20"
            >
              Actualizar
            </button>
          </div>
        </div>
      </header>

      {msg ? (
        <p
          className="rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
          role="status"
        >
          {msg}
        </p>
      ) : null}

      {canWrite && formOpen && target ? (
        <form
          id="usuario-form"
          className="overflow-hidden rounded-2xl border border-mtps-line bg-white shadow-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mtps-line bg-slate-50/80 px-5 py-4">
            <div>
              <p className="font-display text-lg font-bold text-mtps-navy">
                {target.mode === 'create'
                  ? 'Nuevo acceso'
                  : target.mode === 'edit-pending'
                    ? 'Editar invitación'
                    : 'Editar perfil'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {target.mode === 'edit-linked'
                  ? 'Cambios sobre users/{uid} ya vinculado'
                  : 'Se guarda como invitación hasta el primer inicio de sesión'}
              </p>
            </div>
            <button
              type="button"
              className="text-sm font-medium text-slate-600 underline-offset-2 hover:underline"
              onClick={resetForm}
            >
              Cancelar
            </button>
          </div>

          <div className="space-y-5 px-5 py-5">
            <label className="block">
              <span className="siac-field-label">Correo institucional</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none ring-mtps-navy/30 focus:ring-2"
                placeholder="nombre.apellido@mtps.gob.sv"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy || target.mode !== 'create'}
                required
              />
            </label>

            {/* Wireframe: Roles (izq. 2 cols) | Sedes (der. 4 cols por zona geográfica) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,14rem)_1fr] xl:grid-cols-[minmax(0,16rem)_1fr]">
              <fieldset>
                <legend className="siac-field-label">Roles disponibles</legend>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {roleOptions.map((r) => {
                    const on = roles.includes(r)
                    const reserved = isReservedRole(r)
                    return (
                      <label
                        key={r}
                        title={
                          reserved
                            ? 'Módulo futuro (CC / contacto / ética) — aún no abre Ventanilla ni Mantenimiento'
                            : r
                        }
                        className={`flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs font-semibold transition ${
                          on ? 'bg-mtps-navy/10 text-mtps-navy' : 'text-slate-700 hover:bg-slate-50'
                        } ${reserved ? 'opacity-80' : ''}`}
                      >
                        <input
                          type="checkbox"
                          className="accent-[rgb(var(--mtps-navy))]"
                          checked={on}
                          onChange={() => toggleRole(r)}
                          disabled={busy}
                        />
                        <span className="leading-tight">
                          {roleLabel(r)}
                          {reserved ? (
                            <span className="ml-1 text-[9px] font-medium text-slate-400">· pronto</span>
                          ) : null}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              <fieldset
                className={
                  rolesRequierenSede(roles) && sedeIds.length === 0
                    ? 'rounded-md ring-2 ring-amber-400 ring-offset-2'
                    : undefined
                }
              >
                <legend className="siac-field-label">
                  Sedes
                  {rolesRequierenSede(roles) ? (
                    <span className="ml-1 font-normal text-amber-700">(obligatorio para este rol)</span>
                  ) : null}
                </legend>
                <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                  {sedeColumns.map((col) => (
                    <div key={col.id} className="min-w-0 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        {col.label}
                      </p>
                      <ul className="space-y-1">
                        {col.sedes.map((s) => {
                          const on = sedeIds.includes(s.sedeId)
                          return (
                            <li key={s.sedeId}>
                              <label
                                className={`flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-xs transition ${
                                  on
                                    ? 'bg-mtps-accent/15 font-semibold text-mtps-ink'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 shrink-0 accent-[rgb(var(--mtps-navy))]"
                                  checked={on}
                                  onChange={() => toggleSede(s.sedeId)}
                                  disabled={busy}
                                />
                                <span className="leading-snug">{s.nombre}</span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
                {sedes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No hay sedes cargadas.</p>
                ) : null}
                {orphanSedes.length > 0 ? (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Otras
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {orphanSedes.map((s) => {
                        const on = sedeIds.includes(s.sedeId)
                        return (
                          <label
                            key={s.sedeId}
                            className={`inline-flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs ${
                              on ? 'bg-mtps-accent/15 font-semibold' : 'hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => toggleSede(s.sedeId)}
                              disabled={busy}
                            />
                            {s.nombre}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </fieldset>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mtps-line bg-slate-50/60 px-5 py-4">
            <p className="max-w-md text-xs text-slate-500">
              Dominio exclusivo <code className="rounded bg-white px-1">@mtps.gob.sv</code>. Sin
              invitación o perfil, el login Google no abre módulos.
            </p>
            <button
              type="submit"
              className="rounded-lg bg-mtps-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy}
            >
              {target.mode === 'edit-linked' ? 'Guardar cambios' : 'Registrar acceso'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-mtps-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line px-5 py-3">
          <p className="text-sm font-semibold text-mtps-navy">Directorio</p>
          <p className="text-xs text-slate-500">
            {visibleUsers.length} registros · eliminar solo ROOT
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Persona</th>
                <th className="px-5 py-3">Roles</th>
                <th className="px-5 py-3">Sedes</th>
                <th className="px-5 py-3">Estado</th>
                {showActions ? <th className="px-5 py-3">Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {sorted.map((u) => (
                <tr
                  key={u.kind === 'linked' ? u.uid : `invite:${u.email}`}
                  className="border-t border-slate-100 align-top transition hover:bg-slate-50/80"
                >
                  <td className="px-5 py-3">
                    <p className="font-medium text-mtps-ink">{u.email}</p>
                    {u.kind === 'pending' ? (
                      <p className="mt-1 inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200/80">
                        Pendiente de primer login
                      </p>
                    ) : (
                      <p className="mt-1 font-mono text-[10px] text-slate-400" title={u.uid}>
                        UID · {u.uid.slice(0, 12)}…
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.length ? (
                        u.roles.map((r) => (
                          <span
                            key={r}
                            className="rounded bg-mtps-navy/8 px-1.5 py-0.5 text-[11px] font-medium text-mtps-navy"
                            title={r}
                          >
                            {roleLabel(r)}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </div>
                  </td>
                  <td className="max-w-[14rem] px-5 py-3 text-xs leading-relaxed text-slate-600">
                    {sedeNombre(u.sedeIds)}
                  </td>
                  <td className="px-5 py-3">
                    {u.kind === 'pending' ? (
                      <span className="text-amber-800">Pendiente</span>
                    ) : (
                      <EstadoLabel activo={u.activo !== false} />
                    )}
                  </td>
                  {showActions ? (
                    <td className="space-x-2 whitespace-nowrap px-5 py-3">
                      {canWrite ? (
                        <>
                          <button
                            type="button"
                            className="text-xs font-semibold text-mtps-navy hover:underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => startEdit(u)}
                          >
                            Editar
                          </button>
                          {u.kind === 'linked' ? (
                            <button
                              type="button"
                              className="text-xs font-medium text-slate-600 hover:underline disabled:opacity-50"
                              disabled={busy}
                              onClick={() => void setActivo(u, u.activo === false)}
                            >
                              {u.activo === false ? 'Activar' : 'Desactivar'}
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {canDelete ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
                          disabled={
                            busy || (u.kind === 'linked' && !!currentUid && u.uid === currentUid)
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
                  <td colSpan={showActions ? 5 : 4} className="px-5 py-10 text-center text-slate-500">
                    Sin personal. Creá un acceso con correo, rol y sede.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo usuario" onClick={startCreate}>
          + Usuario
        </button>
      ) : null}
    </div>
  )
}

function StatChip({
  label,
  value,
  accent,
}: {
  label: string
  value: number
  accent?: boolean
}) {
  return (
    <div
      className={`min-w-[5.5rem] rounded-lg border px-3 py-2 text-center backdrop-blur ${
        accent ? 'border-amber-200/40 bg-amber-400/15' : 'border-white/20 bg-white/10'
      }`}
    >
      <p className="text-lg font-bold tabular-nums leading-none">{value}</p>
      <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-white/75">{label}</p>
    </div>
  )
}
