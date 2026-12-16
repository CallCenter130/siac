import { useCallback, useEffect, useState } from 'react'
import {
  buzonesApiConfigured,
  correoToPrefill,
  detalleCorreoBuzonesCc,
  listCorreosBuzonesCc,
  syncCorreosBuzonesCc,
  type CorreoBuzonItem,
  type FiltroBuzonCc,
} from '../lib/buzonesCcApi'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'

type Props = {
  agenteEmail: string
  filtro: FiltroBuzonCc
  onFiltroChange: (f: FiltroBuzonCc) => void
  onAtender: (prefill: PrefillCorreoCc) => void
  onConteoPendientes?: (c: {
    filtro: FiltroBuzonCc
    total: number
    asesoria: number
    sugerencias: number
  }) => void
}

const TABS: { id: FiltroBuzonCc; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'asesoria', label: 'Asesoría laboral' },
  { id: 'sugerencias', label: 'Sugerencias' },
]

/**
 * Bandeja nativa SIAC — General / Asesoría laboral / Sugerencias.
 */
export function PanelBuzonesCc({
  agenteEmail,
  filtro,
  onFiltroChange,
  onAtender,
  onConteoPendientes,
}: Props) {
  const [rows, setRows] = useState<CorreoBuzonItem[]>([])
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [cuenta, setCuenta] = useState('asesorialaboral@mtps.gob.sv')
  const [gmailOk, setGmailOk] = useState<boolean | null>(null)
  const [selected, setSelected] = useState<CorreoBuzonItem | null>(null)
  const [detalleBusy, setDetalleBusy] = useState(false)
  const configured = buzonesApiConfigured()

  useEffect(() => {
    let cancel = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (cancel) return
        const c = String(cfg.gmailCuentaBuzones || '').trim().toLowerCase()
        if (c) setCuenta(c)
      })
      .catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [])

  const load = useCallback(
    async (mode: 'list' | 'sync') => {
      if (!agenteEmail.trim()) {
        setErr('Sin correo de agente')
        return
      }
      if (!configured) {
        setErr('Falta VITE_SIAC_GAS_URL en el entorno (reinicie npm run dev tras editar .env).')
        return
      }
      setErr(null)
      setMsg(null)
      if (mode === 'sync') setSyncing(true)
      else setLoading(true)
      try {
        const res =
          mode === 'sync'
            ? await syncCorreosBuzonesCc({ agenteEmail, filtro })
            : await listCorreosBuzonesCc({ agenteEmail, filtro })
        if (res.gmailCuenta) setCuenta(res.gmailCuenta)
        if (typeof res.gmailOk === 'boolean') setGmailOk(res.gmailOk)
        if (!res.success) {
          setErr(res.message || 'No se pudo cargar la bandeja')
          setRows([])
          return
        }
        const data = Array.isArray(res.data) ? res.data : []
        setRows(data)
        const asesoria =
          typeof res.asesoria === 'number'
            ? res.asesoria
            : data.filter((r) => r.buzonBadge === 'asesoria').length
        const sugerencias =
          typeof res.sugerencias === 'number'
            ? res.sugerencias
            : data.filter((r) => r.buzonBadge === 'sugerencias').length
        onConteoPendientes?.({
          filtro,
          total: typeof res.total === 'number' ? res.total : data.length,
          asesoria,
          sugerencias,
        })
        const bits = [
          res.total != null
            ? typeof res.totalReal === 'number' && res.totalReal > res.total
              ? `${res.total} de ${res.totalReal} pendientes`
              : `${typeof res.totalReal === 'number' ? res.totalReal : res.total} pendientes`
            : null,
          res.fromCache ? 'caché' : null,
          res.message || null,
        ].filter(Boolean)
        setMsg(bits.join(' · ') || null)
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : 'Error de red')
        setRows([])
      } finally {
        setLoading(false)
        setSyncing(false)
      }
    },
    [agenteEmail, filtro, configured, onConteoPendientes]
  )

  useEffect(() => {
    void load('list')
  }, [load])

  async function abrirYAtender(item: CorreoBuzonItem) {
    setDetalleBusy(true)
    setErr(null)
    try {
      const det = await detalleCorreoBuzonesCc({
        agenteEmail,
        correoId: item.id,
      })
      const full = det.success && det.data ? det.data : item
      setSelected(full)
      onAtender(correoToPrefill(full))
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo abrir el correo')
      onAtender(correoToPrefill(item))
    } finally {
      setDetalleBusy(false)
    }
  }

  if (!configured) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
        <p className="text-sm font-semibold text-mtps-navy">Bandeja no vinculada</p>
        <p className="max-w-sm text-[11px] leading-relaxed text-slate-500">
          En <code className="rounded bg-slate-100 px-1">.env</code> debe existir{' '}
          <code className="rounded bg-slate-100 px-1">VITE_SIAC_GAS_URL</code> y reiniciar{' '}
          <code className="rounded bg-slate-100 px-1">npm run dev</code>. En producción, el secret
          del workflow de Hosting.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-mtps-line px-2 py-1.5 text-[11px] text-slate-500">
        <span className="min-w-0 truncate font-semibold" title={cuenta}>
          {cuenta}
          {gmailOk === false ? (
            <span className="ml-1 font-normal text-amber-700">(Gmail mal desplegado)</span>
          ) : null}
        </span>
        <button
          type="button"
          disabled={syncing || loading}
          className="shrink-0 text-mtps-navy underline disabled:opacity-50"
          onClick={() => void load('sync')}
        >
          {syncing ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      <div className="space-y-2 border-b border-mtps-line px-2 py-2">
        <div className="flex gap-1">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`flex-1 rounded border px-1 py-1.5 text-[10px] font-medium leading-tight ${
                filtro === id
                  ? 'border-mtps-navy bg-mtps-navy text-white'
                  : 'border-mtps-line bg-white text-slate-600'
              }`}
              onClick={() => onFiltroChange(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[10px] leading-snug text-slate-500">
          {filtro === 'general'
            ? 'Todos los no leídos de la bandeja institucional.'
            : filtro === 'asesoria'
              ? 'Correos con etiqueta Asesoría laboral.'
              : 'Correos del buzón de sugerencias.'}{' '}
          Pulse un correo para atenderlo en el formulario.
        </p>
      </div>

      {err ? (
        <p className="border-b border-amber-200 bg-amber-50 px-2 py-2 text-[11px] text-amber-950">{err}</p>
      ) : null}
      {msg && !err ? (
        <p className="border-b border-mtps-line/60 px-2 py-1 text-[10px] text-slate-500">{msg}</p>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && !rows.length ? (
          <p className="p-4 text-center text-sm text-slate-500">Cargando…</p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-center text-sm text-slate-500">Sin correos en esta vista.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/70">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={detalleBusy}
                  onClick={() => void abrirYAtender(r)}
                  className={`w-full px-2 py-2.5 text-left hover:bg-mtps-mist/50 disabled:opacity-60 ${
                    selected?.id === r.id ? 'bg-mtps-mist/70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-1 text-xs font-semibold text-mtps-navy">
                      {r.asunto || '(sin asunto)'}
                    </p>
                    <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                      {r.buzonBadge === 'asesoria'
                        ? 'Asesoría'
                        : r.buzonBadge === 'sugerencias'
                          ? 'Sugerencias'
                          : 'General'}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-600">{r.de || '—'}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-500">{r.resumen || ''}</p>
                  <p className="mt-1 text-[9px] text-slate-400">
                    {r.fecha || '—'}
                    <span className="ml-2 font-semibold text-mtps-navy">Atender →</span>
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
