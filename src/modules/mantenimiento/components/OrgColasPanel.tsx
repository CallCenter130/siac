import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import type { Cola, OrgUnidad, Sede, SedeServicio, Servicio, SiacDevice } from '@/types/siac'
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
  tvsEnSede,
  tvsEnZona,
  zonaLabelOf,
} from '../lib/tvAnuncio'
import { EstadoLabel } from './EstadoLabel'
import { OrgTreeEditor } from './OrgTreeEditor'

type OrgColasPanelProps = {
  sedes: Sede[]
  devices: SiacDevice[]
  canWrite: boolean
  currentEmail?: string
}

export function OrgColasPanel({ sedes, devices, canWrite, currentEmail }: OrgColasPanelProps) {
  const [sedeId, setSedeId] = useState(
    sedes.find((s) => s.sedeId === 'SS-CENTRAL')?.sedeId || sedes[0]?.sedeId || ''
  )
  const confirm = useConfirm()
  const org = useOrgCatalog()
  const op = useSedeOperativa(sedeId)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const [colaNombre, setColaNombre] = useState('')
  const [colaPrefijo, setColaPrefijo] = useState('')
  const [colaModo, setColaModo] = useState<Cola['modoAtencion']>('VENTANILLA')
  const [colaEdificio, setColaEdificio] = useState('')
  const [colaNivel, setColaNivel] = useState('')
  /** null = aún no responde; true = hay TV en zona; false = usar TV vinculada */
  const [hayTvZona, setHayTvZona] = useState<boolean | null>(null)
  const [tvAnuncioId, setTvAnuncioId] = useState('')
  const [lastColaId, setLastColaId] = useState<string | null>(null)
  const [editingColaId, setEditingColaId] = useState<string | null>(null)

  const [dispServicio, setDispServicio] = useState('')
  const [dispCola, setDispCola] = useState('')
  const [editingDisp, setEditingDisp] = useState(false)
  const [showColaForm, setShowColaForm] = useState(false)
  const [showDispForm, setShowDispForm] = useState(false)
  const [subTab, setSubTab] = useState<'organizacion' | 'colas' | 'disposicion'>('organizacion')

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

  const sedeNombre = useMemo(
    () => sedes.find((s) => s.sedeId === sedeId)?.nombre || sedeId || '—',
    [sedes, sedeId]
  )

  useEffect(() => {
    setShowColaForm(false)
    setShowDispForm(false)
    setEditingColaId(null)
    setEditingDisp(false)
  }, [sedeId, subTab])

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
    setColaModo('VENTANILLA')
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
    setColaModo('VENTANILLA')
    setLastColaId(null)
    setShowColaForm(true)
    setMsg(null)
    requestAnimationFrame(() => {
      document.getElementById('cola-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function startEditCola(c: Cola) {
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
            ['organizacion', '1. Organización'],
            ['colas', '2. Colas'],
            ['disposicion', '3. Disposición'],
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
          <span className="siac-field-label">Sede en trabajo</span>
          <select
            className="min-w-[14rem] rounded border border-slate-300 bg-white px-2 py-1.5 font-medium"
            value={sedeId}
            onChange={(e) => setSedeId(e.target.value)}
          >
            {sedes.map((s) => (
              <option key={s.sedeId} value={s.sedeId}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <p className="pb-1.5 text-sm text-slate-600">
          Trabajando en: <strong className="text-mtps-navy">{sedeNombre}</strong>
        </p>
        <button type="button" className="pb-1.5 text-sm font-semibold text-mtps-navy hover:underline" onClick={reloadAll}>
          Actualizar
        </button>
      </div>

      {subTab === 'organizacion' ? (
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

      {subTab === 'colas' ? (
      <section className="space-y-4">
        <h2 className="siac-section-title">Colas · {sedeNombre}</h2>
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
              if (ed && nv && hayTvZona === null) {
                setMsg('Indica si existe TV en ese edificio y nivel')
                return
              }
              if (hayTvZona === true && tvsZona.length === 0 && !tvAnuncioId) {
                setMsg(
                  'No hay TV registrada en esa zona. Regístrala en Dispositivos o elige «No» y una TV vinculada de respaldo'
                )
                return
              }
              if (hayTvZona === false && !tvAnuncioId) {
                setMsg('Elige la TV existente vinculada donde se anunciará')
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
                      ? tvAnuncioId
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
                <input
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  placeholder="ej. Atención CSSO"
                  value={colaNombre}
                  onChange={(e) => setColaNombre(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="text-sm sm:col-span-2 lg:col-span-1">
                <span className="siac-field-label">Prefijo</span>
                <input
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
                <span className="siac-field-label">Modo</span>
                <select
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={colaModo}
                  onChange={(e) => setColaModo(e.target.value as Cola['modoAtencion'])}
                  disabled={busy}
                >
                  <option value="VENTANILLA">VENTANILLA</option>
                  <option value="COLAB_INTEGRAL">COLAB_INTEGRAL</option>
                  <option value="MIXTO">MIXTO</option>
                </select>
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
                    <input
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
                    <input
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
                      <input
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
                      <input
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
                  </div>

                  {hayTvZona === true ? (
                    <div className="space-y-1">
                      {tvsZona.length > 0 ? (
                        <label className="block text-sm">
                          <span className="siac-field-label">TV de la zona</span>
                          <select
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
                          No hay TV registrada en esa zona. Ve a <strong>Dispositivos</strong>,
                          crea la TV con el mismo edificio/nivel y vuelve; o elige «No» y una TV
                          de respaldo.
                        </p>
                      )}
                    </div>
                  ) : null}

                  {hayTvZona === false ? (
                    <label className="block text-sm">
                      <span className="siac-field-label">TV vinculada (respaldo)</span>
                      <select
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
                          No hay TVs en la sede. Registra una en Dispositivos primero.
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
                  <td className="px-3 py-2">{c.modoAtencion}</td>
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
                  <td colSpan={canWrite ? 7 : 6} className="px-3 py-3 text-slate-500">
                    Sin colas para esta sede.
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
              <select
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
              <select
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
                  <td colSpan={canWrite ? 5 : 4} className="px-3 py-3 text-slate-500">
                    Sin disposición en esta sede.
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

      {canWrite && subTab === 'colas' ? (
        <button
          type="button"
          className="siac-fab"
          title="Nueva cola"
          onClick={openColaForm}
        >
          + Cola
        </button>
      ) : null}
      {canWrite && subTab === 'disposicion' ? (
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
