import { useEffect, useId, useMemo, useState } from 'react'
import type { OrgUnidad, Sede, SedeUnidad, Servicio } from '@/types/siac'
import { useConfirm } from '@/modules/shared-ui'
import { upsertOrgUnidad, upsertSedeUnidad, upsertServicio, deleteOrgUnidad, fetchSedeUnidades } from '../api/catalog'
import { useListasMaestras } from '../hooks/useCatalog'
import { nextServicioId, nextUnidadId, claveNombreDireccion, tituloNombreUnidad } from '../lib/ids'
import { EstadoLabel } from './EstadoLabel'
import {
  fetchOfertasSede,
  sedeIdsActivosDeServicio,
  servicioAsignadoASede,
  syncOfertasServicio,
  toggleSedeOferta,
} from '@/modules/conocimiento/api/ofertaSede'
import { KB_SEDE_CASA_DEFAULT, type KbOfertaSede } from '@/types/conocimiento'
import { cadenaOrganica, unidadIdsAlcanceServicios, aliasDirecciones, direccionesUnicas, idsEquivalentesDireccion, ampliarUnidadesVisibles } from '@/modules/conocimiento/lib/orgKb'
import { compararListaPorNombre } from '../lib/catalogoUnificado'

type FormKind = OrgUnidad['tipo'] | 'SERVICIO'

const TIPO_LABEL: Record<OrgUnidad['tipo'], string> = {
  DIRECCION: 'DIRECCIÓN',
  DEPARTAMENTO: 'DEPARTAMENTO',
  JEFATURA: 'JEFATURA',
  OFICINA: 'OFICINA',
}

const TIPO_CLASS: Record<OrgUnidad['tipo'], string> = {
  DIRECCION: 'bg-slate-100 text-slate-800',
  DEPARTAMENTO: 'bg-sky-50 text-sky-900',
  JEFATURA: 'bg-emerald-50 text-emerald-900',
  OFICINA: 'bg-amber-50 text-amber-900',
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

function SedeOfertaChecks({
  sedes,
  value,
  onChange,
  busy,
}: {
  sedes: Sede[]
  value: string[]
  onChange: (next: string[]) => void
  busy: boolean
}) {
  const instanceId = useId()
  const activas = sedes.filter((s) => s.activo !== false)
  return (
    <fieldset className="min-w-[16rem] flex-1 space-y-1.5">
      <legend className="siac-field-label">Sedes donde se brinda</legend>
      <p className="text-[11px] text-slate-500">
        Sede Central queda siempre. Marcar foráneas no crea cola ni kiosco.
      </p>
      <div className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded border border-slate-200 bg-white px-2 py-1.5">
        {activas.map((s) => {
          const locked = s.sedeId === KB_SEDE_CASA_DEFAULT
          const checked = locked || value.includes(s.sedeId)
          const fieldId = `${instanceId}-${s.sedeId}`
          return (
            <label key={s.sedeId} className="flex items-center gap-2 text-sm">
              <input id={fieldId} name={fieldId}
                type="checkbox"
                checked={checked}
                disabled={busy || locked}
                onChange={() => onChange(toggleSedeOferta(value, s.sedeId))}
              />
              <span>{s.nombre}</span>
              {locked ? (
                <span className="text-[10px] uppercase tracking-wide text-slate-500">obligatoria</span>
              ) : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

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
  const [formKind, setFormKind] = useState<FormKind>('DIRECCION')
  /** Dirección padre (DEPARTAMENTO) o dirección ancla (JEFATURA / servicio). */
  const [formDirId, setFormDirId] = useState('')
  /** Departamento padre opcional (JEFATURA, OFICINA o servicio). Si vacío → cuelga de la dirección. */
  const [formDeptoId, setFormDeptoId] = useState('')
  /** Jefatura/oficina padre opcional (solo servicio). */
  const [formJefId, setFormJefId] = useState('')
  const [formNombre, setFormNombre] = useState('')
  /** unidadId de la opción LIST_DIREC elegida al crear una DIRECCIÓN. */
  const [formDireccionCatalogoId, setFormDireccionCatalogoId] = useState('')
  const [contact, setContact] = useState<EmptyContact>(emptyContact())
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null)
  const [lastVinculo, setLastVinculo] = useState<string | null>(null)
  const [showUnidadForm, setShowUnidadForm] = useState(false)
  const [showContactos, setShowContactos] = useState(false)
  /** Nodo bajo el cual se muestra el formulario de unidad (`__root__` = arriba del árbol). */
  const [formAnchorId, setFormAnchorId] = useState('')
  const [vincularAnchorId, setVincularAnchorId] = useState('')
  const [vincularUnidadId, setVincularUnidadId] = useState('')
  const [srvNombre, setSrvNombre] = useState('')
  const [srvTramiteCod, setSrvTramiteCod] = useState('')
  const [srvCampos, setSrvCampos] = useState<Array<'documento' | 'nombres' | 'apellidos' | 'sexo'>>([
    'documento',
    'nombres',
    'apellidos',
    'sexo',
  ])
  const [srvSedeIds, setSrvSedeIds] = useState<string[]>([KB_SEDE_CASA_DEFAULT])
  const [ofertas, setOfertas] = useState<KbOfertaSede[]>([])
  const [editSedesServicioId, setEditSedesServicioId] = useState<string | null>(null)
  const [editSedeIds, setEditSedeIds] = useState<string[]>([KB_SEDE_CASA_DEFAULT])
  const [editingServicioId, setEditingServicioId] = useState<string | null>(null)
  const listas = useListasMaestras(true)

  useEffect(() => {
    let cancel = false
    void fetchOfertasSede()
      .then((rows) => {
        if (!cancel) setOfertas(rows)
      })
      .catch(() => {
        if (!cancel) setOfertas([])
      })
    return () => {
      cancel = true
    }
  }, [servicios])

  const direccionesCatalogo = useMemo(
    () =>
      listas.data
        .filter(
          (item) =>
            item.codCategoria === 'LIST_DIREC' &&
            item.activo !== false &&
            Boolean(item.unidadId)
        )
        .sort(compararListaPorNombre),
    [listas.data]
  )

  useEffect(() => {
    setShowUnidadForm(false)
    setEditingId(null)
    setFormAnchorId('')
    setVincularAnchorId('')
    setVincularUnidadId('')
    setEditSedesServicioId(null)
    setEditingServicioId(null)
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
   * Direcciones ya vinculadas a Sede Central (las unidades nacen ahí;
   * el selector de arriba solo filtra la vista).
   */
  const [linkedEnFormSede, setLinkedEnFormSede] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (KB_SEDE_CASA_DEFAULT === sedeId) {
      setLinkedEnFormSede(linkedIds)
      return
    }
    let cancelado = false
    void fetchSedeUnidades(KB_SEDE_CASA_DEFAULT)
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
  }, [sedeId, linkedIds])

  // Si al cambiar de sede la opción elegida ya está activa allá (por id o nombre), limpiarla.
  useEffect(() => {
    if (editingId || !formDireccionCatalogoId) return
    const opcion = direccionesCatalogo.find((item) => item.unidadId === formDireccionCatalogoId)
    const claveOpcion = claveNombreDireccion(opcion?.lista || '')
    const yaActiva =
      linkedEnFormSede.has(formDireccionCatalogoId) ||
      [...linkedEnFormSede].some((id) => {
        const u = unidadById.get(id)
        return u?.tipo === 'DIRECCION' && claveNombreDireccion(u.nombre) === claveOpcion
      }) ||
      unidades.some(
        (u) =>
          u.tipo === 'DIRECCION' &&
          u.activo !== false &&
          claveOpcion &&
          claveNombreDireccion(u.nombre) === claveOpcion
      )
    if (yaActiva) {
      setFormDireccionCatalogoId('')
      setFormNombre('')
    }
  }, [editingId, formDireccionCatalogoId, linkedEnFormSede, direccionesCatalogo, unidadById, unidades])

  /** Alta: ocultar por unidadId y por nombre (unidades creadas antes de LIST_DIREC). */
  const direccionesCatalogoDisponibles = useMemo(() => {
    const clavesEnArbol = new Set<string>()
    for (const u of unidades) {
      if (u.tipo === 'DIRECCION' && u.activo !== false) {
        const k = claveNombreDireccion(u.nombre)
        if (k) clavesEnArbol.add(k)
      }
    }
    for (const id of linkedEnFormSede) {
      const u = unidadById.get(id)
      if (u?.tipo === 'DIRECCION') {
        const k = claveNombreDireccion(u.nombre)
        if (k) clavesEnArbol.add(k)
      }
    }
    return direccionesCatalogo.filter((item) => {
      const id = item.unidadId || ''
      if (!id) return false
      if (linkedEnFormSede.has(id)) return false
      if (clavesEnArbol.has(claveNombreDireccion(item.lista))) return false
      return true
    })
  }, [direccionesCatalogo, linkedEnFormSede, unidadById, unidades])

  const preferIdsDireccion = useMemo(
    () => direccionesCatalogo.map((item) => item.unidadId).filter((id): id is string => Boolean(id)),
    [direccionesCatalogo]
  )
  const aliasDir = useMemo(
    () => aliasDirecciones(unidades, preferIdsDireccion),
    [unidades, preferIdsDireccion]
  )

  /** Cadena de unidades con servicios (oferta en la sede, o todos si el filtro es Todas). */
  const visibleIds = useMemo(() => {
    const conServicio = unidadIdsAlcanceServicios(unidades, servicios, (srv) =>
      servicioAsignadoASede(srv.servicioId, sedeId, ofertas)
    )
    const ids = ampliarUnidadesVisibles(unidades, conServicio)
    if (lastCreatedId) ids.add(lastCreatedId)
    return ids
  }, [unidades, servicios, sedeId, ofertas, lastCreatedId])

  const childrenOf = useMemo(() => {
    const m = new Map<string, OrgUnidad[]>()
    for (const u of unidades) {
      if (u.tipo === 'DIRECCION') continue
      if (!u.parentId || !visibleIds.has(u.unidadId)) continue
      const parent = unidadById.get(u.parentId)
      const parentId =
        parent?.tipo === 'DIRECCION'
          ? aliasDir.canonPorId.get(u.parentId)?.unidadId || u.parentId
          : u.parentId
      const list = m.get(parentId) || []
      list.push(u)
      m.set(parentId, list)
    }
    for (const list of m.values()) {
      list.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    }
    return m
  }, [unidades, visibleIds, aliasDir, unidadById])

  const direcciones = useMemo(() => {
    const seen = new Set<string>()
    const out: OrgUnidad[] = []
    for (const u of unidades) {
      if (u.tipo !== 'DIRECCION' || !visibleIds.has(u.unidadId)) continue
      const canon = aliasDir.canonPorId.get(u.unidadId) || u
      if (seen.has(canon.unidadId)) continue
      seen.add(canon.unidadId)
      out.push(canon)
    }
    return out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [unidades, visibleIds, aliasDir])

  /** Direcciones del catálogo nacional (el árbol nace en Central; la sede de arriba solo filtra). */
  const direccionesSede = useMemo(
    () => direccionesUnicas(unidades, preferIdsDireccion),
    [unidades, preferIdsDireccion]
  )

  const idsDirForm = useMemo(
    () => (formDirId ? idsEquivalentesDireccion(aliasDir, formDirId) : []),
    [aliasDir, formDirId]
  )

  const deptosBajoDir = useMemo(() => {
    if (!formDirId) return []
    const ids = new Set(idsDirForm)
    return unidades
      .filter((u) => u.tipo === 'DEPARTAMENTO' && u.parentId && ids.has(u.parentId) && u.activo !== false)
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [unidades, formDirId, idsDirForm])

  const jefaturasBajo = useMemo(() => {
    if (!formDirId) return []
    return unidades
      .filter((u) => {
        if (u.tipo !== 'JEFATURA' && u.tipo !== 'OFICINA') return false
        if (formDeptoId) return u.parentId === formDeptoId
        return Boolean(u.parentId && idsDirForm.includes(u.parentId))
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [unidades, formDirId, formDeptoId, idsDirForm])

  const resolvedParentId = useMemo(() => {
    if (formKind === 'SERVICIO' || formTipo === 'DIRECCION') return null
    if (formTipo === 'DEPARTAMENTO') return formDirId || null
    return formDeptoId || formDirId || null
  }, [formKind, formTipo, formDirId, formDeptoId])

  const resolvedServicioUnidadId = useMemo(
    () => formJefId || formDeptoId || formDirId || '',
    [formJefId, formDeptoId, formDirId]
  )

  const vinculacionLabel = useMemo(() => {
    if (formKind === 'SERVICIO') {
      const bits = [
        formDirId && unidadById.get(formDirId)?.nombre,
        formDeptoId && unidadById.get(formDeptoId)?.nombre,
        formJefId && unidadById.get(formJefId)?.nombre,
      ].filter(Boolean)
      return bits.length ? bits.join(' › ') : null
    }
    if (!resolvedParentId) return null
    const depto = formDeptoId ? unidadById.get(formDeptoId) : undefined
    const dir = formDirId ? unidadById.get(formDirId) : undefined
    if ((formTipo === 'JEFATURA' || formTipo === 'OFICINA') && depto && dir) {
      return `${dir.nombre} › ${depto.nombre}`
    }
    return unidadById.get(resolvedParentId)?.nombre || resolvedParentId
  }, [formKind, resolvedParentId, formTipo, formDeptoId, formDirId, formJefId, unidadById])

  function applyParentFromId(parentId: string | undefined | null) {
    if (!parentId) {
      setFormDirId('')
      setFormDeptoId('')
      setFormJefId('')
      return
    }
    const p = unidadById.get(parentId)
    if (!p) {
      setFormDirId(parentId)
      setFormDeptoId('')
      setFormJefId('')
      return
    }
    if (p.tipo === 'DIRECCION') {
      setFormDirId(p.unidadId)
      setFormDeptoId('')
      setFormJefId('')
    } else if (p.tipo === 'DEPARTAMENTO') {
      setFormDirId(p.parentId || '')
      setFormDeptoId(p.unidadId)
      setFormJefId('')
    } else if (p.tipo === 'JEFATURA' || p.tipo === 'OFICINA') {
      const padre = p.parentId ? unidadById.get(p.parentId) : undefined
      if (padre?.tipo === 'DEPARTAMENTO') {
        setFormDirId(padre.parentId || '')
        setFormDeptoId(padre.unidadId)
      } else {
        setFormDirId(p.parentId || '')
        setFormDeptoId('')
      }
      setFormJefId(p.unidadId)
    } else {
      setFormDirId(p.parentId || '')
      setFormDeptoId('')
      setFormJefId('')
    }
  }

  function scrollToForm(elementId: string) {
    requestAnimationFrame(() => {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function startCreate(kind: FormKind = 'DIRECCION', parentId?: string, anchorId?: string) {
    setVincularAnchorId('')
    setVincularUnidadId('')
    setEditingId(null)
    setEditingServicioId(null)
    setFormKind(kind)
    if (kind !== 'SERVICIO') setFormTipo(kind)
    applyParentFromId(parentId)
    setFormNombre('')
    setFormDireccionCatalogoId('')
    setContact(emptyContact())
    setSrvNombre('')
    setSrvTramiteCod('')
    setSrvSedeIds(
      sedeId && sedeId !== KB_SEDE_CASA_DEFAULT
        ? [KB_SEDE_CASA_DEFAULT, sedeId]
        : [KB_SEDE_CASA_DEFAULT]
    )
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
    setVincularAnchorId('')
    setVincularUnidadId('')
    setEditingId(u.unidadId)
    setEditingServicioId(null)
    setFormKind(u.tipo)
    setFormTipo(u.tipo)
    applyParentFromId(u.parentId)
    setFormNombre(u.nombre)
    setFormDireccionCatalogoId(u.tipo === 'DIRECCION' ? u.unidadId : '')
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
    setFormKind('DIRECCION')
    setFormTipo('DIRECCION')
    setFormDirId('')
    setFormDeptoId('')
    setFormJefId('')
    setFormNombre('')
    setFormDireccionCatalogoId('')
    setContact(emptyContact())
    setSrvNombre('')
    setSrvTramiteCod('')
    setSrvCampos(['documento', 'nombres', 'apellidos', 'sexo'])
    setSrvSedeIds([KB_SEDE_CASA_DEFAULT])
    setShowUnidadForm(false)
    setShowContactos(false)
    setFormAnchorId('')
    setEditingServicioId(null)
  }

  function startEditServicio(s: Servicio) {
    setVincularAnchorId('')
    setVincularUnidadId('')
    setEditSedesServicioId(null)
    setEditingId(null)
    setEditingServicioId(s.servicioId)
    setFormKind('SERVICIO')
    applyParentFromId(s.unidadId)
    setFormNombre('')
    setFormDireccionCatalogoId('')
    setContact(emptyContact())
    setSrvNombre(s.nombre)
    setSrvTramiteCod(s.tramiteCod || '')
    setSrvCampos(
      (() => {
        const base = s.camposRequeridos?.length
          ? [...s.camposRequeridos]
          : (['documento', 'nombres', 'apellidos', 'sexo'] as Array<
              'documento' | 'nombres' | 'apellidos' | 'sexo'
            >)
        if (!base.includes('sexo')) base.push('sexo')
        return base
      })()
    )
    setSrvSedeIds(sedeIdsActivosDeServicio(s.servicioId, ofertas))
    setLastCreatedId(null)
    setLastVinculo(null)
    setShowContactos(false)
    setFormAnchorId(s.unidadId)
    setShowUnidadForm(true)
    onMsg(null)
    scrollToForm(`org-unidad-form-${s.unidadId}`)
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

  function startVincular(u: OrgUnidad) {
    setShowUnidadForm(false)
    setFormAnchorId('')
    setEditingId(null)
    setEditingServicioId(null)
    setVincularAnchorId(u.unidadId)
    setVincularUnidadId('')
    onMsg(null)
    scrollToForm(`org-vincular-${u.unidadId}`)
  }

  function unidadCuelgaDe(u: OrgUnidad, ancestorId: string): boolean {
    let cur: OrgUnidad | undefined = u
    const seen = new Set<string>()
    while (cur?.parentId && !seen.has(cur.unidadId)) {
      seen.add(cur.unidadId)
      if (cur.parentId === ancestorId) return true
      cur = unidadById.get(cur.parentId)
    }
    return false
  }

  function catalogoPendiente(anchor: OrgUnidad): OrgUnidad[] {
    return unidades
      .filter((u) => {
        if (u.activo === false) return false
        if (u.tipo === 'DIRECCION') return false
        if (linkedIds.has(u.unidadId)) return false
        if (anchor.tipo === 'DIRECCION') return unidadCuelgaDe(u, anchor.unidadId)
        return u.parentId === anchor.unidadId || unidadCuelgaDe(u, anchor.unidadId)
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }

  async function vincularDelCatalogo() {
    const u = unidadById.get(vincularUnidadId)
    if (!u) {
      onMsg('Elige una unidad del catálogo de la Dirección')
      return
    }
    onBusy(true)
    onMsg(null)
    try {
      const chain: OrgUnidad[] = []
      let cur: OrgUnidad | undefined = u
      const seen = new Set<string>()
      while (cur && !seen.has(cur.unidadId)) {
        seen.add(cur.unidadId)
        chain.push(cur)
        if (cur.tipo === 'DIRECCION') break
        cur = cur.parentId ? unidadById.get(cur.parentId) : undefined
      }
      for (const n of [...chain].reverse()) {
        if (linkedIds.has(n.unidadId)) continue
        await upsertSedeUnidad(
          { sedeId, unidadId: n.unidadId, activo: true },
          currentEmail
        )
      }
      onMsg(`Vinculada a esta sede: «${u.nombre}»`)
      setVincularAnchorId('')
      setVincularUnidadId('')
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo vincular la unidad')
    } finally {
      onBusy(false)
    }
  }

  async function saveUnidad() {
    onBusy(true)
    onMsg(null)
    try {
      if (formKind === 'SERVICIO') {
        const unidadId = resolvedServicioUnidadId
        if (!srvNombre.trim() || !unidadId) {
          throw new Error(
            'Indica el nombre del servicio y la Dirección. Departamento y jefatura son opcionales (el servicio puede colgar directo de la Dirección).'
          )
        }
        const existing = editingServicioId
          ? servicios.find((x) => x.servicioId === editingServicioId)
          : undefined
        const id =
          existing?.servicioId ||
          nextServicioId(
            srvNombre,
            servicios.map((s) => s.servicioId)
          )
        await upsertServicio(
          {
            servicioId: id,
            unidadId,
            nombre: srvNombre.trim(),
            descripcion: existing?.descripcion,
            tramiteCod: srvTramiteCod.trim().toUpperCase() || undefined,
            camposRequeridos: (() => {
              const c = srvCampos.length
                ? [...srvCampos]
                : (['documento', 'nombres', 'apellidos', 'sexo'] as Array<
                    'documento' | 'nombres' | 'apellidos' | 'sexo'
                  >)
              if (!c.includes('sexo')) c.push('sexo')
              return c
            })(),
            activo: existing ? existing.activo !== false : true,
          },
          currentEmail
        )
        await syncOfertasServicio({
          servicioId: id,
          direccionId: formDirId,
          sedeIds: srvSedeIds,
          actorEmail: currentEmail,
        })
        setOfertas(await fetchOfertasSede().catch(() => [] as KbOfertaSede[]))
        setLastCreatedId(id)
        setLastVinculo(vinculacionLabel || '')
        resetForm()
        onReload()
        return
      }
      if (!formNombre.trim()) throw new Error('Nombre de unidad requerido')
      const direccionCatalogo =
        formTipo === 'DIRECCION'
          ? direccionesCatalogo.find((item) => item.unidadId === formDireccionCatalogoId)
          : undefined
      if (formTipo === 'DIRECCION' && !editingId && !direccionCatalogo) {
        throw new Error('Elige una Dirección de la lista maestra LIST_DIREC')
      }
      if (formTipo === 'DIRECCION' && !editingId && direccionCatalogo) {
        const clave = claveNombreDireccion(direccionCatalogo.lista)
        const yaEnArbol = unidades.some((u) => {
          if (u.tipo !== 'DIRECCION' || u.activo === false) return false
          return (
            u.unidadId === direccionCatalogo.unidadId ||
            (clave && claveNombreDireccion(u.nombre) === clave)
          )
        })
        if (yaEnArbol) {
          throw new Error(
            `«${direccionCatalogo.lista}» ya está en el árbol (puede ser una unidad creada antes de LIST_DIREC). No la dupliques: editá la existente o alineá su ID en Listas.`
          )
        }
      }
      if (formTipo === 'DEPARTAMENTO' && !formDirId) {
        throw new Error('Elige la Dirección a la que pertenece el departamento')
      }
      if ((formTipo === 'JEFATURA' || formTipo === 'OFICINA') && !formDirId) {
        throw new Error('Elige la Dirección a la que pertenece el área')
      }
      if (formDeptoId) {
        const dep = unidadById.get(formDeptoId)
        if (!dep || dep.tipo !== 'DEPARTAMENTO') {
          throw new Error('El departamento elegido no es válido')
        }
        if (dep.parentId && !idsDirForm.includes(dep.parentId) && dep.parentId !== formDirId) {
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
          sedeId: KB_SEDE_CASA_DEFAULT,
          unidadId: id,
          activo: true,
        },
        currentEmail
      )
      const sedeLabel =
        sedes.find((s) => s.sedeId === KB_SEDE_CASA_DEFAULT)?.nombre || 'Sede Central'
      setLastCreatedId(id)
      setLastVinculo(
        formTipo === 'DIRECCION'
          ? `Sede ${sedeLabel}`
          : `${vinculacionLabel || ''} · Sede ${sedeLabel}`
      )
      onMsg(
        formTipo === 'DIRECCION'
          ? `Dirección guardada en ${sedeLabel}`
          : `${TIPO_LABEL[formTipo]} «${formNombre.trim()}» guardada bajo ${vinculacionLabel || sedeLabel}`
      )
      resetForm()
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo guardar unidad')
    } finally {
      onBusy(false)
    }
  }

  async function saveSedesServicio() {
    if (!editSedesServicioId) return
    const srv = servicios.find((s) => s.servicioId === editSedesServicioId)
    if (!srv) return
    const cadena = cadenaOrganica(unidades, srv.unidadId)
    onBusy(true)
    onMsg(null)
    try {
      await syncOfertasServicio({
        servicioId: srv.servicioId,
        direccionId: cadena.direccion?.unidadId || formDirId,
        sedeIds: editSedeIds,
        actorEmail: currentEmail,
      })
      setOfertas(await fetchOfertasSede().catch(() => [] as KbOfertaSede[]))
      setEditSedesServicioId(null)
      onMsg(`Sedes de «${srv.nombre}» actualizadas. No crea colas ni kiosco.`)
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudieron guardar las sedes')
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
      if (lastCreatedId === u.unidadId) setLastCreatedId(null)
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
              {editingServicioId
                ? 'Editar servicio'
                : editingId
                  ? 'Editar unidad'
                  : 'Nueva unidad'}
              {formAnchorUnit ? (
                <span className="ml-2 font-normal normal-case text-slate-600">
                  · {formAnchorUnit.nombre}
                </span>
              ) : null}
            </p>
            {editingId || editingServicioId ? (
              <p className="text-[11px] text-slate-500">
                {editingServicioId
                  ? 'Podés cambiar nombre, trámite ATUS, padre y sedes. El ID del servicio no cambia.'
                  : `${TIPO_LABEL[formTipo]} — el tipo no se cambia al editar.`}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['DIRECCION', 'Dirección', 'Raíz del árbol'],
                    ['DEPARTAMENTO', 'Departamento', 'Bajo una dirección'],
                    ['JEFATURA', 'Jefatura', 'Bajo dirección o depto'],
                    ['OFICINA', 'Oficina', 'Bajo dirección o depto'],
                    ['SERVICIO', 'Servicio', 'Bajo dir, depto o jefatura'],
                  ] as const
                ).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    disabled={busy}
                    title={hint}
                    onClick={() => {
                      setFormKind(value)
                      if (value !== 'SERVICIO') setFormTipo(value)
                      setFormNombre('')
                      setFormDireccionCatalogoId('')
                      setSrvNombre('')
                      if (value === 'DIRECCION') {
                        setFormDirId('')
                        setFormDeptoId('')
                        setFormJefId('')
                      } else if (!formDirId && direccionesSede[0]) {
                        setFormDirId(direccionesSede[0].unidadId)
                      }
                    }}
                    className={`min-w-[7.5rem] rounded border px-3 py-1.5 text-left text-sm transition disabled:opacity-50 ${
                      formKind === value
                        ? 'border-mtps-navy bg-mtps-navy text-white'
                        : 'border-mtps-line bg-white text-mtps-ink hover:border-mtps-navy/40'
                    }`}
                  >
                    <span className="block font-semibold">{label}</span>
                    <span
                      className={`mt-0.5 block text-[10px] ${
                        formKind === value ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      {hint}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[11px] text-slate-500">
              La jerarquía puede saltar niveles: Dirección → servicio; Dirección → depto →
              servicio; Dirección → jefatura → servicio; o el árbol completo.
            </p>
          </div>
          <button type="button" className="shrink-0 text-xs text-slate-600 underline" onClick={resetForm}>
            Cerrar
          </button>
        </div>
        {editingId || editingServicioId ? (
          <p className="text-[11px] text-slate-400">
            Referencia: <code>{editingServicioId || editingId}</code>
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
        <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Las unidades nacen en <strong>Sede Central</strong>. El selector de arriba solo filtra
          qué se muestra; no cambia dónde se crea. En cada servicio se marcan las sedes donde se
          brinda (sin abrir cola).
        </p>
        <div className="rounded border border-emerald-200 bg-emerald-50/60 p-3 space-y-3">
          <p className="text-xs font-semibold text-emerald-900">Vinculación orgánica (pertenece a)</p>
          {formKind === 'DIRECCION' && formTipo === 'DIRECCION' ? (
            <p className="text-sm text-slate-700">
              Raíz del árbol — una Dirección <strong>no</strong> tiene padre.
            </p>
          ) : null}
          {formKind === 'DEPARTAMENTO' ||
          formKind === 'JEFATURA' ||
          formKind === 'OFICINA' ||
          formKind === 'SERVICIO' ? (
            <label className="block text-sm">
              <span className="siac-field-label">
                Dirección a la que pertenece <span className="text-red-600">*</span>
              </span>
              <select id="orgtreeeditor-formdirid" name="orgtreeeditor-formdirid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={formDirId}
                onChange={(e) => {
                  setFormDirId(e.target.value)
                  setFormDeptoId('')
                  setFormJefId('')
                }}
                disabled={busy}
                required
              >
                <option value="">Selecciona dirección…</option>
                {direccionesSede.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {tituloNombreUnidad(d.nombre)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {formKind === 'JEFATURA' || formKind === 'OFICINA' || formKind === 'SERVICIO' ? (
            <label className="block text-sm">
              <span className="siac-field-label">Departamento (opcional)</span>
              <select id="orgtreeeditor-formdeptoid" name="orgtreeeditor-formdeptoid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={formDeptoId}
                onChange={(e) => {
                  setFormDeptoId(e.target.value)
                  setFormJefId('')
                }}
                disabled={busy || !formDirId}
              >
                <option value="">
                  {formDirId
                    ? 'Sin departamento — cuelga directo de la dirección'
                    : 'Primero elige dirección…'}
                </option>
                {deptosBajoDir.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {tituloNombreUnidad(d.nombre)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {formKind === 'SERVICIO' ? (
            <label className="block text-sm">
              <span className="siac-field-label">Jefatura / oficina (opcional)</span>
              <select id="orgtreeeditor-formjefid" name="orgtreeeditor-formjefid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={formJefId}
                onChange={(e) => setFormJefId(e.target.value)}
                disabled={busy || !formDirId}
              >
                <option value="">
                  {formDirId
                    ? 'Sin jefatura — el servicio cuelga del depto o de la dirección'
                    : 'Primero elige dirección…'}
                </option>
                {jefaturasBajo.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {TIPO_LABEL[d.tipo]} — {tituloNombreUnidad(d.nombre)}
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
        {formKind === 'SERVICIO' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[12rem] flex-1 text-sm">
                <span className="siac-field-label">Nombre del servicio</span>
                <input id="orgtreeeditor-srvnombre" name="orgtreeeditor-srvnombre"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  placeholder="Nombre que ve el ciudadano"
                  value={srvNombre}
                  onChange={(e) => setSrvNombre(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="min-w-[9rem] text-sm">
                <span className="siac-field-label">Trámite ATUS (LIST_TRAM)</span>
                <input id="orgtreeeditor-srvtramitecod" name="orgtreeeditor-srvtramitecod"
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
            </div>
            <fieldset className="rounded border border-slate-200 bg-slate-50/80 p-2">
              <legend className="px-1 text-xs font-semibold text-slate-600">
                Campos visitante requeridos (antes de emitir a este servicio)
              </legend>
              <p className="mb-1.5 text-[11px] text-slate-500">
                Vacío no permitido: al menos documento. Por defecto: ficha completa.
              </p>
              <div className="flex flex-wrap gap-3 text-sm">
                {(
                  [
                    ['documento', 'Documento'],
                    ['nombres', 'Nombres'],
                    ['apellidos', 'Apellidos'],
                    ['sexo', 'Sexo'],
                  ] as const
                ).map(([id, label]) => {
                  const checked = srvCampos.includes(id)
                  return (
                    <label key={id} className="inline-flex items-center gap-1.5">
                      <input name="orgtreeeditor-checked"
                        type="checkbox"
                        className="accent-mtps-navy"
                        checked={checked}
                        disabled={
                          busy ||
                          (id === 'documento' && checked && srvCampos.length === 1) ||
                          (id === 'sexo' && checked)
                        }
                        onChange={() => {
                          setSrvCampos((prev) => {
                            if (prev.includes(id)) {
                              if (id === 'documento' || id === 'sexo') return prev
                              const next = prev.filter((x) => x !== id)
                              return next.length ? next : prev
                            }
                            return [...prev, id]
                          })
                        }}
                      />
                      {label}
                      {id === 'sexo' ? (
                        <span className="text-[10px] text-slate-500">(siempre)</span>
                      ) : null}
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <SedeOfertaChecks
              sedes={sedes}
              value={srvSedeIds}
              onChange={setSrvSedeIds}
              busy={busy}
            />
          </div>
        ) : formKind === 'DIRECCION' ? (
          editingId ? (
            <div className="block text-sm">
              <span className="siac-field-label">Dirección</span>
              <p className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-slate-800">
                {formNombre || editingId}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                El nombre viene de la lista maestra y no se cambia al editar. Acá podés
                actualizar contactos. Para otra dirección de LIST_DIREC, usá{' '}
                <strong>Agregar unidad</strong>.
              </p>
            </div>
          ) : (
            <label className="block text-sm">
              <span className="siac-field-label">
                Dirección <span className="text-red-600">*</span>
              </span>
              <select id="orgtreeeditor-formdireccioncatalogoid" name="orgtreeeditor-formdireccioncatalogoid"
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
                      : 'Todas las direcciones de la lista ya están en Sede Central'}
                </option>
                {direccionesCatalogoDisponibles.map((item) => (
                  <option key={item.unidadId} value={item.unidadId}>
                    {tituloNombreUnidad(item.lista)}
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
            <input id="orgtreeeditor-formnombre" name="orgtreeeditor-formnombre"
              className="w-full max-w-md rounded border border-slate-300 px-2 py-1.5 text-sm"
              placeholder={
                formTipo === 'DEPARTAMENTO'
                  ? 'Nombre del departamento'
                  : formTipo === 'OFICINA'
                    ? 'Nombre de la oficina'
                    : 'Nombre de la jefatura'
              }
              value={formNombre}
              onChange={(e) => setFormNombre(e.target.value)}
              disabled={busy}
              required
            />
          </label>
        )}
        {formKind !== 'SERVICIO' ? (
          <button
            type="button"
            className="text-xs text-mtps-navy underline"
            onClick={() => setShowContactos((v) => !v)}
          >
            {showContactos ? 'Ocultar contactos' : 'Contactos (opcional)'}
          </button>
        ) : null}
        {formKind !== 'SERVICIO' && showContactos ? (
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
                <input id={`orgtreeeditor-field-${key}`} name={`orgtreeeditor-field-${key}`}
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
            {formKind === 'SERVICIO'
              ? editingServicioId
                ? 'Guardar cambios'
                : 'Guardar servicio'
              : 'Guardar unidad'}
          </button>
          <button type="button" className="text-slate-600 underline" onClick={resetForm}>
            Cancelar
          </button>
        </div>
      </div>
    ) : null

  const vincularAnchor = vincularAnchorId ? unidadById.get(vincularAnchorId) : null
  const pendientesCatalogo = vincularAnchor ? catalogoPendiente(vincularAnchor) : []

  const vincularFormPanel =
    canWrite && vincularAnchor ? (
      <div
        id={`org-vincular-${vincularAnchor.unidadId}`}
        className="siac-form-panel text-sm ring-2 ring-sky-300/50"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold uppercase tracking-wide text-sky-950">
            Vincular del catálogo
            <span className="ml-2 font-normal normal-case text-slate-600">
              · {vincularAnchor.nombre}
            </span>
          </p>
          <button
            type="button"
            className="text-xs text-slate-600 underline"
            onClick={() => {
              setVincularAnchorId('')
              setVincularUnidadId('')
            }}
          >
            Cerrar
          </button>
        </div>
        <p className="text-xs text-slate-600">
          Oficinas y departamentos de esta Dirección que aún no están en la sede. También podés
          crearlos con + Depto / + Jefatura.
        </p>
        {pendientesCatalogo.length === 0 ? (
          <p className="text-sm text-slate-500">
            No hay unidades de esta Dirección pendientes de vincular. Si falta un área, créala en
            la ficha (menú Conocimiento).
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[16rem] flex-1 text-sm">
              <span className="siac-field-label">Unidad del catálogo</span>
              <select id="orgtreeeditor-vincularunidadid" name="orgtreeeditor-vincularunidadid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={vincularUnidadId}
                onChange={(e) => setVincularUnidadId(e.target.value)}
                disabled={busy}
              >
                <option value="">Selecciona…</option>
                {pendientesCatalogo.map((u) => (
                  <option key={u.unidadId} value={u.unidadId}>
                    {TIPO_LABEL[u.tipo]} — {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy || !vincularUnidadId}
              onClick={() => void vincularDelCatalogo()}
            >
              Vincular a esta sede
            </button>
          </div>
        )}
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
            <button
              type="button"
              className={`${btn} border-violet-300 text-violet-900`}
              disabled={busy}
              onClick={() => startCreate('SERVICIO', u.unidadId, u.unidadId)}
            >
              + Servicio
            </button>
            <button
              type="button"
              className={`${btn} border-sky-300 text-sky-900`}
              disabled={busy}
              onClick={() => startVincular(u)}
            >
              Vincular del catálogo
            </button>
          </>
        ) : null}
        {u.tipo === 'DEPARTAMENTO' ? (
          <>
            <button
              type="button"
              className={`${btn} border-emerald-300 text-emerald-900`}
              disabled={busy}
              onClick={() => startCreate('JEFATURA', u.unidadId, u.unidadId)}
            >
              + Jefatura
            </button>
            <button
              type="button"
              className={`${btn} border-violet-300 text-violet-900`}
              disabled={busy}
              onClick={() => startCreate('SERVICIO', u.unidadId, u.unidadId)}
            >
              + Servicio
            </button>
            <button
              type="button"
              className={`${btn} border-sky-300 text-sky-900`}
              disabled={busy}
              onClick={() => startVincular(u)}
            >
              Vincular del catálogo
            </button>
          </>
        ) : null}
        {u.tipo === 'JEFATURA' || u.tipo === 'OFICINA' ? (
          <button
            type="button"
            className={`${btn} border-violet-300 text-violet-900`}
            disabled={busy}
            onClick={() => startCreate('SERVICIO', u.unidadId, u.unidadId)}
          >
            + Servicio
          </button>
        ) : null}
      </div>
    )
  }

  function ServiciosList({ unidadId }: { unidadId: string }) {
    const ids = new Set(idsEquivalentesDireccion(aliasDir, unidadId))
    const list = servicios.filter(
      (s) => ids.has(s.unidadId) && servicioAsignadoASede(s.servicioId, sedeId, ofertas)
    )
    if (!list.length) return null
    return (
      <ul className="mt-2 space-y-1.5 border-l border-mtps-line pl-3">
        {list.map((s) => {
          const sedeNombres = sedeIdsActivosDeServicio(s.servicioId, ofertas)
            .map((id) => sedes.find((x) => x.sedeId === id)?.nombre || id)
            .join(', ')
          return (
          <li key={s.servicioId} className="space-y-1.5 text-sm text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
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
                onClick={() => startEditServicio(s)}
              >
                Editar
              </button>
            ) : null}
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
            {canWrite ? (
              <button
                type="button"
                className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => {
                  setEditSedesServicioId(s.servicioId)
                  setEditSedeIds(sedeIdsActivosDeServicio(s.servicioId, ofertas))
                }}
              >
                Sedes
              </button>
            ) : null}
            </div>
            <p className="text-[11px] text-slate-500">Se brinda en: {sedeNombres}</p>
            {canWrite && editSedesServicioId === s.servicioId ? (
              <div className="space-y-2 rounded border border-violet-200 bg-violet-50/60 p-2">
                <SedeOfertaChecks
                  sedes={sedes}
                  value={editSedeIds}
                  onChange={setEditSedeIds}
                  busy={busy}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded bg-mtps-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                    disabled={busy}
                    onClick={() => void saveSedesServicio()}
                  >
                    Guardar sedes
                  </button>
                  <button
                    type="button"
                    className="text-xs text-slate-600 underline disabled:opacity-50"
                    disabled={busy}
                    onClick={() => setEditSedesServicioId(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}
          </li>
          )
        })}
      </ul>
    )
  }

  function renderNode(u: OrgUnidad, depth: number) {
    const kidIds = idsEquivalentesDireccion(aliasDir, u.unidadId)
    const seenKid = new Set<string>()
    const kids: OrgUnidad[] = []
    for (const pid of kidIds) {
      for (const c of childrenOf.get(pid) || []) {
        if (seenKid.has(c.unidadId)) continue
        seenKid.add(c.unidadId)
        kids.push(c)
      }
    }
    kids.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    const mislabeled = looksLikeDeptoMislabeled(u)
    return (
      <div
        key={u.unidadId}
        className={depth > 0 ? 'mt-3 border-l-2 border-mtps-line pl-4' : ''}
      >
        <div
          className={`rounded border p-3 ${
            lastCreatedId === u.unidadId
              ? 'border-emerald-400 bg-emerald-50/50 ring-2 ring-emerald-300'
              : 'border-mtps-line bg-white'
          }`}
        >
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
              <p className="mt-1 font-medium text-mtps-ink">{tituloNombreUnidad(u.nombre)}</p>
              <ContactSummary u={u} />
            </div>
          </div>
          <UnitActions u={u} />
          <ServiciosList unidadId={u.unidadId} />
          {canWrite && showUnidadForm && formAnchorId === u.unidadId ? (
            <div className="mt-3">{unidadFormPanel}</div>
          ) : null}
          {canWrite && vincularAnchorId === u.unidadId ? (
            <div className="mt-3">{vincularFormPanel}</div>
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
          Catálogo nacional (nace en Sede Central). Arriba filtrás por sede: se ven los
          servicios asignados a esa sede. Se ven depto y jefatura aunque todavía no tengan
          servicio. Dirección → (depto) → (jefatura) → servicio; los niveles entre paréntesis
          se pueden omitir.
        </p>
      </div>

      {canWrite && showUnidadForm && formAnchorId === '__root__' ? (
        <div className="mb-2">{unidadFormPanel}</div>
      ) : null}

      {lastCreatedId ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Guardada{' '}
          <strong>
            {tituloNombreUnidad(
              unidades.find((x) => x.unidadId === lastCreatedId)?.nombre || lastCreatedId
            )}
          </strong>
          {lastVinculo ? <> · {lastVinculo}</> : null}
        </p>
      ) : null}

      <div className="space-y-3">
        {direcciones.length === 0 ? (
          <p className="rounded border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            {sedeId
              ? `No hay direcciones con servicios en ${sedeNombre}. El árbol nace en Sede Central; al crear un servicio marcá las sedes donde se brinda.`
              : 'No hay direcciones con servicios. Creá una unidad y un servicio con + Unidad.'}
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
