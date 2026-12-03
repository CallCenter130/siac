import type { KpiAgenteLiveCc } from '../hooks/useKpiAgenteLiveCc'
import type { AvanceKpiCanalCc } from '../lib/kpiSemanalCc'

type Props = {
  kpi: KpiAgenteLiveCc
  /** `captura` = barra compacta sobre el formulario; `panel` = bloque de la columna derecha. */
  variant?: 'captura' | 'panel'
}

function Barra({ avance, tonoCumple }: { avance: AvanceKpiCanalCc; tonoCumple: boolean }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
      <div
        className={`h-full rounded-full transition-all ${
          tonoCumple && avance.cumple ? 'bg-emerald-600' : 'bg-mtps-navy'
        }`}
        style={{ width: `${avance.meta > 0 ? avance.pct : 0}%` }}
      />
    </div>
  )
}

function filaCanal(opts: {
  label: string
  avance: AvanceKpiCanalCc
  fuente?: string
  sinDatos?: boolean
}) {
  const { label, avance, fuente, sinDatos } = opts
  const metaTxt =
    avance.meta > 0
      ? Number.isInteger(avance.meta)
        ? String(avance.meta)
        : avance.meta.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')
      : '—'
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
        <span className="font-semibold text-mtps-navy">
          {label}:{' '}
          <span className={avance.cumple ? 'text-emerald-800' : 'text-mtps-ink'}>
            {avance.avanzado}
          </span>{' '}
          de {metaTxt}
        </span>
        <span
          className={`shrink-0 font-semibold ${
            sinDatos
              ? 'text-slate-400'
              : avance.cumple
                ? 'text-emerald-700'
                : 'text-amber-800'
          }`}
        >
          {sinDatos ? 'Sin datos' : `${avance.pct}%`}
        </span>
      </div>
      <Barra avance={avance} tonoCumple={!sinDatos} />
      {fuente ? (
        <p className="mt-0.5 truncate text-[9px] text-slate-500">{fuente}</p>
      ) : null}
    </div>
  )
}

/**
 * Tarjeta compacta: «Llamadas: X de Meta» y «Correos: Y de Meta»,
 * con porcentaje y la ventana de cálculo (corte Jue–Mié o mes actual).
 */
export function TarjetaKpiAgenteCc({ kpi, variant = 'captura' }: Props) {
  const { meta, avanceLlamadas, avanceCorreos, descripcionVentana } = kpi
  const sinCorreos = !meta || meta.correos.fuente === 'Sin datos'
  const esCaptura = variant === 'captura'

  return (
    <section
      className={
        esCaptura
          ? 'rounded-lg border border-mtps-line bg-mtps-mist/40 px-3 py-2'
          : 'border-b border-mtps-line bg-mtps-mist/35 px-2.5 py-2'
      }
      aria-label="KPI del colaborador"
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-mtps-navy">
          Tu meta de hoy
        </p>
        {meta ? (
          <p className="truncate text-[9px] text-slate-500" title={meta.descripcionVentana}>
            {descripcionVentana}
          </p>
        ) : (
          <p className="text-[9px] text-slate-500">Calculando…</p>
        )}
      </div>
      <div className={`mt-1.5 ${esCaptura ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2'}`}>
        {filaCanal({
          label: 'Llamadas',
          avance: avanceLlamadas,
          fuente: meta ? meta.fuente : undefined,
        })}
        {filaCanal({
          label: 'Correos',
          avance: avanceCorreos,
          fuente: meta && !sinCorreos ? meta.correos.fuente : undefined,
          sinDatos: sinCorreos,
        })}
      </div>
    </section>
  )
}
