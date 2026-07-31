import { useEffect, useMemo, useState } from 'react'
import type { OrgUnidad, Sede, SedeUnidad, Servicio } from '@/types/siac'
import { useConfirm } from '@/modules/shared-ui'
import { upsertOrgUnidad, upsertSedeUnidad, upsertServicio, deleteOrgUnidad, fetchSedeUnidades } from '../api/catalog'
import { useListasMaestras } from '../hooks/useCatalog'
import { nextServicioId, nextUnidadId, normalizarNombreUnidad } from '../lib/ids'
import { EstadoLabel } from './EstadoLabel'

const TIPO_LABEL: Record<OrgUnidad['tipo'], string> = {
  DIRECCION: 'DIRECCIÓN',
  DEPARTAMENTO: 'DEPARTAMENTO',
  JEFATURA: 'JEFATURA',
}

const TIPO_CLASS: Record<OrgUnidad['tipo'], string> = {
  DIRECCION: 'bg-slate-100 text-slate-800',
  DEPARTAMENTO: 'bg-sky-50 text-sky-900',
  JEFATURA: 'bg-emerald-50 text-emerald-900',
}

type EmptyContact = Pick<
  OrgUnidad,
  | 'telefonoOficina'
  | 'correoOficina'
  | 'encargadoNombre'
  | 'encargadoTelefono'
  | 'encargadoCorreo'
  | 'enlaceNombre'
  | 'enlaceTelefono'
  | 'enlaceCorreo'
>

const emptyContact = (): EmptyContact => ({
  telefonoOficina: '',
  correoOficina: '',
  encargadoNombre: '',
  encargadoTelefono: '',
  encargadoCorreo: '',
  enlaceNombre: '',
  enlaceTelefono: '',
  enlaceCorreo: '',
})

type OrgTreeEditorProps = {
  unidades: OrgUnidad[]
  servicios: Servicio[]
  sedeUnidades: SedeUnidad[]
  sedes: Sede[]
  sedeId: string
  sedeNombre: string
  canWrite: boolean
  currentEmail?: string
  busy: boolean
  onBusy: (v: boolean) => void
  onMsg: (m: string | null) => void
  onReload: () => void
}

export function OrgTreeEditor({
  unidades,
  servicios,
  sedeUnidades,
  sedes,
  sedeId,
  sedeNombre,
  canWrite,
  currentEmail,
  busy,
  onBusy,
  onMsg,
  onReload,
}: OrgTreeEditorProps) {
  const confirm = useConfirm()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formTipo, setFormTipo] = useState<OrgUnidad['tipo']>('DIRECCION')
  /** Dirección padre (DEPARTAMENTO) o dirección ancla (JEFATURA). */
  const [formDirId, setFormDirId] = useState('')
  /** Departamento padre opcional (solo JEFATURA). Si vacío → cuelga de la dirección. */
  const [formDeptoId, setFormDeptoId] = useState('')
  const [formNombre, setFormNombre] = useState('')
  /** unidadId de la opción LIST_DIREC elegida al crear una DIRECCIÓN. */
  const [formDireccionCatalogoId, setFormDireccionCatalogoId] = useState('')
  const [formSedeId, setFormSedeId] = useState(sedeId)
  const [contact, setContact] = useState<EmptyContact>(emptyContact())
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null)
  const [lastVinculo, setLastVinculo] = useState<string | null>(null)
  const [showUnidadForm, setShowUnidadForm] = useState(false)
  const [showContactos, setShowContactos] = useState(false)
  const [showServicioForm, setShowServicioForm] = useState(false)

  const [srvNombre, setSrvNombre] = useState('')
  const [srvTramiteCod, setSrvTramiteCod] = useState('')
  const [srvUnidad, setSrvUnidad] = useState('')
  const [lastSrvId, setLastSrvId] = useState<string | null>(null)
  /** Nodo bajo el cual se muestra el formulario de unidad (`__root__` = arriba del árbol). */
  const [formAnchorId, setFormAnchorId] = useState('')
  /** Nodo bajo el cual se muestra el formulario de servicio. */
  const [srvAnchorId, setSrvAnchorId] = useState('')
  const listas = useListasMaestras(true)

  const direccionesCatalogo = useMemo(
    () =>
      listas.data
        .filter(
          (item) =>
            item.codCategoria === 'LIST_DIREC' &&
            item.activo !== false &&
            Boolean(item.unidadId)
        )
        .sort((a, b) => a.orden - b.orden || a.lista.localeCompare(b.lista)),
    [listas.data]
  )

  useEffect(() => {
    if (!editingId) setFormSedeId(sedeId)
  }, [sedeId, editingId])

  useEffect(() => {
    setShowUnidadForm(false)
    setShowServicioForm(false)
    setEditingId(null)
    setFormSedeId(sedeId)
    setFormAnchorId('')
    setSrvAnchorId('')
  }, [sedeId])

  const unidadById = useMemo(() => {
    const m = new Map<string, OrgUnidad>()
    for (const u of unidades) m.set(u.unidadId, u)
    return m
  }, [unidades])

  /** Unidades vinculadas activamente a la sede en trabajo. */
  const linkedIds = useMemo(() => {
    const s = new Set<string>()
    for (const su of sedeUnidades) {
      if (su.activo !== false) s.add(su.unidadId)
    }
    return s
  }, [sedeUnidades])

  /**
   * Direcciones ya vinculadas a la sede del formulario (puede diferir de la sede
   * del árbol si el usuario cambia «Sede de pertenencia»).
   */
  const [linkedEnFormSede, setLinkedEnFormSede] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (!formSedeId) {
      setLinkedEnFormSede(new Set())
      return
    }
    if (formSedeId === sedeId) {
      setLinkedEnFormSede(linkedIds)
      return
    }
    let cancelado = false
    void fetchSedeUnidades(formSedeId)
      .then((rows) => {
        if (cancelado) return
        setLinkedEnFormSede(
          new Set(rows.filter((r) => r.activo !== false).map((r) => r.unidadId))
        )
      })
      .catch(() => {
        if (!cancelado) setLinkedEnFormSede(new Set())
      })
    return () => {
      cancelado = true
    }
  }, [formSedeId, sedeId, linkedIds])

  // Si al cambiar de sede la opción elegida ya está activa allá (por id o nombre), limpiarla.
  useEffect(() => {
    if (editingId || !formDireccionCatalogoId) return
    const opcion = direccionesCatalogo.find((item) => item.unidadId === formDireccionCatalogoId)
    const nombreNorm = normalizarNombreUnidad(opcion?.lista || '')
    const yaActiva =
      linkedEnFormSede.has(formDireccionCatalogoId) ||
      [...linkedEnFormSede].some((id) => {
        const u = unidadById.get(id)
        return u?.tipo === 'DIRECCION' && normalizarNombreUnidad(u.nombre) === nombreNorm
      })
    if (yaActiva) {
      setFormDireccionCatalogoId('')
      setFormNombre('')
    }
  }, [editingId, formDireccionCatalogoId, linkedEnFormSede, direccionesCatalogo, unidadById])

  /** Alta: ocultar por unidadId y por nombre (unidades creadas antes de LIST_DIREC). */
  const direccionesCatalogoDisponibles = useMemo(() => {
    const nombresEnSede = new Set<string>()
    for (const id of linkedEnFormSede) {
      const u = unidadById.get(id)
      if (u?.tipo === 'DIRECCION') nombresEnSede.add(normalizarNombreUnidad(u.nombre))
    }
    return direccionesCatalogo.filter((item) => {
      const id = item.unidadId || ''
      if (!id) return false
      if (linkedEnFormSede.has(id)) return false
      if (nombresEnSede.has(normalizarNombreUnidad(item.lista))) return false
      return true
    })
  }, [direccionesCatalogo, linkedEnFormSede, unidadById])

  /** Vinculadas + ancestros (para pintar el árbol completo). */
  const visibleIds = useMemo(() => {
    const s = new Set(linkedIds)
    for (const id of linkedIds) {
      let cur = unidadById.get(id)
      while (cur?.parentId) {
        s.add(cur.parentId)
        cur = unidadById.get(cur.parentId)
      }
    }
    return s
  }, [linkedIds, unidadById])

  const childrenOf = useMemo(() => {
    const m = new Map<string, OrgUnidad[]>()
    for (const u of unidades) {
      if (!u.parentId || !visibleIds.has(u.unidadId)) continue
      const list = m.get(u.parentId) || []
      list.push(u)
      m.set(u.parentId, list)
    }
    return m
  }, [unidades, visibleIds])

  const direcciones = useMemo(
    () =>
      unidades
        .filter((u) => u.tipo === 'DIRECCION' && visibleIds.has(u.unidadId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [unidades, visibleIds]
  )

  /** Solo direcciones ya vinculadas a esta sede (alta de hijos). */
  const direccionesSede = useMemo(
    () =>
      unidades
        .filter((u) => u.tipo === 'DIRECCION' && linkedIds.has(u.unidadId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [unidades, linkedIds]
  )

  const departamentos = useMemo(
    () =>
      unidades
        .filter((u) => u.tipo === 'DEPARTAMENTO' && visibleIds.has(u.unidadId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [unidades, visibleIds]
  )

  const deptosBajoDir = useMemo(() => {
    if (!formDirId) return []
    return departamentos.filter((d) => d.parentId === formDirId)
  }, [departamentos, formDirId])

  const resolvedParentId = useMemo(() => {
    if (formTipo === 'DIRECCION') return null
    if (formTipo === 'DEPARTAMENTO') return formDirId || null
    return formDeptoId || formDirId || null
  }, [formTipo, formDirId, formDeptoId])

  const vinculacionLabel = useMemo(() => {
    if (!resolvedParentId) return null
    const depto = formDeptoId ? unidadById.get(formDeptoId) : undefined
    const dir = formDirId ? unidadById.get(formDirId) : undefined
    if (formTipo === 'JEFATURA' && depto && dir) {
      return `${dir.nombre} › ${depto.nombre}`
    }
    return unidadById.get(resolvedParentId)?.nombre || resolvedParentId
  }, [resolvedParentId, formTipo, formDeptoId, formDirId, unidadById])

  function applyParentFromId(parentId: string | undefined | null) {
    if (!parentId) {
      setFormDirId('')
      setFormDeptoId('')
      return
    }
    const p = unidadById.get(parentId)
    if (!p) {
      setFormDirId(parentId)
      setFormDeptoId('')
      return
    }
    if (p.tipo === 'DIRECCION') {
      setFormDirId(p.unidadId)
      setFormDeptoId('')
    } else if (p.tipo === 'DEPARTAMENTO') {
      setFormDirId(p.parentId || '')
      setFormDeptoId(p.unidadId)
    } else {
      // padre inesperado (p.ej. jefatura mal tipada en datos legacy)
      setFormDirId(p.parentId || '')
      setFormDeptoId('')
    }
  }

  function scrollToForm(elementId: string) {
    requestAnimationFrame(() => {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function startCreate(
    tipo: OrgUnidad['tipo'] = 'DIRECCION',
    parentId?: string,
    anchorId?: string
  ) {
    setShowServicioForm(false)
    setSrvAnchorId('')
    setEditingId(null)
    setFormTipo(tipo)
    applyParentFromId(parentId)
    setFormNombre('')
    setFormDireccionCatalogoId('')
    setFormSedeId(sedeId)
    setContact(emptyContact())
    setLastCreatedId(null)
    setLastVinculo(null)
    setShowContactos(false)
    const anchor = anchorId || parentId || '__root__'
    setFormAnchorId(anchor)
    setShowUnidadForm(true)
    onMsg(null)
    scrollToForm(`org-unidad-form-${anchor}`)
  }

  function startEdit(u: OrgUnidad) {
    setShowServicioForm(false)
    setSrvAnchorId('')
    setEditingId(u.unidadId)
    setFormTipo(u.tipo)
    applyParentFromId(u.parentId)
    setFormNombre(u.nombre)
    setFormDireccionCatalogoId(u.tipo === 'DIRECCION' ? u.unidadId : '')
    setFormSedeId(sedeId)
    setContact({
      telefonoOficina: u.telefonoOficina || '',
      correoOficina: u.correoOficina || '',
      encargadoNombre: u.encargadoNombre || '',
      encargadoTelefono: u.encargadoTelefono || '',
      encargadoCorreo: u.encargadoCorreo || '',
      enlaceNombre: u.enlaceNombre || '',
      enlaceTelefono: u.enlaceTelefono || '',
      enlaceCorreo: u.enlaceCorreo || '',
    })
    setLastCreatedId(null)
    setLastVinculo(null)
    setShowContactos(Boolean(u.telefonoOficina || u.correoOficina || u.encargadoNombre))
    setFormAnchorId(u.unidadId)
    setShowUnidadForm(true)
    onMsg(null)
    scrollToForm(`org-unidad-form-${u.unidadId}`)
  }

  function resetForm() {
    setEditingId(null)
    setFormTipo('DIRECCION')
    setFormDirId('')
    setFormDeptoId('')
    setFormNombre('')
    setFormDireccionCatalogoId('')
    setFormSedeId(sedeId)
    setContact(emptyContact())
    setShowUnidadForm(false)
    setShowContactos(false)
    setFormAnchorId('')
  }

  function looksLikeDeptoMislabeled(u: OrgUnidad): boolean {
    if (u.tipo !== 'JEFATURA') return false
    const n = u.nombre.toLowerCase()
    return n.includes('depto') || n.includes('departamento') || u.unidadId.startsWith('JEF-DSHO')
  }

  async function corregirADepartamento(u: OrgUnidad) {
    onBusy(true)
    onMsg(null)
    try {
      await upsertOrgUnidad({ ...u, tipo: 'DEPARTAMENTO' }, currentEmail)
      onReload()
      onMsg(`Corregido: «${u.nombre}» ahora es DEPARTAMENTO`)
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo corregir el tipo')
    } finally {
      onBusy(false)
    }
  }

  function startServicioFor(unidadId: string) {
    setShowUnidadForm(false)
    setFormAnchorId('')
    setSrvUnidad(unidadId)
    setSrvAnchorId(unidadId)
    setShowServicioForm(true)
    onMsg(null)
    scrollToForm(`org-servicio-form-${unidadId}`)
  }

  async function saveUnidad() {
    onBusy(true)
    onMsg(null)
    try {
      if (!formNombre.trim()) throw new Error('Nombre de unidad requerido')
      const direccionCatalogo =
        formTipo === 'DIRECCION'
          ? direccionesCatalogo.find((item) => item.unidadId === formDireccionCatalogoId)
          : undefined
      if (formTipo === 'DIRECCION' && !editingId && !direccionCatalogo) {
        throw new Error('Elige una Dirección de la lista maestra LIST_DIREC')
      }
      if (formTipo === 'DIRECCION' && !editingId && direccionCatalogo) {
        const nombreNorm = normalizarNombreUnidad(direccionCatalogo.lista)
        const yaEnSede = [...linkedEnFormSede].some((id) => {
          const u = unidadById.get(id)
          return (
            u?.tipo === 'DIRECCION' &&
            (id === direccionCatalogo.unidadId ||
              normalizarNombreUnidad(u.nombre) === nombreNorm)
          )
        })
        if (yaEnSede) {
          throw new Error(
            `«${direccionCatalogo.lista}» ya está activa en esta sede (puede ser una unidad creada antes de LIST_DIREC). No la dupliques: editá la existente o alineá su ID en Listas.`
          )
        }
      }
      if (!formSedeId.trim()) throw new Error('Elige la sede de pertenencia')
      if (formTipo === 'DEPARTAMENTO' && !formDirId) {
        throw new Error('Elige la Dirección a la que pertenece el departamento')
      }
      if (formTipo === 'JEFATURA' && !formDirId) {
        throw new Error('Elige la Dirección a la que pertenece la jefatura')
      }
      if (formDeptoId) {
        const dep = unidadById.get(formDeptoId)
        if (!dep || dep.tipo !== 'DEPARTAMENTO') {
          throw new Error('El departamento elegido no es válido')
        }
        if (dep.parentId !== formDirId) {
          throw new Error('El departamento no pertenece a la dirección seleccionada')
        }
      }
      const parentId = resolvedParentId
      const id =
        editingId ||
        (formTipo === 'DIRECCION' ? direccionCatalogo?.unidadId : '') ||
        nextUnidadId(
          formTipo,
          formNombre,
          unidades.map((u) => u.unidadId)
        )
      await upsertOrgUnidad(
        {
          unidadId: id,
          tipo: formTipo,
          parentId,
          nombre: direccionCatalogo?.lista || formNombre.trim(),
          activo: true,
          ...contact,
        },
        currentEmail
      )
      await upsertSedeUnidad(
        {
          sedeId: formSedeId,
          unidadId: id,
          activo: true,
        },
        currentEmail
      )
      const sedeLabel = sedes.find((s) => s.sedeId === formSedeId)?.nombre || formSedeId
      setLastCreatedId(id)
      setLastVinculo(
        formTipo === 'DIRECCION'
          ? `Sede ${sedeLabel}`
          : `${vinculacionLabel || ''} · Sede ${sedeLabel}`
      )
      if (!editingId && formTipo === 'DIRECCION') {
        setEditingId(null)
        setFormTipo('DEPARTAMENTO')
        setFormDirId(id)
        setFormDeptoId('')
        setFormNombre('')
        setFormDireccionCatalogoId('')
        setContact(emptyContact())
      } else if (!editingId && formTipo === 'DEPARTAMENTO') {
        setEditingId(null)
        setFormTipo('JEFATURA')
        setFormDirId(formDirId)
        setFormDeptoId(id)
        setFormNombre('')
        setContact(emptyContact())
      } else {
        resetForm()
      }
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo guardar unidad')
    } finally {
      onBusy(false)
    }
  }

  async function toggleUnidad(u: OrgUnidad) {
    onBusy(true)
    onMsg(null)
    try {
      const next = !u.activo
      await upsertOrgUnidad({ ...u, activo: next }, currentEmail)
      if (!next) {
        const kids = servicios.filter((s) => s.unidadId === u.unidadId && s.activo)
        for (const s of kids) {
          await upsertServicio({ ...s, activo: false }, currentEmail)
        }
      }
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo cambiar estado')
    } finally {
      onBusy(false)
    }
  }

  async function eliminarUnidad(u: OrgUnidad) {
    const hijos = unidades.filter((x) => x.parentId === u.unidadId)
    if (hijos.length) {
      onMsg(
        `No se puede eliminar «${u.nombre}»: tiene ${hijos.length} unidad(es) hija(s). Elimine primero los departamentos o jefaturas internas.`
      )
      return
    }

    const nSrv = servicios.filter((s) => s.unidadId === u.unidadId).length
    const ok = await confirm(
      nSrv
        ? `¿Eliminar «${u.nombre}» (${TIPO_LABEL[u.tipo]})?\n\nTambién se borrarán ${nSrv} servicio(s) y sus vínculos en sedes.\nEsta acción no se puede deshacer.`
        : `¿Eliminar definitivamente «${u.nombre}» (${TIPO_LABEL[u.tipo]})?\n\nEsta acción no se puede deshacer.`,
      {
        title: 'Eliminar unidad orgánica',
        confirmLabel: 'Eliminar',
        danger: true,
      }
    )
    if (!ok) return
    onBusy(true)
    onMsg(null)
    try {
      await deleteOrgUnidad(u.unidadId, unidades, servicios, currentEmail)
      if (editingId === u.unidadId) resetForm()
      onMsg(`Unidad eliminada: ${u.nombre}`)
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo eliminar la unidad')
    } finally {
      onBusy(false)
    }
  }

  async function toggleServicio(s: Servicio) {
    onBusy(true)
    onMsg(null)
    try {
      await upsertServicio({ ...s, activo: !s.activo }, currentEmail)
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo cambiar servicio')
    } finally {
      onBusy(false)
    }
  }

  async function saveServicio() {
    onBusy(true)
    onMsg(null)
    try {
      const unidadId = srvUnidad || unidades[0]?.unidadId
      if (!srvNombre.trim() || !unidadId) throw new Error('Indica el nombre y elige la unidad en la lista')
      const id = nextServicioId(
        srvNombre,
        servicios.map((s) => s.servicioId)
      )
      await upsertServicio(
        {
          servicioId: id,
          unidadId,
          nombre: srvNombre.trim(),
          tramiteCod: srvTramiteCod.trim().toUpperCase() || undefined,
          activo: true,
        },
        currentEmail
      )
      setLastSrvId(id)
      setSrvNombre('')
      setSrvTramiteCod('')
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo guardar servicio')
    } finally {
      onBusy(false)
    }
  }

  const formAnchorUnit =
    formAnchorId && formAnchorId !== '__root__' ? unidadById.get(formAnchorId) : null

  const unidadFormPanel =
    canWrite && showUnidadForm && formAnchorId ? (
      <div
        id={`org-unidad-form-${formAnchorId}`}
        className="siac-form-panel text-sm ring-2 ring-mtps-navy/25"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-300/60 pb-3">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm font-bold uppercase tracking-wide text-mtps-navy">
              {editingId ? 'Editar unidad' : 'Nueva unidad'}
              {formAnchorUnit ? (
                <span className="ml-2 font-normal normal-case text-slate-600">
                  · {formAnchorUnit.nombre}
                </span>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['DIRECCION', 'Dirección', 'Raíz del árbol'],
                  ['DEPARTAMENTO', 'Departamento', 'Bajo una dirección'],
                  ['JEFATURA', 'Jefatura', 'Bajo dirección o depto'],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  disabled={busy || !!editingId}
                  title={hint}
                  onClick={() => {
                    setFormTipo(value)
                    setFormNombre('')
                    setFormDireccionCatalogoId('')
                    if (value === 'DIRECCION') {
                      setFormDirId('')
                      setFormDeptoId('')
                    } else if (value === 'DEPARTAMENTO') {
                      setFormDeptoId('')
                      if (!formDirId && direccionesSede[0]) setFormDirId(direccionesSede[0].unidadId)
                    } else if (!formDirId && direccionesSede[0]) {
                      setFormDirId(direccionesSede[0].unidadId)
                    }
                  }}
                  className={`min-w-[7.5rem] rounded border px-3 py-1.5 text-left text-sm transition disabled:opacity-50 ${
                    formTipo === value
                      ? 'border-mtps-navy bg-mtps-navy text-white'
                      : 'border-mtps-line bg-white text-mtps-ink hover:border-mtps-navy/40'
                  }`}
                >
                  <span className="block font-semibold">{label}</span>
                  <span
                    className={`mt-0.5 block text-[10px] ${
                      formTipo === value ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {hint}
                  </span>
                </button>
              ))}
            </div>
            {editingId ? (
              <p className="text-[11px] text-slate-500">
                El tipo no se cambia al editar (crea otra unidad si hace falta).
              </p>
            ) : null}
          </div>
          <button type="button" className="shrink-0 text-xs text-slate-600 underline" onClick={resetForm}>
            Cerrar
          </button>
        </div>
        {editingId ? (
          <p className="text-[11px] text-slate-400">
            Referencia: <code>{editingId}</code>
          </p>
        ) : null}
        {lastCreatedId ? (
          <p className="text-[11px] text-emerald-800">
            Guardada: <code>{lastCreatedId}</code>
            {lastVinculo ? (
              <>
                {' '}
                · Vinculada a: <strong>{lastVinculo}</strong>
              </>
            ) : null}
          </p>
        ) : null}
        <label className="block text-sm">
          <span className="siac-field-label">Sede de pertenencia</span>
          <select
            className="w-full max-w-md rounded border border-slate-300 bg-white px-2 py-1.5"
            value={formSedeId}
            onChange={(e) => setFormSedeId(e.target.value)}
            disabled={busy}
            required
          >
            <option value="">Selecciona sede…</option>
            {sedes.map((s) => (
              <option key={s.sedeId} value={s.sedeId}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <div className="rounded border border-emerald-200 bg-emerald-50/60 p-3 space-y-3">
          <p className="text-xs font-semibold text-emerald-900">Vinculación orgánica (pertenece a)</p>
          {formTipo === 'DIRECCION' ? (
            <p className="text-sm text-slate-700">
              Raíz del árbol — una Dirección <strong>no</strong> tiene padre.
            </p>
          ) : null}
          {formTipo === 'DEPARTAMENTO' || formTipo === 'JEFATURA' ? (
            <label className="block text-sm">
              <span className="siac-field-label">
                Dirección a la que pertenece <span className="text-red-600">*</span>
              </span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={formDirId}
                onChange={(e) => {
                  setFormDirId(e.target.value)
                  setFormDeptoId('')
                }}
                disabled={busy}
                required
              >
                <option value="">Selecciona dirección…</option>
                {direccionesSede.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {formTipo === 'JEFATURA' ? (
            <label className="block text-sm">
              <span className="siac-field-label">Departamento (opcional)</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={formDeptoId}
                onChange={(e) => setFormDeptoId(e.target.value)}
                disabled={busy || !formDirId}
              >
                <option value="">
                  {formDirId
                    ? 'Sin departamento — cuelga directo de la dirección'
                    : 'Primero elige dirección…'}
                </option>
                {deptosBajoDir.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {vinculacionLabel ? (
            <p className="text-xs text-emerald-800">
              Quedará bajo: <strong>{vinculacionLabel}</strong>
            </p>
          ) : null}
        </div>
        {formTipo === 'DIRECCION' ? (
          editingId ? (
            <div className="block text-sm">
              <span className="siac-field-label">Dirección</span>
              <p className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-slate-800">
                {formNombre || editingId}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                El nombre viene de la lista maestra y no se cambia al editar. Acá podés
                actualizar sede de pertenencia y contactos. Para otra dirección de LIST_DIREC,
                usá <strong>Agregar unidad</strong>.
              </p>
            </div>
          ) : (
            <label className="block text-sm">
              <span className="siac-field-label">
                Dirección <span className="text-red-600">*</span>
              </span>
              <select
                className="w-full max-w-md rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                value={formDireccionCatalogoId}
                onChange={(e) => {
                  const unidadId = e.target.value
                  const opcion = direccionesCatalogoDisponibles.find(
                    (item) => item.unidadId === unidadId
                  )
                  setFormDireccionCatalogoId(unidadId)
                  setFormNombre(opcion?.lista || '')
                }}
                disabled={busy || listas.loading}
                required
              >
                <option value="">
                  {listas.loading
                    ? 'Cargando LIST_DIREC…'
                    : direccionesCatalogoDisponibles.length
                      ? 'Selecciona dirección…'
                      : 'Todas las direcciones de la lista ya están en esta sede'}
                </option>
                {direccionesCatalogoDisponibles.map((item) => (
                  <option key={item.unidadId} value={item.unidadId}>
                    {item.lista}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-slate-500">
                Solo aparecen las de LIST_DIREC que aún no están activas en la sede elegida.
                Las que ya están vinculadas a esta sede no se listan (sí pueden activarse en
                otra sede).
              </span>
              {listas.error ? (
                <span className="mt-1 block text-xs text-red-700">
                  No se pudo cargar LIST_DIREC: {listas.error}
                </span>
              ) : null}
            </label>
          )
        ) : (
          <label className="block text-sm">
            <span className="siac-field-label">Nombre</span>
            <input
              className="w-full max-w-md rounded border border-slate-300 px-2 py-1.5 text-sm"
              placeholder={formTipo === 'DEPARTAMENTO' ? 'Nombre del departamento' : 'Nombre de la jefatura'}
              value={formNombre}
              onChange={(e) => setFormNombre(e.target.value)}
              disabled={busy}
              required
            />
          </label>
        )}
        <button
          type="button"
          className="text-xs text-mtps-navy underline"
          onClick={() => setShowContactos((v) => !v)}
        >
          {showContactos ? 'Ocultar contactos' : 'Contactos (opcional)'}
        </button>
        {showContactos ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['telefonoOficina', 'Tel. oficina'],
                ['correoOficina', 'Correo oficina'],
                ['encargadoNombre', 'Encargado (nombre)'],
                ['encargadoTelefono', 'Encargado (tel.)'],
                ['encargadoCorreo', 'Encargado (correo)'],
                ['enlaceNombre', 'Enlace (nombre)'],
                ['enlaceTelefono', 'Enlace (tel.)'],
                ['enlaceCorreo', 'Enlace (correo)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-sm text-slate-600">
                <span className="siac-field-label">{label}</span>
                <input
                  className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                  value={contact[key] || ''}
                  onChange={(e) => setContact((c) => ({ ...c, [key]: e.target.value }))}
                  disabled={busy}
                />
              </label>
            ))}
          </div>
        ) : null}
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
            onClick={() => void saveUnidad()}
          >
            Guardar unidad
          </button>
          <button type="button" className="text-slate-600 underline" onClick={resetForm}>
            Cancelar
          </button>
        </div>
      </div>
    ) : null

  const srvAnchorUnit = srvAnchorId ? unidadById.get(srvAnchorId) : null

  const servicioFormPanel =
    canWrite && showServicioForm && srvAnchorId ? (
      <div
        id={`org-servicio-form-${srvAnchorId}`}
        className="siac-form-panel text-sm ring-2 ring-violet-300/50"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold uppercase tracking-wide text-violet-900">
            Nuevo servicio
            {srvAnchorUnit ? (
              <span className="ml-2 font-normal normal-case text-slate-600">
                · {srvAnchorUnit.nombre}
              </span>
            ) : null}
          </p>
          <button
            type="button"
            className="text-xs text-slate-600 underline"
            onClick={() => {
              setShowServicioForm(false)
              setSrvAnchorId('')
            }}
          >
            Cerrar
          </button>
        </div>
        {lastSrvId ? (
          <p className="text-[11px] text-emerald-800">
            Servicio creado: <code>{lastSrvId}</code>
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[12rem] flex-1 text-sm">
            <span className="siac-field-label">Nombre del servicio</span>
            <input
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              placeholder="Nombre del servicio"
              value={srvNombre}
              onChange={(e) => setSrvNombre(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="min-w-[9rem] text-sm">
            <span className="siac-field-label">Trámite ATUS (LIST_TRAM)</span>
            <input
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs uppercase"
              placeholder="ej. ORI_LABORAL"
              list="org-tramites-atus"
              value={srvTramiteCod}
              onChange={(e) => setSrvTramiteCod(e.target.value)}
              disabled={busy}
              title="Código LIST_TRAM — une STT con bitácora ATUS (F1.2)"
            />
            <datalist id="org-tramites-atus">
              {listas.data
                .filter((r) => r.codCategoria === 'LIST_TRAM' && r.activo !== false)
                .map((r) => (
                  <option key={r.codLista} value={r.codLista}>
                    {r.lista}
                  </option>
                ))}
            </datalist>
          </label>
          <label className="min-w-[14rem] text-sm">
            <span className="siac-field-label">Unidad</span>
            <select
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              value={srvUnidad || unidades[0]?.unidadId || ''}
              onChange={(e) => setSrvUnidad(e.target.value)}
              disabled={busy}
            >
              {unidades
                .filter((u) => linkedIds.has(u.unidadId))
                .map((u) => (
                  <option key={u.unidadId} value={u.unidadId}>
                    {TIPO_LABEL[u.tipo]} — {u.nombre}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            onClick={() => void saveServicio()}
            disabled={busy}
          >
            Guardar servicio
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          Catálogo nacional también se publica desde Sheet hoja <code>SERVICIOS</code> (menú SIAC →
          Publicar servicios). La disposición sede→cola sigue en Colas / Disposición.
        </p>
      </div>
    ) : null

  function ContactSummary({ u }: { u: OrgUnidad }) {
    const bits = [
      u.telefonoOficina && `Tel. ${u.telefonoOficina}`,
      u.correoOficina,
      u.encargadoNombre && `Encargado: ${u.encargadoNombre}`,
      u.enlaceNombre && `Enlace: ${u.enlaceNombre}`,
    ].filter(Boolean)
    if (!bits.length) return null
    return <p className="mt-1 text-xs text-slate-500">{bits.join(' · ')}</p>
  }

  function UnitActions({ u }: { u: OrgUnidad }) {
    if (!canWrite) return null
    const btn =
      'rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-mtps-navy shadow-sm hover:bg-mtps-mist disabled:opacity-50'
    return (
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          className={btn}
          disabled={busy}
          onClick={() => startEdit(u)}
        >
          Editar
        </button>
        <button
          type="button"
          className={btn}
          disabled={busy}
          onClick={() => void toggleUnidad(u)}
        >
          {u.activo ? 'Desactivar' : 'Activar'}
        </button>
        <button
          type="button"
          className={`${btn} border-red-300 text-red-800 hover:bg-red-50`}
          disabled={busy}
          onClick={() => void eliminarUnidad(u)}
        >
          Eliminar
        </button>
        {looksLikeDeptoMislabeled(u) ? (
          <button
            type="button"
            className={`${btn} border-amber-300 text-amber-900`}
            disabled={busy}
            onClick={() => void corregirADepartamento(u)}
          >
            Corregir a Departamento
          </button>
        ) : null}
        {u.tipo === 'DIRECCION' ? (
          <>
            <button
              type="button"
              className={`${btn} border-sky-300 text-sky-900`}
              disabled={busy}
              onClick={() => startCreate('DEPARTAMENTO', u.unidadId, u.unidadId)}
            >
              + Depto
            </button>
            <button
              type="button"
              className={`${btn} border-emerald-300 text-emerald-900`}
              disabled={busy}
              onClick={() => startCreate('JEFATURA', u.unidadId, u.unidadId)}
            >
              + Jefatura
            </button>
          </>
        ) : null}
        {u.tipo === 'DEPARTAMENTO' ? (
          <button
            type="button"
            className={`${btn} border-emerald-300 text-emerald-900`}
            disabled={busy}
            onClick={() => startCreate('JEFATURA', u.unidadId, u.unidadId)}
          >
            + Jefatura
          </button>
        ) : null}
        <button
          type="button"
          className={`${btn} border-violet-300 text-violet-900`}
          disabled={busy}
          onClick={() => startServicioFor(u.unidadId)}
        >
          + Servicio
        </button>
      </div>
    )
  }

  function ServiciosList({ unidadId }: { unidadId: string }) {
    const list = servicios.filter((s) => s.unidadId === unidadId)
    if (!list.length) return null
    return (
      <ul className="mt-2 space-y-1.5 border-l border-mtps-line pl-3">
        {list.map((s) => (
          <li key={s.servicioId} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-900">
              Servicio
            </span>
            <span>{s.nombre}</span>
            {s.tramiteCod ? (
              <span
                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                title="Puente LIST_TRAM (F1.2)"
              >
                {s.tramiteCod}
              </span>
            ) : null}
            <EstadoLabel activo={s.activo} />
            {canWrite ? (
              <button
                type="button"
                className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void toggleServicio(s)}
              >
                {s.activo ? 'Desactivar' : 'Activar'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    )
  }

  function renderNode(u: OrgUnidad, depth: number) {
    const kids = childrenOf.get(u.unidadId) || []
    const mislabeled = looksLikeDeptoMislabeled(u)
    return (
      <div
        key={u.unidadId}
        className={depth > 0 ? 'mt-3 border-l-2 border-mtps-line pl-4' : ''}
      >
        <div className="rounded border border-mtps-line bg-white p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${TIPO_CLASS[u.tipo]}`}>
                  {TIPO_LABEL[u.tipo]}
                </span>
                {mislabeled ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                    Tipo incorrecto (parece Departamento)
                  </span>
                ) : null}
                <EstadoLabel activo={u.activo} />
              </div>
              <p className="mt-1 font-medium text-mtps-ink">{u.nombre}</p>
              <ContactSummary u={u} />
            </div>
          </div>
          <UnitActions u={u} />
          <ServiciosList unidadId={u.unidadId} />
          {canWrite && showUnidadForm && formAnchorId === u.unidadId ? (
            <div className="mt-3">{unidadFormPanel}</div>
          ) : null}
          {canWrite && showServicioForm && srvAnchorId === u.unidadId ? (
            <div className="mt-3">{servicioFormPanel}</div>
          ) : null}
        </div>
        {kids.map((c) => renderNode(c, depth + 1))}
      </div>
    )
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="siac-section-title">Árbol orgánico · {sedeNombre}</h2>
        <p className="text-sm font-medium text-slate-600">
          Dirección → Departamento → Jefatura → Servicio · solo unidades de esta sede
        </p>
      </div>

      {canWrite && showUnidadForm && formAnchorId === '__root__' ? (
        <div className="mb-2">{unidadFormPanel}</div>
      ) : null}


      <div className="space-y-3">
        {direcciones.length === 0 ? (
          <p className="rounded border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No hay unidades orgánicas en <strong>{sedeNombre}</strong>. Usa el botón flotante «+ Unidad»
            para crear la primera.
          </p>
        ) : (
          direcciones.map((d) => renderNode(d, 0))
        )}
      </div>

      {canWrite ? (
        <button
          type="button"
          className="siac-fab"
          title="Nueva unidad"
          onClick={() => startCreate('DIRECCION', undefined, '__root__')}
        >
          + Unidad
        </button>
      ) : null}
    </section>
  )
}
