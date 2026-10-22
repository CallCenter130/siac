import { useEffect, useMemo, useState } from 'react'
import { deviceAbsoluteLink, DEVICE_GATE_ENABLED } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type { AlcanceKiosco, AlcanceTv, Cola, DeviceTipo, Sede, SiacDevice } from '@/types/siac'
import { fetchColasBySede } from '../api/catalog'
import { deleteDevice, upsertDevice } from '../api/usersDevices'
import { nextDeviceCode } from '../lib/ids'
import { normalizarMacInventario } from '../lib/macInventario'
import { tvsEnZona, zonaLabelOf } from '../lib/tvAnuncio'
import { EstadoLabel } from './EstadoLabel'

type DispositivosPanelProps = {
  sedes: Sede[]
  devices: SiacDevice[]
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function DispositivosPanel({
  sedes,
  devices,
  loading,
  error,
  canWrite,
  currentEmail,
  onReload,
}: DispositivosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [tipo, setTipo] = useState<DeviceTipo>('TV')
  const [etiqueta, setEtiqueta] = useState('')
  const [mac, setMac] = useState('')
  const [sedeId, setSedeId] = useState(sedes[0]?.sedeId || '')
  const [colaIds, setColaIds] = useState<string[]>([])
  const [edificio, setEdificio] = useState('')
  const [nivel, setNivel] = useState('')
  const [alcanceKiosco, setAlcanceKiosco] = useState<AlcanceKiosco>('SEDE')
  const [alcanceTv, setAlcanceTv] = useState<AlcanceTv>('ZONA')
  const [colas, setColas] = useState<Cola[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingCode, setEditingCode] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const confirm = useConfirm()

  useEffect(() => {
    if (!sedeId) {
      setColas([])
      return
    }
    let cancelled = false
    fetchColasBySede(sedeId)
      .then((c) => {
        if (!cancelled) {
          setColas(c)
          setColaIds((prev) => prev.filter((id) => c.some((x) => x.colaId === id)))
        }
      })
      .catch(() => {
        if (!cancelled) setColas([])
      })
    return () => {
      cancelled = true
    }
  }, [sedeId])

  const sorted = useMemo(
    () => devices.slice().sort((a, b) => a.deviceCode.localeCompare(b.deviceCode)),
    [devices]
  )

  const sedeNombre = useMemo(() => {
    const m = new Map(sedes.map((s) => [s.sedeId, s.nombre]))
    return (id: string) => m.get(id) || id || '—'
  }, [sedes])

  const colaNombres = useMemo(() => {
    const m = new Map(colas.map((c) => [c.colaId, c.nombre]))
    return (d: SiacDevice) => {
      const ids = d.colaIds?.length ? d.colaIds : d.colaId ? [d.colaId] : []
      if (!ids.length) return '—'
      return ids.map((id) => m.get(id) || id).join(', ')
    }
  }, [colas])

  const tvsMismaZona = useMemo(
    () =>
      tipo === 'TV' && edificio.trim() && nivel.trim()
        ? tvsEnZona(devices, sedeId, edificio, nivel).filter((d) => d.deviceId !== editingId)
        : [],
    [tipo, devices, sedeId, edificio, nivel, editingId]
  )

  const colasMismaZona = useMemo(
    () =>
      edificio.trim() && nivel.trim()
        ? colas.filter(
            (c) =>
              (c.edificio || '').trim() === edificio.trim() &&
              (c.nivel || '').trim() === nivel.trim()
          )
        : [],
    [colas, edificio, nivel]
  )

  function toggleCola(id: string) {
    setColaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function resetForm() {
    setEditingId(null)
    setEditingCode(null)
    setTipo('TV')
    setEtiqueta('')
    setMac('')
    setColaIds([])
    setEdificio('')
    setNivel('')
    setAlcanceKiosco('SEDE')
    setAlcanceTv('ZONA')
    setShowForm(false)
  }

  function startCreate() {
    setEditingId(null)
    setEditingCode(null)
    setTipo('TV')
    setEtiqueta('')
    setMac('')
    setColaIds([])
    setEdificio('')
    setNivel('')
    setAlcanceKiosco('SEDE')
    setAlcanceTv('ZONA')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('dispositivo-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(d: SiacDevice) {
    setEditingId(d.deviceId)
    setEditingCode(d.deviceCode)
    setTipo(d.tipo)
    setEtiqueta(d.etiqueta)
    setMac(d.macInventario || '')
    setSedeId(d.sedeId)
    setColaIds(d.colaIds?.length ? [...d.colaIds] : d.colaId ? [d.colaId] : [])
    setEdificio(d.edificio || '')
    setNivel(d.nivel || '')
    setAlcanceKiosco(d.alcanceKiosco || 'SEDE')
    setAlcanceTv(
      d.alcanceTv ||
        ((d.edificio || '').trim() && (d.nivel || '').trim() ? 'ZONA' : 'RECEPCION')
    )
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('dispositivo-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
    try {
      if (!etiqueta.trim()) throw new Error('Etiqueta requerida')
      if (!sedeId) throw new Error('Elige sede')
      const ed = edificio.trim()
      const nv = nivel.trim()
      if ((ed && !nv) || (!ed && nv)) {
        throw new Error('Indica edificio y nivel juntos, o déjalos vacíos')
      }
      if (tipo === 'TV' && alcanceTv === 'ZONA' && (!ed || !nv)) {
        throw new Error('TV de zona: indica edificio y nivel de la sala')
      }
      if (tipo === 'KIOSCO' && alcanceKiosco === 'ZONA' && (!ed || !nv)) {
        throw new Error('Kiosco alcance ZONA requiere edificio y nivel')
      }
      if (tipo === 'KIOSCO' && alcanceKiosco === 'COLA' && colaIds.length === 0) {
        throw new Error('Kiosco alcance COLA: elige al menos una cola')
      }
      let macNorm = ''
      if (tipo === 'TV') {
        macNorm = normalizarMacInventario(mac)
        if (!macNorm) {
          throw new Error(
            'TV: indica la MAC de la PC o mini-PC que abre /tv (ej. AA:BB:CC:DD:EE:FF). El navegador no puede leerla sola; TI la registra aquí para inventario y auditoría.'
          )
        }
      } else if (mac.trim()) {
        macNorm = normalizarMacInventario(mac)
        if (!macNorm) {
          throw new Error('MAC inválida. Use 12 dígitos hex (con : o - opcional).')
        }
      }
      const code =
        editingCode ||
        nextDeviceCode(
          tipo,
          sedeId,
          etiqueta,
          devices.map((d) => d.deviceCode)
        )
      const tvRecepcion = tipo === 'TV' && alcanceTv === 'RECEPCION'
      const edSave = tvRecepcion ? '' : ed
      const nvSave = tvRecepcion ? '' : nv
      const zonaLabel = zonaLabelOf(edSave, nvSave)
      const existing = editingId ? devices.find((d) => d.deviceId === editingId) : undefined
      const kioscoColas = tipo === 'KIOSCO' && alcanceKiosco === 'COLA' ? colaIds : []
      await run(async () => {
        await upsertDevice(
          {
            deviceId: editingId || code,
            deviceCode: code,
            tipo,
            macInventario: macNorm,
            sedeId,
            colaId: kioscoColas[0],
            colaIds: kioscoColas.length ? kioscoColas : undefined,
            etiqueta: etiqueta.trim(),
            activo: existing ? existing.activo !== false : true,
            edificio: edSave || undefined,
            nivel: nvSave || undefined,
            zonaLabel: zonaLabel || undefined,
            alcanceKiosco: tipo === 'KIOSCO' ? alcanceKiosco : undefined,
            alcanceTv: tipo === 'TV' ? alcanceTv : undefined,
          },
          currentEmail
        )
        const hint =
          tipo === 'TV' && tvRecepcion
            ? ' · Recepción: anuncia todas las colas de la sede (con destino en locución)'
            : tipo === 'TV' && edSave && nvSave
              ? tvsMismaZona.length
                ? ` · Ya había TV en ${zonaLabel}`
                : colasMismaZona.length
                  ? ` · Colas en esa zona usarán esta TV (configura anuncio en Colas si hace falta)`
                  : ` · Zona ${zonaLabel} lista — vincula anuncio desde Colas`
              : ''
        setMsg(`Guardado. Código: ${code}${hint}`)
        resetForm()
      })
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    }
  }

  async function setActivo(d: SiacDevice, activo: boolean) {
    await run(async () => {
      await upsertDevice({ ...d, activo }, currentEmail)
    })
  }

  async function remove(d: SiacDevice) {
    const ok = await confirm(
      `¿Eliminar el dispositivo «${d.etiqueta}» (${d.deviceCode})?\nEl enlace dejará de resolver.`,
      { title: 'Eliminar dispositivo', confirmLabel: 'Eliminar', danger: true }
    )
    if (!ok) return
    await run(async () => {
      await deleteDevice(d.deviceId, currentEmail)
      if (editingId === d.deviceId) resetForm()
    })
  }

  async function copyLink(d: SiacDevice) {
    const url = deviceAbsoluteLink(d.tipo, d.deviceCode)
    try {
      await navigator.clipboard.writeText(url)
      setMsg(`Link copiado: ${url}`)
    } catch {
      setMsg(url)
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Cargando dispositivos…</p>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Dispositivos</h2>
          <p className="text-sm font-medium text-slate-600">
            TV / Kiosco · {devices.length} · vínculo <code>?d=</code>
            {DEVICE_GATE_ENABLED ? ' · gate ON (prod)' : ' · gate off (solo desarrollo)'}
          </p>
          <p className="mt-1 max-w-3xl text-xs text-slate-500">
            Cada pantalla TV = la <strong>PC o mini-PC</strong> que abre Chrome en{' '}
            <code>/tv</code>, registrada como tipo TV con <strong>MAC obligatoria</strong> (inventario
            TI). En producción el gate exige el link <code>?d=CODIGO</code>; la MAC no se valida en
            el navegador — complemente con VLAN/WiFi por MAC en red.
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
          id="dispositivo-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editingId ? 'Editar dispositivo' : 'Nuevo dispositivo'}
            </p>
            <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
              Cerrar
            </button>
          </div>
          {editingCode ? (
            <p className="text-[11px] text-slate-500">
              Código link (fijo): <code>{editingCode}</code>
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Tipo</span>
              <select id="dispositivospanel-tipo" name="dispositivospanel-tipo"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as DeviceTipo)}
                disabled={busy}
              >
                <option value="TV">TV</option>
                <option value="KIOSCO">KIOSCO</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Etiqueta</span>
              <input id="dispositivospanel-etiqueta" name="dispositivospanel-etiqueta"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="ej. TV sala 1"
                value={etiqueta}
                onChange={(e) => setEtiqueta(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">
                MAC inventario{tipo === 'TV' ? ' (obligatoria)' : ''}
              </span>
              <input id="dispositivospanel-mac" name="dispositivospanel-mac"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                placeholder={tipo === 'TV' ? 'AA:BB:CC:DD:EE:FF' : 'Opcional'}
                value={mac}
                onChange={(e) => setMac(e.target.value)}
                disabled={busy}
                required={tipo === 'TV'}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Sede</span>
              <select id="dispositivospanel-sedeid" name="dispositivospanel-sedeid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                disabled={busy}
              >
                {sedes.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Edificio</span>
              <input id="dispositivospanel-edificio" name="dispositivospanel-edificio"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="2"
                value={edificio}
                onChange={(e) => setEdificio(e.target.value)}
                disabled={busy || (tipo === 'TV' && alcanceTv === 'RECEPCION')}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nivel</span>
              <input id="dispositivospanel-nivel" name="dispositivospanel-nivel"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="1"
                value={nivel}
                onChange={(e) => setNivel(e.target.value)}
                disabled={busy || (tipo === 'TV' && alcanceTv === 'RECEPCION')}
              />
            </label>
            {tipo === 'TV' ? (
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Alcance de anuncio</span>
                <select id="dispositivospanel-alcancetv" name="dispositivospanel-alcancetv"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={alcanceTv}
                  onChange={(e) => {
                    const v = e.target.value as AlcanceTv
                    setAlcanceTv(v)
                    if (v === 'RECEPCION') {
                      setEdificio('')
                      setNivel('')
                    }
                  }}
                  disabled={busy}
                >
                  <option value="RECEPCION">Recepción (todas las colas de la sede)</option>
                  <option value="ZONA">Zona (edificio + nivel)</option>
                </select>
              </label>
            ) : null}
            {tipo === 'KIOSCO' ? (
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Alcance menú</span>
                <select id="dispositivospanel-alcancekiosco" name="dispositivospanel-alcancekiosco"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={alcanceKiosco}
                  onChange={(e) => {
                    const v = e.target.value as AlcanceKiosco
                    setAlcanceKiosco(v)
                    if (v !== 'COLA') setColaIds([])
                  }}
                  disabled={busy}
                >
                  <option value="SEDE">SEDE (entrada / campus)</option>
                  <option value="ZONA">ZONA (edificio+nivel)</option>
                  <option value="COLA">COLA (una o más colas)</option>
                </select>
              </label>
            ) : null}
          </div>

          {tipo === 'TV' ? (
            <p className="rounded border border-mtps-line bg-mtps-paper px-3 py-2 text-xs text-mtps-ink/80">
              {alcanceTv === 'RECEPCION' ? (
                <>
                  <strong>Recepción / lobby:</strong> escucha todas las colas de la sede y locuta con
                  destino (edificio · nivel). Ideal para usuarios desorientados. Las TVs de zona
                  siguen anunciando solo su sala. Video en <strong>Identidad → Medios</strong>.
                </>
              ) : (
                <>
                  La TV se ubica por <strong>sede + edificio + nivel</strong>. El anuncio de cada cola
                  se configura en <strong>Organización → Colas</strong>. Video en{' '}
                  <strong>Identidad → Medios (TV)</strong>.
                </>
              )}
            </p>
          ) : null}

          {tipo === 'KIOSCO' && alcanceKiosco === 'COLA' ? (
            <fieldset>
              <legend className="siac-field-label">Colas del menú (multiselección)</legend>
              <div className="flex max-h-36 flex-wrap gap-3 overflow-y-auto rounded border border-slate-200 bg-white p-2">
                {colas.map((c) => (
                  <label key={c.colaId} className="inline-flex items-center gap-1.5 text-sm">
                    <input id={`dispositivospanel-colaid-${c.colaId}`} name={`dispositivospanel-colaid-${c.colaId}`}
                      type="checkbox"
                      checked={colaIds.includes(c.colaId)}
                      onChange={() => toggleCola(c.colaId)}
                      disabled={busy}
                    />
                    {c.nombre} ({c.prefijoTicket})
                  </label>
                ))}
                {colas.length === 0 ? (
                  <p className="text-xs text-amber-800">No hay colas en esta sede. Créalas en Colas.</p>
                ) : null}
              </div>
            </fieldset>
          ) : null}

          {tipo === 'TV' && edificio.trim() && nivel.trim() ? (
            <p className="rounded border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs text-sky-950">
              {tvsMismaZona.length > 0 ? (
                <>
                  Ya hay TV en esta zona:{' '}
                  <strong>{tvsMismaZona.map((t) => t.etiqueta).join(', ')}</strong>.
                </>
              ) : (
                <>
                  No hay otra TV en edificio {edificio.trim()} nivel {nivel.trim()}.
                  {colasMismaZona.length
                    ? ` Colas en esa zona: ${colasMismaZona.map((c) => c.nombre).join(', ')}.`
                    : ''}
                </>
              )}
            </p>
          ) : null}

          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingId ? 'Guardar cambios' : 'Guardar dispositivo'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Tipo</th>
              <th className="px-3 py-2">Etiqueta</th>
                <th className="px-3 py-2">Sede</th>
                <th className="px-3 py-2">Alcance / Colas</th>
                <th className="px-3 py-2">Zona</th>
              <th className="px-3 py-2">MAC</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <tr key={d.deviceId} className="border-t border-slate-100">
                <td className="px-3 py-2 font-mono text-xs">{d.deviceCode}</td>
                <td className="px-3 py-2">{d.tipo}</td>
                <td className="px-3 py-2">{d.etiqueta}</td>
                <td className="px-3 py-2 text-xs">{sedeNombre(d.sedeId)}</td>
                <td className="px-3 py-2 text-xs text-slate-600">
                  {d.tipo === 'KIOSCO' ? (
                    <>
                      <span className="font-medium">{d.alcanceKiosco || 'SEDE'}</span>
                      {d.alcanceKiosco === 'COLA' ? (
                        <div className="text-slate-500">{colaNombres(d)}</div>
                      ) : null}
                    </>
                  ) : d.alcanceTv === 'RECEPCION' ||
                    (!(d.edificio || '').trim() || !(d.nivel || '').trim()) ? (
                    <span className="font-medium text-mtps-navy">Recepción</span>
                  ) : (
                    <span className="text-slate-600">Zona</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-slate-600">
                  {d.alcanceTv === 'RECEPCION'
                    ? 'Toda la sede'
                    : d.zonaLabel || zonaLabelOf(d.edificio, d.nivel) || '—'}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{d.macInventario || '—'}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={d.activo} />
                </td>
                <td className="space-x-2 whitespace-nowrap px-3 py-2">
                  <button
                    type="button"
                    className="text-xs text-mtps-navy hover:underline"
                    onClick={() => void copyLink(d)}
                  >
                    Copiar link
                  </button>
                  {canWrite ? (
                    <>
                      <button
                        type="button"
                        className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => startEdit(d)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void setActivo(d, !d.activo)}
                      >
                        {d.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        className="text-xs text-red-700 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void remove(d)}
                      >
                        Eliminar
                      </button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-3 text-slate-500">
                  Sin dispositivos. Crea el primero arriba.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nuevo dispositivo" onClick={startCreate}>
          + Dispositivo
        </button>
      ) : null}
    </div>
  )
}
