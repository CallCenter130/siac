import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import type { ListaMaestraDoc, ListasMeta, OrgUnidad, Sede } from '@/types/siac'
import { deleteListaMaestra, fetchOrgUnidades, upsertListaMaestra, cargarListasCallCenterInspeccion, cargarGeografiaSv, cargarListasPaisesIso, cargarListasMotivosCc, cargarListasQuejasCc, cargarListasTramCc } from '../api/catalog'
import { direccionesUnicas } from '@/modules/conocimiento/lib/orgKb'
import { tituloNombreUnidad } from '../lib/ids'
import { CC_LISTAS_CATEGORIAS } from '../lib/seedListasCallCenter'
import { CC_LISTAS_QUEJAS_CATEGORIAS } from '../lib/seedListasQuejasCc'
import { CC_CAT_MOTIVO } from '@/modules/callcenter/lib/motivosCc'
import { CC_CAT_DIRECCION_DENUNCIADA, CC_CAT_SEDE } from '@/modules/callcenter/lib/catalogosCc'
import { CC_CAT_PAIS } from '../lib/seedPaisesIso'
import { GEO_LISTAS_CATEGORIAS, parseGeoValorExtra } from '../lib/seedGeografiaSv'
import { EstadoLabel } from './EstadoLabel'

type ListasPanelProps = {
  meta: ListasMeta | null
  listas: ListaMaestraDoc[]
  sedes: Sede[]
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function ListasPanel({
  meta,
  listas,
  sedes,
  loading,
  error,
  canWrite,
  currentEmail,
  onReload,
}: ListasPanelProps) {
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const [msg, setMsg] = useState<string | null>(null)
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'inactivos'>('todos')
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [codCategoria, setCodCategoria] = useState('')
  const [categoria, setCategoria] = useState('')
  const [codLista, setCodLista] = useState('')
  const [lista, setLista] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [valorExtra, setValorExtra] = useState('')
  const [direccionVinculada, setDireccionVinculada] = useState('')
  const [unidadId, setUnidadId] = useState('')
  const [orden, setOrden] = useState('0')
  const [sedeId, setSedeId] = useState('')
  /** Unidades para relacionar por nombre (regla UX: nunca pedir el código FK). */
  const [unidades, setUnidades] = useState<OrgUnidad[]>([])

  useEffect(() => {
    if (!showForm) return
    // `fetchOrgUnidades` va por caché compartida del catálogo: no agrega lecturas.
    let cancelado = false
    void fetchOrgUnidades()
      .then((rows) => {
        if (!cancelado) setUnidades(rows)
      })
      .catch(() => undefined)
    return () => {
      cancelado = true
    }
  }, [showForm])

  /** Direcciones publicadas en LIST_DIREC: fuente de «dirección vinculada». */
  const opcionesDireccion = useMemo(
    () =>
      listas
        .filter((l) => l.codCategoria === 'LIST_DIREC' && l.activo !== false)
        .sort((a, b) => a.orden - b.orden || a.lista.localeCompare(b.lista)),
    [listas]
  )

  const direccionesOrg = useMemo(() => direccionesUnicas(unidades), [unidades])

  const sorted = useMemo(
    () =>
      listas
        .slice()
        .sort(
          (a, b) =>
            a.codCategoria.localeCompare(b.codCategoria) ||
            a.orden - b.orden ||
            a.codLista.localeCompare(b.codLista)
        ),
    [listas]
  )

  const filtradas = useMemo(() => {
    return sorted.filter((r) => {
      if (filtroCategoria && r.codCategoria !== filtroCategoria) return false
      if (filtroEstado === 'activos' && r.activo === false) return false
      if (filtroEstado === 'inactivos' && r.activo !== false) return false
      return true
    })
  }, [sorted, filtroCategoria, filtroEstado])

  const categoriasExistentes = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of listas) {
      if (!map.has(l.codCategoria)) map.set(l.codCategoria, l.categoria || l.codCategoria)
    }
    // Alfabético de mayor a menor (Z→A) por nombre visible, luego código.
    return Array.from(map.entries()).sort(
      (a, b) =>
        b[1].localeCompare(a[1], 'es', { sensitivity: 'base' }) ||
        b[0].localeCompare(a[0], 'es', { sensitivity: 'base' })
    )
  }, [listas])

  const sedeNombre = useMemo(() => {
    const m = new Map(sedes.map((s) => [s.sedeId, s.nombre]))
    return (id?: string) => (id ? m.get(id) || id : '—')
  }, [sedes])

  function rowKey(r: ListaMaestraDoc) {
    return `${r.codCategoria}_${r.codLista}`
  }

  function resetForm() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    setShowForm(false)
  }

  function startCreate() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(r: ListaMaestraDoc) {
    setEditingKey(rowKey(r))
    setCodCategoria(r.codCategoria)
    setCategoria(r.categoria)
    setCodLista(r.codLista)
    setLista(r.lista)
    setDescripcion(r.descripcion || '')
    setValorExtra(r.valorExtra || '')
    setDireccionVinculada(r.direccionVinculada || '')
    setUnidadId(r.unidadId || '')
    setOrden(String(r.orden ?? 0))
    setSedeId(r.sedeId || '')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const catCode = codCategoria.trim().toUpperCase()
    const listCode = codLista.trim().toUpperCase()
    if (!catCode || !listCode || !lista.trim()) {
      setMsg('Completa categoría, código y nombre de lista')
      return
    }
    await run(async () => {
      const existing = listas.find((x) => rowKey(x) === `${catCode}_${listCode}`)
      await upsertListaMaestra(
        {
          codCategoria: catCode,
          categoria: categoria.trim() || catCode,
          codLista: listCode,
          lista: lista.trim(),
          descripcion: descripcion.trim() || undefined,
          valorExtra: valorExtra.trim() || undefined,
          direccionVinculada: direccionVinculada.trim() || undefined,
          unidadId: unidadId.trim() || undefined,
          orden: Number(orden) || 0,
          activo: existing ? existing.activo !== false : true,
          sedeId: sedeId || undefined,
        },
        currentEmail
      )
      resetForm()
      setMsg('Lista guardada')
    })
  }

  async function toggleActivo(r: ListaMaestraDoc) {
    await run(async () => {
      await upsertListaMaestra({ ...r, activo: !r.activo }, currentEmail)
    })
  }

  async function remove(r: ListaMaestraDoc) {
    const ok = await confirm(`¿Eliminar «${r.lista}» (${r.codCategoria}/${r.codLista})?\nSe borrará de Firestore.`, {
      title: 'Eliminar registro',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await deleteListaMaestra(r.codCategoria, r.codLista, currentEmail)
      if (editingKey === rowKey(r)) resetForm()
    })
  }

  const faltanListasCc = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return CC_LISTAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanGeografia = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return GEO_LISTAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanPaises = useMemo(() => {
    return !listas.some((l) => l.codCategoria === CC_CAT_PAIS)
  }, [listas])

  const faltanMotivos = useMemo(() => {
    return !listas.some((l) => l.codCategoria === CC_CAT_MOTIVO)
  }, [listas])

  const faltanQuejas = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return CC_LISTAS_QUEJAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanTramites = useMemo(() => {
    return !listas.some((l) => l.codCategoria === 'LIST_TRAM')
  }, [listas])

  async function cargarListasCc() {
    const ok = await confirm(
      '¿Cargar / actualizar las listas de inspección Call Center?\n\n' +
        'Categorías: PERSONERIA, LUGARDENUNCIA, SECTORECONOMICO, CLASIFICACIONEMP.\n' +
        'No borra otras listas. No requiere Google Cloud ni npm seed.',
      { title: 'Listas Call Center' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasCallCenterInspeccion(currentEmail)
      setMsg(`Listas Call Center listas (${escritas} ítems). Ya aparecen en filtros y en la captura CC.`)
    })
  }

  async function cargarMotivos() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_MOTIV?\n\n' +
        'Motivos de consulta del Form 130 (no son servicios STT).\n' +
        'Se vinculan a Dirección para recortar la lista según el trámite,\n' +
        'salvo denuncia, inspección u orientación laboral (muestran todos).\n' +
        'No borra otras listas.',
      { title: 'Motivos de consulta' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasMotivosCc(currentEmail)
      setMsg(`Motivos de consulta listos (${escritas} ítems en LIST_MOTIV).`)
    })
  }

  async function cargarTramites() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_TRAM (trámites puente del Call Center)?\n\n' +
        'Incluye REN_VOL ("Renuncia Voluntaria"), RNCAM, ORG_SOCIALES y demás trámites.\n' +
        'Merge: no borra otras listas. No requiere Google Cloud ni npm seed.',
      { title: 'Trámites LIST_TRAM' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasTramCc(currentEmail)
      setMsg(`Trámites LIST_TRAM listos (${escritas} ítems).`)
    })
  }

  async function cargarQuejas() {
    const ok = await confirm(
      '¿Cargar / actualizar listas del buzón de quejas?\n\n' +
        `Categorías: ${CC_CAT_SEDE} (14 sedes MTPS) y ${CC_CAT_DIRECCION_DENUNCIADA} (direcciones).\n` +
        'No borra otras listas.',
      { title: 'Buzón de quejas' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasQuejasCc(currentEmail)
      setMsg(`Listas de quejas listas (${escritas} ítems en SEDE + DIRECCION_DENUNCIADA).`)
    })
  }

  async function cargarPaises() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_PAIS?\n\n' +
        'codLista = ISO (country_code NumLookup), lista = nombre en español.\n' +
        'Sirve para mostrar el país en la captura CC. No borra otras listas.',
      { title: 'Países ISO' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasPaisesIso(currentEmail)
      setMsg(`Países ISO listos (${escritas} ítems en LIST_PAIS).`)
    })
  }

  async function cargarGeo() {
    const ok = await confirm(
      '¿Cargar / actualizar geografía SV?\n\n' +
        'Categorías: DEPARTAMENTO (14), MUNICIPIO (44), DISTRITO (262).\n' +
        'Incluye latitud/longitud (aprox.) en Extra y en colección geografia.\n' +
        'Puede tardar ~30–60 s. No borra otras listas.',
      { title: 'Geografía SV' }
    )
    if (!ok) return
    await run(async () => {
      const { listas: nListas, geografia: nGeo } = await cargarGeografiaSv(currentEmail)
      setMsg(
        `Geografía cargada: ${nListas} ítems en Listas (DEPARTAMENTO/MUNICIPIO/DISTRITO) + ${nGeo} docs geografia. Filtre por categoría para verlos.`
      )
      setFiltroCategoria('DISTRITO')
    })
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando listas…</p>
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="siac-section-title">Listas maestras</h2>
          <p className="text-sm font-medium text-slate-600">
            {filtradas.length}
            {filtradas.length !== listas.length ? ` de ${listas.length}` : ''} ítems · v
            {meta?.version ?? '—'}
            {meta?.publishedAt ? ` · ${meta.publishedAt}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Categoría</span>
            <select
              className="mt-0.5 block min-w-[10rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
            >
              <option value="">Todas</option>
              {categoriasExistentes.map(([cod, nombre]) => (
                <option key={cod} value={cod}>
                  {nombre} ({cod})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Estado</span>
            <select
              className="mt-0.5 block min-w-[8rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroEstado}
              onChange={(e) =>
                setFiltroEstado(e.target.value as 'todos' | 'activos' | 'inactivos')
              }
            >
              <option value="todos">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>
          <button
            type="button"
            onClick={onReload}
            className="pb-1.5 text-sm font-semibold text-mtps-navy hover:underline"
          >
            Actualizar
          </button>
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarListasCc()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanListasCc
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="Escribe en Firestore con su sesión. No usa Google Cloud CLI."
            >
              {faltanListasCc ? 'Cargar listas Call Center' : 'Actualizar listas Call Center'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarGeo()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanGeografia
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="DEPARTAMENTO, MUNICIPIO, DISTRITO + lat/lng"
            >
              {faltanGeografia ? 'Cargar geografía SV' : 'Actualizar geografía SV'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarPaises()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanPaises
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_PAIS: ISO country_code → nombre en español (NumLookup)"
            >
              {faltanPaises ? 'Cargar países ISO' : 'Actualizar países ISO'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarMotivos()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanMotivos
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_MOTIV: motivos de consulta 130 (no son servicios STT)"
            >
              {faltanMotivos ? 'Cargar motivos 130' : 'Actualizar motivos 130'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarTramites()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanTramites
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_TRAM: trámites puente del Call Center (REN_VOL, RNCAM, ORG_SOCIALES, etc.)"
            >
              {faltanTramites ? 'Cargar trámites LIST_TRAM' : 'Actualizar trámites LIST_TRAM'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarQuejas()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanQuejas
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="SEDE + DIRECCION_DENUNCIADA: buzón de quejas Call Center"
            >
              {faltanQuejas ? 'Cargar listas quejas' : 'Actualizar listas quejas'}
            </button>
          ) : null}
        </div>
      </div>

      {faltanListasCc && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan categorías de inspección CC en Firestore. Use el botón{' '}
          <strong>Cargar listas Call Center</strong> (sesión Mant.) — no hace falta{' '}
          <code>npm run seed</code> ni Google Cloud.
        </p>
      ) : null}

      {faltanGeografia && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan <strong>DEPARTAMENTO</strong>, <strong>MUNICIPIO</strong> o{' '}
          <strong>DISTRITO</strong>. Use <strong>Cargar geografía SV</strong> — incluye
          geoposición (lat/lng) en la columna Extra.
        </p>
      ) : null}

      {faltanPaises && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_PAIS</strong> (códigos ISO → nombre en español). Use{' '}
          <strong>Cargar países ISO</strong> para homologar NumLookup <code>country_code</code>.
        </p>
      ) : null}

      {faltanMotivos && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_MOTIV</strong> (motivos de consulta 130). Use{' '}
          <strong>Cargar motivos 130</strong>. Hasta entonces la captura usa la semilla local.
        </p>
      ) : null}

      {faltanTramites && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_TRAM</strong> (trámites puente del Call Center: REN_VOL, RNCAM,
          ORG_SOCIALES, etc.). Use <strong>Cargar trámites LIST_TRAM</strong>. Sin esto, el
          selector del Call Center solo muestra fichas del catálogo de Conocimiento.
        </p>
      ) : null}

      {faltanQuejas && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan <strong>SEDE</strong> o <strong>DIRECCION_DENUNCIADA</strong> para el buzón de
          quejas. Use <strong>Cargar listas quejas</strong>. Hasta entonces la captura usa la
          semilla local (14 sedes + direcciones LIST_DIREC).
        </p>
      ) : null}

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      {canWrite && showForm ? (
        <form
          id="lista-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editingKey ? 'Editar ítem de lista' : 'Nuevo ítem de lista'}
            </p>
            {editingKey ? (
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
                Cancelar edición
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Cód. categoría</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                list="lista-categorias"
                placeholder="TIPOS_DOC"
                value={codCategoria}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase()
                  setCodCategoria(v)
                  const known = categoriasExistentes.find(([c]) => c === v)
                  if (known) setCategoria(known[1])
                }}
                disabled={busy || !!editingKey}
                required
              />
              <datalist id="lista-categorias">
                {categoriasExistentes.map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nombre categoría</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Tipos de documento"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Cód. lista</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                placeholder="DUI"
                value={codLista}
                onChange={(e) => setCodLista(e.target.value.toUpperCase())}
                disabled={busy || !!editingKey}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nombre lista</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Documento único de identidad"
                value={lista}
                onChange={(e) => setLista(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Descripción</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Opcional"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Valor extra</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="VISITA | AUDIENCIA | CORRESPONDENCIA"
                value={valorExtra}
                onChange={(e) => setValorExtra(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Dirección que atiende el trámite</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={direccionVinculada}
                onChange={(e) => setDireccionVinculada(e.target.value)}
                disabled={busy}
              >
                <option value="">El agente la elige al registrar</option>
                {opcionesDireccion.map((d) => (
                  <option key={d.codLista} value={d.codLista}>
                    {d.lista}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Unidad organizativa (solo LIST_DIREC)</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={unidadId}
                onChange={(e) => setUnidadId(e.target.value)}
                disabled={busy}
              >
                <option value="">Sin vincular</option>
                {direccionesOrg.map((u) => (
                  <option key={u.unidadId} value={u.unidadId}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Orden</span>
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                type="number"
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-2">
              <span className="siac-field-label">Sede (opcional)</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                disabled={busy}
              >
                <option value="">Nacional (todas)</option>
                {sedes.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingKey ? 'Guardar cambios' : 'Guardar ítem'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Categoría</th>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Lista</th>
              <th className="px-3 py-2 font-medium">Extra / geo (lat, lng)</th>
              <th className="px-3 py-2 font-medium">Sede</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {canWrite ? <th className="px-3 py-2 font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {filtradas.map((row) => (
              <tr key={rowKey(row)} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <div className="font-medium">{row.categoria || row.codCategoria}</div>
                  <div className="font-mono text-xs text-slate-400">{row.codCategoria}</div>
                </td>
                <td className="px-3 py-2 font-mono text-xs">{row.codLista}</td>
                <td className="px-3 py-2">
                  {row.codCategoria === 'LIST_DIREC' ? tituloNombreUnidad(row.lista) : row.lista}
                  {row.descripcion ? (
                    <div className="text-xs text-slate-500">{row.descripcion}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                  {(() => {
                    const geo = parseGeoValorExtra(row.codCategoria, row.valorExtra)
                    if (geo) {
                      return (
                        <div>
                          <div>
                            {geo.lat}, {geo.lng}
                          </div>
                          {row.codCategoria === 'DISTRITO' || row.codCategoria === 'MUNICIPIO' ? (
                            <div className="text-slate-400">{row.valorExtra}</div>
                          ) : null}
                        </div>
                      )
                    }
                    return (
                      [
                        row.valorExtra,
                        row.direccionVinculada ? `→${row.direccionVinculada}` : null,
                        row.unidadId || null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    )
                  })()}
                </td>
                <td className="px-3 py-2 text-xs text-slate-600">{sedeNombre(row.sedeId)}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={row.activo} />
                </td>
                {canWrite ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => startEdit(row)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void toggleActivo(row)}
                    >
                      {row.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      className="text-xs text-red-700 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void remove(row)}
                    >
                      Eliminar
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {filtradas.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} className="px-3 py-3 text-slate-500">
                  {listas.length === 0
                    ? 'Sin listas. Crea el primer ítem arriba.'
                    : 'Ningún ítem coincide con los filtros.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 text-xs text-slate-500">
        <p>
          <strong>Cómo actualizar listas (operación diaria):</strong> Sheet{' '}
          <code>SIAC_LISTAS_MAESTRAS</code> → menú GAS <strong>SIAC → Cargar listas Call Center
          (inspección) → Firestore</strong> (escribe Sheet + publica), o{' '}
          <strong>Publicar listas → Firestore</strong> si ya editó filas a mano. También este panel
          (botón + Lista / Cargar listas Call Center).
        </p>
        <p>
          Geografía (departamento / municipio / distrito + lat/lng): botón{' '}
          <strong>Cargar geografía SV</strong> en este panel, o menú Sheet{' '}
          <strong>SIAC → Cargar geografía SV (distritos) → Firestore</strong>. Categorías{' '}
          <code>DEPARTAMENTO</code>, <code>MUNICIPIO</code>, <code>DISTRITO</code>.
        </p>
        <p>
          Motivos de consulta Call Center: botón <strong>Cargar motivos 130</strong> (
          <code>LIST_MOTIV</code>). No son servicios STT; se recortan por Dirección del trámite
          salvo denuncia, inspección u orientación laboral.
        </p>
        <p>
          <code>npm run seed:atus-listas</code> es solo para TI/CI (Service Account o Actions). No es
          el flujo del agente ni del administrador de catálogo.
        </p>
        <p>
          Catálogo STT: hoja <code>SERVICIOS</code> + menú <strong>Publicar servicios</strong> (F1.2
          · puente <code>tramiteCod</code> ↔ <code>LIST_TRAM</code>).
        </p>
      </div>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo ítem de lista" onClick={startCreate}>
          + Lista
        </button>
      ) : null}
    </div>
  )
}
