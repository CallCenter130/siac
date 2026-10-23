import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { HistorialLectura } from '@/modules/shared-ui/HistorialLectura'
import {
  actualizarEstadoGestionCc,
  fetchGestionesCcAgente,
  type GestionCcDoc,
} from '../api/gestionesCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'
import {
  correoToPrefill,
  detalleCorreoBuzonesCc,
} from '../lib/buzonesCcApi'

type Props = {
  agenteEmail: string
  refreshToken?: number
  onAtenderCorreo?: (prefill: PrefillCorreoCc) => void
}

export function ListaGestionesCc({
  agenteEmail,
  refreshToken = 0,
  onAtenderCorreo,
}: Props) {
  const auth = useAuth()
  const { opciones: estadosCierre } = useEstadosCierreCc()
  const [verId, setVerId] = useState<string | null>(null)
  const [items, setItems] = useState<GestionCcDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [abrirBusyId, setAbrirBusyId] = useState<string | null>(null)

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

  async function onAbrirCorreo(g: GestionCcDoc) {
    if (!g.emailThreadId) return
    if (!onAtenderCorreo) return
    setAbrirBusyId(g.gestionId)
    setErr(null)
    try {
      const det = await detalleCorreoBuzonesCc({
        agenteEmail,
        correoId: g.emailThreadId,
      })
      if (det.success && det.data) onAtenderCorreo(correoToPrefill(det.data))
      else onAtenderCorreo({ emailThreadId: g.emailThreadId })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setAbrirBusyId(null)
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
                <select id={`listagestionescc-abierta-${g.gestionId}`} name={`listagestionescc-abierta-${g.gestionId}`}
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
              {g.emailThreadId ? (
                <button
                  type="button"
                  className="ml-3 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  disabled={abrirBusyId === g.gestionId}
                  onClick={() => void onAbrirCorreo(g)}
                >
                  Abrir correo
                </button>
              ) : null}
              <button type="button" className="ml-3 text-[11px] underline" onClick={() => setVerId(verId === g.gestionId ? null : g.gestionId)}>
                Historial
              </button>
              {verId === g.gestionId ? (
                <>
                  <HistorialLectura coleccion="gestiones" docId={g.gestionId} roles={auth.profile?.roles || []} />
                  {g.casoId ? (
                    <HistorialLectura coleccion="casos" docId={g.casoId} roles={auth.profile?.roles || []} />
                  ) : null}
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
