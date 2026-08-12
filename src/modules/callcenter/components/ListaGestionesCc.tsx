import { useCallback, useEffect, useState } from 'react'
import {
  actualizarEstadoGestionCc,
  fetchGestionesCcAgente,
  type GestionCcDoc,
} from '../api/gestionesCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'

type Props = {
  agenteEmail: string
  refreshToken?: number
}

export function ListaGestionesCc({ agenteEmail, refreshToken = 0 }: Props) {
  const { opciones: estadosCierre } = useEstadosCierreCc()
  const [items, setItems] = useState<GestionCcDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      setItems(await fetchGestionesCcAgente(agenteEmail, 40))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [agenteEmail])

  useEffect(() => {
    void load()
  }, [load, refreshToken])

  async function onEstado(g: GestionCcDoc, estado: string) {
    setBusyId(g.gestionId)
    setErr(null)
    try {
      await actualizarEstadoGestionCc(g.gestionId, estado, agenteEmail)
      await load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando gestiones…</p>
  }

  return (
    <div className="space-y-3">
      {err ? <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p> : null}
      {items.length === 0 ? (
        <p className="border border-dashed border-mtps-line bg-white px-4 py-6 text-sm text-slate-500">
          Aún no hay gestiones registradas por usted hoy.
        </p>
      ) : (
        <ul className="divide-y divide-mtps-line border border-mtps-line bg-white">
          {items.map((g) => (
            <li key={g.gestionId} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-mtps-navy">
                  {g.tipoServicio} · {g.canal}
                </p>
                <p className="text-xs text-slate-500">
                  {g.registradoEn.slice(0, 19).replace('T', ' ')}
                </p>
              </div>
              <p className="text-xs text-slate-600">
                {g.keyAtus}
                {g.casoId ? ` · ${g.casoId}` : ''}
                {g.prioridad === 'URGENTE' ? ' · URGENTE' : ''}
              </p>
              <p className="line-clamp-2 text-sm text-mtps-ink/90">{g.comentarioUsuario}</p>
              <label className="text-xs text-slate-600">
                Estado
                <select
                  className="ml-2 rounded border border-slate-300 bg-white px-2 py-1"
                  value={g.estado || 'ABIERTA'}
                  disabled={busyId === g.gestionId}
                  onChange={(e) => void onEstado(g, e.target.value)}
                >
                  {estadosCierre.map((s) => (
                    <option key={s.codigo} value={s.codigo}>
                      {s.label}
                    </option>
                  ))}
                  {/* Si la gestión tiene un código ya no visible, mantenerlo en el select */}
                  {g.estado && !estadosCierre.some((s) => s.codigo === g.estado) ? (
                    <option value={g.estado}>{g.estado}</option>
                  ) : null}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
