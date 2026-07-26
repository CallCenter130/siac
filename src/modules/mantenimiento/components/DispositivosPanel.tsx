import { useEffect, useMemo, useState } from 'react'
import { deviceAbsoluteLink } from '@/core'
import type { Cola, DeviceTipo, Sede, SiacDevice } from '@/types/siac'
import { fetchColasBySede } from '../api/catalog'
import { upsertDevice } from '../api/usersDevices'
import { EstadoLabel } from './EstadoLabel'

type DispositivosPanelProps = {
  sedes: Sede[]
  devices: SiacDevice[]
  loading: boolean
  error: string | null
  canWrite: boolean
  onReload: () => void
}

export function DispositivosPanel({
  sedes,
  devices,
  loading,
  error,
  canWrite,
  onReload,
}: DispositivosPanelProps) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [deviceCode, setDeviceCode] = useState('')
  const [tipo, setTipo] = useState<DeviceTipo>('TV')
  const [etiqueta, setEtiqueta] = useState('')
  const [mac, setMac] = useState('')
  const [sedeId, setSedeId] = useState(sedes[0]?.sedeId || '')
  const [colaId, setColaId] = useState('')
  const [colas, setColas] = useState<Cola[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)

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
          setColaId((prev) => (c.some((x) => x.colaId === prev) ? prev : c[0]?.colaId || ''))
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

  function startEdit(d: SiacDevice) {
    setEditingId(d.deviceId)
    setDeviceCode(d.deviceCode)
    setTipo(d.tipo)
    setEtiqueta(d.etiqueta)
    setMac(d.macInventario || '')
    setSedeId(d.sedeId)
    setColaId(d.colaId)
    setMsg(null)
  }

  function resetForm() {
    setEditingId(null)
    setDeviceCode('')
    setTipo('TV')
    setEtiqueta('')
    setMac('')
  }

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      const code = deviceCode.trim().toUpperCase()
      await upsertDevice({
        deviceId: editingId || code,
        deviceCode: code,
        tipo,
        macInventario: mac,
        sedeId,
        colaId,
        etiqueta: etiqueta.trim() || code,
        activo: true,
      })
      resetForm()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  async function setActivo(d: SiacDevice, activo: boolean) {
    setBusy(true)
    setMsg(null)
    try {
      await upsertDevice({ ...d, activo })
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar estado')
    } finally {
      setBusy(false)
    }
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
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm text-slate-600">
          TV / Kiosco · sin login · gate por <code>?d=</code> desactivado hasta preprod
        </p>
        <button type="button" onClick={onReload} className="text-sm text-emerald-700 hover:underline">
          Actualizar
        </button>
      </div>
      {msg ? <p className="text-sm text-slate-700">{msg}</p> : null}

      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Tipo</th>
              <th className="px-3 py-2">Etiqueta</th>
              <th className="px-3 py-2">Sede / Cola</th>
              <th className="px-3 py-2">MAC inv.</th>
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
                <td className="px-3 py-2 text-xs">
                  {d.sedeId} / {d.colaId || '—'}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{d.macInventario || '—'}</td>
                <td className="px-3 py-2">
                  <EstadoLabel activo={d.activo} />
                </td>
                <td className="space-x-2 whitespace-nowrap px-3 py-2">
                  <button
                    type="button"
                    className="text-emerald-700 hover:underline"
                    onClick={() => void copyLink(d)}
                  >
                    Copiar link
                  </button>
                  {canWrite ? (
                    <>
                      <button
                        type="button"
                        className="text-emerald-700 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => startEdit(d)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-slate-600 hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void setActivo(d, !d.activo)}
                      >
                        {d.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-3 text-slate-500">
                  Sin dispositivos. Alta abajo; el link quedará libre hasta preproducción.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <form
          className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <p className="w-full text-xs font-medium text-slate-600">
            {editingId ? 'Editar dispositivo' : 'Alta dispositivo'}
          </p>
          <input
            className="rounded border border-slate-300 px-2 py-1 font-mono text-xs"
            placeholder="TV-SS-A-01"
            value={deviceCode}
            onChange={(e) => setDeviceCode(e.target.value)}
            disabled={busy || !!editingId}
            required
          />
          <select
            className="rounded border border-slate-300 px-2 py-1"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as DeviceTipo)}
            disabled={busy}
          >
            <option value="TV">TV</option>
            <option value="KIOSCO">KIOSCO</option>
          </select>
          <input
            className="min-w-[8rem] rounded border border-slate-300 px-2 py-1"
            placeholder="Etiqueta"
            value={etiqueta}
            onChange={(e) => setEtiqueta(e.target.value)}
            disabled={busy}
          />
          <input
            className="min-w-[8rem] rounded border border-slate-300 px-2 py-1 font-mono text-xs"
            placeholder="MAC inventario"
            value={mac}
            onChange={(e) => setMac(e.target.value)}
            disabled={busy}
          />
          <select
            className="rounded border border-slate-300 px-2 py-1"
            value={sedeId}
            onChange={(e) => setSedeId(e.target.value)}
            disabled={busy}
          >
            {sedes.map((s) => (
              <option key={s.sedeId} value={s.sedeId}>
                {s.sedeId}
              </option>
            ))}
          </select>
          <select
            className="rounded border border-slate-300 px-2 py-1"
            value={colaId}
            onChange={(e) => setColaId(e.target.value)}
            disabled={busy}
          >
            <option value="">Cola…</option>
            {colas.map((c) => (
              <option key={c.colaId} value={c.colaId}>
                {c.colaId}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-800 disabled:opacity-50"
            disabled={busy}
          >
            Guardar
          </button>
          {editingId ? (
            <button type="button" className="text-slate-600 underline" onClick={resetForm}>
              Cancelar
            </button>
          ) : null}
        </form>
      ) : null}
    </div>
  )
}
