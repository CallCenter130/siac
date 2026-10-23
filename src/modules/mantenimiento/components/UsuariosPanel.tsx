import { useEffect, useMemo, useState } from 'react'
import {
  assignableRoles,
  canManageUserProfile,
  esAdminSedePuro,
  etiquetaAlcanceAgente,
  isReservedRole,
  modoAlcanceAgente,
  roleLabel,
  rolesRequierenSede,
  rolesRequierenDireccionDg,
  rolesSinOwner,
  useFichaPersonalConfig,
  type AlcanceAgenteModo,
} from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type { Cola, OrgUnidad, Sede, SiacDirectoryUser } from '@/types/siac'
import { direccionesUnicas } from '@/modules/conocimiento/lib/orgKb'
import { fetchColasBySede, fetchOrgUnidades } from '../api/catalog'
import {
  deleteUserInvite,
  deleteUserProfile,
  upsertUser,
  upsertUserInvite,
} from '../api/usersDevices'
import { notificarAccesoSiac } from '../api/notificarAccesoSiac'
import { setFichaPersonalConfig } from '../api/ops'
import { EstadoLabel } from './EstadoLabel'
import { FichaUsuarioModal } from './FichaUsuarioModal'
import { RolesPanel } from './RolesPanel'

type UsuariosPanelProps = {
  sedes: Sede[]
  users: SiacDirectoryUser[]
  loading: boolean
  error: string | null
  canWrite: boolean
  canDelete: boolean
  /** Alta de propuestas de rol (ADMINISTRADOR / SEDE ADMIN). */
  canWriteRoles?: boolean
  /** Solo OWNER ve/edita/asigna perfiles OWNER. */
  actorIsRoot: boolean
  actorRoles?: readonly string[]
  actorSedeIds?: readonly string[]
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
  canWriteRoles = false,
  actorIsRoot,
  actorRoles = [],
  actorSedeIds = [],
  currentUid,
  currentEmail,
  onReload,
}: UsuariosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [ticketAcceso, setTicketAcceso] = useState('SIAC-SEG-2026-001')
  const [motivoAcceso, setMotivoAcceso] = useState('alta')
  const confirm = useConfirm()
  const [email, setEmail] = useState('')
  const [roles, setRoles] = useState<string[]>(['VENTANILLA'])
  const [sedeIds, setSedeIds] = useState<string[]>([])
  /** F05.14: integral (vacío) | por dirección | por cola — mismo rol VENTANILLA. */
  const [alcanceModo, setAlcanceModo] = useState<AlcanceAgenteModo>('INTEGRAL')
  const [unidadIds, setUnidadIds] = useState<string[]>([])
  const [colaIds, setColaIds] = useState<string[]>([])
  const [direccionesOrg, setDireccionesOrg] = useState<OrgUnidad[]>([])
  const [orgAll, setOrgAll] = useState<OrgUnidad[]>([])
  const [colasCatalogo, setColasCatalogo] = useState<Cola[]>([])
  const [target, setTarget] = useState<EditTarget | null>(null)
  const [loteOpen, setLoteOpen] = useState(false)
  const [loteEmails, setLoteEmails] = useState('')
  const [loteRoles, setLoteRoles] = useState<string[]>(['NORMATIVA'])
  const [fichaView, setFichaView] = useState<SiacDirectoryUser | null>(null)
  const [seccion, setSeccion] = useState<'usuarios' | 'roles'>('usuarios')
  const { config: fichaConfig, loading: fichaConfigLoading } = useFichaPersonalConfig()
  const [fichaBusy, setFichaBusy] = useState(false)
  const [fichaMsg, setFichaMsg] = useState<string | null>(null)

  const muestraAlcance = rolesRequierenSede(roles)
  const muestraDireccionDg = rolesRequierenDireccionDg(roles)
  const muestraPickerDireccion =
    muestraDireccionDg || (muestraAlcance && alcanceModo === 'UNIDAD')

  useEffect(() => {
    let cancel = false
    void fetchOrgUnidades()
      .then((org) => {
        if (cancel) return
        const active = org.filter((u) => u.activo !== false)
        setOrgAll(active)
        setDireccionesOrg(direccionesUnicas(active))
      })
      .catch(() => {
        if (!cancel) {
          setOrgAll([])
          setDireccionesOrg([])
        }
      })
    return () => {
      cancel = true
    }
  }, [])

  const unidadNombre = useMemo(() => {
    const map = new Map(orgAll.map((u) => [u.unidadId, u.nombre]))
    return (id: string) => map.get(id) || id
  }, [orgAll])

  const sedeNombreById = useMemo(() => {
    const map = new Map(sedes.map((s) => [s.sedeId, s.nombre]))
    return (id: string) => map.get(id) || id
  }, [sedes])

  useEffect(() => {
    if (!sedeIds.length) {
      setColasCatalogo([])
      return
    }
    let cancel = false
    void Promise.all(sedeIds.map((id) => fetchColasBySede(id)))
      .then((lists) => {
        if (cancel) return
        const flat = lists
          .flat()
          .filter((c) => c.activo !== false)
          .sort(
            (a, b) =>
              a.sedeId.localeCompare(b.sedeId) || a.nombre.localeCompare(b.nombre)
          )
        setColasCatalogo(flat)
      })
      .catch(() => {
        if (!cancel) setColasCatalogo([])
      })
    return () => {
      cancel = true
    }
  }, [sedeIds])

  const visibleUsers = useMemo(
    () => users.filter((u) => canManageUserProfile(actorIsRoot, u.roles)),
    [users, actorIsRoot]
  )

  const roleOptions = useMemo(
    () => assignableRoles(actorIsRoot, actorRoles.length ? actorRoles : undefined),
    [actorIsRoot, actorRoles]
  )

  function metaAcceso(): { ticket: string; motivo: string } {
    const ticket = ticketAcceso.trim()
    const motivo = motivoAcceso.trim()
    if (!ticket || !motivo) throw new Error('Ticket y motivo son obligatorios.')
    if (esAdminSedePuro([...actorRoles]) && sedeIds.some((id) => !actorSedeIds.includes(id))) {
      throw new Error('Solo puede asignar sus sedes.')
    }
    return { ticket, motivo }
  }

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

  function toggleUnidad(unidadId: string) {
    setUnidadIds((prev) =>
      prev.includes(unidadId) ? prev.filter((id) => id !== unidadId) : [...prev, unidadId]
    )
  }

  function toggleCola(colaId: string) {
    setColaIds((prev) =>
      prev.includes(colaId) ? prev.filter((id) => id !== colaId) : [...prev, colaId]
    )
  }

  function cambiarAlcanceModo(modo: AlcanceAgenteModo) {
    setAlcanceModo(modo)
    if (modo === 'INTEGRAL') {
      setUnidadIds([])
      setColaIds([])
    } else if (modo === 'UNIDAD') {
      setColaIds([])
    } else {
      setUnidadIds([])
    }
  }

  function resetForm() {
    setTarget(null)
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
    setAlcanceModo('INTEGRAL')
    setUnidadIds([])
    setColaIds([])
  }

  function startCreate() {
    setTarget({ mode: 'create' })
    setEmail('')
    setRoles(['VENTANILLA'])
    setSedeIds([])
    setAlcanceModo('INTEGRAL')
    setUnidadIds([])
    setColaIds([])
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
    const uIds = [...(u.unidadIds || [])]
    const cIds = [...(u.colaIds || [])]
    setAlcanceModo(modoAlcanceAgente(uIds, cIds))
    setUnidadIds(uIds)
    setColaIds(cIds)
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
      if (!actorIsRoot && roles.includes('ROOT')) {
        throw new Error('No puede asignar ese rol.')
      }
      // Sin sede, AGENTE SIAC / SUPERVISOR / SEDE ADMIN ven el selector vacío en Ventanilla.
      if (rolesRequierenSede(roles) && sedeIds.length === 0) {
        throw new Error(
          'AGENTE SIAC, SUPERVISOR SIAC y SEDE ADMINISTRADOR requieren al menos una sede asignada.'
        )
      }
      let nextUnidadIds: string[] = []
      let nextColaIds: string[] = []
      if (muestraAlcance) {
        if (alcanceModo === 'UNIDAD') {
          if (!unidadIds.length) {
            throw new Error('Alcance por dirección: seleccioná al menos una dirección.')
          }
          nextUnidadIds = [...unidadIds]
        } else if (alcanceModo === 'COLA') {
          if (!colaIds.length) {
            throw new Error('Alcance por cola: seleccioná al menos una cola.')
          }
          nextColaIds = [...colaIds]
        }
        // INTEGRAL: ambos vacíos = todas las colas de las sedes asignadas (doc 23 §6).
      }
      if (rolesRequierenDireccionDg(roles)) {
        if (!unidadIds.length) {
          throw new Error(
            'EDITOR DIRECCIÓN y REVISOR DIRECCIÓN requieren al menos una Dirección dueña.'
          )
        }
        nextUnidadIds = [...unidadIds]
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
            unidadIds: nextUnidadIds,
            colaIds: nextColaIds,
            activo: prev.activo !== false,
          },
          currentEmail,
          metaAcceso()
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
            unidadIds: nextUnidadIds,
            colaIds: nextColaIds,
            activo: true,
          },
          currentEmail,
          metaAcceso()
        )
        const mail = await notificarAccesoSiac([normalized])
        const mailNote = mail.success
          ? ' Correo de acceso enviado.'
          : ` Correo no enviado (${mail.message || 'revisar GAS / VITE_SIAC_GAS_URL'}).`
        setMsg(
          (target.mode === 'create'
            ? 'Invitación guardada. El UID se vinculará al primer inicio de sesión con Google.'
            : 'Invitación actualizada') + mailNote
        )
      }
      resetForm()
    })
  }

  async function saveLote() {
    await run(async () => {
      if (!loteRoles.length) throw new Error('Seleccioná al menos un rol para el lote.')
      if (!actorIsRoot && loteRoles.includes('ROOT')) {
        throw new Error('No puede asignar ese rol.')
      }
      const lines = loteEmails
        .split(/[\n,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
      const emails = [...new Set(lines)]
      if (!emails.length) throw new Error('Ingresá al menos un correo @mtps.gob.sv')
      const bad = emails.filter((e) => !e.endsWith('@mtps.gob.sv'))
      if (bad.length) throw new Error(`Correos inválidos: ${bad.slice(0, 3).join(', ')}`)
      if (rolesRequierenSede(loteRoles)) {
        throw new Error(
          'El lote con roles de sede (AGENTE SIAC / SUPERVISOR / SEDE ADMIN) debe hacerse uno a uno para asignar sedes.'
        )
      }
      if (rolesRequierenDireccionDg(loteRoles)) {
        throw new Error(
          'EDITOR / REVISOR de Dirección se dan de alta uno a uno para asignar la Dirección dueña.'
        )
      }
      let ok = 0
      for (const em of emails) {
        const existsLinked = users.some(
          (u) => u.kind === 'linked' && u.email.toLowerCase() === em
        )
        if (existsLinked) continue
        await upsertUserInvite(
          {
            email: em,
            roles: loteRoles,
            sedeIds: [],
            unidadIds: [],
            colaIds: [],
            activo: true,
          },
          currentEmail,
          metaAcceso()
        )
        ok++
      }
      if (!ok) throw new Error('Ninguna invitación nueva (¿ya estaban vinculados?)')
      const mail = await notificarAccesoSiac(emails)
      const mailNote = mail.success
        ? ` Correos de acceso: ${mail.sent ?? emails.length}.`
        : ` Correo no enviado (${mail.message || 'revisar GAS'}).`
      setMsg(`Lote: ${ok} invitación(es) guardada(s).${mailNote}`)
      setLoteEmails('')
      setLoteOpen(false)
    })
  }

  async function setActivo(u: SiacDirectoryUser, activo: boolean) {
    if (u.kind !== 'linked') {
      setMsg('Activá/desactivá tras el primer login, o eliminá la invitación.')
      return
    }
    await run(async () => {
      await upsertUser({ ...u, activo }, currentEmail, metaAcceso())
    })
  }

  async function toggleFichaPersonal() {
    if (!actorIsRoot || !currentEmail) return
    const next = !fichaConfig.enabled
    setFichaBusy(true)
    setFichaMsg(null)
    try {
      await setFichaPersonalConfig({ enabled: next }, currentEmail)
      setFichaMsg(
        next
          ? 'Exigencia de ficha personal ACTIVADA. Cada usuario recibirá la alerta y, en su próximo reinicio, deberá completarla.'
          : 'Exigencia de ficha personal DESACTIVADA.'
      )
    } catch (err: unknown) {
      setFichaMsg(err instanceof Error ? err.message : 'No se pudo cambiar el switch')
    } finally {
      setFichaBusy(false)
    }
  }

  async function removeUser(u: SiacDirectoryUser) {
    if (!canDelete) {
      setMsg('No tiene permiso para eliminar usuarios')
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
        await deleteUserInvite(u.email, currentEmail, metaAcceso())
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
      await deleteUserProfile(u.uid, currentEmail, metaAcceso())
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

  const showActions = true
  const formOpen = Boolean(target)

  return (
    <div className="space-y-6">
      <nav className="flex gap-1 rounded-xl border border-mtps-line bg-slate-50 p-1">
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            seccion === 'usuarios' ? 'bg-mtps-navy text-white' : 'text-mtps-navy hover:bg-white'
          }`}
          onClick={() => setSeccion('usuarios')}
        >
          Usuarios
        </button>
        {esAdminSedePuro([...actorRoles]) ? null : (
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            seccion === 'roles' ? 'bg-mtps-navy text-white' : 'text-mtps-navy hover:bg-white'
          }`}
          onClick={() => setSeccion('roles')}
        >
          Roles
        </button>
        )}
      </nav>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-slate-600">
          Ticket
          <input className="mt-1 w-full rounded border px-2 py-1" value={ticketAcceso} onChange={(e) => setTicketAcceso(e.target.value)} />
        </label>
        <label className="text-xs text-slate-600">
          Motivo
          <select className="mt-1 w-full rounded border px-2 py-1" value={motivoAcceso} onChange={(e) => setMotivoAcceso(e.target.value)}>
            <option value="alta">alta</option>
            <option value="cambio de rol">cambio de rol</option>
            <option value="cambio de sede">cambio de sede</option>
            <option value="activacion">activacion</option>
            <option value="desactivacion">desactivacion</option>
            <option value="baja">baja</option>
          </select>
        </label>
      </div>

      {seccion === 'roles' ? (
        <RolesPanel
          users={visibleUsers}
          canWrite={canWriteRoles}
          canDelete={canDelete}
          actorIsRoot={actorIsRoot}
          currentEmail={currentEmail}
        />
      ) : (
        <>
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
            {canWrite ? (
              <>
                <button
                  type="button"
                  onClick={startCreate}
                  className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-mtps-navy hover:bg-white/90"
                >
                  Nuevo acceso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoteOpen(true)
                    setMsg(null)
                    resetForm()
                  }}
                  className="rounded-lg border border-white/40 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Alta por lote
                </button>
              </>
            ) : null}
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

      {actorIsRoot ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <div className="min-w-0 max-w-2xl">
            <h3 className="font-display text-base font-bold text-mtps-navy">
              Exigir llenado de ficha personal
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Switch global. Por defecto está <strong>desactivado</strong>. Al activarlo, cada
              usuario con ficha pendiente recibe la alerta automática y, en su próximo reinicio de
              sesión, el sistema le exige completar la ficha antes de continuar (ROOT/ADMIN ven
              el cintillo pero pueden saltarlo).
            </p>
            {fichaMsg ? (
              <p className="mt-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {fichaMsg}
              </p>
            ) : null}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {fichaConfigLoading ? '…' : fichaConfig.enabled ? 'Activado' : 'Desactivado'}
            </span>
            <input id="usuariospanel-enabled" name="usuariospanel-enabled"
              type="checkbox"
              className="sr-only"
              checked={fichaConfig.enabled}
              disabled={fichaBusy || fichaConfigLoading}
              onChange={() => void toggleFichaPersonal()}
            />
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                fichaConfig.enabled ? 'bg-mtps-navy' : 'bg-slate-300'
              } ${fichaBusy ? 'opacity-50' : ''}`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  fichaConfig.enabled ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </span>
          </label>
        </section>
      ) : null}

      {canWrite && loteOpen ? (
        <section className="space-y-4 rounded-2xl border border-mtps-line bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-mtps-navy">Alta por lote</h3>
              <p className="mt-1 text-sm text-slate-600">
                Un correo por línea (mínimo). Al guardar se crea la invitación y se envía aviso con el
                link https://siac-mtps.web.app/
              </p>
            </div>
            <button
              type="button"
              className="text-xs font-medium text-slate-500 underline"
              onClick={() => setLoteOpen(false)}
            >
              Cerrar
            </button>
          </div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Correos @mtps.gob.sv
            <textarea id="usuariospanel-loteemails" name="usuariospanel-loteemails"
              className="mt-1 w-full border border-mtps-line px-3 py-2 font-mono text-sm"
              rows={8}
              value={loteEmails}
              onChange={(e) => setLoteEmails(e.target.value)}
              placeholder={'agente1@mtps.gob.sv\nagente2@mtps.gob.sv'}
            />
          </label>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">Roles del lote</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {roleOptions.map((r) => (
                <label
                  key={r}
                  className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-xs ${
                    loteRoles.includes(r)
                      ? 'border-mtps-navy bg-mtps-navy text-white'
                      : 'border-mtps-line bg-white text-mtps-ink'
                  }`}
                >
                  <input id={`usuariospanel-r-${r}`} name={`usuariospanel-r-${r}`}
                    type="checkbox"
                    className="sr-only"
                    checked={loteRoles.includes(r)}
                    onChange={() =>
                      setLoteRoles((prev) =>
                        prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                      )
                    }
                  />
                  {roleLabel(r)}
                </label>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveLote()}
            className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Guardando…' : 'Guardar lote y notificar'}
          </button>
        </section>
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
              <input id="usuariospanel-email" name="usuariospanel-email"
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
                        <input id={`usuariospanel-on-${r}`} name={`usuariospanel-on-${r}`}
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
                                <input id={`usuariospanel-on-2-${s.sedeId}`} name={`usuariospanel-on-2-${s.sedeId}`}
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
                            <input id={`usuariospanel-on-3-${s.sedeId}`} name={`usuariospanel-on-3-${s.sedeId}`}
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

              {muestraAlcance ? (
                <fieldset className="mt-4 border-t border-slate-100 pt-4">
                  <legend className="siac-field-label">Alcance de atención (doc 23 §6)</legend>
                  <p className="mb-2 text-xs text-slate-500">
                    Mismo rol AGENTE/SUPERVISOR: limita qué colas ve en Ventanilla. Integral = todas
                    las de las sedes asignadas (sin hardcode).
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700">
                    {(
                      [
                        ['INTEGRAL', 'Integral de sede'],
                        ['UNIDAD', 'Por dirección'],
                        ['COLA', 'Por cola'],
                      ] as const
                    ).map(([modo, label]) => (
                      <label key={modo} className="inline-flex cursor-pointer items-center gap-1.5">
                        <input id="usuariospanel-modo"
                          type="radio"
                          name="alcance-modo"
                          className="accent-[rgb(var(--mtps-navy))]"
                          checked={alcanceModo === modo}
                          disabled={busy}
                          onChange={() => cambiarAlcanceModo(modo)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>

                  {alcanceModo === 'UNIDAD' && !muestraDireccionDg ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Elegí las direcciones en el recuadro siguiente.
                    </p>
                  ) : null}

                  {alcanceModo === 'COLA' ? (
                    <div className="mt-3 max-h-52 space-y-1 overflow-y-auto">
                      {!sedeIds.length ? (
                        <p className="text-xs text-amber-800">Seleccioná al menos una sede para listar colas.</p>
                      ) : colasCatalogo.length === 0 ? (
                        <p className="text-xs text-slate-500">No hay colas activas en las sedes elegidas.</p>
                      ) : (
                        colasCatalogo.map((c) => {
                          const on = colaIds.includes(c.colaId)
                          const sedeNom = sedes.find((s) => s.sedeId === c.sedeId)?.nombre || c.sedeId
                          return (
                            <label
                              key={c.colaId}
                              className={`flex cursor-pointer items-start gap-2 rounded-md px-2 py-1 text-xs ${
                                on ? 'bg-mtps-navy/10 font-semibold text-mtps-navy' : 'hover:bg-slate-50'
                              }`}
                            >
                              <input id={`usuariospanel-on-4-${c.colaId}`} name={`usuariospanel-on-4-${c.colaId}`}
                                type="checkbox"
                                className="mt-0.5 accent-[rgb(var(--mtps-navy))]"
                                checked={on}
                                disabled={busy}
                                onChange={() => toggleCola(c.colaId)}
                              />
                              <span>
                                {c.nombre}
                                <span className="font-normal text-slate-400">
                                  {' '}
                                  · {c.prefijoTicket} · {sedeNom}
                                </span>
                              </span>
                            </label>
                          )
                        })
                      )}
                    </div>
                  ) : null}

                  {alcanceModo === 'INTEGRAL' ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Ventanilla podrá usar «Todas las direcciones (integral)» sobre las sedes
                      asignadas.
                      {muestraDireccionDg
                        ? ' Si también es EDITOR/REVISOR, el catálogo usa las Direcciones de abajo y Ventanilla deja de ser integral.'
                        : ''}
                    </p>
                  ) : null}
                </fieldset>
              ) : null}

              {muestraPickerDireccion ? (
                <fieldset className="mt-4 border-t border-slate-100 pt-4">
                  <legend className="siac-field-label">
                    {muestraDireccionDg
                      ? 'Dirección dueña (catálogo de conocimiento)'
                      : 'Direcciones de alcance'}
                    {muestraDireccionDg ? (
                      <span className="ml-1 font-normal text-amber-700">(obligatorio)</span>
                    ) : null}
                  </legend>
                  {muestraDireccionDg ? (
                    <p className="mb-2 text-xs text-slate-500">
                      EDITOR y REVISOR solo ven y editan fichas de estas Direcciones. No es el
                      encargado de sede (ADMIN_SEDE no edita la ficha nacional).
                    </p>
                  ) : null}
                  <div className="mt-1 grid max-h-48 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                    {direccionesOrg.map((d) => {
                      const on = unidadIds.includes(d.unidadId)
                      return (
                        <label
                          key={d.unidadId}
                          className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs ${
                            on ? 'bg-mtps-navy/10 font-semibold text-mtps-navy' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input id={`usuariospanel-on-5-${d.unidadId}`} name={`usuariospanel-on-5-${d.unidadId}`}
                            type="checkbox"
                            className="accent-[rgb(var(--mtps-navy))]"
                            checked={on}
                            disabled={busy}
                            onChange={() => toggleUnidad(d.unidadId)}
                          />
                          {d.nombre}
                        </label>
                      )
                    })}
                    {direccionesOrg.length === 0 ? (
                      <p className="text-xs text-slate-500">No hay direcciones en el organigrama.</p>
                    ) : null}
                  </div>
                </fieldset>
              ) : null}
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
            {visibleUsers.length} registros
            {canDelete ? ' · puede eliminar perfiles' : ''}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Persona</th>
                <th className="px-5 py-3">Roles</th>
                <th className="px-5 py-3">Sedes</th>
                <th className="px-5 py-3">Alcance</th>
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
                    {u.kind === 'linked' && (u.nombres || u.apellidos) ? (
                      <p className="mt-0.5 text-xs text-mtps-navy">
                        {[u.nombres, u.apellidos].filter(Boolean).join(' ')}
                        {u.nivelPuesto ? ` · ${u.nivelPuesto}` : ''}
                      </p>
                    ) : null}
                    {u.kind === 'pending' ? (
                      <p className="mt-1 inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200/80">
                        Pendiente de primer login
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-slate-500">
                        {u.fichaCompletadaAt
                          ? `Ficha · ${new Date(u.fichaCompletadaAt).toLocaleDateString('es-SV')}`
                          : 'Ficha pendiente'}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {rolesSinOwner(u.roles, actorIsRoot).length ? (
                        rolesSinOwner(u.roles, actorIsRoot).map((r) => (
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
                  <td className="px-5 py-3 text-xs text-slate-600">
                    {rolesRequierenSede(u.roles)
                      ? etiquetaAlcanceAgente(modoAlcanceAgente(u.unidadIds, u.colaIds))
                      : '—'}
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
                      {u.kind === 'linked' ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-mtps-navy hover:underline"
                          onClick={() => setFichaView(u)}
                        >
                          Ver ficha
                        </button>
                      ) : null}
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
                  <td colSpan={showActions ? 6 : 5} className="px-5 py-10 text-center text-slate-500">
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

      {fichaView && fichaView.kind === 'linked' ? (
        <FichaUsuarioModal
          profile={fichaView}
          sedeNombre={sedeNombreById}
          unidadNombre={unidadNombre}
          onClose={() => setFichaView(null)}
        />
      ) : null}
        </>
      )}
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
