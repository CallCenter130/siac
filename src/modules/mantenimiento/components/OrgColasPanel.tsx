import { useEffect, useMemo, useState } from 'react'
import { etiquetaModoAtencionCola, filtrarSedesPorAlcance, useAuth } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type { Cola, OrgUnidad, Sede, SedeServicio, Servicio, SiacDevice } from '@/types/siac'
import { KB_SEDE_CASA_DEFAULT, type KbOfertaSede } from '@/types/conocimiento'
import { fetchOfertasSede } from '@/modules/conocimiento/api/ofertaSede'
import {
  deleteCola,
  deleteSedeServicio,
  upsertCola,
  upsertSedeServicio,
} from '../api/catalog'
import { useOrgCatalog, useSedeOperativa } from '../hooks/useOrg'
import { nextColaId } from '../lib/ids'
import {
  describeAnuncioTv,
  sedeUsaZonas,
  tvsEnSede,
  tvsEnZona,
  zonaLabelOf,
} from '../lib/tvAnuncio'
import {
  sugerirColaDisposicion,
  sugerirZonaServicio,
} from '../lib/zonaConocimiento'
import { EstadoLabel } from './EstadoLabel'
import { OrgTreeEditor } from './OrgTreeEditor'
import { OfertaSedePanel } from './OfertaSedePanel'
import { ArbolSttPanel } from './ArbolSttPanel'

type OrgColasPanelProps = {
  sedes: Sede[]
  devices: SiacDevice[]
  canWrite: boolean
  currentEmail?: string
}

export function OrgColasPanel({ sedes, devices, canWrite, currentEmail }: OrgColasPanelProps) {
  const [sedeId, setSedeId] = useState('')
  const confirm = useConfirm()
  const auth = useAuth()
  const org = useOrgCatalog()
  const op = useSedeOperativa(sedeId)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [ofertas, setOfertas] = useState<KbOfertaSede[]>([])
  const [sedeIdsConCola, setSedeIdsConCola] = useState<Set<string>>(() => new Set())
  const [sedeIdsConDisp, setSedeIdsConDisp] = useState<Set<string>>(() => new Set())

  const [colaNombre, setColaNombre] = useState('')
  const [colaPrefijo, setColaPrefijo] = useState('')
  const [colaModo, setColaModo] = useState<Cola['modoAtencion']>('MIXTO')
  const [colaEdificio, setColaEdificio] = useState('')
  const [colaNivel, setColaNivel] = useState('')
  /** null = más tarde / sin TV; true = hay TV en zona; false = usar TV vinculada */
  const [hayTvZona, setHayTvZona] = useState<boolean | null>(null)
  const [tvAnuncioId, setTvAnuncioId] = useState('')
  const [lastColaId, setLastColaId] = useState<string | null>(null)
  const [editingColaId, setEditingColaId] = useState<string | null>(null)

  const [dispServicio, setDispServicio] = useState('')
  const [dispCola, setDispCola] = useState('')
  const [editingDisp, setEditingDisp] = useState(false)
  const [showColaForm, setShowColaForm] = useState(false)
  const [showDispForm, setShowDispForm] = useState(false)
  const [subTab, setSubTab] = useState<'arbol' | 'catalogo' | 'oferta' | 'colas' | 'disposicion'>('arbol')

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

  const tvsZona = useMemo(
    () => tvsEnZona(devices, sedeId, colaEdificio, colaNivel),
    [devices, sedeId, colaEdificio, colaNivel]
  )
  const tvsSede = useMemo(() => tvsEnSede(devices, sedeId), [devices, sedeId])
  const sedeActual = useMemo(() => sedes.find((s) => s.sedeId === sedeId), [sedes, sedeId])
  const sedeRequiereZona = useMemo(
    () => sedeUsaZonas(sedeActual, op.colas.filter((c) => c.colaId !== editingColaId)),
    [sedeActual, op.colas, editingColaId]
  )

  const ofertaServicioDisp = useMemo(
    () =>
      dispServicio && sedeId
        ? ofertas.find((o) => o.sedeId === sedeId && o.servicioId === dispServicio) || null
        : null,
    [ofertas, dispServicio, sedeId]
  )

  const sugerenciaDisp = useMemo(
    () =>
      dispServicio && sedeId
        ? sugerirColaDisposicion({
            servicioId: dispServicio,
            sedeId,
            servicios: org.servicios,
            colas: op.colas,
            disposicion: op.disposicion,
            unidades: org.unidades,
            oferta: ofertaServicioDisp,
          })
        : null,
    [
      dispServicio,
      sedeId,
      org.servicios,
      org.unidades,
      op.colas,
      op.disposicion,
      ofertaServicioDisp,
    ]
  )

  const zonaServicioDisp = useMemo(
    () =>
      dispServicio && sedeId
        ? sugerirZonaServicio({
            servicioId: dispServicio,
            sedeId,
            servicios: org.servicios,
            colas: op.colas,
            disposicion: op.disposicion,
            unidades: org.unidades,
            oferta: ofertaServicioDisp,
          })
        : null,
    [
      dispServicio,
      sedeId,
      org.servicios,
      org.unidades,
      op.colas,
      op.disposicion,
      ofertaServicioDisp,
    ]
  )

  useEffect(() => {
    if (!showDispForm || editingDisp || !sugerenciaDisp?.colaId) return
    setDispCola((prev) => prev || sugerenciaDisp.colaId)
  }, [showDispForm, editingDisp, sugerenciaDisp?.colaId])

  const sedeNombre = useMemo(
    () =>
      sedeId
        ? sedes.find((s) => s.sedeId === sedeId)?.nombre || sedeId
        : 'Todas las sedes',
    [sedes, sedeId]
  )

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
  }, [org.servicios])

  useEffect(() => {
    if (sedeId) {
      setSedeIdsConCola((prev) => {
        const next = new Set(prev)
        for (const c of op.colas) if (c.sedeId) next.add(c.sedeId)
        return next
      })
      setSedeIdsConDisp((prev) => {
        const next = new Set(prev)
        for (const d of op.disposicion) if (d.sedeId) next.add(d.sedeId)
        return next
      })
      return
    }
    setSedeIdsConCola(new Set(op.colas.map((c) => c.sedeId).filter(Boolean)))
    setSedeIdsConDisp(new Set(op.disposicion.map((d) => d.sedeId).filter(Boolean)))
  }, [sedeId, op.colas, op.disposicion])

  const sedesEnSelect = useMemo(() => {
    const sortSedes = (list: typeof sedes) =>
      [...list].sort(
        (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, 'es')
      )
    const activas = sedes.filter((s) => s.activo !== false)
    if (subTab === 'oferta') {
      return sortSedes(
        filtrarSedesPorAlcance(activas, auth.profile?.roles, auth.profile?.sedeIds)
      )
    }
    const ids = new Set<string>()
    if (subTab === 'disposicion') {
      for (const id of sedeIdsConDisp) ids.add(id)
    } else if (subTab === 'colas') {
      for (const id of sedeIdsConCola) ids.add(id)
    } else {
      for (const o of ofertas) if (o.activo && o.sedeId) ids.add(o.sedeId)
      const conOferta = new Set(ofertas.map((o) => o.servicioId))
      if (org.servicios.some((s) => s.activo !== false && !conOferta.has(s.servicioId))) {
        ids.add(KB_SEDE_CASA_DEFAULT)
      }
    }
    if (sedeId) ids.add(sedeId)
    return sortSedes(activas.filter((s) => ids.has(s.sedeId)))
  }, [
    subTab,
    sedeIdsConCola,
    sedeIdsConDisp,
    ofertas,
    org.servicios,
    sedes,
    sedeId,
    auth.profile?.roles,
    auth.profile?.sedeIds,
  ])

  function nombreSede(id: string): string {
    return sedes.find((s) => s.sedeId === id)?.nombre || id
  }

  useEffect(() => {
    setShowColaForm(false)
    setShowDispForm(false)
    setEditingColaId(null)
    setEditingDisp(false)
  }, [subTab])

  useEffect(() => {
    if (subTab !== 'oferta' || sedeId) return
    const visibles = filtrarSedesPorAlcance(
      sedes.filter((s) => s.activo !== false),
      auth.profile?.roles,
      auth.profile?.sedeIds
    )
    if (visibles.length === 1) setSedeId(visibles[0].sedeId)
  }, [subTab, sedeId, sedes, auth.profile?.roles, auth.profile?.sedeIds])

  function orgPath(unidadId: string | undefined): string {
    if (!unidadId) return '—'
    const parts: string[] = []
    let cur: OrgUnidad | undefined = unidadById.get(unidadId)
    const guard = new Set<string>()
    while (cur && !guard.has(cur.unidadId)) {
      guard.add(cur.unidadId)
      parts.unshift(cur.nombre)
      cur = cur.parentId ? unidadById.get(cur.parentId) : undefined
    }
    return parts.join(' › ') || unidadId
  }

  function reloadAll() {
    org.reload()
    op.reload()
    void fetchOfertasSede()
      .then(setOfertas)
      .catch(() => setOfertas([]))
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

  function resetColaForm() {
    setEditingColaId(null)
    setColaNombre('')
    setColaPrefijo('')
    setColaEdificio('')
    setColaNivel('')
    setHayTvZona(null)
    setTvAnuncioId('')
    setColaModo('MIXTO')
    setShowColaForm(false)
  }

  function openColaForm() {
    setEditingColaId(null)
    setColaNombre('')
    setColaPrefijo('')
    setColaEdificio('')
    setColaNivel('')
    setHayTvZona(null)
    setTvAnuncioId('')
    setColaModo('MIXTO')
    setLastColaId(null)
    setShowColaForm(true)
    setMsg(null)
    requestAnimationFrame(() => {
      document.getElementById('cola-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function startEditCola(c: Cola) {
    if (c.sedeId && c.sedeId !== sedeId) setSedeId(c.sedeId)
    setEditingColaId(c.colaId)
    setColaNombre(c.nombre)
    setColaPrefijo(c.prefijoTicket || c.codigo || '')
    setColaModo(c.modoAtencion)
    setColaEdificio(c.edificio || '')
    setColaNivel(c.nivel || '')
    setTvAnuncioId(c.tvAnuncioDeviceId || '')
    if (c.edificio && c.nivel) {
      const enZona = tvsEnZona(devices, c.sedeId, c.edificio, c.nivel)
      if (enZona.length && (!c.tvAnuncioDeviceId || enZona.some((t) => t.deviceId === c.tvAnuncioDeviceId))) {
        setHayTvZona(true)
      } else if (c.tvAnuncioDeviceId) {
        setHayTvZona(false)
      } else {
        setHayTvZona(null)
      }
    } else {
      setHayTvZona(null)
    }
    setLastColaId(null)
    setShowColaForm(true)
    setMsg(null)
    requestAnimationFrame(() => {
      document.getElementById('cola-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function resetDispForm() {
    setEditingDisp(false)
    setDispServicio('')
    setDispCola('')
    setShowDispForm(false)
  }

  function openDispForm() {
    setEditingDisp(false)
    setDispServicio('')
    setDispCola('')
    setShowDispForm(true)
    setMsg(null)
    requestAnimationFrame(() => {
      document.getElementById('disp-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function startEditDisp(d: SedeServicio) {
    if (d.sedeId && d.sedeId !== sedeId) setSedeId(d.sedeId)
    setEditingDisp(true)
    setDispServicio(d.servicioId)
    setDispCola(d.colaId)
    setShowDispForm(true)
    setMsg(null)
    requestAnimationFrame(() => {
      document.getElementById('disp-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  async function removeCola(c: Cola) {
    const usadas = op.disposicion.filter((d) => d.colaId === c.colaId)
    const aviso =
      usadas.length > 0
        ? `\nHay ${usadas.length} disposición(es) con esta cola; debes reasignarlas o eliminarlas antes.`
        : ''
    if (usadas.length > 0) {
      setMsg(
        `No se puede eliminar «${c.nombre}»: está en ${usadas.length} disposición(es). Cámbialas o elimínalas en Disposición.`
      )
      return
    }
    const ok = await confirm(`¿Eliminar la cola «${c.nombre}» (${c.colaId})?${aviso}`, {
      title: 'Eliminar cola',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await deleteCola(c.colaId, currentEmail)
      if (editingColaId === c.colaId) resetColaForm()
    })
  }

  async function removeDisp(d: SedeServicio) {
    const srv = servicioById.get(d.servicioId)
    const ok = await confirm(
      `¿Eliminar la disposición de «${srv?.nombre || d.servicioId}» en esta sede?\nDejará de ofrecerse en el kiosco.`,
      { title: 'Eliminar disposición', confirmLabel: 'Eliminar', danger: true }
    )
    if (!ok) return
    await run(async () => {
      await deleteSedeServicio(d.sedeId, d.servicioId, currentEmail)
      if (editingDisp && dispServicio === d.servicioId) resetDispForm()
    })
  }

  return (
    <div className="space-y-6">
      {(org.error || op.error || msg) && (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {msg || org.error || op.error}
        </p>
      )}

      {(org.loading || op.loading) && <p className="text-sm text-slate-500">Cargando…</p>}

      <nav className="siac-sticky-subnav-nested flex flex-wrap gap-1">
        {(
          [
            ['arbol', '1. Árbol'],
            ['catalogo', '2. Catálogo'],
            ['oferta', '3. Oferta / enlace'],
            ['colas', '4. Colas'],
            ['disposicion', '5. Disposición'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-2 text-sm ${
              subTab === id
                ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                : 'font-medium text-slate-600 hover:text-mtps-navy'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-end gap-3 rounded border border-mtps-navy/20 bg-white px-3 py-2.5">
        <label className="text-sm">
          <span className="siac-field-label">Filtrar por sede</span>
          <select id="orgcolaspanel-sedeid" name="orgcolaspanel-sedeid"
            className="min-w-[14rem] rounded border border-slate-300 bg-white px-2 py-1.5 font-medium"
            value={sedeId}
            onChange={(e) => {
              setSedeId(e.target.value)
              setShowColaForm(false)
              setShowDispForm(false)
              setEditingColaId(null)
              setEditingDisp(false)
            }}
          >
            <option value="">Todas</option>
            {sedesEnSelect.map((s) => (
              <option key={s.sedeId} value={s.sedeId}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <p className="pb-1.5 text-sm text-slate-600">
          {subTab === 'catalogo' || subTab === 'arbol' ? (
            <>
              Vista de <strong className="text-mtps-navy">{sedeNombre}</strong>
              {subTab === 'catalogo'
                ? ' (oferta). Direcciones con servicios y sus depto/jefatura (aunque estén vacíos). Las unidades nuevas nacen en Sede Central.'
                : '. Direcciones con servicios. Para crear cola o disposición, elegí una sede.'}
            </>
          ) : subTab === 'oferta' ? (
            <>
              {sedeId ? (
                <>
                  Oferta y enlace en: <strong className="text-mtps-navy">{sedeNombre}</strong>
                  . No abre kiosco.
                </>
              ) : (
                <>Elegí una sede para marcar servicios y el enlace por Dirección.</>
              )}
            </>
          ) : (
            <>
              {sedeId ? (
                <>
                  Trabajando en: <strong className="text-mtps-navy">{sedeNombre}</strong>
                </>
              ) : (
                <>
                  Vista nacional. El combo solo incluye sedes que ya tienen{' '}
                  {subTab === 'colas' ? 'colas' : 'disposición'}.
                </>
              )}
            </>
          )}
        </p>
        <button type="button" className="pb-1.5 text-sm font-semibold text-mtps-navy hover:underline" onClick={reloadAll}>
          Actualizar
        </button>
      </div>

      {subTab === 'arbol' ? (
        <ArbolSttPanel
          unidades={org.unidades}
          servicios={org.servicios}
          sedeId={sedeId}
          sedeNombre={sedeNombre}
          colas={op.colas}
          disposicion={op.disposicion}
          sedes={sedes}
          devices={devices}
          canWrite={canWrite}
          busy={busy}
          currentEmail={currentEmail}
          onBusy={setBusy}
          onMsg={setMsg}
          onReload={reloadAll}
        />
      ) : null}

      {subTab === 'catalogo' ? (
        <OrgTreeEditor
          unidades={org.unidades}
          servicios={org.servicios}
          sedeUnidades={op.sedeUnidades}
          sedes={sedes}
          sedeId={sedeId}
          sedeNombre={sedeNombre}
          canWrite={canWrite}
          currentEmail={currentEmail}
          busy={busy}
          onBusy={setBusy}
          onMsg={setMsg}
          onReload={reloadAll}
        />
      ) : null}

      {subTab === 'oferta' ? (
        <OfertaSedePanel
          unidades={org.unidades}
          servicios={org.servicios}
          sedeId={sedeId}
          sedeNombre={sedeNombre}
          canWrite={canWrite}
          currentEmail={currentEmail}
          busy={busy}
          onBusy={setBusy}
          onMsg={setMsg}
          onReload={reloadAll}
        />
      ) : null}

      {subTab === 'colas' ? (
      <section className="space-y-4">
        <h2 className="siac-section-title">Colas · {sedeNombre}</h2>
        <p className="text-sm text-slate-600">
          Listado y edición. El alta cotidiana (cola + disposición) está en Árbol, sobre el
          servicio.
        </p>
        {canWrite && sedeId && showColaForm ? (
          <form
            id="cola-form"
            className="siac-form-panel text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              const pref = colaPrefijo.trim().toUpperCase()
              if (!colaNombre.trim() || !pref) {
                setMsg('Cola: nombre y prefijo de ticket (ej. A) requeridos')
                return
              }
              const ed = colaEdificio.trim()
              const nv = colaNivel.trim()
              if ((ed && !nv) || (!ed && nv)) {
                setMsg('Indica edificio y nivel juntos, o déjalos vacíos')
                return
              }
              if (sedeRequiereZona && (!ed || !nv)) {
                setMsg(
                  'Esta sede usa zonas (campus). Indica edificio y nivel para kiosco, ticket y locución TV.'
                )
                return
              }
              // TV es opcional: la cola se puede guardar sin dispositivos (web / preprod).
              // Solo exige elegir TV de respaldo si marcó «No» y ya hay TVs en la sede.
              if (hayTvZona === false && tvsSede.length > 0 && !tvAnuncioId) {
                setMsg('Elige la TV vinculada de respaldo, o «Más tarde» si aún no hay anuncio')
                return
              }
              void run(async () => {
                const id =
                  editingColaId ||
                  nextColaId(
                    sedeId,
                    pref,
                    op.colas.map((c) => c.colaId)
                  )
                const existing = editingColaId
                  ? op.colas.find((c) => c.colaId === editingColaId)
                  : undefined
                const zonaLabel = zonaLabelOf(ed, nv)
                const tvId =
                  hayTvZona === true
                    ? tvAnuncioId || tvsZona[0]?.deviceId || ''
                    : hayTvZona === false
                      ? tvAnuncioId || ''
                      : ''
                await upsertCola(
                  {
                    colaId: id,
                    sedeId,
                    codigo: pref,
                    nombre: colaNombre.trim(),
                    prefijoTicket: pref,
                    modoAtencion: colaModo,
                    activo: existing ? existing.activo !== false : true,
                    edificio: ed || undefined,
                    nivel: nv || undefined,
                    zonaLabel: zonaLabel || undefined,
                    tvAnuncioDeviceId: tvId || undefined,
                  },
                  currentEmail
                )
                setLastColaId(id)
                resetColaForm()
              })
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-mtps-navy">
                {editingColaId ? 'Editar cola' : 'Nueva cola'}
              </p>
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetColaForm}>
                Cerrar
              </button>
            </div>
            {editingColaId ? (
              <p className="text-[11px] text-slate-500">
                Referencia: <code>{editingColaId}</code>
              </p>
            ) : null}
            {lastColaId ? (
              <p className="text-[11px] text-emerald-800">
                Guardada. Referencia: <code>{lastColaId}</code>
              </p>
            ) : null}
            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-12">
              <label className="text-sm sm:col-span-4">
                <span className="siac-field-label">Nombre</span>
                <input id="orgcolaspanel-colanombre" name="orgcolaspanel-colanombre"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  placeholder="ej. Atención CSSO"
                  value={colaNombre}
                  onChange={(e) => setColaNombre(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="text-sm sm:col-span-2 lg:col-span-1">
                <span className="siac-field-label">Prefijo</span>
                <input id="orgcolaspanel-colaprefijo" name="orgcolaspanel-colaprefijo"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                  placeholder="A"
                  title="Prefijo del ticket en pantalla"
                  value={colaPrefijo}
                  onChange={(e) => setColaPrefijo(e.target.value)}
                  disabled={busy}
                  maxLength={4}
                />
              </label>
              <label className="text-sm sm:col-span-3 lg:col-span-2">
                <span className="siac-field-label">Quién atiende la cola</span>
                <select id="orgcolaspanel-colamodo" name="orgcolaspanel-colamodo"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={colaModo}
                  onChange={(e) => setColaModo(e.target.value as Cola['modoAtencion'])}
                  disabled={busy}
                >
                  <option value="MIXTO">Mixto — directo y overflow integral</option>
                  <option value="VENTANILLA">Personal directo (ventanilla asignada)</option>
                  <option value="COLAB_INTEGRAL">Solo agentes integrales</option>
                </select>
                <p className="mt-1 text-[10px] leading-snug text-slate-600">
                  Directo: no la llama el integral de sede. Integral: sin puesto dedicado. Mixto:
                  ventanilla propia y el integral puede tomar overflow.
                </p>
              </label>
              <div className="rounded border border-sky-300/60 bg-sky-50/90 px-2.5 py-1.5 sm:col-span-12 lg:col-span-5">
                <div className="mb-1 flex min-h-[1.25rem] items-baseline justify-between gap-2">
                  <span className="siac-field-label mb-0 shrink-0">Zona física / anuncio TV</span>
                  <span className="text-right text-[10px] leading-tight text-sky-900/75">
                    Opcional en regionales. En Central conviene indicar zona.
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-sm">
                    <span className="sr-only">Edificio</span>
                    <input id="orgcolaspanel-colaedificio" name="orgcolaspanel-colaedificio"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                      placeholder="Edificio"
                      value={colaEdificio}
                      onChange={(e) => {
                        setColaEdificio(e.target.value)
                        setHayTvZona(null)
                        setTvAnuncioId('')
                      }}
                      disabled={busy}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="sr-only">Nivel</span>
                    <input id="orgcolaspanel-colanivel" name="orgcolaspanel-colanivel"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                      placeholder="Nivel"
                      value={colaNivel}
                      onChange={(e) => {
                        setColaNivel(e.target.value)
                        setHayTvZona(null)
                        setTvAnuncioId('')
                      }}
                      disabled={busy}
                    />
                  </label>
                </div>
                {colaEdificio.trim() && colaNivel.trim() ? (
                  <p className="text-[11px] text-slate-600">
                    TV recepción locutará destino:{' '}
                    <strong>{zonaLabelOf(colaEdificio, colaNivel)}</strong>
                    {' · '}
                    {describeAnuncioTv(
                      {
                        colaId: editingColaId || 'preview',
                        sedeId: sedeId || '',
                        codigo: colaPrefijo,
                        nombre: colaNombre,
                        prefijoTicket: colaPrefijo,
                        edificio: colaEdificio.trim(),
                        nivel: colaNivel.trim(),
                        tvAnuncioDeviceId: tvAnuncioId || undefined,
                        activo: true,
                        modoAtencion: colaModo,
                      },
                      devices
                    )}
                  </p>
                ) : null}
              </div>
            </div>

            {colaEdificio.trim() && colaNivel.trim() ? (
            <div className="space-y-2 rounded border border-sky-300/50 bg-sky-50/80 p-3">
              <fieldset className="space-y-3">
                  <legend className="siac-field-label">
                    ¿Existe TV en edificio {colaEdificio.trim()} nivel {colaNivel.trim()}?
                  </legend>
                  <div className="flex flex-wrap gap-3 text-sm font-medium">
                    <label className="inline-flex items-center gap-1.5">
                      <input id="orgcolaspanel-true"
                        type="radio"
                        name="hayTvZona"
                        checked={hayTvZona === true}
                        onChange={() => {
                          setHayTvZona(true)
                          setTvAnuncioId(tvsZona[0]?.deviceId || '')
                        }}
                        disabled={busy}
                      />
                      Sí — anunciar en el lugar
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input id="orgcolaspanel-false"
                        type="radio"
                        name="hayTvZona"
                        checked={hayTvZona === false}
                        onChange={() => {
                          setHayTvZona(false)
                          setTvAnuncioId(tvsSede[0]?.deviceId || '')
                        }}
                        disabled={busy}
                      />
                      No — anunciar en TV ya vinculada
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input id="orgcolaspanel-null"
                        type="radio"
                        name="hayTvZona"
                        checked={hayTvZona === null}
                        onChange={() => {
                          setHayTvZona(null)
                          setTvAnuncioId('')
                        }}
                        disabled={busy}
                      />
                      Más tarde — sin TV aún
                    </label>
                  </div>

                  {hayTvZona === true ? (
                    <div className="space-y-1">
                      {tvsZona.length > 0 ? (
                        <label className="block text-sm">
                          <span className="siac-field-label">TV de la zona</span>
                          <select id="orgcolaspanel-tvanuncioid" name="orgcolaspanel-tvanuncioid"
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                            value={tvAnuncioId}
                            onChange={(e) => setTvAnuncioId(e.target.value)}
                            disabled={busy}
                          >
                            {tvsZona.map((t) => (
                              <option key={t.deviceId} value={t.deviceId}>
                                {t.etiqueta} ({t.deviceCode})
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p className="text-xs text-amber-800">
                          Aún no hay TV en esa zona. Puedes <strong>guardar la cola</strong> igual;
                          cuando registres la TV en <strong>Dispositivos</strong> (mismo
                          edificio/nivel), el anuncio quedará listo.
                        </p>
                      )}
                    </div>
                  ) : null}

                  {hayTvZona === false ? (
                    <label className="block text-sm">
                      <span className="siac-field-label">TV vinculada (respaldo)</span>
                      <select id="orgcolaspanel-tvanuncioid-2" name="orgcolaspanel-tvanuncioid-2"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        value={tvAnuncioId}
                        onChange={(e) => setTvAnuncioId(e.target.value)}
                        disabled={busy}
                      >
                        <option value="">Selecciona TV…</option>
                        {tvsSede.map((t) => (
                          <option key={t.deviceId} value={t.deviceId}>
                            {t.etiqueta} ({t.deviceCode})
                            {t.zonaLabel || zonaLabelOf(t.edificio, t.nivel)
                              ? ` — ${t.zonaLabel || zonaLabelOf(t.edificio, t.nivel)}`
                              : ''}
                          </option>
                        ))}
                      </select>
                      {tvsSede.length === 0 ? (
                        <p className="mt-1 text-xs text-amber-800">
                          No hay TVs en la sede. Guarda la cola igual; el anuncio se configura
                          después en Dispositivos.
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">
                          El ticket seguirá indicando edificio/nivel; el anuncio saldrá en esta
                          TV hasta que exista una en la zona.
                        </p>
                      )}
                    </label>
                  ) : null}
                </fieldset>
            </div>
              ) : null}

            <button
              type="submit"
              className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy}
            >
              {editingColaId ? 'Guardar cambios' : 'Guardar cola'}
            </button>
          </form>
        ) : null}

        <div className="overflow-x-auto rounded border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {!sedeId ? <th className="px-3 py-2">Sede</th> : null}
                <th className="px-3 py-2">Cola</th>
                <th className="px-3 py-2">Prefijo</th>
                <th className="px-3 py-2">Zona</th>
                <th className="px-3 py-2">Anuncio TV</th>
                <th className="px-3 py-2">Modo</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2">Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {op.colas.map((c) => (
                <tr key={c.colaId} className="border-t border-slate-100">
                  {!sedeId ? (
                    <td className="px-3 py-2 text-sm">{nombreSede(c.sedeId)}</td>
                  ) : null}
                  <td className="px-3 py-2">
                    {c.nombre}{' '}
                    <span className="font-mono text-xs text-slate-400">{c.colaId}</span>
                  </td>
                  <td className="px-3 py-2 font-mono">{c.prefijoTicket}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {c.zonaLabel || zonaLabelOf(c.edificio, c.nivel) || '—'}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {describeAnuncioTv(c, devices)}
                  </td>
                  <td className="px-3 py-2">{etiquetaModoAtencionCola(c.modoAtencion)}</td>
                  <td className="px-3 py-2">
                    <EstadoLabel activo={c.activo} />
                  </td>
                  {canWrite ? (
                    <td className="space-x-2 whitespace-nowrap px-3 py-2">
                      <button
                        type="button"
                        className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => startEditCola(c)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void run(() => upsertCola({ ...c, activo: !c.activo }, currentEmail))}
                      >
                        {c.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        className="text-xs text-red-700 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void removeCola(c)}
                      >
                        Eliminar
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {!op.loading && op.colas.length === 0 ? (
                <tr>
                  <td colSpan={(canWrite ? 7 : 6) + (!sedeId ? 1 : 0)} className="px-3 py-3 text-slate-500">
                    {sedeId ? 'Sin colas para esta sede.' : 'No hay colas registradas.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      ) : null}

      {subTab === 'disposicion' ? (
      <section className="space-y-4">
        <h2 className="siac-section-title">Disposición · {sedeNombre}</h2>
        <p className="text-sm text-slate-600">
          Inventario servicio → cola de esta sede (lo que ve el kiosco). Crear o reasignar desde
          Árbol; aquí se edita, desactiva o elimina.
        </p>
        {canWrite && sedeId && showDispForm ? (
          <form
            id="disp-form"
            className="siac-form-panel flex flex-wrap items-end gap-3 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              if (!dispServicio || !dispCola) {
                setMsg('Disposición: elige servicio y cola')
                return
              }
              void run(async () => {
                const prev = op.disposicion.find((x) => x.servicioId === dispServicio)
                await upsertSedeServicio(
                  {
                    sedeId,
                    servicioId: dispServicio,
                    colaId: dispCola,
                    activo: prev ? prev.activo !== false : true,
                  },
                  currentEmail
                )
                resetDispForm()
              })
            }}
          >
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-mtps-navy">
                {editingDisp ? 'Editar disposición' : 'Nueva disposición · servicio → cola'}
              </p>
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetDispForm}>
                Cerrar
              </button>
            </div>
            <label className="text-sm">
              <span className="siac-field-label">Servicio</span>
              <select id="orgcolaspanel-dispservicio" name="orgcolaspanel-dispservicio"
                className="rounded border border-slate-300 bg-white px-2 py-1.5"
                value={dispServicio}
                onChange={(e) => setDispServicio(e.target.value)}
                disabled={busy || editingDisp}
              >
                <option value="">Servicio…</option>
                {org.servicios.map((s) => (
                  <option key={s.servicioId} value={s.servicioId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Cola</span>
              <select id="orgcolaspanel-dispcola" name="orgcolaspanel-dispcola"
                className="rounded border border-slate-300 bg-white px-2 py-1.5"
                value={dispCola}
                onChange={(e) => setDispCola(e.target.value)}
                disabled={busy}
              >
                <option value="">Cola…</option>
                {op.colas.map((c) => (
                  <option key={c.colaId} value={c.colaId}>
                    {c.nombre} ({c.prefijoTicket})
                  </option>
                ))}
              </select>
            </label>
            {sugerenciaDisp ? (
              <p className="w-full text-xs text-sky-800">
                Sugerencia (Conocimiento / orgánica): cola «{sugerenciaDisp.colaNombre}» —{' '}
                {sugerenciaDisp.hint}
                {zonaServicioDisp?.zonaLabel ? ` · Zona ${zonaServicioDisp.zonaLabel}` : ''}
              </p>
            ) : dispServicio && zonaServicioDisp?.zonaLabel ? (
              <p className="w-full text-xs text-sky-800">
                Zona sugerida al crear cola: {zonaServicioDisp.zonaLabel} ({zonaServicioDisp.hint})
              </p>
            ) : null}
            <button
              type="submit"
              className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy}
            >
              {editingDisp ? 'Guardar cambios' : 'Guardar disposición'}
            </button>
          </form>
        ) : null}

        <div className="overflow-x-auto rounded border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {!sedeId ? <th className="px-3 py-2">Sede</th> : null}
                <th className="px-3 py-2">Servicio</th>
                <th className="px-3 py-2">Unidad (vinculación)</th>
                <th className="px-3 py-2">Cola</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2">Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {op.disposicion.map((d) => {
                const srv = servicioById.get(d.servicioId)
                return (
                  <tr key={`${d.sedeId}_${d.servicioId}`} className="border-t border-slate-100">
                    {!sedeId ? (
                      <td className="px-3 py-2 text-sm">{nombreSede(d.sedeId)}</td>
                    ) : null}
                    <td className="px-3 py-2">
                      {srv?.nombre || d.servicioId}
                      <div className="font-mono text-xs text-slate-400">{d.servicioId}</div>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{orgPath(srv?.unidadId)}</td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-xs">{d.colaId}</span>
                      {op.colas.find((c) => c.colaId === d.colaId)?.nombre ? (
                        <div className="text-xs text-slate-500">
                          {op.colas.find((c) => c.colaId === d.colaId)?.nombre}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <EstadoLabel activo={d.activo} />
                    </td>
                    {canWrite ? (
                      <td className="space-x-2 whitespace-nowrap px-3 py-2">
                        <button
                          type="button"
                          className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => startEditDisp(d)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() =>
                            void run(() => upsertSedeServicio({ ...d, activo: !d.activo }, currentEmail))
                          }
                        >
                          {d.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="text-xs text-red-700 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => void removeDisp(d)}
                        >
                          Eliminar
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
              {!op.loading && op.disposicion.length === 0 ? (
                <tr>
                  <td colSpan={(canWrite ? 5 : 4) + (!sedeId ? 1 : 0)} className="px-3 py-3 text-slate-500">
                    {sedeId ? 'Sin disposición en esta sede.' : 'No hay disposición registrada.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500">
          Aquí se vincula <strong>servicio → cola</strong> por sede. Eliminar quita la oferta en
          esa sede (el servicio nacional no se borra).
        </p>
      </section>
      ) : null}

      {canWrite && subTab === 'colas' && sedeId ? (
        <button
          type="button"
          className="siac-fab"
          title="Nueva cola"
          onClick={openColaForm}
        >
          + Cola
        </button>
      ) : null}
      {canWrite && subTab === 'disposicion' && sedeId ? (
        <button
          type="button"
          className="siac-fab"
          title="Nueva disposición"
          onClick={openDispForm}
        >
          + Disposición
        </button>
      ) : null}
    </div>
  )
}
