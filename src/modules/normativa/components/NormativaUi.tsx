import { fmtMoney, type PrestacionesResult } from '../lib/calculadoraLaboral'

type Kpi = {
  label: string
  value: string
  sub?: string
  accent?: boolean
}

export function KpiGrid({ items }: { items: Kpi[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((k) => (
        <li
          key={k.label}
          className={`border px-4 py-3 ${
            k.accent
              ? 'border-mtps-navy/40 bg-mtps-navy text-white'
              : 'border-mtps-line bg-white'
          }`}
        >
          <p
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              k.accent ? 'text-white/70' : 'text-mtps-navy/60'
            }`}
          >
            {k.label}
          </p>
          <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${k.accent ? '' : 'text-mtps-navy'}`}>
            {k.value}
          </p>
          {k.sub ? (
            <p className={`mt-0.5 text-xs ${k.accent ? 'text-white/70' : 'text-slate-500'}`}>{k.sub}</p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

type Row = { concepto: string; mensual: string; quincenal?: string; nota?: string; strong?: boolean }

export function TablaConceptos({
  rows,
  showQuincenal = true,
}: {
  rows: Row[]
  showQuincenal?: boolean
}) {
  return (
    <div className="overflow-x-auto border border-mtps-line bg-white">
      <table className="w-full min-w-[20rem] text-left text-sm">
        <thead>
          <tr className="border-b border-mtps-line bg-mtps-mist/50 text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
            <th className="px-3 py-2">Concepto</th>
            <th className="px-3 py-2 text-right">Mensual</th>
            {showQuincenal ? <th className="px-3 py-2 text-right">Quincenal</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.concepto}
              className={`border-b border-mtps-line/60 last:border-0 ${r.strong ? 'bg-mtps-mist/30 font-semibold' : ''}`}
            >
              <td className="px-3 py-2 text-mtps-ink">
                {r.concepto}
                {r.nota ? <span className="mt-0.5 block text-xs font-normal text-slate-500">{r.nota}</span> : null}
              </td>
              <td className="px-3 py-2 text-right font-mono tabular-nums text-mtps-navy">{r.mensual}</td>
              {showQuincenal ? (
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                  {r.quincenal ?? '—'}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DisclaimerQ25() {
  return (
    <p className="border border-dashed border-mtps-line bg-mtps-mist/40 px-4 py-3 text-xs leading-relaxed text-slate-600">
      Herramienta informativa. No sustituye un dictamen legal. Quincena 25 según la LEQ25:
      50% del salario básico o nominal si es igual o inferior a $1,500.00, sin ISSS, AFP ni renta.
      En empresa privada el pago es voluntario en 2026 (Art. 6 de la LEQ25) y obligatorio desde
      enero de 2027. El Instructivo 01/2026 es complemento operativo. El proporcional usa 365 días.
    </p>
  )
}

export function q(v: number): string {
  return fmtMoney(v / 2)
}

export function kpiResumen(p: PrestacionesResult): Kpi[] {
  return [
    { label: 'Salario', value: fmtMoney(p.salario), sub: `Quincenal: ${q(p.salario)}` },
    { label: 'AFP + ISSS', value: fmtMoney(p.descAfpIsss), sub: `Quincenal: ${q(p.descAfpIsss)}` },
    {
      label: 'Neto a recibir',
      value: fmtMoney(p.netoRecibir),
      sub: `Quincenal: ${q(p.netoRecibir)}`,
      accent: true,
    },
    {
      label: 'Quincena 25',
      value: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : 'No aplica',
      sub: p.quincena25.aplica ? 'Art. 2 LEQ25 · Sin descuentos' : 'Salario > $1,500',
    },
  ]
}

export type PasoCalculo = {
  titulo: string
  /** Fórmula con números, lista para leer en voz alta. */
  formula: string
  valor: string
  /** Frase en lenguaje sencillo para explicar al usuario. */
  explicacion?: string
  /** Fundamento legal. */
  articulo?: string
  destacado?: boolean
}

/** Desglose paso a paso: cada fila muestra la fórmula, el valor y su fundamento. */
export function PasosCalculo({ pasos }: { pasos: PasoCalculo[] }) {
  return (
    <ol className="space-y-2" aria-label="Desglose del cálculo">
      {pasos.map((paso, i) => (
        <li
          key={paso.titulo}
          className={`flex items-start justify-between gap-3 border px-4 py-3 ${
            paso.destacado
              ? 'border-mtps-navy bg-mtps-navy text-white'
              : 'border-mtps-line bg-white'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`text-[10px] font-semibold uppercase tracking-wider ${
                paso.destacado ? 'text-white/70' : 'text-mtps-navy/60'
              }`}
            >
              Paso {i + 1} · {paso.titulo}
            </p>
            <p className={`mt-0.5 font-mono text-sm ${paso.destacado ? '' : 'text-mtps-ink'}`}>
              {paso.formula}
            </p>
            {paso.explicacion ? (
              <p className={`mt-1 text-sm ${paso.destacado ? 'text-white/90' : 'text-slate-700'}`}>
                {paso.explicacion}
              </p>
            ) : null}
            {paso.articulo ? (
              <p className={`mt-0.5 text-xs ${paso.destacado ? 'text-white/70' : 'text-slate-500'}`}>
                {paso.articulo}
              </p>
            ) : null}
          </div>
          <p
            className={`shrink-0 font-mono text-xl font-bold tabular-nums ${
              paso.destacado ? '' : 'text-mtps-navy'
            }`}
          >
            {paso.valor}
          </p>
        </li>
      ))}
    </ol>
  )
}
