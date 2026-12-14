import { useCatalogoPausasCc } from '@/modules/pausas/hooks/useConfigPausas'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useEffect, useMemo, useState } from 'react'
import { fechaSvHoy } from '../api/llamadasDiaCc'
import { fetchPausasRangoAgenteCc } from '../api/pausasCc'
import {
  clampFechaNoFutura,
  clasesBadgeAuthPausaCc,
  desplazarFechaYmd,
  duracionMostradaPausaFila,
  fechasEntreYmd,
  fmtFechaYmdLargaSv,
  puedeAvanzarFecha,
  rangoUltimosNDias,
  textoFinPausaFila,
  textoInicioPausaFila,
} from '../lib/misPausasCc'
import {
  bolsaDeRegistroCc,
  textoBolsaFraccionCc,
  clasesBadgePausaCc,
  etiquetaAutorizacionPausaCc,
  fmtDuracionSeg,
  getDefinicionPausaCc,
  resumirPausasCc,
  type PausaRegistroCc,
} from '../lib/pausasCc'

type ModoVista = 'dia' | 'semana'

type Props = {
  agenteEmail: string
  /** Pausas de hoy ya suscritas en el escritorio: se reutilizan si la vista es el día actual. */
  pausasHoy: PausaRegistroCc[]
  onCerrar: () => void
}

/**
 * Historial personal de pausas del colaborador. Por defecto muestra el día de hoy
 * (hora de El Salvador) y permite consultar días anteriores o los últimos 7 días.
 */
export function ModalMisPausasCc({ agenteEmail, pausasHoy, onCerrar }: Props) {
  // Quien autorizó se muestra con su nombre registrado (respaldo: usuario del correo).
  const { directorio: dirNombres } = useDirectorioNombresColaboradores()
  useCatalogoPausasCc()
  const hoy = fechaSvHoy()
  const [modo, setModo] = useState<ModoVista>('dia')
  const [fecha, setFecha] = useState(hoy)
  const [rows, setRows] = useState<PausaRegistroCc[]>(pausasHoy)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const rango = useMemo(() => {
    if (modo === 'semana') return rangoUltimosNDias(hoy, 7)
    const dia = clampFechaNoFutura(fecha, hoy)
    return { desde: dia, hasta: dia }
  }, [modo, fecha, hoy])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCerrar])

  useEffect(() => {
    const hayAbiertas = rows.some((r) => !r.endedAt && r.authEstado !== 'PENDIENTE')
    if (!hayAbiertas) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [rows])

  useEffect(() => {
    const esHoyUnDia = modo === 'dia' && rango.desde === hoy && rango.hasta === hoy
    if (esHoyUnDia) {
      setRows(pausasHoy)
      setBusy(false)
      setErr(null)
      return
    }
    let cancel = false
    setBusy(true)
    const fechas = fechasEntreYmd(rango.desde, rango.hasta)
    void fetchPausasRangoAgenteCc(agenteEmail, fechas)
      .then((lista) => {
        if (cancel) return
        setRows(lista)
        setErr(null)
        setNowMs(Date.now())
      })
      .catch((e) => {
        if (cancel) return
        setErr(e instanceof Error ? e.message : 'No se pudieron cargar las pausas.')
      })
      .finally(() => {
        if (!cancel) setBusy(false)
      })
    return () => {
      cancel = true
    }
  }, [agenteEmail, modo, rango.desde, rango.hasta, hoy, pausasHoy])

  const resumen = useMemo(() => resumirPausasCc(rows, nowMs), [rows, nowMs])

  function irADia(ymd: string) {
    setModo('dia')
    setFecha(clampFechaNoFutura(ymd, hoy))
  }

  const tituloPeriodo =
    modo === 'semana'
      ? `Últimos 7 días (${rango.desde} al ${rango.hasta})`
      : rango.desde === hoy
        ? `Hoy · ${fmtFechaYmdLargaSv(rango.desde)}`
        : fmtFechaYmdLargaSv(rango.desde)

  const filasPorFecha = useMemo(() => {
    const map = new Map<string, PausaRegistroCc[]>()
    for (const r of rows) {
      const k = r.fecha || rango.desde
      const prev = map.get(k) ?? []
      prev.push(r)
      map.set(k, prev)
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [rows, rango.desde])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-mis-pausas-cc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded border border-mtps-line bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-mtps-line bg-mtps-navy px-4 py-3 text-white">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
              Call Center 130 · Historial del colaborador
            </p>
            <h2 id="titulo-modal-mis-pausas-cc" className="font-display text-base font-bold">
              Mis pausas
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-white/80">{tituloPeriodo}</p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="shrink-0 rounded px-2 py-1 text-xs font-semibold text-white/80 hover:bg-white/15 hover:text-white"
          >
            Cerrar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-mtps-line bg-mtps-mist/50 px-4 py-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Día anterior"
              aria-label="Día anterior"
              onClick={() => irADia(desplazarFechaYmd(rango.desde, -1))}
              className="rounded border border-mtps-line bg-white px-2 py-1 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist"
            >
              ←
            </button>
            <input
              type="date"
              value={fecha}
              max={hoy}
              aria-label="Elegir fecha"
              onChange={(e) => {
                const v = e.target.value
                if (v) irADia(v)
              }}
              className="rounded border border-mtps-line bg-white px-2 py-1 text-xs text-mtps-navy"
            />
            <button
              type="button"
              title="Día siguiente"
              aria-label="Día siguiente"
              disabled={!puedeAvanzarFecha(modo === 'dia' ? fecha : rango.hasta, hoy)}
              onClick={() => irADia(desplazarFechaYmd(modo === 'dia' ? fecha : rango.hasta, 1))}
              className="rounded border border-mtps-line bg-white px-2 py-1 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:cursor-not-allowed disabled:opacity-40"
            >
              →
            </button>
          </div>
          <button
            type="button"
            onClick={() => irADia(hoy)}
            className={`rounded border px-2.5 py-1 text-xs font-semibold ${
              modo === 'dia' && fecha === hoy
                ? 'border-mtps-navy bg-mtps-navy text-white'
                : 'border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist'
            }`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setModo('semana')}
            className={`rounded border px-2.5 py-1 text-xs font-semibold ${
              modo === 'semana'
                ? 'border-mtps-navy bg-mtps-navy text-white'
                : 'border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist'
            }`}
          >
            Últimos 7 días
          </button>
          {busy ? (
            <span className="text-[11px] text-slate-500">Cargando…</span>
          ) : (
            <span className="text-[11px] text-slate-500">
              {rows.length} registro{rows.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {err ? (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
              {err}
            </p>
          ) : null}

          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ResumenChip
              label={modo === 'semana' ? 'Total del período' : 'Total del día'}
              valor={fmtDuracionSeg(resumen.tiempoTotalSeg)}
            />
            <ResumenChip label="Pausas" valor={String(resumen.pausasBloqueantes)} />
            <ResumenChip label="Correo / Buzón" valor={String(resumen.calificaciones)} />
            <ResumenChip
              label="En curso"
              valor={String(resumen.enCurso)}
              énfasis={resumen.enCurso > 0}
            />
          </section>

          {resumen.porTipo.length > 0 ? (
            <section>
              <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/75">
                Totales por tipo
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {resumen.porTipo.map((t) => (
                  <span
                    key={t.tipo}
                    className="inline-flex items-center gap-1.5 rounded border border-mtps-line bg-mtps-mist/60 px-2 py-1 text-[11px] text-mtps-navy"
                  >
                    <span className="font-semibold">{t.label}</span>
                    <span className="tabular-nums text-slate-600">
                      {t.cantidad} · {fmtDuracionSeg(t.tiempoTotalSeg)}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          {rows.length === 0 && !busy ? (
            <p className="rounded border border-dashed border-mtps-line px-3 py-6 text-center text-sm text-slate-500">
              {modo === 'dia' && fecha === hoy
                ? 'Aún no registras pausas ni estados de calificación hoy.'
                : 'No hay pausas en el período seleccionado.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded border border-mtps-line">
              <table className="w-full min-w-[36rem] text-left text-xs">
                <thead className="sticky top-0 bg-mtps-mist text-[10px] uppercase text-slate-600">
                  <tr>
                    {modo === 'semana' ? <th className="px-2 py-1.5">Fecha</th> : null}
                    <th className="px-2 py-1.5">Pausa / Estado</th>
                    <th className="px-2 py-1.5">Inicio</th>
                    <th className="px-2 py-1.5">Fin</th>
                    <th className="px-2 py-1.5 text-right">Duración</th>
                    <th className="px-2 py-1.5">Autorización</th>
                  </tr>
                </thead>
                <tbody>
                  {filasPorFecha.flatMap(([dia, lista]) =>
                    lista.map((r, i) => {
                      const def = getDefinicionPausaCc(r.tipo)
                      const dur = duracionMostradaPausaFila(r, nowMs)
                      const auth = etiquetaAutorizacionPausaCc(r, dirNombres)
                      const authCls = clasesBadgeAuthPausaCc(r)
                      return (
                        <tr key={r.id} className="border-t border-mtps-line/60">
                          {modo === 'semana' ? (
                            <td className="whitespace-nowrap px-2 py-1.5 font-mono tabular-nums text-slate-600">
                              {i === 0 ? dia : ''}
                            </td>
                          ) : null}
                          <td className="px-2 py-1.5">
                            <span
                              className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${clasesBadgePausaCc(
                                r,
                                dur.excedidoSeg > 0 || dur.porCantidad === true
                              )}`}
                            >
                              {r.label || def.label}
                            </span>
                            {r.detalle ? (
                              <span
                                className="mt-0.5 block max-w-[14rem] truncate text-[10px] text-slate-500"
                                title={r.detalle}
                              >
                                {r.detalle}
                              </span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 font-mono tabular-nums">
                            {textoInicioPausaFila(r)}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 font-mono tabular-nums">
                            {textoFinPausaFila(r)}
                          </td>
                          <td
                            className={`whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums ${
                              dur.excedidoSeg > 0 ? 'font-bold text-rose-700' : ''
                            }`}
                          >
                            {dur.texto}
                            {dur.excedidoSeg > 0
                              ? ` (+${fmtDuracionSeg(dur.excedidoSeg)})`
                              : ''}
                            {dur.porCantidad ? (
                              <span className="block font-sans text-[10px] font-semibold text-rose-700">
                                Superó la cantidad diaria
                              </span>
                            ) : null}
                            {bolsaDeRegistroCc(r, nowMs) ? (
                              <span className="block font-sans text-[10px] font-normal text-slate-600">
                                {typeof r.minutosSolicitados === 'number' ? `Solicitó ${r.minutosSolicitados} min · ` : ''}
                                {textoBolsaFraccionCc(bolsaDeRegistroCc(r, nowMs)!)}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5">
                            {auth ? (
                              <span
                                className={`inline-flex max-w-[14rem] rounded px-1.5 py-0.5 text-[10px] font-medium leading-snug ${authCls}`}
                              >
                                {auth}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ResumenChip({
  label,
  valor,
  énfasis = false,
}: {
  label: string
  valor: string
  énfasis?: boolean
}) {
  return (
    <div
      className={`rounded border px-2.5 py-2 ${
        énfasis
          ? 'border-amber-300 bg-amber-50'
          : 'border-mtps-line bg-mtps-mist/40'
      }`}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-mtps-navy">{valor}</p>
    </div>
  )
}
