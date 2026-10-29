import { useMemo, useState } from 'react'
import {
  PANEL_META,
  TASAS,
  calcularPrestaciones,
  fmtMoney,
  labelTramo,
  rentaPctLabel,
  type PanelId,
} from '../lib/calculadoraLaboral'
import { DisclaimerQ25, KpiGrid, TablaConceptos, kpiResumen, q } from './NormativaUi'

function PanelBody({ panel, salario }: { panel: PanelId; salario: number }) {
  const p = useMemo(() => calcularPrestaciones(salario), [salario])

  if (panel === 'resumen') {
    return (
      <div className="space-y-4">
        <KpiGrid items={kpiResumen(p)} />
        {p.renta.aplica ? (
          <div className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Aplica retención de renta — Tramo {labelTramo(p.renta.tramo)}. Retención:{' '}
            {fmtMoney(p.renta.monto)} · Quincenal: {q(p.renta.monto)}
          </div>
        ) : (
          <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
            Sin retención de renta — Tramo I. Base gravable no supera $472.00
          </div>
        )}
        <TablaConceptos
          rows={[
            { concepto: 'Salario', mensual: fmtMoney(p.salario), quincenal: q(p.salario) },
            {
              concepto: `AFP trabajador (${TASAS.afpTrabajador}%)`,
              mensual: fmtMoney(p.afpTrabajador),
              quincenal: q(p.afpTrabajador),
            },
            {
              concepto: `ISSS trabajador (${TASAS.isssTrabajador}%)`,
              mensual: fmtMoney(p.isssTrabajador),
              quincenal: q(p.isssTrabajador),
            },
            {
              concepto: 'Subtotal AFP + ISSS',
              mensual: fmtMoney(p.descAfpIsss),
              quincenal: q(p.descAfpIsss),
            },
            {
              concepto: `ISR (${rentaPctLabel(p.renta)})`,
              mensual: fmtMoney(p.renta.monto),
              quincenal: q(p.renta.monto),
            },
            {
              concepto: 'Neto a recibir',
              mensual: fmtMoney(p.netoRecibir),
              quincenal: q(p.netoRecibir),
              strong: true,
            },
            {
              concepto: 'Quincena 25',
              mensual: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : 'No aplica',
              quincenal: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : '—',
            },
          ]}
        />
        <DisclaimerQ25 />
      </div>
    )
  }

  if (panel === 'salarios') {
    return (
      <div className="space-y-4">
        <KpiGrid
          items={[
            { label: 'Mensual', value: fmtMoney(p.salario) },
            { label: 'Quincenal', value: fmtMoney(p.quincenal) },
            { label: 'Diario (/30)', value: fmtMoney(p.diario) },
            { label: 'Hora ordinaria', value: fmtMoney(p.hora), accent: true },
          ]}
        />
        <TablaConceptos
          showQuincenal={false}
          rows={[
            { concepto: 'Salario mensual', mensual: fmtMoney(p.salario) },
            { concepto: 'Salario quincenal', mensual: fmtMoney(p.quincenal) },
            { concepto: 'Salario semanal (÷4.33)', mensual: fmtMoney(p.semanal) },
            { concepto: 'Salario diario', mensual: fmtMoney(p.diario) },
            { concepto: 'Hora ordinaria', mensual: fmtMoney(p.hora) },
            { concepto: 'Hora nocturna (×1.25)', mensual: fmtMoney(p.horaNocturna) },
            { concepto: 'Día de asueto', mensual: fmtMoney(p.diaAsueto) },
            { concepto: 'Día de descanso (×1.5)', mensual: fmtMoney(p.diaDescanso) },
          ]}
        />
      </div>
    )
  }

  if (panel === 'aportaciones') {
    return (
      <div className="space-y-4">
        <KpiGrid
          items={[
            { label: 'AFP trab.', value: fmtMoney(p.afpTrabajador), sub: `Q: ${q(p.afpTrabajador)}` },
            { label: 'ISSS trab.', value: fmtMoney(p.isssTrabajador), sub: `Q: ${q(p.isssTrabajador)}` },
            { label: 'Total desc.', value: fmtMoney(p.totalDescuentos), sub: `Q: ${q(p.totalDescuentos)}` },
            {
              label: 'Neto',
              value: fmtMoney(p.netoRecibir),
              sub: `Q: ${q(p.netoRecibir)}`,
              accent: true,
            },
          ]}
        />
        <TablaConceptos
          rows={[
            {
              concepto: `AFP (${TASAS.afpTrabajador}%)`,
              mensual: fmtMoney(p.afpTrabajador),
              quincenal: q(p.afpTrabajador),
            },
            {
              concepto: `ISSS (${TASAS.isssTrabajador}%)`,
              mensual: fmtMoney(p.isssTrabajador),
              quincenal: q(p.isssTrabajador),
            },
            {
              concepto: 'Subtotal cotizaciones',
              mensual: fmtMoney(p.descAfpIsss),
              quincenal: q(p.descAfpIsss),
            },
            {
              concepto: `ISR tramo ${labelTramo(p.renta.tramo)} (${rentaPctLabel(p.renta)})`,
              mensual: fmtMoney(p.renta.monto),
              quincenal: q(p.renta.monto),
            },
            {
              concepto: 'Total descuentos',
              mensual: fmtMoney(p.totalDescuentos),
              quincenal: q(p.totalDescuentos),
              strong: true,
            },
            {
              concepto: 'Recibe el trabajador',
              mensual: fmtMoney(p.netoRecibir),
              quincenal: q(p.netoRecibir),
              strong: true,
            },
          ]}
        />
      </div>
    )
  }

  if (panel === 'empleador') {
    return (
      <div className="space-y-4">
        <KpiGrid
          items={[
            { label: 'AFP emp.', value: fmtMoney(p.afpEmpleador), sub: `Q: ${q(p.afpEmpleador)}` },
            { label: 'ISSS emp.', value: fmtMoney(p.isssEmpleador), sub: `Q: ${q(p.isssEmpleador)}` },
            { label: 'Total patronal', value: fmtMoney(p.totalEmpleador), sub: `Q: ${q(p.totalEmpleador)}` },
            { label: 'Costo real', value: fmtMoney(p.costoReal), accent: true },
          ]}
        />
        <TablaConceptos
          rows={[
            {
              concepto: `AFP empleador (${TASAS.afpEmpleador}%)`,
              mensual: fmtMoney(p.afpEmpleador),
              quincenal: q(p.afpEmpleador),
            },
            {
              concepto: `ISSS empleador (${TASAS.isssEmpleador}%)`,
              mensual: fmtMoney(p.isssEmpleador),
              quincenal: q(p.isssEmpleador),
            },
            {
              concepto: 'Total aportaciones empleador',
              mensual: fmtMoney(p.totalEmpleador),
              quincenal: q(p.totalEmpleador),
              strong: true,
            },
            {
              concepto: `AFP combinado (${TASAS.afpTrabajador + TASAS.afpEmpleador}%)`,
              mensual: fmtMoney(p.afpCombinado),
              quincenal: q(p.afpCombinado),
            },
            {
              concepto: `ISSS combinado (${TASAS.isssTrabajador + TASAS.isssEmpleador}%)`,
              mensual: fmtMoney(p.isssCombinado),
              quincenal: q(p.isssCombinado),
            },
            {
              concepto: 'Total combinado',
              mensual: fmtMoney(p.totalCombinado),
              quincenal: q(p.totalCombinado),
            },
            {
              concepto: 'Costo real (salario + patronal)',
              mensual: fmtMoney(p.costoReal),
              quincenal: q(p.costoReal),
              strong: true,
            },
          ]}
        />
      </div>
    )
  }

  if (panel === 'extras') {
    return (
      <div className="space-y-4">
        <KpiGrid
          items={[
            { label: 'Hora extra (×2)', value: fmtMoney(p.horaExtra), accent: true },
            { label: 'Hora nocturna', value: fmtMoney(p.horaNocturna) },
            { label: 'Día descanso', value: fmtMoney(p.diaDescanso) },
            { label: 'Día asueto', value: fmtMoney(p.diaAsueto) },
          ]}
        />
        <TablaConceptos
          showQuincenal={false}
          rows={[
            { concepto: 'Hora ordinaria', mensual: fmtMoney(p.hora) },
            { concepto: 'Hora nocturna (×1.25)', mensual: fmtMoney(p.horaNocturna) },
            { concepto: 'Hora extraordinaria (×2)', mensual: fmtMoney(p.horaExtra) },
            { concepto: 'Extra nocturna (×2 ×1.25)', mensual: fmtMoney(p.horaExtraNocturna) },
            { concepto: 'Día de asueto', mensual: fmtMoney(p.diaAsueto) },
            { concepto: 'Incremento 50% descanso', mensual: fmtMoney(p.diario * 0.5) },
            { concepto: 'Día de descanso (×1.5)', mensual: fmtMoney(p.diaDescanso) },
          ]}
        />
      </div>
    )
  }

  if (panel === 'vacaciones') {
    const { unAno, dosAnos, tresAnos } = p.vacaciones
    return (
      <div className="space-y-4">
        <KpiGrid
          items={[
            { label: '1 año (15 días)', value: fmtMoney(unAno), sub: `Por período: ${fmtMoney(unAno)}` },
            {
              label: '2 años (20 días)',
              value: fmtMoney(dosAnos),
              sub: `Por período: ${fmtMoney(dosAnos / 2)}`,
            },
            {
              label: '3+ años (21 días)',
              value: fmtMoney(tresAnos),
              sub: `Por período: ${fmtMoney(tresAnos / 3)}`,
              accent: true,
            },
          ]}
        />
        <TablaConceptos
          rows={[
            {
              concepto: '1 año · 15 días',
              mensual: fmtMoney(unAno),
              quincenal: q(unAno),
              nota: `Por período: ${fmtMoney(unAno)}`,
            },
            {
              concepto: '2 años · 20 días',
              mensual: fmtMoney(dosAnos),
              quincenal: q(dosAnos / 2),
              nota: `Por período: ${fmtMoney(dosAnos / 2)}`,
            },
            {
              concepto: '3+ años · 21 días',
              mensual: fmtMoney(tresAnos),
              quincenal: q(tresAnos / 3),
              nota: `Por período: ${fmtMoney(tresAnos / 3)}`,
              strong: true,
            },
          ]}
        />
        <p className="text-xs text-slate-500">Art. 177–181 Código de Trabajo · base: salario diario × días.</p>
      </div>
    )
  }

  if (panel === 'aguinaldo') {
    const { unoATres, tresADiez, diezMas } = p.aguinaldo
    return (
      <div className="space-y-4">
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            { periodo: '1 a 3 años', dias: '15 días salario', monto: unoATres },
            { periodo: '3 a 10 años', dias: '19 días salario', monto: tresADiez },
            { periodo: '10+ años', dias: '21 días salario', monto: diezMas, featured: true },
          ].map((c) => (
            <li
              key={c.periodo}
              className={`border px-4 py-4 ${
                c.featured ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-mtps-line bg-white'
              }`}
            >
              <p
                className={`text-xs font-semibold uppercase tracking-wide ${
                  c.featured ? 'text-white/70' : 'text-mtps-navy/60'
                }`}
              >
                {c.periodo}
              </p>
              <p className={`mt-1 text-sm ${c.featured ? 'text-white/80' : 'text-slate-600'}`}>{c.dias}</p>
              <p
                className={`mt-2 font-mono text-2xl font-bold tabular-nums ${c.featured ? '' : 'text-mtps-navy'}`}
              >
                {fmtMoney(c.monto)}
              </p>
            </li>
          ))}
        </ul>
        <div>
          <h3 className="mb-1 text-sm font-semibold text-mtps-navy">Aguinaldo proporcional</h3>
          <p className="mb-2 text-[11px] text-slate-500">
            (salario quincenal × días laborados) / días del año · 30 días por mes
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {p.aguinaldoProporcional.map((cell) => (
              <li key={cell.meses} className="border border-mtps-line bg-white px-3 py-2 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/60">
                  {cell.meses} mes{cell.meses > 1 ? 'es' : ''}
                </p>
                <p className="text-[10px] text-slate-500">{cell.diasLaborados} días</p>
                <p className="mt-1 font-mono text-sm font-bold tabular-nums text-mtps-navy">
                  {fmtMoney(cell.monto365)}
                </p>
                <p className="text-[10px] text-slate-500">año 365</p>
                <p className="mt-1 font-mono text-sm font-bold tabular-nums text-mtps-navy">
                  {fmtMoney(cell.montoBisiesto)}
                </p>
                <p className="text-[10px] text-slate-500">bisiesto (366)</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-slate-500">
          Art. 196–202 Código de Trabajo. Proporcional: (salario quincenal × días laborados) / 365, o
          / 366 si el año es bisiesto.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {p.salario <= 0 ? null : p.quincena25.aplica ? (
        <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950">
          {fmtMoney(p.salario)} — Aplica Quincena 25
        </div>
      ) : (
        <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-950">
          {fmtMoney(p.salario)} supera $1,500 — No aplica
        </div>
      )}
      <KpiGrid
        items={[
          {
            label: 'Monto Quincena 25',
            value: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : 'No aplica',
            sub: p.quincena25.aplica ? `50% de ${fmtMoney(p.salario)}` : 'Salario > $1,500',
            accent: true,
          },
          { label: 'Salario base', value: fmtMoney(p.salario) },
          {
            label: 'Bruto Q25',
            value: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : '—',
          },
          {
            label: 'Neto Q25',
            value: p.quincena25.aplica ? fmtMoney(p.quincena25.monto) : '—',
            sub: 'Sin descuentos',
          },
        ]}
      />
      <DisclaimerQ25 />
    </div>
  )
}

export function CalculadoraLaboralSection() {
  const [salarioStr, setSalarioStr] = useState('500')
  const [panel, setPanel] = useState<PanelId>('resumen')
  const salario = Math.max(0, Number(salarioStr) || 0)
  const meta = PANEL_META.find((m) => m.id === panel)!

  return (
    <div className="flex flex-col gap-2">
      <header className="border border-mtps-line bg-mtps-paper px-4 py-2.5">
        <h2 className="font-display text-xl font-bold uppercase tracking-wide text-mtps-navy sm:text-2xl">
          Calculadora Laboral
        </h2>
        <p className="mt-0.5 max-w-3xl text-sm text-mtps-ink/80">
          Descuentos, prestaciones y Quincena 25. Uso informativo (canal 130 / ventanilla);{' '}
          <strong className="font-semibold text-mtps-navy">no sustituye un dictamen legal.</strong>
        </p>
      </header>

      <div className="flex flex-col gap-2 border border-mtps-line bg-white px-4 py-2.5 sm:flex-row sm:items-end sm:justify-between">
        <label className="block min-w-0 flex-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
            Salario mensual (USD)
          </span>
          <input id="calculadoralaboralsection-salariostr" name="calculadoralaboralsection-salariostr"
            type="number"
            min={0}
            step={0.01}
            value={salarioStr}
            onChange={(e) => setSalarioStr(e.target.value)}
            className="mt-1 w-full max-w-xs border border-mtps-line bg-mtps-mist/30 px-3 py-2 font-mono text-lg tabular-nums text-mtps-navy outline-none focus:border-mtps-navy"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {[500, 1000, 1500, 1600].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setSalarioStr(String(v))}
              className="border border-mtps-line px-3 py-1.5 text-xs font-medium text-mtps-navy hover:bg-mtps-mist"
            >
              {fmtMoney(v)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row">
        <nav
          className="flex shrink-0 gap-1 overflow-x-auto border border-mtps-line bg-mtps-paper p-1 lg:w-48 lg:flex-col lg:overflow-visible"
          aria-label="Paneles de la calculadora"
        >
          {PANEL_META.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setPanel(m.id)}
              className={`whitespace-nowrap px-3 py-2 text-left text-sm transition ${
                panel === m.id
                  ? 'bg-mtps-navy font-semibold text-white'
                  : 'text-mtps-ink/80 hover:bg-mtps-mist'
              }`}
            >
              {m.title}
            </button>
          ))}
        </nav>

        <section className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
              {meta.title}
            </h3>
            <p className="text-sm text-slate-600">{meta.sub}</p>
          </div>
          <PanelBody panel={panel} salario={salario} />
        </section>
      </div>
    </div>
  )
}
