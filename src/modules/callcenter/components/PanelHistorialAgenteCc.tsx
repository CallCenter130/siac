import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { canAccessBuzonesCc, useAuth } from '@/core'
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { conteoCeroBuzon } from '../lib/buzonDiaCc'
import {
  emailDocKey,
  etiquetaFechaRanking,
  rankingGestionesDia,
} from '../lib/gestionesDiaCc'
import type { BuzonDiaCc } from '../api/buzonDiaCc'
import type { KpiAgenteLiveCc } from '../hooks/useKpiAgenteLiveCc'
import { TarjetaKpiAgenteCc } from './TarjetaKpiAgenteCc'
import { ModalLlamadasSinFormularioCc } from './ModalLlamadasSinFormularioCc'
import { fechaSvHoy, type LlamadaDiaCc } from '../api/llamadasDiaCc'
import { listarCorreccionesPendientesDeColaboradorCc } from '../api/correccionesCalidadCc'
import { correccionVencida, type CorreccionCalidad } from '../lib/correccionesCalidadCc'
import { ModalCorreccionesCalidadCc } from './ModalCorreccionesCalidadCc'

type Props = {
  agenteEmail: string
  refreshToken?: number
  buzonDia?: BuzonDiaCc | null
  kpi: KpiAgenteLiveCc
  /** Carga una llamada sin formulario en el formulario de captura. Sin esto el aviso es solo informativo. */
  onRegistrarLlamada?: (llamada: LlamadaDiaCc) => void
  /** Hay una llamada en curso (no se carga otra hasta que termine). */
  llamadaEnCurso?: boolean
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
      <span className="mt-0.5 max-w-full text-center text-[9px] font-semibold uppercase leading-tight tracking-wide opacity-75">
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

function tonoCount(count: number, max: number): string {
  if (max <= 0) return 'bg-emerald-50 text-emerald-950'
  const r = count / max
  if (r >= 0.85) return 'bg-emerald-700 text-white'
  if (r >= 0.55) return 'bg-emerald-500 text-white'
  if (r >= 0.3) return 'bg-emerald-200 text-emerald-950'
  return 'bg-emerald-50 text-emerald-950'
}

/**
 * Columna derecha — métricas del día (llamadas + correos si CORREO_CC) y ranking de gestiones.
 */
export function PanelHistorialAgenteCc({
  agenteEmail,
  refreshToken,
  buzonDia,
  kpi,
  onRegistrarLlamada,
  llamadaEnCurso = false,
}: Props) {
  const auth = useAuth()
  // Nombre propio según registro (perfil); respaldo: usuario del correo.
  const nombrePropio = agenteEmail
    ? resolverNombreColaborador({
        email: agenteEmail,
        nombreGuardado: [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' '),
      })
    : ''
  const [modalSinForm, setModalSinForm] = useState(false)
  const [correcciones, setCorrecciones] = useState<CorreccionCalidad[]>([])
  const [modalCorr, setModalCorr] = useState(false)
  const showCorreos = canAccessBuzonesCc(auth.profile?.roles)
  const { ranking, rankingErr, resumenLlamadas, hoy } = kpi
  const cero = conteoCeroBuzon()
  const pend = buzonDia?.pendientes ?? cero
  const yo = agenteEmail.trim().toLowerCase()

  const filas = useMemo(() => rankingGestionesDia(ranking.porAgente), [ranking.porAgente])
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const maxCount = filas[0]?.count ?? 0
  const fechaLabel = etiquetaFechaRanking(hoy)

  // Sin lecturas extra: usa el ranking y el resumen de llamadas que ya están suscritos.
  const yoRanking = ranking.porAgente[emailDocKey(yo)]
  const formulariosLlamada = yoRanking
    ? typeof yoRanking.llamadas === 'number'
      ? yoRanking.llamadas
      : Math.max(0, (yoRanking.count || 0) - (yoRanking.correos || 0))
    : 0
  // Cada llamada contestada se empareja con su formulario (por id de llamada o, si no hay, por
  // teléfono y hora); las que sobran son las pendientes. Sin lecturas extra.
  const pendientes = kpi.llamadasSinFormulario

  // Correcciones que la supervisión pidió a partir de la evaluación de calidad: una sola lectura propia
  // al abrir, al refrescar y cada 5 minutos.
  const cargarCorrecciones = useCallback(async () => {
    if (!yo) return
    try {
      setCorrecciones(await listarCorreccionesPendientesDeColaboradorCc(yo))
    } catch {
      // Sin permiso o sin reglas desplegadas: el aviso simplemente no aparece.
    }
  }, [yo])
  useEffect(() => {
    void cargarCorrecciones()
    const id = window.setInterval(() => void cargarCorrecciones(), 5 * 60_000)
    return () => window.clearInterval(id)
  }, [cargarCorrecciones, refreshToken])
  const hoyCorr = fechaSvHoy()
  const correccionesVencidas = correcciones.filter((c) => correccionVencida(c, hoyCorr)).length
  const yoNombre = auth.profile ? [auth.profile.nombres, auth.profile.apellidos].filter(Boolean).join(' ').trim().toUpperCase() : ''
  const llamadasSinFormulario = pendientes.length

  return (
    <div className="flex h-full min-h-0 flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-2.5 py-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Hoy
        </p>
        <p className="truncate font-mono text-[10px] text-slate-500">
          {nombrePropio || '—'} · {hoy}
        </p>
      </div>

      <TarjetaKpiAgenteCc kpi={kpi} variant="panel" />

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
        <Tile label="Llamadas recibidas" value={resumenLlamadas.contestadas} tone="ok" />
        <Tile label="No contestadas" value={resumenLlamadas.noContestadas} tone="warn" />
        <Tile label="Perdidas" value={resumenLlamadas.perdidas} tone="bad" />
      </Section>
      {llamadasSinFormulario > 0 ? (
        <div className="mx-2 mt-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] leading-snug text-amber-950">
          {llamadasSinFormulario === 1
            ? '1 llamada sin formulario'
            : `${llamadasSinFormulario} llamadas sin formulario`}
          <span className="block text-amber-900/80">
            Recibidas {resumenLlamadas.contestadas} · formularios de llamada {formulariosLlamada}
          </span>
          {onRegistrarLlamada ? (
            <button
              type="button"
              onClick={() => setModalSinForm(true)}
              className="mt-1 rounded border border-amber-400 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950 hover:bg-amber-100"
            >
              Ver y registrar
            </button>
          ) : null}
        </div>
      ) : null}
      {correcciones.length > 0 ? (
        <div className="mx-2 mt-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] leading-snug text-rose-950">
          {correcciones.length === 1 ? '1 corrección pedida por calidad' : `${correcciones.length} correcciones pedidas por calidad`}
          {correccionesVencidas > 0 ? <span className="block text-rose-900/80">{correccionesVencidas} con el plazo vencido</span> : null}
          <button
            type="button"
            onClick={() => setModalCorr(true)}
            className="mt-1 rounded border border-rose-400 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-950 hover:bg-rose-100"
          >
            Ver y corregir
          </button>
        </div>
      ) : null}
      {modalCorr ? (
        <ModalCorreccionesCalidadCc
          correcciones={correcciones}
          hoy={hoyCorr}
          actorEmail={yo}
          actorNombre={yoNombre || yo.split('@')[0].toUpperCase()}
          onCambio={() => void cargarCorrecciones()}
          onCerrar={() => setModalCorr(false)}
        />
      ) : null}
      {modalSinForm && onRegistrarLlamada ? (
        <ModalLlamadasSinFormularioCc
          llamadas={pendientes}
          bloqueadoPorLlamadaActiva={llamadaEnCurso}
          onRegistrar={(l) => {
            setModalSinForm(false)
            onRegistrarLlamada(l)
          }}
          onCerrar={() => setModalSinForm(false)}
        />
      ) : null}

      <div className="mt-3 flex min-h-0 flex-1 flex-col px-2 pt-1">
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
          Ranking diario
        </p>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-mtps-line">
          <div className="flex items-center justify-between gap-2 bg-mtps-navy px-2.5 py-1.5 text-white">
            <p className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wide">
              Formularios registrados · {fechaLabel}
            </p>
            <p className="shrink-0 text-lg font-bold tabular-nums leading-none">{ranking.total}</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {rankingErr ? (
              <p className="border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-900">
                {rankingErr}
              </p>
            ) : filas.length === 0 ? (
              <p className="px-2 py-2 text-[11px] leading-snug text-slate-500">
                Sin formularios del equipo hoy. El total y el ranking suben al guardar cada formulario.
              </p>
            ) : (
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-white text-[9px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="w-6 px-1.5 py-1 font-semibold">#</th>
                  <th className="px-1 py-1 font-semibold">Colaborador</th>
                  <th className="w-16 px-1.5 py-1 text-right font-semibold">Formularios</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((row, i) => {
                  const esYo = row.email === yo
                  return (
                    <tr
                      key={row.email}
                      className={`border-b border-mtps-line/70 ${
                        esYo ? 'bg-mtps-mist/50 font-semibold' : ''
                      }`}
                    >
                      <td className="px-1.5 py-1 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="max-w-0 truncate px-1 py-1 uppercase text-mtps-ink" title={nombreColaborador({ email: row.email, nombreGuardado: row.nombre })}>
                        {nombreColaborador({ email: row.email, nombreGuardado: row.nombre })}
                      </td>
                      <td className="px-1 py-0.5 text-right">
                        <span
                          className={`inline-block min-w-[2.25rem] rounded px-1.5 py-0.5 text-center text-[12px] font-bold tabular-nums ${tonoCount(row.count, maxCount)}`}
                        >
                          {row.count}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
