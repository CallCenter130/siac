import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchGestionesCcAgente, type GestionCcDoc } from '../api/gestionesCc'
import {
  fechaSvHoy,
  fetchLlamadasDiaAgente,
  resumirLlamadasDia,
  type ResumenLlamadasDiaCc,
} from '../api/llamadasDiaCc'

type Props = {
  agenteEmail: string
  refreshToken?: number
}

function fechaDeRegistro(iso: string): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/El_Salvador',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'ok' | 'warn' | 'bad' | 'neutral'
}) {
  const tones = {
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    warn: 'border-amber-200 bg-amber-50 text-amber-950',
    bad: 'border-red-200 bg-red-50 text-red-950',
    neutral: 'border-slate-200 bg-slate-50 text-slate-800',
  }
  return (
    <div className={`rounded-md border px-2 py-1.5 text-center ${tones[tone]}`}>
      <p className="text-lg font-bold tabular-nums leading-none">{value}</p>
      <p className="mt-0.5 text-[9px] font-semibold uppercase leading-tight tracking-wide opacity-80">
        {label}
      </p>
    </div>
  )
}

/**
 * Columna derecha — mini dashboard de llamadas + gestiones del día (SV).
 */
export function PanelHistorialAgenteCc({ agenteEmail, refreshToken = 0 }: Props) {
  const [items, setItems] = useState<GestionCcDoc[]>([])
  const [resumen, setResumen] = useState<ResumenLlamadasDiaCc>({
    contestadas: 0,
    noContestadas: 0,
    perdidas: 0,
    total: 0,
  })
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const hoy = fechaSvHoy()

  const load = useCallback(async () => {
    if (!agenteEmail.trim()) {
      setItems([])
      setResumen({ contestadas: 0, noContestadas: 0, perdidas: 0, total: 0 })
      return
    }
    setLoading(true)
    setErr(null)
    try {
      const [all, llamadas] = await Promise.all([
        fetchGestionesCcAgente(agenteEmail, 60),
        fetchLlamadasDiaAgente(agenteEmail, hoy, 100).catch(() => []),
      ])
      setItems(all.filter((g) => fechaDeRegistro(g.registradoEn) === hoy))
      setResumen(resumirLlamadasDia(llamadas))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [agenteEmail, hoy])

  useEffect(() => {
    void load()
  }, [load, refreshToken])

  const ordenados = useMemo(
    () =>
      items
        .slice()
        .sort((a, b) => String(b.registradoEn).localeCompare(String(a.registradoEn))),
    [items]
  )

  return (
    <div className="flex h-full flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
          Mis registros (hoy)
        </p>
        <p className="truncate font-mono text-[11px] text-slate-500">
          {agenteEmail || '—'} · {hoy}
        </p>
      </div>

      <div className="border-b border-mtps-line px-2 py-2">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Llamadas de hoy
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <StatCard label="Contestó" value={resumen.contestadas} tone="ok" />
          <StatCard label="No contestó" value={resumen.noContestadas} tone="warn" />
          <StatCard label="Perdidas" value={resumen.perdidas} tone="bad" />
        </div>
        <p className="mt-1.5 text-[9px] leading-snug text-slate-500">
          Según duración y si marcó «Atendiendo» / finalizó gestión. Total cerradas:{' '}
          {resumen.total} · Gestiones: {ordenados.length}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading ? (
          <p className="text-xs text-slate-500">Cargando…</p>
        ) : err ? (
          <p className="border border-red-200 bg-red-50 px-2 py-2 text-xs text-red-900">{err}</p>
        ) : ordenados.length === 0 ? (
          <div className="space-y-2 px-1 py-3 text-xs text-slate-600">
            <p className="font-medium text-slate-700">
              Aún no hay gestiones registradas por usted hoy.
            </p>
            <p className="leading-relaxed text-slate-500">
              El mini dashboard de llamadas se actualiza al colgar (bridge o Fin llamada). Las
              gestiones aparecen al pulsar <strong>Finalizar gestión</strong>.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {ordenados.map((g) => (
              <li
                key={g.gestionId}
                className="rounded border border-mtps-line bg-mtps-mist/20 px-2 py-2 text-xs"
              >
                <p className="font-semibold text-mtps-navy">
                  {g.tipoServicio}
                  {g.prioridad === 'URGENTE' ? ' · URGENTE' : ''}
                </p>
                <p className="text-slate-500">
                  {g.estado} · {g.canal}
                  {g.subcanal ? ` · ${g.subcanal}` : ''}
                </p>
                <p className="font-mono text-[10px] text-slate-500">{g.keyAtus}</p>
                <p className="text-slate-500">
                  {g.registradoEn.slice(0, 16).replace('T', ' ')}
                </p>
                <p className="mt-1 line-clamp-2 text-mtps-ink/90">{g.comentarioUsuario}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
