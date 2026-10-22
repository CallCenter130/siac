import { useEffect, useMemo, useRef, useState } from 'react'
import {
  canWriteFichaConocimiento,
  hasAnyRole,
  useAuth,
  veTodasLasSedes,
} from '@/core'
import { fetchOrgUnidades, fetchSedes, fetchServicios } from '@/modules/mantenimiento/api/catalog'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import type { OrgUnidad, Sede, Servicio } from '@/types/siac'
import {
  KB_PUBLICO_OBJETIVO,
  KB_PUBLICO_OBJETIVO_LABELS,
  KB_SEDE_CASA_DEFAULT,
  etiquetaEstadoKb,
  type KbAprobacion,
  type KbFicha,
  type KbOfertaSede,
  type KbPublicoObjetivo,
  type KbVersion,
} from '@/types/conocimiento'
import { emptyKbFicha, fetchKbFichas, upsertKbFichaIdentidad } from '../api/kbFichas'
import { ingestarCatalogoMisionalJulio2025 } from '../api/ingestarCatalogoMisional'
import { ejecutarAccionKb, fetchKbAprobaciones, fetchKbVersiones, publicarTodasKbFichas } from '../api/kbWorkflow'
import {
  fetchOfertasSede,
  sedeIdsActivosDeServicio,
} from '../api/ofertaSede'
import { CompletitudPanel } from '../components/CompletitudPanel'
import { FichaCuerpoFields } from '../components/FichaCuerpoFields'
import { FichaOperativo130Fields } from '../components/FichaOperativo130Fields'
import { MatrizJerarquia } from '../components/MatrizJerarquia'
import { evaluarCompletitud } from '../lib/completitudKb'
import { mensajePermisoCatalogo } from '../lib/catalogoMisional'
import { accionesWorkflow, puedeEditarCuerpoFicha, type KbAccionWorkflow } from '../lib/workflowKb'
import {
  aliasDirecciones,
  buildFilasMatriz,
  cadenaOrganica,
  direccionesParaSelectKb,
  direccionesVisiblesKb,
  etiquetaOficinaResponsable,
  idsEquivalentesDireccion,
  nombreVisibleDireccion,
  unidadIdsAlcanceServicios,
  unidadesBajoDireccion,
} from '../lib/orgKb'

function mensajeCargaKb(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'No se pudieron cargar las fichas.'
  if (/permission|insufficient|permissions/i.test(raw)) {
    return (
      'No se pudieron listar las fichas: las reglas F8 de Firestore no están publicadas en la base siac ' +
      '(o tu perfil no alcanza esa Dirección). Las Direcciones sí cargan; para guardar hace falta el deploy de rules.'
    )
  }
  return raw
}

export function ConocimientoPage() {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const canWrite = canWriteFichaConocimiento(roles)
  const nacional = veTodasLasSedes(roles) || hasAnyRole(roles, ['AUDITOR'])
  const unidadIds = useMemo(() => auth.profile?.unidadIds || [], [auth.profile?.unidadIds])
  const listas = useListasMaestras(true)

  const [org, setOrg] = useState<OrgUnidad[]>([])
  const [sedes, setSedes] = useState<Sede[]>([])
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [rows, setRows] = useState<KbFicha[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [editing, setEditing] = useState<KbFicha | null>(null)
  const [esAlta, setEsAlta] = useState(false)
  const [ofertas, setOfertas] = useState<KbOfertaSede[]>([])
  const [filtroDireccionId, setFiltroDireccionId] = useState('')
  const [tab, setTab] = useState<'arbol' | 'catalogo' | 'completitud'>('arbol')
  const [comentarioRevision, setComentarioRevision] = useState('')
  const [versiones, setVersiones] = useState<KbVersion[]>([])
  const [historial, setHistorial] = useState<KbAprobacion[]>([])
  const syncCatalogoIntentado = useRef(false)

  const fichasPendientesActivacion = useMemo(
    () => rows.filter((r) => r.estado !== 'VIGENTE' && r.estado !== 'OBSOLETO').length,
    [rows]
  )

  const canEditBody = editing
    ? puedeEditarCuerpoFicha(editing.estado, roles, esAlta)
    : canWrite
  const acciones = editing ? accionesWorkflow(editing.estado, roles) : []
  const completitud = editing ? evaluarCompletitud(editing) : null

  const listasDirec = useMemo(
    () =>
      listas.data.filter(
        (item) => item.codCategoria === 'LIST_DIREC' && item.activo !== false
      ),
    [listas.data]
  )

  const direccionesAlcance = useMemo(
    () => direccionesVisiblesKb(org, roles, unidadIds, nacional),
    [org, roles, unidadIds, nacional]
  )

  const direcciones = useMemo(
    () => direccionesParaSelectKb(direccionesAlcance, org, servicios, listasDirec),
    [direccionesAlcance, org, servicios, listasDirec]
  )

  const responsables = useMemo(
    () => (editing ? unidadesBajoDireccion(org, editing.direccionId) : []),
    [org, editing]
  )

  const serviciosDeDireccion = useMemo(() => {
    if (!editing?.direccionId) return []
    const ids = new Set(responsables.map((u) => u.unidadId))
    return servicios
      .filter((s) => s.activo !== false && ids.has(s.unidadId))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [editing?.direccionId, responsables, servicios])

  const oficinaLabel = useMemo(() => {
    if (!editing?.unidadResponsableId && !editing?.servicioId) return '—'
    const unidadId =
      editing.unidadResponsableId ||
      servicios.find((s) => s.servicioId === editing.servicioId)?.unidadId ||
      ''
    return etiquetaOficinaResponsable(org, unidadId)
  }, [editing, org, servicios])

  const sedesDelServicio = useMemo(() => {
    if (!editing?.servicioId) return []
    return sedeIdsActivosDeServicio(editing.servicioId, ofertas)
  }, [editing?.servicioId, ofertas])

  const filasKb = useMemo(() => {
    const alias = aliasDirecciones(
      org,
      listasDirec.map((l) => l.unidadId).filter((id): id is string => Boolean(id))
    )
    const dirIds = new Set(
      filtroDireccionId
        ? idsEquivalentesDireccion(alias, filtroDireccionId)
        : direccionesAlcance.flatMap((d) => idsEquivalentesDireccion(alias, d.unidadId))
    )
    const include = (s: Servicio) => {
      const c = cadenaOrganica(org, s.unidadId)
      return Boolean(c.direccion && dirIds.has(c.direccion.unidadId))
    }
    return buildFilasMatriz({
      unidades: org,
      servicios,
      visibleUnidadIds: unidadIdsAlcanceServicios(org, servicios, include),
      includeServicio: include,
    })
  }, [org, servicios, direccionesAlcance, filtroDireccionId, listasDirec])

  const rowsFiltradas = useMemo(() => {
    if (!filtroDireccionId) return rows
    const alias = aliasDirecciones(
      org,
      listasDirec.map((l) => l.unidadId).filter((id): id is string => Boolean(id))
    )
    const ids = new Set(idsEquivalentesDireccion(alias, filtroDireccionId))
    return rows.filter((r) => ids.has(r.direccionId))
  }, [rows, filtroDireccionId, org, listasDirec])

  function nombreSede(id: string) {
    return sedes.find((s) => s.sedeId === id)?.nombre || id
  }

  function etiquetasSedesOferta(servicioId: string) {
    return sedeIdsActivosDeServicio(servicioId, ofertas)
      .map((id) => nombreSede(id))
      .join(', ')
  }

  async function reload() {
    setLoading(true)
    try {
      const [orgRes, sedesRes, fichasRes, srvRes, ofertaRes] = await Promise.allSettled([
        fetchOrgUnidades(),
        fetchSedes(),
        fetchKbFichas({
          nacional: veTodasLasSedes(roles) || hasAnyRole(roles, ['AUDITOR']),
          direccionIds: unidadIds,
        }),
        fetchServicios(),
        fetchOfertasSede(),
      ])
      if (orgRes.status === 'fulfilled') {
        setOrg(orgRes.value.filter((u) => u.activo !== false))
      } else {
        setOrg([])
      }
      if (sedesRes.status === 'fulfilled') {
        setSedes(sedesRes.value.filter((x) => x.activo !== false))
      } else {
        setSedes([])
      }
      if (srvRes.status === 'fulfilled') {
        setServicios(srvRes.value.filter((s) => s.activo !== false))
      } else {
        setServicios([])
      }
      if (ofertaRes.status === 'fulfilled') {
        setOfertas(ofertaRes.value)
      } else {
        setOfertas([])
      }
      if (fichasRes.status === 'fulfilled') {
        setRows(fichasRes.value)
        setMsg(null)
      } else {
        setRows([])
        setMsg(mensajeCargaKb(fichasRes.reason))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload()
    // Alcance del perfil; no recargar por identidad de objeto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nacional, unidadIds.join('|')])

  async function cargarCatalogoMisional() {
    const ok = window.confirm(
      'Se cargarán o actualizarán unidades, servicios y fichas del catálogo misional julio 2025 (DGIT, DGT, DGPS, DGE). Al finalizar se publican a VIGENTE y kbPublicado para el agente 130. ¿Continuar?'
    )
    if (!ok) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await ingestarCatalogoMisionalJulio2025(auth.user?.email || '')
      const extra = r.errores.length ? ` Errores: ${r.errores.slice(0, 3).join(' · ')}` : ''
      setMsg(
        `Catálogo misional: ${r.unidadesCreadas} unidades nuevas, ${r.serviciosCreados} servicios, ${r.fichasCreadas} fichas, ${r.omitidos} ya existían. CC: ${r.publicadasCc} publicadas, ${r.omitidasPublicacion} omitidas.${extra}`
      )
      await reload()
    } catch (e) {
      setMsg(mensajePermisoCatalogo(e))
    } finally {
      setBusy(false)
    }
  }

  async function activarTodasLasFichas(opts?: { auto?: boolean }) {
    if (!opts?.auto) {
      const ok = window.confirm(
        'Se publicarán TODAS las fichas no vigentes (BORRADOR / EN_REVISION / OBSERVADO / APROBADO) a VIGENTE. ' +
          'Bypassa el workflow de revisión y la completitud; las fichas quedan visibles al agente 130 (kbPublicado). ' +
          'Las fichas OBSOLETO se omiten. ¿Continuar?'
      )
      if (!ok) return
    }
    setBusy(true)
    setMsg(null)
    try {
      const r = await publicarTodasKbFichas({
        actorEmail: auth.user?.email || '',
        nacional,
        direccionIds: unidadIds,
      })
      const extra = r.errores.length ? ` Errores: ${r.errores.slice(0, 3).join(' · ')}` : ''
      setMsg(
        `${opts?.auto ? 'Catálogo activado automáticamente' : 'Activar catálogo'}: ${r.publicadas} fichas publicadas a VIGENTE, ${r.omitidas} omitidas.${extra}`
      )
      await reload()
    } catch (e) {
      setMsg(mensajePermisoCatalogo(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (loading || busy || syncCatalogoIntentado.current) return
    if (!nacional || !canWrite || fichasPendientesActivacion <= 0) return
    syncCatalogoIntentado.current = true
    void activarTodasLasFichas({ auto: true })
  }, [loading, busy, nacional, canWrite, fichasPendientesActivacion])

  useEffect(() => {
    if (!editing?.servicioId || esAlta) {
      setVersiones([])
      setHistorial([])
      return
    }
    let cancel = false
    void Promise.all([fetchKbVersiones(editing.servicioId), fetchKbAprobaciones(editing.servicioId)])
      .then(([v, h]) => {
        if (!cancel) {
          setVersiones(v)
          setHistorial(h)
        }
      })
      .catch(() => {
        if (!cancel) {
          setVersiones([])
          setHistorial([])
        }
      })
    return () => {
      cancel = true
    }
  }, [editing?.servicioId, esAlta, editing?.estado, editing?.version])

  function startCreate() {
    const dir = direcciones[0]?.unidadId || ''
    setEsAlta(true)
    setEditing(emptyKbFicha({ direccionId: dir, sedeCasaId: KB_SEDE_CASA_DEFAULT }))
    setTab('catalogo')
    setMsg(null)
  }

  function startEdit(row: KbFicha) {
    setEsAlta(false)
    setEditing({ ...row })
    setTab('catalogo')
    setMsg(null)
  }

  function abrirDesdeArbol(s: Servicio) {
    const ya = rows.find((r) => r.servicioId === s.servicioId)
    if (ya) {
      startEdit(ya)
      return
    }
    const cadena = cadenaOrganica(org, s.unidadId)
    setEsAlta(true)
    setEditing(
      emptyKbFicha({
        direccionId: cadena.direccion?.unidadId || '',
        servicioId: s.servicioId,
        nombre: s.nombre,
        nombreCorto: s.nombre,
        codigo: s.servicioId,
        servicioSttId: s.servicioId,
        unidadResponsableId: s.unidadId,
        tramiteCod: s.tramiteCod || '',
        sedeCasaId: KB_SEDE_CASA_DEFAULT,
      })
    )
    setTab('catalogo')
    setMsg(null)
  }

  async function save() {
    if (!editing || !canEditBody) return
    if (!editing.servicioId) {
      setMsg('Elegí el servicio desde Organización.')
      return
    }
    const nombre = editing.nombre.trim()
    if (nombre.length < 3) {
      setMsg('El servicio de Organización debe tener nombre.')
      return
    }
    if (!editing.direccionId) {
      setMsg('Elegí la Dirección.')
      return
    }
    if (!nacional && !unidadIds.includes(editing.direccionId)) {
      setMsg('Solo podés crear fichas de tu Dirección.')
      return
    }
    if (!canEditBody) {
      setMsg('Esta ficha no se edita en este estado. Usá las acciones de workflow.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await upsertKbFichaIdentidad(
        {
          ...editing,
          nombre,
          codigo: editing.codigo.trim() || editing.servicioId,
          servicioSttId: editing.servicioSttId.trim() || editing.servicioId,
          estado: esAlta ? 'BORRADOR' : editing.estado,
          sedeCasaId: KB_SEDE_CASA_DEFAULT,
        },
        auth.user?.email || undefined,
        esAlta || !editing.createdAt
      )
      setMsg(esAlta || editing.estado === 'BORRADOR' ? 'Ficha guardada como borrador.' : 'Ficha guardada.')
      setEditing(null)
      setEsAlta(false)
      await reload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  async function runAccion(accion: KbAccionWorkflow) {
    if (!editing || esAlta) return
    const def = acciones.find((a) => a.id === accion)
    if (!def) return
    if (def.requiereCompletitud && completitud && !completitud.listaParaRevision) {
      setMsg(
        `Completá lo obligatorio: ${completitud.items
          .filter((i) => i.nivel === 'obligatorio' && !i.ok)
          .map((i) => i.label)
          .join('; ')}`
      )
      return
    }
    if (def.requiereComentario && !comentarioRevision.trim()) {
      setMsg('Escribí el comentario de observación.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const next = await ejecutarAccionKb({
        ficha: editing,
        accion,
        actorEmail: auth.user?.email || undefined,
        comentario: comentarioRevision,
        direccionNombre: dirNombre(editing.direccionId),
      })
      setEditing(next)
      setEsAlta(false)
      setComentarioRevision('')
      setMsg(
        accion === 'PUBLICAR'
          ? 'Ficha vigente: el agente 130 la verá en F8.8.'
          : `Estado: ${etiquetaEstadoKb(next.estado)}.`
      )
      await reload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar el estado')
    } finally {
      setBusy(false)
    }
  }

  function aplicarServicio(servicioId: string) {
    if (!editing) return
    const ya = rows.find((r) => r.servicioId === servicioId)
    if (ya && (esAlta || ya.servicioId !== editing.servicioId)) {
      setEsAlta(false)
      setEditing({ ...ya, sedeCasaId: KB_SEDE_CASA_DEFAULT })
      setMsg('Ya existe ficha para este servicio; se abre para editar.')
      return
    }
    const srv = servicios.find((s) => s.servicioId === servicioId)
    if (!srv) return
    setEditing({
      ...editing,
      servicioId: srv.servicioId,
      nombre: srv.nombre,
      nombreCorto: editing.nombreCorto || srv.nombre,
      codigo: editing.codigo || srv.servicioId,
      servicioSttId: srv.servicioId,
      unidadResponsableId: srv.unidadId,
    })
  }

  const dirNombre = (id: string) => org.find((u) => u.unidadId === id)?.nombre || id

  return (
    <div className="space-y-4">
      <header className="border-b border-mtps-line pb-3">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">
          Catálogo de conocimiento
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Primero se carga la organización en Mantenimiento → Catálogo. La matriz muestra
          Dirección, depto, jefatura, oficina, servicio e ID de ficha. El filtro es por
          Dirección; las sedes donde se brinda se asignan en Mantenimiento → Organización.
          El revisor publica al agente (vigente); eso no crea colas.
        </p>
        {nacional && canWrite ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="border border-mtps-navy bg-white px-4 py-2 text-sm font-semibold text-mtps-navy disabled:opacity-50"
              disabled={busy || loading}
              onClick={() => void cargarCatalogoMisional()}
            >
              Cargar catálogo misional (julio 2025)
            </button>
            <button
              type="button"
              className="border border-emerald-700 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-50"
              disabled={busy || loading || fichasPendientesActivacion <= 0}
              onClick={() => void activarTodasLasFichas()}
            >
              Activar todas las fichas ({fichasPendientesActivacion} pendientes)
            </button>
            <p className="mt-1 max-w-3xl text-xs text-slate-500">
              El catálogo misional se publica a VIGENTE automáticamente al detectar fichas en borrador.
              También podés usar el botón verde para forzar la sincronización con kbPublicado (agente 130).
            </p>
          </div>
        ) : null}
      </header>

      {msg ? (
        <p className="border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">{msg}</p>
      ) : null}

      <nav className="siac-sticky-subnav-nested flex flex-wrap gap-1">
        {(
          [
            ['arbol', 'Árbol'],
            ['catalogo', 'Catálogo'],
            ['completitud', 'Completitud'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-2 text-sm ${
              tab === id
                ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                : 'font-medium text-slate-600 hover:text-mtps-navy'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <label className="text-xs font-semibold uppercase text-mtps-navy/70">
        Filtrar por Dirección
        <select id="conocimientopage-filtrodireccionid" name="conocimientopage-filtrodireccionid"
          className="mt-1 block min-w-[14rem] border border-mtps-line px-3 py-2 text-sm font-normal normal-case"
          value={filtroDireccionId}
          onChange={(e) => setFiltroDireccionId(e.target.value)}
        >
          <option value="">Todas</option>
          {direcciones.map((d) => (
            <option key={d.unidadId} value={d.unidadId}>
              {nombreVisibleDireccion(d, listasDirec)}
            </option>
          ))}
        </select>
      </label>

      {tab === 'arbol' ? (
        <section className="space-y-3">
          {loading ? (
            <p className="text-sm text-slate-500">Cargando…</p>
          ) : (
            <MatrizJerarquia
              filas={filasKb}
              emptyText={
                direcciones.length === 0
                  ? 'No hay Direcciones en tu alcance. Cargalas en Mantenimiento → Organización → Catálogo.'
                  : filasKb.length === 0
                    ? filtroDireccionId
                      ? 'No hay servicios en esa Dirección.'
                      : 'No hay direcciones con servicios en tu alcance.'
                    : 'No hay filas para mostrar.'
              }
              extraHeaders={['Servicio', 'ID ficha']}
              renderExtra={(fila) => {
                const s = fila.servicio
                if (!s) return ['—', '—']
                const ficha = rows.find((r) => r.servicioId === s.servicioId)
                return [
                  <span key="n" className="font-medium text-mtps-ink">
                    {s.nombre}
                  </span>,
                  ficha ? (
                    <div key="id">
                      <button
                        type="button"
                        className="font-mono text-xs font-semibold text-mtps-navy underline"
                        onClick={() => abrirDesdeArbol(s)}
                        title="Ver ficha"
                      >
                        {ficha.servicioId}
                      </button>
                      <div className="text-[11px] text-slate-500">{etiquetaEstadoKb(ficha.estado)}</div>
                    </div>
                  ) : canWrite ? (
                    <button
                      key="new"
                      type="button"
                      className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => abrirDesdeArbol(s)}
                    >
                      Crear ficha
                    </button>
                  ) : (
                    <span key="none" className="text-slate-400">
                      —
                    </span>
                  ),
                ]
              }}
            />
          )}
        </section>
      ) : null}

      {tab === 'completitud' ? (
        <CompletitudPanel
          fichas={rowsFiltradas}
          dirNombre={dirNombre}
          onOpen={(f) => {
            startEdit(f)
          }}
        />
      ) : null}

      {tab === 'catalogo' ? (
        <>
      {canWrite ? (
        <div>
          <button
            type="button"
            className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            onClick={startCreate}
            disabled={busy || loading || direcciones.length === 0}
          >
            Nueva ficha
          </button>
          {!loading && direcciones.length === 0 ? (
            <p className="mt-2 text-xs text-amber-800">
              {nacional
                ? 'No hay Direcciones activas en Organización. Creá al menos una en Mantenimiento → Organización.'
                : 'No hay Direcciones en tu alcance. Pedí a un administrador que te asigne la Dirección dueña en Usuarios (rol EDITOR DIRECCIÓN).'}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          Solo lectura del cuerpo. Si sos revisor, abrí la ficha y usá Observar / Aprobar /
          Publicar.
        </p>
      )}

      {editing ? (
        <section className="siac-form-panel">
          <p className="text-sm font-semibold text-mtps-navy">
            {esAlta
              ? 'Nueva ficha (borrador)'
              : `${canEditBody ? 'Editar' : 'Revisar'} · ${editing.servicioId} · ${etiquetaEstadoKb(editing.estado)} v${editing.version || 1}`}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Dirección
              <select id="conocimientopage-direccionid" name="conocimientopage-direccionid"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={editing.direccionId}
                disabled={busy || !canEditBody || (!esAlta && !nacional)}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    direccionId: e.target.value,
                    servicioId: '',
                    nombre: '',
                    unidadResponsableId: '',
                  })
                }
              >
                <option value="">Seleccionar…</option>
                {direcciones.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
            <div className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Oficina responsable
              <p className="mt-1 border border-mtps-line bg-slate-50 px-3 py-2 text-sm font-normal normal-case text-slate-800">
                {oficinaLabel}
              </p>
              <p className="mt-1 text-[11px] font-normal normal-case text-slate-500">
                Departamento / jefatura según el servicio en Organización. Hasta elegir servicio:
                —
              </p>
            </div>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Servicio
              <select id="conocimientopage-servicioid" name="conocimientopage-servicioid"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={editing.servicioId}
                disabled={busy || !canEditBody || !editing.direccionId}
                onChange={(e) => aplicarServicio(e.target.value)}
              >
                <option value="">
                  {editing.direccionId
                    ? serviciosDeDireccion.length
                      ? 'Seleccionar servicio de Organización…'
                      : 'No hay servicios en esta Dirección — créalos en Organización'
                    : 'Primero elige Dirección…'}
                </option>
                {serviciosDeDireccion.map((s) => (
                  <option key={s.servicioId} value={s.servicioId}>
                    {s.nombre}
                  </option>
                ))}
                {editing.servicioId &&
                !serviciosDeDireccion.some((s) => s.servicioId === editing.servicioId) ? (
                  <option value={editing.servicioId}>{editing.nombre || editing.servicioId}</option>
                ) : null}
              </select>
            </label>
            {editing.servicioId ? (
              <div className="sm:col-span-2 text-xs font-semibold uppercase text-mtps-navy/70">
                Sedes donde se brinda (Organización)
                <div className="mt-1 flex flex-wrap gap-1.5 font-normal normal-case">
                  {sedesDelServicio.map((id) => (
                    <span
                      key={id}
                      className="rounded-full border border-mtps-line bg-slate-50 px-2.5 py-1 text-sm text-slate-800"
                    >
                      {nombreSede(id)}
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-[11px] font-normal normal-case text-slate-500">
                  Solo lectura. Las sedes se marcan al dar de alta el servicio en Organización;
                  no abren cola ni kiosco.
                </p>
              </div>
            ) : null}
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              ID ficha
              <input id="conocimientopage-servicioid-2" name="conocimientopage-servicioid-2"
                className="mt-1 w-full border border-mtps-line bg-slate-50 px-3 py-2 text-sm"
                value={editing.servicioId}
                readOnly
                placeholder="Se toma del servicio"
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Nombre corto
              <input id="conocimientopage-nombrecorto" name="conocimientopage-nombrecorto"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={editing.nombreCorto}
                onChange={(e) => setEditing({ ...editing, nombreCorto: e.target.value })}
                disabled={busy || !canEditBody}
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Público objetivo
              <select id="conocimientopage-publicoobjetivo" name="conocimientopage-publicoobjetivo"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={editing.publicoObjetivo}
                disabled={busy || !canEditBody}
                onChange={(e) => setEditing({ ...editing, publicoObjetivo: e.target.value })}
              >
                <option value="">Seleccionar…</option>
                {KB_PUBLICO_OBJETIVO.map((v) => (
                  <option key={v} value={v}>
                    {KB_PUBLICO_OBJETIVO_LABELS[v]}
                  </option>
                ))}
                {editing.publicoObjetivo &&
                !KB_PUBLICO_OBJETIVO.includes(editing.publicoObjetivo as KbPublicoObjetivo) ? (
                  <option value={editing.publicoObjetivo}>{editing.publicoObjetivo}</option>
                ) : null}
              </select>
            </label>
            <FichaOperativo130Fields
              ficha={editing}
              onChange={setEditing}
              disabled={busy || !canEditBody}
            />
            <FichaCuerpoFields
              ficha={editing}
              onChange={setEditing}
              disabled={busy || !canEditBody}
            />
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Descripción (uso interno)
              <textarea id="conocimientopage-descripcion" name="conocimientopage-descripcion"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                rows={2}
                value={editing.descripcion}
                onChange={(e) => setEditing({ ...editing, descripcion: e.target.value })}
                disabled={busy || !canEditBody}
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Qué decirle al ciudadano (borrador)
              <textarea id="conocimientopage-descripcionciudadano" name="conocimientopage-descripcionciudadano"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                rows={2}
                value={editing.descripcionCiudadano}
                onChange={(e) => setEditing({ ...editing, descripcionCiudadano: e.target.value })}
                disabled={busy || !canEditBody}
              />
            </label>
          {completitud ? (
            <div className="sm:col-span-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              Completitud §19:{' '}
              <strong>
                {completitud.obligatoriosOk}/{completitud.obligatoriosTotal} obligatorios
              </strong>
              {completitud.listaParaRevision ? ' · lista para revisión' : ''}
              <ul className="mt-1 list-disc pl-4">
                {completitud.items
                  .filter((i) => !i.ok)
                  .map((i) => (
                    <li key={i.id}>
                      {i.nivel === 'obligatorio' ? 'Obligatorio: ' : 'Recomendado: '}
                      {i.label}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {acciones.some((a) => a.requiereComentario) ? (
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Comentario de observación
              <textarea id="conocimientopage-comentariorevision" name="conocimientopage-comentariorevision"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm font-normal normal-case"
                rows={2}
                value={comentarioRevision}
                onChange={(e) => setComentarioRevision(e.target.value)}
                disabled={busy}
              />
            </label>
          ) : null}
          {(versiones.length > 0 || historial.length > 0) && !esAlta ? (
            <div className="sm:col-span-2 text-xs text-slate-600">
              {versiones.length ? (
                <p>
                  Versiones publicadas:{' '}
                  {versiones.map((v) => `v${v.version}`).join(', ')}
                </p>
              ) : null}
              {historial[0] ? (
                <p className="mt-1">
                  Último movimiento: {etiquetaEstadoKb(historial[0].deEstado)} →{' '}
                  {etiquetaEstadoKb(historial[0].aEstado)}
                  {historial[0].comentario ? ` · ${historial[0].comentario}` : ''}
                </p>
              ) : null}
            </div>
          ) : null}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {canEditBody ? (
              <button
                type="button"
                className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                disabled={busy}
                onClick={() => void save()}
              >
                {editing.estado === 'OBSERVADO' ? 'Guardar correcciones' : 'Guardar borrador'}
              </button>
            ) : null}
            {acciones.map((a) => (
              <button
                key={a.id}
                type="button"
                className={
                  a.danger
                    ? 'border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 disabled:opacity-50'
                    : 'border border-mtps-navy px-4 py-2 text-sm font-semibold text-mtps-navy disabled:opacity-50'
                }
                disabled={busy || esAlta}
                onClick={() => void runAccion(a.id)}
              >
                {a.label}
              </button>
            ))}
            <button
              type="button"
              className="border border-mtps-line px-4 py-2 text-sm"
              disabled={busy}
              onClick={() => {
                setEditing(null)
                setEsAlta(false)
              }}
            >
              Cancelar
            </button>
          </div>
        </section>
      ) : null}

      <section className="border border-mtps-line bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-mtps-navy">Fichas</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Cargando…</p>
        ) : rowsFiltradas.length === 0 ? (
          <p className="text-sm text-slate-500">
            {filtroDireccionId
              ? 'No hay fichas de esa Dirección.'
              : 'Aún no hay fichas en tu alcance.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-mtps-line text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Nombre</th>
                  <th className="py-2 pr-3">Dirección</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 pr-3">Sedes</th>
                  <th className="py-2"> </th>
                </tr>
              </thead>
              <tbody>
                {rowsFiltradas.map((r) => (
                  <tr key={r.servicioId} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-mtps-navy">{r.nombre}</td>
                    <td className="py-2 pr-3 text-slate-600">{dirNombre(r.direccionId)}</td>
                    <td className="py-2 pr-3">{etiquetaEstadoKb(r.estado)}</td>
                    <td className="py-2 pr-3 text-slate-600">{etiquetasSedesOferta(r.servicioId)}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        className="text-xs font-semibold text-mtps-navy underline"
                        onClick={() => startEdit(r)}
                      >
                        {puedeEditarCuerpoFicha(r.estado, roles, false) ? 'Editar' : 'Ver'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      ) : null}
    </div>
  )
}
