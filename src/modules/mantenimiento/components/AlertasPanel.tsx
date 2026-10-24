import { useEffect, useMemo, useState } from 'react'
import { ROLES_AUDIENCE_MENSAJE_CC } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import {
  ACCION_CONFIRMAR_LECTURA,
  buildAudienceSnapshotCc,
  deleteAlertaManual,
  fetchAlertasEventos,
  fetchAlertasManuales,
  listUsuariosCcActivos,
  uidsConAcuseLectura,
  upsertAlertaManual,
} from '@/modules/alertas/api/alertasSiac'
import {
  ALERTA_SECCIONES,
  type SiacAlertaEvento,
  type SiacAlertaManual,
  type SiacAudienceMode,
  type SiacAudienceSnapshotRow,
} from '@/modules/alertas/types'
import { fetchOrgUnidades, fetchSedes } from '../api/catalog'
import { fetchUsers } from '../api/usersDevices'
import { aliasDirecciones, direccionesUnicas, idsEquivalentesDireccion } from '@/modules/conocimiento/lib/orgKb'
import type { OrgUnidad, Sede, SiacUserProfile } from '@/types/siac'

type Props = {
  canWrite: boolean
  /** ROOT / ADMIN / JEFE_CC */
  canPublicar: boolean
  /** SUPERVISOR_CC sin poder publicar: solo propone mensajes CC */
  soloProponerCc?: boolean
  currentEmail?: string
  currentUid?: string
}

type FormMode = 'general' | 'mensajeCc'

const emptyForm = {
  titulo: '',
  mensaje: '',
  seccion: 'SISTEMA',
  linkTo: '',
  activa: true,
  mostrarCintillo: false,
  prioridad: 100,
  sedeIds: [] as string[],
  direccionIds: [] as string[],
  jefaturaIds: [] as string[],
}

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

function estadoLabel(a: SiacAlertaManual): string {
  if (a.requireAck) {
    const e = a.estadoPublicacion
    if (e === 'pendiente_aprobacion') return 'Pendiente aprobación'
    if (e === 'rechazado') return 'Rechazado'
    if (e === 'publicado' || a.activa) return 'Publicado'
    if (e === 'borrador') return 'Borrador'
  }
  return a.activa ? 'Activa' : 'Inactiva'
}

export function AlertasPanel({
  canWrite,
  canPublicar,
  soloProponerCc = false,
  currentEmail,
  currentUid,
}: Props) {
  const confirm = useConfirm()
  const [rows, setRows] = useState<SiacAlertaManual[]>([])
  const [eventos, setEventos] = useState<SiacAlertaEvento[]>([])
  const [sedes, setSedes] = useState<Sede[]>([])
  const [org, setOrg] = useState<OrgUnidad[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formMode, setFormMode] = useState<FormMode>('general')
  const [form, setForm] = useState({ ...emptyForm })
  const [audienceMode, setAudienceMode] = useState<SiacAudienceMode>('todos')
  const [audienceUids, setAudienceUids] = useState<string[]>([])
  const [usuariosCc, setUsuariosCc] = useState<SiacAudienceSnapshotRow[]>([])
  const [usersCcFull, setUsersCcFull] = useState<SiacUserProfile[]>([])
  const [histFilter, setHistFilter] = useState('')
  const [acusesAlertaId, setAcusesAlertaId] = useState<string | null>(null)

  const aliasDir = useMemo(() => aliasDirecciones(org), [org])
  const direcciones = useMemo(() => direccionesUnicas(org), [org])

  const jefaturas = useMemo(() => {
    const dirs = new Set(
      (form.direccionIds.length ? form.direccionIds : direcciones.map((d) => d.unidadId)).flatMap(
        (id) => idsEquivalentesDireccion(aliasDir, id)
      )
    )
    const deptoIds = new Set(
      org
        .filter((u) => u.tipo === 'DEPARTAMENTO' && u.parentId && dirs.has(u.parentId))
        .map((u) => u.unidadId)
    )
    return org
      .filter(
        (u) =>
          (u.tipo === 'JEFATURA' || u.tipo === 'OFICINA') &&
          u.parentId &&
          (dirs.has(u.parentId) || deptoIds.has(u.parentId))
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [org, form.direccionIds, direcciones, aliasDir])

  const pendientes = useMemo(
    () =>
      rows.filter(
        (a) => a.requireAck && a.estadoPublicacion === 'pendiente_aprobacion' && !a.activa
      ),
    [rows]
  )

  const mensajesCc = useMemo(() => rows.filter((a) => a.requireAck), [rows])

  const acusesMap = useMemo(() => {
    const keys = mensajesCc.map((a) => a.alertaId)
    return uidsConAcuseLectura(eventos, keys)
  }, [eventos, mensajesCc])

  const acuseDetalle = useMemo(() => {
    if (!acusesAlertaId) return null
    const a = rows.find((r) => r.alertaId === acusesAlertaId)
    if (!a) return null
    const snap = a.audienceSnapshot?.length
      ? a.audienceSnapshot
      : buildAudienceSnapshotCc(
          usersCcFull,
          a.audienceMode === 'uids' ? a.audienceUids || [] : null,
        )
    const confirmed = acusesMap.get(a.alertaId) || new Set<string>()
    const rowsOut = snap.map((s) => ({
      ...s,
      leido: confirmed.has(s.uid),
    }))
    const leidos = rowsOut.filter((r) => r.leido).length
    return {
      alerta: a,
      rows: rowsOut,
      leidos,
      total: rowsOut.length,
    }
  }, [acusesAlertaId, rows, acusesMap, usersCcFull])

  async function reload() {
    setLoading(true)
    try {
      const [a, e, s, o] = await Promise.all([
        fetchAlertasManuales(),
        fetchAlertasEventos({ max: 400 }).catch(() => [] as SiacAlertaEvento[]),
        fetchSedes(),
        fetchOrgUnidades(),
      ])
      setRows(a)
      setEventos(e)
      setSedes(s.filter((x) => x.activo !== false).sort((x, y) => x.nombre.localeCompare(y.nombre)))
      setOrg(o.filter((u) => u.activo !== false))
      try {
        const users = await fetchUsers()
        const roles = new Set<string>(ROLES_AUDIENCE_MENSAJE_CC)
        const cc = users.filter(
          (u) => u.activo !== false && (u.roles || []).some((r) => roles.has(r))
        )
        setUsersCcFull(cc)
        setUsuariosCc(listUsuariosCcActivos(users))
      } catch {
        setUsersCcFull([])
        setUsuariosCc([])
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al cargar')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  useEffect(() => {
    if (soloProponerCc && formMode !== 'mensajeCc') {
      startCreate('mensajeCc')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar / cambiar permiso
  }, [soloProponerCc])

  function startCreate(mode: FormMode = 'general') {
    setEditingId(null)
    setFormMode(mode)
    setForm({
      ...emptyForm,
      seccion: mode === 'mensajeCc' ? 'CALLCENTER' : 'SISTEMA',
      activa: mode === 'mensajeCc' ? canPublicar : true,
      mostrarCintillo: mode === 'mensajeCc',
      prioridad: mode === 'mensajeCc' ? 30 : 100,
    })
    setAudienceMode('todos')
    setAudienceUids([])
    setMsg(null)
  }

  function startEdit(a: SiacAlertaManual) {
    setEditingId(a.alertaId)
    setFormMode(a.requireAck ? 'mensajeCc' : 'general')
    setForm({
      titulo: a.titulo,
      mensaje: a.mensaje,
      seccion: a.seccion,
      linkTo: a.linkTo,
      activa: a.activa,
      mostrarCintillo: a.mostrarCintillo,
      prioridad: a.prioridad,
      sedeIds: a.sedeIds || [],
      direccionIds: a.direccionIds || [],
      jefaturaIds: a.jefaturaIds || [],
    })
    setAudienceMode(a.audienceMode === 'uids' ? 'uids' : 'todos')
    setAudienceUids(a.audienceUids || [])
    setMsg(null)
  }

  function resolveCcAudience(): {
    mode: SiacAudienceMode
    uids: string[]
    snapshot: SiacAudienceSnapshotRow[] | null
    error?: string
  } {
    if (audienceMode === 'uids') {
      if (!audienceUids.length) {
        return { mode: 'uids', uids: [], snapshot: null, error: 'Seleccione al menos un destinatario.' }
      }
      if (!usersCcFull.length) {
        return {
          mode: 'uids',
          uids: audienceUids,
          snapshot: null,
          error:
            'No se pudo cargar el directorio CC. Use «Todos» o pida a JEFE CC / ADMIN publicar.',
        }
      }
      return {
        mode: 'uids',
        uids: audienceUids,
        snapshot: buildAudienceSnapshotCc(usersCcFull, audienceUids),
      }
    }
    return {
      mode: 'todos',
      uids: [],
      snapshot: usersCcFull.length ? buildAudienceSnapshotCc(usersCcFull) : null,
    }
  }

  async function save() {
    if (!form.titulo.trim() || !form.mensaje.trim()) {
      setMsg('Título y mensaje son obligatorios.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const isCc = formMode === 'mensajeCc'
      if (isCc && !canPublicar && !canWrite) {
        setMsg('Sin permiso para guardar.')
        return
      }

      if (isCc && canPublicar) {
        const dest = resolveCcAudience()
        if (dest.error) {
          setMsg(dest.error)
          return
        }
        if (!dest.snapshot?.length) {
          setMsg('No hay destinatarios CC activos para publicar.')
          return
        }
        await upsertAlertaManual(
          {
            alertaId: editingId || undefined,
            titulo: form.titulo,
            mensaje: form.mensaje,
            seccion: 'CALLCENTER',
            linkTo: form.linkTo,
            activa: true,
            mostrarCintillo: form.mostrarCintillo,
            prioridad: form.prioridad,
            rolesAudience: [...ROLES_AUDIENCE_MENSAJE_CC],
            sedeIds: [],
            direccionIds: [],
            jefaturaIds: [],
            requireAck: true,
            audienceMode: dest.mode,
            audienceUids: dest.uids,
            estadoPublicacion: 'publicado',
            createdByUid: currentUid,
            aprobadoPor: currentEmail || null,
            aprobadoAt: new Date().toISOString(),
            rechazoMotivo: null,
            audienceSnapshot: dest.snapshot,
          },
          currentEmail
        )
        setMsg(editingId ? 'Mensaje CC actualizado y publicado' : 'Mensaje CC publicado')
      } else if (isCc) {
        const dest = resolveCcAudience()
        if (dest.error && audienceMode === 'uids') {
          setMsg(dest.error)
          return
        }
        await upsertAlertaManual(
          {
            alertaId: editingId || undefined,
            titulo: form.titulo,
            mensaje: form.mensaje,
            seccion: 'CALLCENTER',
            linkTo: form.linkTo,
            activa: false,
            mostrarCintillo: form.mostrarCintillo,
            prioridad: form.prioridad,
            rolesAudience: [...ROLES_AUDIENCE_MENSAJE_CC],
            sedeIds: [],
            direccionIds: [],
            jefaturaIds: [],
            requireAck: true,
            audienceMode: dest.mode,
            audienceUids: dest.uids,
            estadoPublicacion: 'pendiente_aprobacion',
            createdByUid: currentUid,
            audienceSnapshot: null,
          },
          currentEmail
        )
        setMsg('Mensaje enviado a aprobación (JEFE CC o ADMIN)')
      } else {
        await upsertAlertaManual(
          {
            alertaId: editingId || undefined,
            ...form,
            requireAck: false,
            estadoPublicacion: form.activa ? 'publicado' : 'borrador',
            createdByUid: currentUid,
          },
          currentEmail
        )
        setMsg(editingId ? 'Alerta actualizada' : 'Alerta creada')
      }
      startCreate(formMode)
      await reload()
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Error al guardar'
      setMsg(
        /permission|insufficient/i.test(raw)
          ? 'Sin permiso para guardar. Revisá rol (JEFE_CC/ADMIN publican; SUPERVISOR_CC solo propone) y reglas Firestore.'
          : raw
      )
    } finally {
      setBusy(false)
    }
  }

  async function aprobar(a: SiacAlertaManual) {
    if (!canPublicar) return
    setBusy(true)
    setMsg(null)
    try {
      const mode = a.audienceMode === 'uids' ? 'uids' : 'todos'
      const uids = mode === 'uids' ? a.audienceUids || [] : []
      if (mode === 'uids' && !uids.length) {
        setMsg('El mensaje pendiente no tiene destinatarios. Edítelo antes de aprobar.')
        return
      }
      let users = usersCcFull
      if (!users.length) {
        users = await fetchUsers()
      }
      const snapshot = buildAudienceSnapshotCc(users, mode === 'uids' ? uids : null)
      if (!snapshot.length) {
        setMsg('No hay destinatarios CC activos para publicar.')
        return
      }
      await upsertAlertaManual(
        {
          alertaId: a.alertaId,
          titulo: a.titulo,
          mensaje: a.mensaje,
          seccion: 'CALLCENTER',
          linkTo: a.linkTo,
          activa: true,
          mostrarCintillo: a.mostrarCintillo,
          prioridad: a.prioridad,
          rolesAudience: [...ROLES_AUDIENCE_MENSAJE_CC],
          sedeIds: [],
          direccionIds: [],
          jefaturaIds: [],
          requireAck: true,
          audienceMode: mode,
          audienceUids: uids,
          estadoPublicacion: 'publicado',
          createdByUid: a.createdByUid || currentUid,
          aprobadoPor: currentEmail || null,
          aprobadoAt: new Date().toISOString(),
          rechazoMotivo: null,
          audienceSnapshot: snapshot,
        },
        currentEmail
      )
      setMsg('Mensaje aprobado y publicado')
      await reload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al aprobar')
    } finally {
      setBusy(false)
    }
  }

  async function rechazar(a: SiacAlertaManual) {
    if (!canPublicar) return
    const ok = await confirm('¿Rechazar este mensaje Call Center?', {
      title: 'Rechazar mensaje',
      confirmLabel: 'Rechazar',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await upsertAlertaManual(
        {
          alertaId: a.alertaId,
          titulo: a.titulo,
          mensaje: a.mensaje,
          seccion: 'CALLCENTER',
          linkTo: a.linkTo,
          activa: false,
          mostrarCintillo: a.mostrarCintillo,
          prioridad: a.prioridad,
          rolesAudience: [...ROLES_AUDIENCE_MENSAJE_CC],
          sedeIds: [],
          direccionIds: [],
          jefaturaIds: [],
          audienceMode: a.audienceMode === 'uids' ? 'uids' : 'todos',
          audienceUids: a.audienceUids || [],
          requireAck: true,
          estadoPublicacion: 'rechazado',
          createdByUid: a.createdByUid || currentUid,
          rechazoMotivo: 'Rechazado por jefatura/admin',
          audienceSnapshot: a.audienceSnapshot || null,
        },
        currentEmail
      )
      setMsg('Mensaje rechazado')
      await reload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al rechazar')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    const ok = await confirm('¿Eliminar esta alerta / mensaje?', {
      title: 'Eliminar',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteAlertaManual(id)
      await reload()
    } finally {
      setBusy(false)
    }
  }

  const eventosFiltrados = useMemo(() => {
    const f = histFilter.trim().toLowerCase()
    if (!f) return eventos
    return eventos.filter(
      (e) =>
        e.alertaKey.toLowerCase().includes(f) ||
        e.email.toLowerCase().includes(f) ||
        (e.detalle || '').toLowerCase().includes(f) ||
        (e.accion || '').toLowerCase().includes(f)
    )
  }, [eventos, histFilter])

  function scopeLabel(a: SiacAlertaManual): string {
    if (a.requireAck) {
      if (a.audienceMode === 'uids') {
        const n = a.audienceUids?.length || a.audienceSnapshot?.length || 0
        return `CC · ${n} usuario(s)`
      }
      return `CC · Todos (${a.rolesAudience?.join(', ') || 'roles CC'})`
    }
    const parts: string[] = []
    if (a.sedeIds?.length) parts.push(`${a.sedeIds.length} sede(s)`)
    if (a.direccionIds?.length) parts.push(`${a.direccionIds.length} dir.`)
    if (a.jefaturaIds?.length) parts.push(`${a.jefaturaIds.length} jef.`)
    return parts.length ? parts.join(' · ') : 'Todas'
  }

  const showForm = canWrite

  return (
    <div className="space-y-4">
      {msg ? (
        <p
          className={`border px-3 py-2 text-sm ${
            /permission|permiso|insufficient|error|no se pudo/i.test(msg)
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          {msg}
        </p>
      ) : null}

      {showForm ? (
        <section className="space-y-3 border border-mtps-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-mtps-navy">
              {editingId
                ? formMode === 'mensajeCc'
                  ? 'Editar mensaje Call Center'
                  : 'Editar alerta'
                : formMode === 'mensajeCc'
                  ? 'Nuevo mensaje Call Center'
                  : 'Nueva alerta manual'}
            </p>
            <div className="flex flex-wrap gap-2">
              {!soloProponerCc ? (
                <button
                  type="button"
                  className={`px-3 py-1.5 text-xs font-semibold ${
                    formMode === 'general'
                      ? 'bg-mtps-navy text-white'
                      : 'border border-mtps-line text-mtps-navy'
                  }`}
                  onClick={() => startCreate('general')}
                >
                  Alerta general
                </button>
              ) : null}
              <button
                type="button"
                className={`px-3 py-1.5 text-xs font-semibold ${
                  formMode === 'mensajeCc'
                    ? 'bg-mtps-navy text-white'
                    : 'border border-mtps-line text-mtps-navy'
                }`}
                onClick={() => startCreate('mensajeCc')}
              >
                Mensaje Call Center
              </button>
            </div>
          </div>

          {formMode === 'mensajeCc' ? (
            <div className="sm:col-span-2 space-y-2 border border-mtps-line/80 p-3">
              <p className="text-xs font-semibold uppercase text-mtps-navy/70">Destinatarios</p>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input id="alertaspanel-todos"
                    type="radio"
                    name="audienceMode"
                    checked={audienceMode === 'todos'}
                    onChange={() => {
                      setAudienceMode('todos')
                      setAudienceUids([])
                    }}
                  />
                  Todos (roles CC)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input id="alertaspanel-uids"
                    type="radio"
                    name="audienceMode"
                    checked={audienceMode === 'uids'}
                    onChange={() => setAudienceMode('uids')}
                  />
                  Usuarios específicos
                </label>
              </div>
              {audienceMode === 'todos' ? (
                <p className="text-xs text-slate-600">
                  Se envía a {ROLES_AUDIENCE_MENSAJE_CC.join(', ')}
                  {usuariosCc.length ? ` · ${usuariosCc.length} activos` : ''}.
                </p>
              ) : usuariosCc.length === 0 ? (
                <p className="text-xs text-amber-800">
                  No se pudo listar usuarios CC. Verifique permisos o elija «Todos».
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto rounded border border-mtps-line/60 p-2">
                  <div className="mb-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-mtps-navy underline"
                      onClick={() => setAudienceUids(usuariosCc.map((u) => u.uid))}
                    >
                      Marcar todos
                    </button>
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-slate-600 underline"
                      onClick={() => setAudienceUids([])}
                    >
                      Limpiar
                    </button>
                  </div>
                  <div className="flex flex-col gap-1">
                    {usuariosCc.map((u) => (
                      <label key={u.uid} className="inline-flex items-start gap-2 text-xs">
                        <input id={`alertaspanel-uid-${u.uid}`} name={`alertaspanel-uid-${u.uid}`}
                          type="checkbox"
                          className="mt-0.5"
                          checked={audienceUids.includes(u.uid)}
                          onChange={() =>
                            setAudienceUids((prev) =>
                              prev.includes(u.uid)
                                ? prev.filter((x) => x !== u.uid)
                                : [...prev, u.uid]
                            )
                          }
                        />
                        <span>
                          <span className="font-medium text-mtps-navy">{u.nombre}</span>
                          <span className="block text-slate-500">{u.email}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {formMode === 'mensajeCc' ? (
            <p className="text-xs text-slate-600 sm:col-span-2">
              Requiere confirmación de lectura.
              {canPublicar
                ? ' Se publica de inmediato.'
                : ' Quedará pendiente de aprobación por JEFE CC o ADMIN.'}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Título
              <input id="alertaspanel-titulo" name="alertaspanel-titulo"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.titulo}
                maxLength={140}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Mensaje
              <textarea id="alertaspanel-mensaje" name="alertaspanel-mensaje"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                rows={3}
                maxLength={4000}
                value={form.mensaje}
                onChange={(e) => setForm((f) => ({ ...f, mensaje: e.target.value }))}
              />
            </label>
            {formMode === 'general' ? (
              <>
                <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
                  Sección
                  <select id="alertaspanel-seccion" name="alertaspanel-seccion"
                    className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                    value={form.seccion}
                    onChange={(e) => setForm((f) => ({ ...f, seccion: e.target.value }))}
                  >
                    {ALERTA_SECCIONES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
                  Link (ruta)
                  <input id="alertaspanel-linkto" name="alertaspanel-linkto"
                    className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                    value={form.linkTo}
                    onChange={(e) => setForm((f) => ({ ...f, linkTo: e.target.value }))}
                    placeholder="/callcenter"
                  />
                </label>
              </>
            ) : (
              <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
                Link opcional (ruta)
                <input id="alertaspanel-linkto-2" name="alertaspanel-linkto-2"
                  className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                  value={form.linkTo}
                  onChange={(e) => setForm((f) => ({ ...f, linkTo: e.target.value }))}
                  placeholder="/callcenter"
                />
              </label>
            )}
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Prioridad (menor = primero)
              <input id="alertaspanel-prioridad" name="alertaspanel-prioridad"
                type="number"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.prioridad}
                onChange={(e) =>
                  setForm((f) => ({ ...f, prioridad: Number(e.target.value) || 100 }))
                }
              />
            </label>
            <div className="flex flex-wrap items-end gap-4 pb-1">
              {formMode === 'general' && !soloProponerCc ? (
                <label className="inline-flex items-center gap-2 text-sm text-mtps-ink">
                  <input id="alertaspanel-activa" name="alertaspanel-activa"
                    type="checkbox"
                    checked={form.activa}
                    onChange={(e) => setForm((f) => ({ ...f, activa: e.target.checked }))}
                  />
                  Activa
                </label>
              ) : null}
              <label className="inline-flex items-center gap-2 text-sm text-mtps-ink">
                <input id="alertaspanel-mostrarcintillo" name="alertaspanel-mostrarcintillo"
                  type="checkbox"
                  checked={form.mostrarCintillo}
                  onChange={(e) => setForm((f) => ({ ...f, mostrarCintillo: e.target.checked }))}
                />
                Ver en cintillo
              </label>
            </div>

            {formMode === 'general' ? (
              <>
                <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
                  <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                    Alcance · Sedes (vacío = todas)
                  </legend>
                  <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                    {sedes.map((s) => (
                      <label key={s.sedeId} className="inline-flex items-center gap-1.5 text-xs">
                        <input id={`alertaspanel-sedeid-${s.sedeId}`} name={`alertaspanel-sedeid-${s.sedeId}`}
                          type="checkbox"
                          checked={form.sedeIds.includes(s.sedeId)}
                          onChange={() =>
                            setForm((f) => ({ ...f, sedeIds: toggleId(f.sedeIds, s.sedeId) }))
                          }
                        />
                        {s.nombre}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
                  <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                    Alcance · Direcciones (vacío = todas)
                  </legend>
                  <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                    {direcciones.map((d) => (
                      <label key={d.unidadId} className="inline-flex items-center gap-1.5 text-xs">
                        <input id={`alertaspanel-unidadid-${d.unidadId}`} name={`alertaspanel-unidadid-${d.unidadId}`}
                          type="checkbox"
                          checked={form.direccionIds.includes(d.unidadId)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              direccionIds: toggleId(f.direccionIds, d.unidadId),
                            }))
                          }
                        />
                        {d.nombre}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
                  <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                    Alcance · Jefaturas / oficinas (vacío = todas)
                  </legend>
                  <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                    {jefaturas.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin jefaturas en el árbol seleccionado.</p>
                    ) : (
                      jefaturas.map((j) => (
                        <label key={j.unidadId} className="inline-flex items-center gap-1.5 text-xs">
                          <input id={`alertaspanel-unidadid-2-${j.unidadId}`} name={`alertaspanel-unidadid-2-${j.unidadId}`}
                            type="checkbox"
                            checked={form.jefaturaIds.includes(j.unidadId)}
                            onChange={() =>
                              setForm((f) => ({
                                ...f,
                                jefaturaIds: toggleId(f.jefaturaIds, j.unidadId),
                              }))
                            }
                          />
                          {j.nombre}
                        </label>
                      ))
                    )}
                  </div>
                </fieldset>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {formMode === 'mensajeCc'
                ? canPublicar
                  ? 'Publicar mensaje'
                  : 'Enviar a aprobación'
                : 'Guardar'}
            </button>
            {editingId ? (
              <button type="button" className="text-sm text-slate-600 underline" onClick={() => startCreate(formMode)}>
                Cancelar edición
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="text-sm text-slate-600">
          Solo lectura. Publican mensajes CC: OWNER, ADMIN o JEFE CC. SUPERVISOR CC propone para
          aprobación.
        </p>
      )}

      {canPublicar && pendientes.length > 0 ? (
        <section className="border border-amber-200 bg-amber-50/80 p-4">
          <h3 className="text-sm font-semibold text-mtps-navy">
            Pendientes de aprobación ({pendientes.length})
          </h3>
          <ul className="mt-3 space-y-2">
            {pendientes.map((a) => (
              <li
                key={a.alertaId}
                className="flex flex-wrap items-start justify-between gap-2 border border-amber-200 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-mtps-navy">{a.titulo}</p>
                  <p className="text-xs text-slate-600 line-clamp-2">{a.mensaje}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Por {a.createdBy || '—'} · {a.createdAt ? new Date(a.createdAt).toLocaleString('es-SV') : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    onClick={() => void aprobar(a)}
                  >
                    Aprobar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-800 disabled:opacity-50"
                    onClick={() => void rechazar(a)}
                  >
                    Rechazar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="border border-mtps-line bg-white">
        {loading ? (
          <p className="p-4 text-sm text-slate-500">Cargando…</p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No hay alertas manuales.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-mtps-line bg-mtps-mist/50 text-[10px] uppercase tracking-wide text-mtps-navy/70">
              <tr>
                <th className="px-3 py-2">Título</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Alcance</th>
                <th className="px-3 py-2">Acuses</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const conf = acusesMap.get(a.alertaId)?.size || 0
                const total = a.audienceSnapshotCount ?? a.audienceSnapshot?.length ?? 0
                return (
                  <tr key={a.alertaId} className="border-b border-mtps-line/60">
                    <td className="px-3 py-2 font-medium text-mtps-navy">{a.titulo}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {a.requireAck ? 'Mensaje CC' : a.seccion}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{scopeLabel(a)}</td>
                    <td className="px-3 py-2 text-xs">
                      {a.requireAck && a.activa ? (
                        <button
                          type="button"
                          className="font-semibold text-mtps-navy underline"
                          onClick={() => setAcusesAlertaId(a.alertaId)}
                        >
                          {total ? `${conf}/${total}` : `${conf} acuse(s)`}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs">{estadoLabel(a)}</td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          className="mr-2 text-xs font-semibold text-mtps-navy underline"
                          onClick={() => startEdit(a)}
                        >
                          Editar
                        </button>
                        {(canPublicar || (a.requireAck && !a.activa)) && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-rose-700 underline"
                            onClick={() => void remove(a.alertaId)}
                          >
                            Eliminar
                          </button>
                        )}
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      {acuseDetalle ? (
        <section className="border border-mtps-line bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-mtps-navy">
              Acuses · {acuseDetalle.alerta.titulo}{' '}
              <span className="font-normal text-slate-500">
                ({acuseDetalle.leidos}/{acuseDetalle.total || '—'})
              </span>
            </h3>
            <button
              type="button"
              className="text-xs text-slate-500 underline"
              onClick={() => setAcusesAlertaId(null)}
            >
              Cerrar
            </button>
          </div>
          {acuseDetalle.total === 0 ? (
            <p className="text-sm text-slate-500">
              Sin snapshot de audiencia (mensaje publicado antes del registro o sin usuarios CC).
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-mtps-mist/80 text-[10px] uppercase text-mtps-navy/70">
                  <tr>
                    <th className="px-2 py-1">Colaborador</th>
                    <th className="px-2 py-1">Correo</th>
                    <th className="px-2 py-1">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {acuseDetalle.rows.map((r) => (
                    <tr key={r.uid} className="border-t border-mtps-line/50">
                      <td className="px-2 py-1.5">{r.nombre}</td>
                      <td className="px-2 py-1.5">{r.email}</td>
                      <td className="px-2 py-1.5 font-semibold">
                        {r.leido ? (
                          <span className="text-emerald-700">Leído</span>
                        ) : (
                          <span className="text-amber-700">Pendiente</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            Acuse válido: evento «{ACCION_CONFIRMAR_LECTURA}». Abrir la campana no cuenta como leído.
          </p>
        </section>
      ) : null}

      <section className="border border-mtps-line bg-white p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-mtps-navy">Historial (visto / atendido)</h3>
            <p className="text-xs text-slate-500">
              Persistente en Firebase. Incluye timestamp, quién y qué hizo.
            </p>
          </div>
          <input id="alertaspanel-histfilter" name="alertaspanel-histfilter"
            className="border border-mtps-line px-2 py-1 text-xs"
            placeholder="Filtrar por alerta, correo…"
            value={histFilter}
            onChange={(e) => setHistFilter(e.target.value)}
          />
        </div>
        {eventosFiltrados.length === 0 ? (
          <p className="text-sm text-slate-500">Sin eventos aún.</p>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-mtps-mist/80 text-[10px] uppercase text-mtps-navy/70">
                <tr>
                  <th className="px-2 py-1">Cuándo</th>
                  <th className="px-2 py-1">Tipo</th>
                  <th className="px-2 py-1">Quién</th>
                  <th className="px-2 py-1">Alerta</th>
                  <th className="px-2 py-1">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {eventosFiltrados.map((e) => (
                  <tr key={e.eventoId} className="border-t border-mtps-line/50">
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {e.at ? new Date(e.at).toLocaleString('es-SV') : '—'}
                    </td>
                    <td className="px-2 py-1.5 font-medium capitalize">{e.tipo}</td>
                    <td className="px-2 py-1.5">{e.email || e.uid}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">{e.alertaKey}</td>
                    <td className="px-2 py-1.5 text-slate-600">{e.detalle || e.accion || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
