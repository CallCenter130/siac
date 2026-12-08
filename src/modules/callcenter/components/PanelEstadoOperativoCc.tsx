import { useCatalogoPausasCc } from '@/modules/pausas/hooks/useConfigPausas'
import { useEffect, useState } from 'react'
import { normalizarTelefonoCc } from '../lib/identidadCc'
import { metaFaseLlamada, type EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'
import { correosDeEstadoCierre } from '../lib/correosPorEstadoCierreCc'
import {
  calcularExcedidoSeg,
  clasesBadgePausaCc,
  duracionPausaSeg,
  bolsaDeRegistroCc,
  esPausaBloqueanteCc,
  fmtDuracionSeg,
  fmtLimiteMinMmSs,
  textoBolsaFraccionCc,
  fmtHoraSv,
  getDefinicionPausaCc,
  type PausaRegistroCc,
} from '../lib/pausasCc'

type Props = {
  llamada: EstadoLlamadaCc
  onMarcarAtendiendo?: () => void
  pausaActiva?: PausaRegistroCc | null
  onFinalizarPausa?: () => void
}

/**
 * Compacto para columna derecha (espacio sobre «Mis registros»).
 * Estado de llamada / pausa operativa + leyenda de estados al cerrar captura.
 */
export function PanelEstadoOperativoCc({
  llamada,
  onMarcarAtendiendo,
  pausaActiva = null,
  onFinalizarPausa,
}: Props) {
  useCatalogoPausasCc()
  const fase = metaFaseLlamada(llamada.fase || 'DISPONIBLE')
  const tel =
    normalizarTelefonoCc(llamada.telefono) || llamada.telefono.trim() || ''
  const { opciones: estadosCierre } = useEstadosCierreCc()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!pausaActiva) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [pausaActiva])

  const durSeg = pausaActiva ? duracionPausaSeg(pausaActiva, nowMs) : 0
  const excSeg = pausaActiva
    ? calcularExcedidoSeg(durSeg, pausaActiva.limiteMin)
    : 0
  const bloquea = esPausaBloqueanteCc(pausaActiva)
  const bolsaActiva = pausaActiva ? bolsaDeRegistroCc(pausaActiva, nowMs) : null

  return (
    <div className="grid shrink-0 gap-2">
      {pausaActiva ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border-2 px-2.5 py-2 ${
            excSeg > 0
              ? 'border-rose-400 bg-rose-50 text-rose-950'
              : bloquea
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-sky-400 bg-sky-50 text-sky-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
              {bloquea ? 'Pausa activa (bloquea formulario)' : 'Estado operativo activo'}
            </p>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${clasesBadgePausaCc(
                pausaActiva,
                excSeg > 0
              )}`}
            >
              {pausaActiva.estadoAgenteActivo}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-bold leading-tight">{pausaActiva.label}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
            <span>Inicio {fmtHoraSv(pausaActiva.startedAt)}</span>
            <span className="font-mono font-bold">
              {fmtDuracionSeg(durSeg)}
              {pausaActiva.limiteMin != null
                ? ` / ${fmtLimiteMinMmSs(pausaActiva.limiteMin)}`
                : ''}
            </span>
          </div>
          {bolsaActiva ? (
            <p className="mt-0.5 text-[10px] font-semibold tabular-nums">{textoBolsaFraccionCc(bolsaActiva)}</p>
          ) : null}
          {excSeg > 0 ? (
            <p className="mt-0.5 text-[10px] font-bold text-rose-800">
              Tiempo excedido: +{fmtDuracionSeg(excSeg)}
            </p>
          ) : null}
          {pausaActiva.detalle ? (
            <p className="mt-1 truncate text-[10px] opacity-90" title={pausaActiva.detalle}>
              {pausaActiva.detalle}
            </p>
          ) : null}
          {onFinalizarPausa ? (
            <button
              type="button"
              onClick={onFinalizarPausa}
              className="mt-1.5 w-full rounded-md bg-mtps-navy px-2 py-1 text-[11px] font-semibold text-white hover:bg-mtps-navy-mid"
            >
              {bloquea
                ? 'Finalizar pausa'
                : `Finalizar ${getDefinicionPausaCc(pausaActiva.tipo).shortLabel}`}
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        role="status"
        aria-live="assertive"
        className={`rounded-lg border-2 px-2.5 py-2 ${fase.className} ${
          fase.pulse ? 'animate-pulse ring-2 ring-amber-300/70' : ''
        }`}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
          Estado de la llamada
        </p>
        <p className="text-sm font-bold leading-tight">{fase.label}</p>
        <p className="mt-0.5 text-[10px] leading-snug opacity-90">{fase.hint}</p>
        {llamada.enCurso && tel ? (
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{tel}</p>
        ) : null}
        {llamada.fase === 'ENTRANTE' && onMarcarAtendiendo ? (
          <button
            type="button"
            className="mt-1.5 w-full rounded-md bg-amber-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-950"
            onClick={onMarcarAtendiendo}
          >
            Estoy atendiendo
          </button>
        ) : null}
      </div>

      <div className="rounded-lg border border-mtps-line bg-white px-2.5 py-2 text-[10px] leading-snug text-slate-600">
        <p className="font-semibold uppercase tracking-wide text-mtps-navy/70">
          Estados al cerrar captura
        </p>
        <p className="mt-0.5 text-[9px] text-slate-500">
          Correos automáticos al finalizar (cuándo · a quién · qué)
        </p>
        <ul className="mt-1.5 space-y-2">
          {estadosCierre.map((e) => {
            const mail = correosDeEstadoCierre(e.codigo)
            return (
              <li
                key={e.codigo}
                className="rounded border border-slate-100 bg-slate-50/80 px-1.5 py-1"
              >
                <p className="font-semibold text-slate-800">
                  {e.label}
                  <span className="ml-1 font-mono text-[9px] font-normal text-slate-400">
                    {e.codigo}
                  </span>
                </p>
                {e.descripcion ? (
                  <p className="text-[9px] text-slate-500">{e.descripcion}</p>
                ) : null}
                {mail ? (
                  <dl className="mt-1 space-y-0.5 text-[9px] leading-snug text-slate-700">
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">Cuándo: </dt>
                      <dd className="inline">{mail.cuando}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">A quién: </dt>
                      <dd className="inline">{mail.aQuien}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-mtps-navy/80">Qué: </dt>
                      <dd className="inline">{mail.que}</dd>
                    </div>
                  </dl>
                ) : null}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
