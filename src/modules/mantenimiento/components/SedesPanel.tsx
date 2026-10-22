import { useState } from 'react'
import type { Sede, SedeTipo } from '@/types/siac'
import { upsertSede } from '../api/catalog'
import { EstadoLabel } from './EstadoLabel'

const TIPO_LABEL: Record<SedeTipo, string> = {
  CENTRAL: 'Central',
  REGIONAL: 'Regional',
  DEPARTAMENTAL: 'Departamental',
}

const TIPO_CLASS: Record<SedeTipo, string> = {
  CENTRAL: 'bg-emerald-100 text-emerald-800',
  REGIONAL: 'bg-sky-100 text-sky-800',
  DEPARTAMENTAL: 'bg-slate-100 text-slate-700',
}

type SedesPanelProps = {
  sedes: Sede[]
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function SedesPanel({ sedes, loading, error, canWrite, currentEmail, onReload }: SedesPanelProps) {
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [sedeId, setSedeId] = useState('')
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<SedeTipo>('REGIONAL')
  const [departamentoGeo, setDepartamentoGeo] = useState('')
  const [orden, setOrden] = useState('')
  const [latitud, setLatitud] = useState('')
  const [longitud, setLongitud] = useState('')
  const [radioMetros, setRadioMetros] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  function resetForm() {
    setShowForm(false)
    setEditingId(null)
    setSedeId('')
    setNombre('')
    setTipo('REGIONAL')
    setDepartamentoGeo('')
    setOrden('')
    setLatitud('')
    setLongitud('')
    setRadioMetros('')
  }

  function startCreate() {
    setEditingId(null)
    setSedeId('')
    setNombre('')
    setTipo('REGIONAL')
    setDepartamentoGeo('')
    setOrden(String((sedes.reduce((m, s) => Math.max(m, s.orden || 0), 0) || 0) + 1))
    setLatitud('')
    setLongitud('')
    setRadioMetros('')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('sede-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(s: Sede) {
    setEditingId(s.sedeId)
    setSedeId(s.sedeId)
    setNombre(s.nombre)
    setTipo(s.tipo)
    setDepartamentoGeo(s.departamentoGeo || '')
    setOrden(s.orden != null ? String(s.orden) : '')
    setLatitud(s.latitud != null ? String(s.latitud) : '')
    setLongitud(s.longitud != null ? String(s.longitud) : '')
    setRadioMetros(s.radioMetros != null ? String(s.radioMetros) : '')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('sede-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      const id = (editingId || sedeId).trim().toUpperCase()
      if (!id) throw new Error('Código de sede requerido (ej. SS-CENTRAL)')
      if (!nombre.trim()) throw new Error('Nombre requerido')
      const existing = sedes.find((s) => s.sedeId === id)
      const lat = latitud.trim() === '' ? undefined : Number(latitud)
      const lng = longitud.trim() === '' ? undefined : Number(longitud)
      const radio = radioMetros.trim() === '' ? undefined : Number(radioMetros)
      if (latitud.trim() && !Number.isFinite(lat)) throw new Error('Latitud inválida')
      if (longitud.trim() && !Number.isFinite(lng)) throw new Error('Longitud inválida')
      if ((lat != null && lng == null) || (lat == null && lng != null)) {
        throw new Error('Indique latitud y longitud juntas, o déjelas vacías')
      }
      if (radioMetros.trim() && (!Number.isFinite(radio) || (radio ?? 0) <= 0)) {
        throw new Error('Radio inválido (metros)')
      }
      await upsertSede(
        {
          sedeId: id,
          tipo,
          nombre: nombre.trim(),
          activo: existing ? existing.activo !== false : true,
          departamentoGeo: departamentoGeo.trim() || undefined,
          orden: orden.trim() === '' ? undefined : Number(orden),
          latitud: lat,
          longitud: lng,
          radioMetros: radio,
        },
        currentEmail
      )
      resetForm()
      onReload()
      setMsg('Sede guardada')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar sede')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActivo(s: Sede) {
    setBusy(true)
    setMsg(null)
    try {
      await upsertSede({ ...s, activo: !s.activo }, currentEmail)
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar estado')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando sedes…</p>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Sedes</h2>
          <p className="text-sm font-medium text-slate-600">{sedes.length} registros</p>
          <p className="mt-1 max-w-3xl text-xs text-slate-500">
            Latitud/longitud (WGS84) validan ubicación aproximada en TV/Kiosco vía GPS del navegador.
            Radio opcional en metros; si falta, se usa default según tipo de sede.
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
          id="sede-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editingId ? 'Editar sede' : 'Nueva sede'}
            </p>
            <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Código</span>
              <input id="sedespanel-sedeid" name="sedespanel-sedeid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                placeholder="SS-…"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value.toUpperCase())}
                disabled={busy || !!editingId}
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Nombre</span>
              <input id="sedespanel-nombre" name="sedespanel-nombre"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Nombre de la sede"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Tipo</span>
              <select id="sedespanel-tipo" name="sedespanel-tipo"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as SedeTipo)}
                disabled={busy}
              >
                <option value="CENTRAL">Central</option>
                <option value="REGIONAL">Regional</option>
                <option value="DEPARTAMENTAL">Departamental</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Depto. geográfico</span>
              <input id="sedespanel-departamentogeo" name="sedespanel-departamentogeo"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Opcional"
                value={departamentoGeo}
                onChange={(e) => setDepartamentoGeo(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Orden</span>
              <input id="sedespanel-orden" name="sedespanel-orden"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                type="number"
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Latitud (GPS)</span>
              <input id="sedespanel-latitud" name="sedespanel-latitud"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                placeholder="13.7942"
                value={latitud}
                onChange={(e) => setLatitud(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Longitud (GPS)</span>
              <input id="sedespanel-longitud" name="sedespanel-longitud"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                placeholder="-89.1890"
                value={longitud}
                onChange={(e) => setLongitud(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Radio GPS (m)</span>
              <input id="sedespanel-radiometros" name="sedespanel-radiometros"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                type="number"
                placeholder="1500 central"
                value={radioMetros}
                onChange={(e) => setRadioMetros(e.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingId ? 'Guardar cambios' : 'Guardar sede'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Nombre</th>
              <th className="px-3 py-2 font-medium">Tipo</th>
              <th className="px-3 py-2 font-medium">Depto.</th>
              <th className="px-3 py-2 font-medium">Orden</th>
              <th className="px-3 py-2 font-medium">GPS</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {canWrite ? <th className="px-3 py-2 font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {sedes.map((s) => (
              <tr key={s.sedeId} className="border-t border-slate-100">
                <td className="px-3 py-2 font-mono text-xs">{s.sedeId}</td>
                <td className="px-3 py-2">{s.nombre}</td>
                <td className="px-3 py-2">
                  <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${TIPO_CLASS[s.tipo]}`}>
                    {TIPO_LABEL[s.tipo]}
                  </span>
                </td>
                <td className="px-3 py-2 text-slate-600">{s.departamentoGeo || '—'}</td>
                <td className="px-3 py-2">{s.orden ?? '—'}</td>
                <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                  {s.latitud != null && s.longitud != null
                    ? `${s.latitud}, ${s.longitud}${s.radioMetros ? ` · ${s.radioMetros}m` : ''}`
                    : '—'}
                </td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={s.activo} />
                </td>
                {canWrite ? (
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => startEdit(s)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void toggleActivo(s)}
                    >
                      {s.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {sedes.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} className="px-3 py-3 text-slate-500">
                  Sin sedes. Usa el botón flotante para crear la primera.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <button type="button" className="siac-fab" title="Nueva sede" onClick={startCreate}>
          + Sede
        </button>
      ) : null}
    </div>
  )
}
