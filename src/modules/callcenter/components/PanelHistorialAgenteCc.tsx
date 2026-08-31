import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { canAccessBuzonesCc, useAuth } from '@/core'
import { fetchGestionesCcAgente, type GestionCcDoc } from '../api/gestionesCc'
import {
  fechaSvHoy,
  fetchLlamadasDiaAgente,
  resumirLlamadasDia,
  type ResumenLlamadasDiaCc,
} from '../api/llamadasDiaCc'
import { resumirLlamadasDia, type ResumenLlamadasDiaCc } from '../api/llamadasDiaCc'
import { conteoCeroBuzon } from '../lib/buzonDiaCc'
import type { BuzonDiaCc } from '../api/buzonDiaCc'

type Props = {
  agenteEmail: string
  refreshToken?: number
  buzonDia?: BuzonDiaCc | null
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

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

function Tile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: Tone
}) {
  const tones: Record<Tone, string> = {
    ok: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-950',
    warn: 'border-amber-200/80 bg-amber-50/90 text-amber-950',
    bad: 'border-rose-200/80 bg-rose-50/90 text-rose-950',
    info: 'border-sky-200/80 bg-sky-50/90 text-sky-950',
    neutral: 'border-mtps-line bg-mtps-mist/40 text-mtps-ink',
  }
  return (
    <div
      className={`flex min-w-0 flex-col items-center justify-center rounded border px-1 py-1 ${tones[tone]}`}
    >
      <span className="text-sm font-bold tabular-nums leading-none sm:text-base">{value}</span>
      <span className="mt-0.5 max-w-full truncate text-center text-[9px] font-semibold uppercase leading-tight tracking-wide opacity-75">
        {label}
      </span>
    </div>
  )
}

function Section({
  title,
  children,
  cols,
}: {
  title: string
  children: ReactNode
  cols: 3 | 6
}) {
  return (
    <div className="border-b border-mtps-line px-2 py-1.5">
      <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
        {title}
      </p>
      <div
        className={`grid gap-1 ${cols === 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3'}`}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Columna derecha — métricas del día (llamadas + correos si CORREO_CC) y lista.
 */
export function PanelHistorialAgenteCc({
  agenteEmail,
  refreshToken = 0,
  buzonDia,
}: Props) {
  const auth = useAuth()
  const showCorreos = canAccessBuzonesCc(auth.profile?.roles)
  const [items, setItems] = useState<GestionCcDoc[]>([])
  const [resumenLlamadas, setResumenLlamadas] = useState<ResumenLlamadasDiaCc>({
    contestadas: 0,
    noContestadas: 0,
    perdidas: 0,
    total: 0,
  })
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const hoy = fechaSvHoy()
  const cero = conteoCeroBuzon()
  const pend = buzonDia?.pendientes ?? cero

  const load = useCallback(async () => {
    if (!agenteEmail.trim()) {
      setItems([])
      setResumenLlamadas({ contestadas: 0, noContestadas: 0, perdidas: 0, total: 0 })
      return
    }
    setLoading(true)
    setErr(null)
    try {
      const [all, llamadas] = await Promise.all([
        fetchGestionesCcAgente(agenteEmail, 80),
        fetchLlamadasDiaAgente(agenteEmail, hoy, 100).catch(() => []),
      ])
      const delDia = all.filter((g) => fechaDeRegistro(g.registradoEn) === hoy)
      setItems(delDia)
      setResumenLlamadas(resumirLlamadasDia(llamadas))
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
    <div className="flex h-full min-h-0 flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-2.5 py-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Hoy
        </p>
        <p className="truncate font-mono text-[10px] text-slate-500">
          {agenteEmail || '—'} · {hoy}
        </p>
      </div>

      {showCorreos ? (
        <div className="border-b border-mtps-line px-2 py-1.5">
          <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
            Correos · recibidos (inicio)
          </p>
          <div className="grid grid-cols-3 gap-1">
            <Tile label="Total" value={(buzonDia?.carga ?? cero).total} tone="info" />
            <Tile label="Asesoría" value={(buzonDia?.carga ?? cero).asesoria} tone="neutral" />
            <Tile label="Buzón" value={(buzonDia?.carga ?? cero).buzon} tone="neutral" />
          </div>
          <p className="mb-1 mt-2 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
            Correos · gestionados
          </p>
          <div className="grid grid-cols-3 gap-1">
            <Tile label="Total" value={(buzonDia?.gestionados ?? cero).total} tone="ok" />
            <Tile label="Asesoría" value={(buzonDia?.gestionados ?? cero).asesoria} tone="ok" />
            <Tile label="Buzón" value={(buzonDia?.gestionados ?? cero).buzon} tone="ok" />
          </div>
          <p className="mt-1.5 text-[9px] leading-snug text-slate-500">
            Pendiente {pend.total} · Asesoría {pend.asesoria} · Buzón {pend.buzon}
            {buzonDia?.nuevos
              ? ` · Nuevos hoy ${buzonDia.nuevos.total} · Acarreo ${buzonDia.acarreo.total}`
              : ''}
          </p>
        </div>
      ) : null}

      <Section title="Llamadas" cols={3}>
        <Tile label="Contestó" value={resumenLlamadas.contestadas} tone="ok" />
        <Tile label="No cont." value={resumenLlamadas.noContestadas} tone="warn" />
        <Tile label="Perdidas" value={resumenLlamadas.perdidas} tone="bad" />
      </Section>

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {loading ? (
          <p className="px-1 text-[11px] text-slate-500">Cargando…</p>
        ) : err ? (
          <p className="border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-900">
            {err}
          </p>
        ) : ordenados.length === 0 ? (
          <p className="px-1 py-2 text-[11px] leading-snug text-slate-500">
            Sin gestiones capturadas hoy. La fila de arriba es la carga al abrir el buzón
            (se congela para el reporte). La de abajo sube al finalizar captura.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {ordenados.map((g) => (
              <li
                key={g.gestionId}
                className="rounded border border-mtps-line/80 bg-mtps-mist/15 px-2 py-1.5 text-[11px]"
              >
                <p className="font-semibold leading-snug text-mtps-navy">
                  {g.tipoServicio}
                  {g.prioridad === 'URGENTE' ? ' · Urgente' : ''}
                </p>
                <p className="text-[10px] text-slate-500">
                  {g.estado}
                  {g.subcanal ? ` · ${g.subcanal}` : g.canal ? ` · ${g.canal}` : ''}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-mtps-ink/85">
                  {g.comentarioUsuario}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
