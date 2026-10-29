import { useMemo, useState } from 'react'
import {
  PANEL_META,
  TASAS,
  calcularAguinaldoPorIngreso,
  calcularPrestaciones,
  calcularQuincena25PorIngreso,
  fmtMoney,
  labelTramo,
  rentaPctLabel,
  type PanelId,
} from '../lib/calculadoraLaboral'
import { DisclaimerQ25, KpiGrid, TablaConceptos, kpiResumen, q } from './NormativaUi'

function PanelBody({
  panel,
  salario,
  ingreso,
  onIngreso,
}: {
  panel: PanelId
  salario: number
  ingreso: string
  onIngreso: (valor: string) => void
}) {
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
    const porFecha = calcularAguinaldoPorIngreso(salario, ingreso)
    return (
      <div className="space-y-4">
        <CampoIngreso ingreso={ingreso} onIngreso={onIngreso} />
        <ResultadoIngresoAguinaldo salario={salario} ingreso={ingreso} />
        <ul className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { id: 'unoATres' as const, periodo: '1 a 3 años', dias: '15 días salario', monto: unoATres },
              { id: 'tresADiez' as const, periodo: '3 a 10 años', dias: '19 días salario', monto: tresADiez },
              { id: 'diezMas' as const, periodo: '10+ años', dias: '21 días salario', monto: diezMas },
            ] as const
          ).map((c) => {
            const marcado = porFecha && porFecha.dias > 0 ? porFecha.tramo === c.id : c.id === 'diezMas'
            return (
              <li
                key={c.periodo}
                className={`border px-4 py-4 ${
                  marcado ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-mtps-line bg-white'
                }`}
              >
                <p
                  className={`text-xs font-semibold uppercase tracking-wide ${
                    marcado ? 'text-white/70' : 'text-mtps-navy/60'
                  }`}
                >
                  {c.periodo}
                </p>
                <p className={`mt-1 text-sm ${marcado ? 'text-white/80' : 'text-slate-600'}`}>{c.dias}</p>
                <p
                  className={`mt-2 font-mono text-2xl font-bold tabular-nums ${marcado ? '' : 'text-mtps-navy'}`}
                >
                  {fmtMoney(c.monto)}
                </p>
              </li>
            )
          })}
        </ul>
        <div>
          <h3 className="mb-1 text-sm font-semibold text-mtps-navy">Aguinaldo proporcional</h3>
          <p className="mb-2 text-[11px] text-slate-500">
            Ciclo al 11 de diciembre de {p.aguinaldoAnio.anio}
            {p.aguinaldoAnio.esBisiesto ? ' · 366 días' : ' · 365 días'}. (salario quincenal × días
            laborados) / {p.aguinaldoAnio.diasAnio}
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {p.aguinaldoProporcional.map((cell) => {
              const marcado =
                porFecha?.tramo === 'proporcional' && porFecha.dias === cell.diasLaborados
              return (
                <li
                  key={cell.meses}
                  className={`border px-3 py-2 text-center ${
                    marcado ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-mtps-line bg-white'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      marcado ? 'text-white/70' : 'text-mtps-navy/60'
                    }`}
                  >
                    {cell.meses} mes{cell.meses > 1 ? 'es' : ''}
                  </p>
                  <p className={`text-[10px] ${marcado ? 'text-white/70' : 'text-slate-500'}`}>
                    {cell.diasLaborados} días
                  </p>
                  <p
                    className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                      marcado ? '' : 'text-mtps-navy'
                    }`}
                  >
                    {fmtMoney(cell.monto)}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>
        <p className="text-xs text-slate-500">
          Art. 196–202 Código de Trabajo. Los días se cuentan hasta el 11 de diciembre; el 12 de
          diciembre abre el ciclo siguiente. El empleador puede pagar desde el 20 de octubre hasta el
          20 de diciembre. Del 20 de octubre al 11 de diciembre el riesgo lo asume el empleador.
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          Esa fecha es según lo indica el campo Fecha que Ingreso a Laborar. Si no cierran un mes de
          30 días, el resultado usa esos días tal como quedaron hasta el 11 de diciembre.
        </p>
      </div>
    )
  }

  const q25 = p.quincena25
  return (
    <div className="space-y-4">
      {p.salario <= 0 ? null : q25.aplica ? (
        <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950">
          {fmtMoney(p.salario)} — salario nominal dentro del techo de $1,500.00. Art. 2 LEQ25
        </div>
      ) : (
        <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-950">
          {fmtMoney(p.salario)} supera $1,500.00 — no aplica. Art. 2 LEQ25; Instructivo 4.10.a
        </div>
      )}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-mtps-navy">
          Sección de Cálculo Quincena 25 según Instructivo 01/2026
        </h3>
        <p className="text-[11px] leading-relaxed text-slate-500">
          La ley manda: 50% del salario básico o nominal, tope $1,500.00, sin descuentos (Art. 1, 2
          y 4 de la LEQ25). El Instructivo 01/2026 solo detalla el procedimiento (Art. 7) y, si
          discrepa, prevalece la ley (Art. 8). Proporcional: (ese 50% × días) / 365, con corte el
          14 de enero.
        </p>

        {q25.aplica ? (
          <>
            <CampoIngreso ingreso={ingreso} onIngreso={onIngreso} />
            <ResultadoIngresoQ25 salario={salario} ingreso={ingreso} />
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-mtps-navy/80">
                Sector privado
              </h4>
              <p className="mb-2 text-[11px] text-slate-500">
                Menos de un año al 14 de enero: parte proporcional. Cada mes cuenta 30 días. Con un
                año o más el pago es el 50% íntegro. Instructivo 4.6
              </p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {q25.privado.map((cell) => (
                  <TarjetaQ25
                    key={cell.id}
                    cell={cell}
                    marcado={marcarTarjetaQ25(cell, salario, ingreso)}
                  />
                ))}
              </ul>
            </div>
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-mtps-navy/80">
                Sector público y municipal
              </h4>
              <p className="mb-2 text-[11px] text-slate-500">
                De 1 a 5 meses solo si una licencia prolongada impide llegar a seis meses de
                servicio efectivo. Desde los seis meses el pago es íntegro. Instructivo 4.6.b y
                4.9.c.1
              </p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                {q25.publico.map((cell) => (
                  <TarjetaQ25
                    key={cell.id}
                    cell={cell}
                    marcado={marcarTarjetaQ25(cell, salario, ingreso)}
                  />
                ))}
              </ul>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Despido o renuncia: el mismo cálculo se corta el día de la salida (Art. 3 LEQ25;
              Instructivo 4.12). Sector público y municipal: obligatorio en 2026. Sector privado:
              voluntario en 2026 y obligatorio desde enero de 2027 (Art. 6 LEQ25; Instructivo
              4.13).
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Esa fecha es según lo indica el campo Fecha que Ingreso a Laborar. Los días se cuentan
              hasta el 14 de enero. Si no cierran un mes de 30 días, el resultado resaltado usa esos
              días tal como quedaron.
            </p>
          </>
        ) : null}
      </section>
      <DisclaimerQ25 />
    </div>
  )
}

function marcarTarjetaQ25(
  cell: { id: string; dias: number; destacado?: boolean },
  salario: number,
  ingreso: string,
): boolean {
  const resultado = calcularQuincena25PorIngreso(salario, ingreso)
  if (!resultado || resultado.dias <= 0) return Boolean(cell.destacado)
  if (resultado.integro) return cell.id === 'privado-anio' || cell.id === 'publico-seis'
  return cell.dias === resultado.dias
}

function CampoIngreso({
  ingreso,
  onIngreso,
}: {
  ingreso: string
  onIngreso: (valor: string) => void
}) {
  return (
    <label className="block max-w-xs">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
        Fecha que Ingreso a Laborar
      </span>
      <input
        id="calculadoralaboralsection-ingreso"
        name="calculadoralaboralsection-ingreso"
        type="date"
        value={ingreso}
        onChange={(e) => onIngreso(e.target.value)}
        className="mt-1 w-full border border-mtps-line bg-white px-3 py-2 font-mono text-sm text-mtps-navy outline-none focus:border-mtps-navy"
      />
    </label>
  )
}

function ResultadoIngresoAguinaldo({ salario, ingreso }: { salario: number; ingreso: string }) {
  const resultado = calcularAguinaldoPorIngreso(salario, ingreso)
  if (!resultado) return null
  const coincideMes = resultado.tramo === 'proporcional' && resultado.dias % 30 === 0 && resultado.dias > 0
  const tramo =
    resultado.tramo === 'diezMas'
      ? 'Completa 10 años o más: 21 días de salario.'
      : resultado.tramo === 'tresADiez'
        ? 'Completa 3 años y aún no llega a 10: 19 días de salario.'
        : resultado.tramo === 'unoATres'
          ? 'Completa el año y aún no llega a 3: 15 días de salario.'
          : coincideMes
            ? 'Coincide con un mes cerrado de la cuadrícula.'
            : 'No cierra un mes de 30 días: este monto usa los días exactos.'
  return (
    <div className="border border-mtps-navy bg-mtps-navy px-4 py-3 text-white">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
        Resultado según la fecha de ingreso
      </p>
      <p className="mt-1 font-mono text-xl font-bold tabular-nums">
        {resultado.dias} días · {fmtMoney(resultado.monto)}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/80">
        Del ingreso al 11 de diciembre de {resultado.corte.anio}. {tramo}
      </p>
    </div>
  )
}

function ResultadoIngresoQ25({ salario, ingreso }: { salario: number; ingreso: string }) {
  const resultado = calcularQuincena25PorIngreso(salario, ingreso)
  if (!resultado) return null
  const corte = `${resultado.corte.dia} de enero de ${resultado.corte.anio}`
  const coincideMes = resultado.integro || resultado.dias % 30 === 0
  return (
    <div className="border border-mtps-navy bg-mtps-navy px-4 py-3 text-white">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
        Resultado según la fecha de ingreso
      </p>
      <p className="mt-1 font-mono text-xl font-bold tabular-nums">
        {resultado.dias} días · {fmtMoney(resultado.monto)}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/80">
        Del ingreso al {corte}.
        {resultado.integro
          ? ' Completa el año: el pago es el 50% íntegro.'
          : coincideMes
            ? ' Coincide con un mes cerrado de la cuadrícula.'
            : ' No cierra un mes de 30 días: este monto usa los días exactos.'}
      </p>
    </div>
  )
}

function TarjetaQ25({
  cell,
  marcado,
}: {
  cell: {
    titulo: string
    dias: number
    monto: number
    articulo: string
    destacado?: boolean
  }
  marcado: boolean
}) {
  return (
    <li
      className={`border px-3 py-2 text-center ${
        marcado ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-mtps-line bg-white'
      }`}
    >
      <p
        className={`text-[10px] font-semibold uppercase tracking-wide ${
          marcado ? 'text-white/70' : 'text-mtps-navy/60'
        }`}
      >
        {cell.titulo}
      </p>
      <p className={`text-[10px] ${marcado ? 'text-white/70' : 'text-slate-500'}`}>{cell.dias} días</p>
      <p
        className={`mt-1 font-mono text-sm font-bold tabular-nums ${marcado ? '' : 'text-mtps-navy'}`}
      >
        {fmtMoney(cell.monto)}
      </p>
      <p className={`mt-1 text-[10px] leading-snug ${marcado ? 'text-white/80' : 'text-slate-500'}`}>
        {cell.articulo}
      </p>
    </li>
  )
}

export function CalculadoraLaboralSection() {
  const [salarioStr, setSalarioStr] = useState('500')
  const [ingreso, setIngreso] = useState('')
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
          <PanelBody panel={panel} salario={salario} ingreso={ingreso} onIngreso={setIngreso} />
        </section>
      </div>
    </div>
  )
}
