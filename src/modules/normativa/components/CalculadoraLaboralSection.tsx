import { useEffect, useMemo, useState } from 'react'
import { canAccessCalculoLiquidacion, useAuth } from '@/core'
import {
  PANEL_META,
  TASAS,
  ISR_TRAMOS,
  RUBROS_SALARIO_MINIMO,
  calcularAguinaldoPorIngreso,
  calcularCompensacionPublica,
  calcularCompensacionPublicaPorIngreso,
  calcularPrestaciones,
  calcularVacacionAnual,
  calcularQuincena25PorIngreso,
  pagosQuincena25Privada,
  pagosQuincena25Publica,
  diarioParaPrestacion,
  fmtMoney,
  labelTramo,
  rentaPctLabel,
  type PanelId,
  type RubroMinimoId,
  type SectorLaboral,
  type VacacionAnual,
} from '../lib/calculadoraLaboral'
import {
  DisclaimerQ25,
  KpiGrid,
  PasosCalculo,
  TablaConceptos,
  kpiResumen,
  q,
  type PasoCalculo,
} from './NormativaUi'
import { CalculoLiquidacionPanel } from './CalculoLiquidacionPanel'

function notaIsssSalario(topeAplicado: boolean, tasa: number): string | undefined {
  if (!topeAplicado) return undefined
  const maximo = TASAS.isssSalarioMaximo * (tasa / 100)
  return `Sobre el tope de ${fmtMoney(TASAS.isssSalarioMaximo)} (máx. ${fmtMoney(maximo)}). Acuerdo CD #2015-0907JUL; INS-A-032.`
}

function pasoIsssVacacion(v: VacacionAnual): Pick<PasoCalculo, 'formula' | 'explicacion'> {
  const mes = v.salarioMensual + v.total
  if (!v.isssTopeAplicado) {
    return {
      formula: `${fmtMoney(v.salarioMensual)} + ${fmtMoney(v.total)} = ${fmtMoney(mes)} ≤ ${fmtMoney(v.isssTope)}`,
      explicacion:
        'El tope del ISSS es mensual: se cotiza sobre la remuneración afecta de la planilla del mes, hasta $1,000. En este mes, salario más vacación no superan ese tope, así que el 3% se aplica sobre todo el pago de vacaciones. El aguinaldo no entra en esta base.',
    }
  }
  if (v.isssSaldoTope === 0) {
    return {
      formula: `${fmtMoney(v.isssTope)} − ${fmtMoney(v.salarioMensual)} = ${fmtMoney(0)} de saldo`,
      explicacion:
        'El salario ordinario del mismo mes ya alcanza o supera el tope de $1,000. No corresponde cuota ISSS adicional sobre la vacación: el 3% del mes ya llegó al máximo de $30. El aguinaldo no entra en esta base.',
    }
  }
  return {
    formula: `${fmtMoney(v.isssTope)} − ${fmtMoney(v.salarioMensual)} = ${fmtMoney(v.isssSaldoTope)} de saldo; base = ${fmtMoney(v.isssBase)}`,
    explicacion:
      'El tope del ISSS es mensual. Salario más vacación superan $1,000, así que el 3% de la vacación solo se aplica sobre lo que aún cabe bajo el tope. El aguinaldo no entra en esta base.',
  }
}

function PanelBody({
  panel,
  salario,
  ingreso,
  onIngreso,
  salida,
  onSalida,
  sector,
  rubro,
  diasExcluidos,
  onDiasExcluidos,
  pierdeDerecho,
  onPierdeDerecho,
}: {
  panel: PanelId
  salario: number
  ingreso: string
  onIngreso: (valor: string) => void
  salida: string
  onSalida: (valor: string) => void
  sector: SectorLaboral
  rubro: RubroMinimoId
  diasExcluidos: number
  onDiasExcluidos: (valor: number) => void
  pierdeDerecho: boolean
  onPierdeDerecho: (valor: boolean) => void
}) {
  const p = useMemo(() => calcularPrestaciones(salario), [salario])
  const prestacion = diarioParaPrestacion(salario, rubro)
  const diarioCt = sector === 'privado' && prestacion.piso ? prestacion.diario : p.diario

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
            Sin retención de renta — Tramo I. Base gravable no supera {fmtMoney(ISR_TRAMOS.t1Max)}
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
            { concepto: 'Día de asueto', mensual: fmtMoney(diarioCt) },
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
              nota: notaIsssSalario(p.isssTopeAplicado, TASAS.isssTrabajador),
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
        <p className="text-xs leading-relaxed text-slate-500">
          ISR: tabla mensual del Decreto Ejecutivo N.º 10 de 2025 (30/04/2025, vigente desde mayo de
          2025), Art. 1, literal a): sin retención hasta {fmtMoney(ISR_TRAMOS.t1Max)}. La base es la
          remuneración gravada, es decir el salario menos AFP e ISSS del trabajador (literal d). Esta
          calculadora no aplica la deducción de $1,600.00 del Art. 29 n.º 7 de la Ley de ISR que el
          literal e) manda considerar en el Tramo II. AFP: 7.25% del trabajador (Ley Integral del
          Sistema de Pensiones, Art. 16). ISSS: 3% del trabajador (Ley del Seguro Social, Art. 29)
          sobre la remuneración afecta, hasta el salario máximo de cotización de {fmtMoney(TASAS.isssSalarioMaximo)}
          (máx. {fmtMoney((TASAS.isssSalarioMaximo * TASAS.isssTrabajador) / 100)}). Acuerdo de Consejo
          Directivo #2015-0907JUL (27 de julio de 2015), vigente desde las planillas de agosto de 2015;
          Instructivo ISSS INS-A-032. El Art. 4 del Reglamento de aplicación del Régimen del Seguro
          Social confirma que, si la remuneración excede el límite, solo se cotiza hasta ese tope.
        </p>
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
              nota: notaIsssSalario(p.isssTopeAplicado, TASAS.isssEmpleador),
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
              nota: notaIsssSalario(p.isssTopeAplicado, TASAS.isssTrabajador + TASAS.isssEmpleador),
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
        <p className="text-xs leading-relaxed text-slate-500">
          ISSS empleador: {TASAS.isssEmpleador}% sobre la remuneración afecta, hasta el tope de{' '}
          {fmtMoney(TASAS.isssSalarioMaximo)} (máx. {fmtMoney((TASAS.isssSalarioMaximo * TASAS.isssEmpleador) / 100)}).
          Ley del Seguro Social, Art. 29; Acuerdo CD #2015-0907JUL; INS-A-032.
        </p>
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
            { label: 'Día asueto', value: fmtMoney(diarioCt) },
          ]}
        />
        <TablaConceptos
          showQuincenal={false}
          rows={[
            { concepto: 'Hora ordinaria', mensual: fmtMoney(p.hora) },
            { concepto: 'Hora nocturna (×1.25)', mensual: fmtMoney(p.horaNocturna) },
            { concepto: 'Hora extraordinaria (×2)', mensual: fmtMoney(p.horaExtra) },
            { concepto: 'Extra nocturna (×2 ×1.25)', mensual: fmtMoney(p.horaExtraNocturna) },
            { concepto: 'Día de asueto', mensual: fmtMoney(diarioCt) },
            { concepto: 'Incremento 50% descanso', mensual: fmtMoney(p.diario * 0.5) },
            { concepto: 'Día de descanso (×1.5)', mensual: fmtMoney(p.diaDescanso) },
          ]}
        />
      </div>
    )
  }

  if (panel === 'vacaciones') {
    const v = calcularVacacionAnual(salario, sector === 'privado' && prestacion.piso ? prestacion.diario : undefined)
    const pasos: PasoCalculo[] = [
      {
        titulo: 'Salario mensual',
        formula: `${fmtMoney(v.salarioMensual)}`,
        valor: fmtMoney(v.salarioMensual),
        explicacion: 'Es el salario ordinario que la persona tiene pactado al mes.',
        articulo: 'Art. 183 Código de Trabajo: se toma el salario básico a la fecha en que goza la vacación.',
      },
      {
        titulo: 'Salario diario',
        formula: `${fmtMoney(v.salarioMensual)} ÷ 30 = ${fmtMoney(v.diario)}`,
        valor: fmtMoney(v.diario),
        explicacion: 'Se divide el salario del mes entre 30 días para saber cuánto vale un día.',
        articulo:
          prestacion.piso && sector === 'privado'
            ? `D.E. 11, Art. 7: el salario está bajo el mínimo de ${prestacion.etiqueta}; se usa el diario mínimo.`
            : 'Salario mensual ÷ 30, como en el resto de la calculadora.',
      },
      {
        titulo: 'Días de vacación',
        formula: `${v.dias} días`,
        valor: `${v.dias} días`,
        explicacion:
          'Después de un año de trabajo continuo corresponden 15 días. Son 15 días siempre: no aumentan con más años de servicio.',
        articulo: 'Art. 177 Código de Trabajo. Art. 180: se requieren al menos 200 días trabajados en el año.',
      },
      {
        titulo: 'Salario de los 15 días',
        formula: `${fmtMoney(v.diario)} × ${v.dias} = ${fmtMoney(v.salarioDias)}`,
        valor: fmtMoney(v.salarioDias),
        explicacion: 'Lo que ganaría en esos 15 días con su salario ordinario.',
        articulo: 'Art. 177: prestación equivalente al salario ordinario de ese lapso.',
      },
      {
        titulo: `Recargo del ${v.recargoPct}%`,
        formula: `${fmtMoney(v.salarioDias)} × ${v.recargoPct}% = ${fmtMoney(v.recargo)}`,
        valor: fmtMoney(v.recargo),
        explicacion: 'La ley suma un 30% extra sobre el salario de esos 15 días.',
        articulo: 'Art. 177: más un 30% del mismo.',
      },
      {
        titulo: 'Total a recibir por vacaciones',
        formula: `${fmtMoney(v.salarioDias)} + ${fmtMoney(v.recargo)} = ${fmtMoney(v.total)}`,
        valor: fmtMoney(v.total),
        explicacion: 'Es el pago bruto, antes de descuentos. Se paga antes de que empiece a gozar la vacación.',
        articulo: 'Art. 177 y Art. 185 Código de Trabajo.',
        destacado: true,
      },
      {
        titulo: `AFP ${TASAS.afpTrabajador}%`,
        formula: `${fmtMoney(v.total)} × ${TASAS.afpTrabajador}% = ${fmtMoney(v.afp)}`,
        valor: fmtMoney(v.afp),
        explicacion: 'La cotización de pensión se calcula sobre todo el pago de vacaciones. El Art. 14 no fija un salario máximo cotizable, solo un piso (salario mínimo); el 7.25% del Art. 16 se aplica sobre el total.',
        articulo: 'Ley Integral del Sistema de Pensiones (D.L. N.º 614), Art. 14 (el período de vacaciones entra en el ingreso base de cotización; no hay techo) y Art. 16 (7.25% del trabajador).',
      },
      {
        titulo: 'Tope ISSS del mes',
        formula: pasoIsssVacacion(v).formula,
        valor: fmtMoney(v.isssBase),
        explicacion: pasoIsssVacacion(v).explicacion,
        articulo: 'Reglamento de aplicación del Régimen del Seguro Social, Arts. 3 y 4; Acuerdo CD #2015-0907JUL; INS-A-032.',
      },
      {
        titulo: `ISSS ${TASAS.isssTrabajador}%`,
        formula: `${fmtMoney(v.isssBase)} × ${TASAS.isssTrabajador}% = ${fmtMoney(v.isss)}`,
        valor: fmtMoney(v.isss),
        explicacion: v.isssTopeAplicado
          ? 'El 3% no se aplica sobre todo el bruto de la vacación, sino solo sobre la base que quedó bajo el tope mensual.'
          : 'El 3% se aplica sobre todo el pago de vacaciones, porque aún cabe bajo el tope del mes.',
        articulo: 'Ley del Seguro Social, Art. 29 (régimen general de salud: 3% el trabajador, 7.5% el empleador).',
      },
      {
        titulo: 'Total menos AFP e ISSS',
        formula: `${fmtMoney(v.total)} − ${fmtMoney(v.afp)} − ${fmtMoney(v.isss)} = ${fmtMoney(v.netoSinRenta)}`,
        valor: fmtMoney(v.netoSinRenta),
        explicacion: 'Lo que queda de la vacación después de esas dos cotizaciones. El Impuesto sobre la Renta no se calcula aquí: depende de todo lo gravado en el mes de pago.',
        articulo: 'D.E. N.º 10 de 2025, Art. 1 literal g): las remuneraciones extraordinarias como las vacaciones se valoran con la tabla mensual; si no hay retención, se suman al salario del mes. Tramo exento: $550.00 (literal a).',
        destacado: true,
      },
    ]
    return (
      <div className="space-y-4">
        {sector === 'publico' ? (
          <p className="border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Este desglose es el del Código de Trabajo (Art. 177). La Ley de Asuetos, Vacaciones y
            Licencias de los Empleados Públicos (Decreto N.º 17, Art. 1) regula otro régimen para los
            empleados públicos: licencia a título de vacaciones en tres períodos al año (8 días en
            Semana Santa, 6 del 1 al 6 de agosto y 10 del 24 de diciembre al 2 de enero), sin el
            recargo del 30% de ese Art. 177.
          </p>
        ) : null}
        <KpiGrid
          items={[
            { label: 'Días de vacación', value: `${v.dias} días`, sub: 'Art. 177' },
            { label: 'Salario de 15 días', value: fmtMoney(v.salarioDias), sub: `${fmtMoney(v.diario)} × ${v.dias}` },
            { label: `Recargo ${v.recargoPct}%`, value: fmtMoney(v.recargo), sub: 'Art. 177' },
            { label: 'Total a recibir', value: fmtMoney(v.total), sub: 'Antes de descuentos', accent: true },
          ]}
        />
        <PasosCalculo pasos={pasos} />
        <div className="border border-mtps-line bg-white px-4 py-3 text-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/60">
            Descuentos sobre el pago de vacaciones
          </p>
          <ul className="mt-1 space-y-0.5 font-mono text-sm text-mtps-ink">
            <li>
              AFP {TASAS.afpTrabajador}%: {fmtMoney(v.total)} × {TASAS.afpTrabajador}% = {fmtMoney(v.afp)}
            </li>
            <li>
              ISSS {TASAS.isssTrabajador}%:{' '}
              {v.isssTopeAplicado
                ? `${fmtMoney(v.isssBase)} × ${TASAS.isssTrabajador}% = ${fmtMoney(v.isss)} (base limitada por el tope mensual de ${fmtMoney(v.isssTope)})`
                : `${fmtMoney(v.total)} × ${TASAS.isssTrabajador}% = ${fmtMoney(v.isss)}`}
            </li>
            <li className="font-semibold text-mtps-navy">
              Total menos AFP e ISSS: {fmtMoney(v.netoSinRenta)}
            </li>
          </ul>
          <p className="mt-2 text-xs text-slate-500">
            La vacación es remuneración afecta al ISSS (Reglamento de aplicación, Art. 3); el aguinaldo
            no lo es. El tope de {fmtMoney(TASAS.isssSalarioMaximo)} es mensual: si en la misma planilla
            se reportan el salario ordinario y el pago de vacaciones (Art. 185 CT: se paga antes de
            gozarlas), se suman y solo se cotiza hasta ese tope (Acuerdo CD #2015-0907JUL; INS-A-032;
            Reglamento, Art. 4). La Ley Integral del Sistema de Pensiones no establece un salario máximo cotizable para la AFP (Arts. 14 y 16): el 7.25% del trabajador se aplica sobre todo el pago. El ISR depende de todo lo
            gravado en el mes (D.E. N.º 10 de 2025, Art. 1 literales a y g). Son las mismas reglas de la
            pestaña Aportaciones.
          </p>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          Art. 177 Código de Trabajo: 15 días con salario ordinario más 30%. Art. 183: si el salario
          no es por unidad de tiempo, el diario sale de dividir los salarios ordinarios de los seis
          meses anteriores entre los días laborables. Art. 184: si el patrono da alojamiento o
          alimentación y se interrumpen durante la vacación, la remuneración sube 25% por cada uno.
          Art. 187: al terminar el contrato con responsabilidad del patrono (o despido de hecho sin
          causa legal) se paga la vacación proporcional al tiempo trabajado; si ya se cumplió el año
          continuo, se paga aunque no haya responsabilidad del patrono. Esa proporcional se calcula en
          la pestaña Cálculo. Art. 188: se prohíbe compensar las vacaciones en dinero.
          {prestacion.piso && sector === 'privado'
            ? ` El salario está bajo el mínimo de ${prestacion.etiqueta} (${fmtMoney(prestacion.minimo)}). El día se toma del D.E. 11, Art. 7: ${fmtMoney(prestacion.diario)}.`
            : ''}
        </p>
        <NormativaAsesoriaVacaciones />
      </div>
    )
  }

  if (panel === 'aguinaldo' && sector === 'publico') {
    return (
      <AguinaldoPublico
        salario={salario}
        ingreso={ingreso}
        onIngreso={onIngreso}
        salida={salida}
        onSalida={onSalida}
        diasExcluidos={diasExcluidos}
        onDiasExcluidos={onDiasExcluidos}
        pierdeDerecho={pierdeDerecho}
        onPierdeDerecho={onPierdeDerecho}
      />
    )
  }

  if (panel === 'aguinaldo') {
    const unoATres = diarioCt * 15
    const tresADiez = diarioCt * 19
    const diezMas = diarioCt * 21
    const porFecha = calcularAguinaldoPorIngreso(
      salario,
      ingreso,
      new Date(),
      salida,
      sector === 'privado' && prestacion.piso ? prestacion.diario : undefined,
    )
    return (
      <div className="space-y-4">
        <CampoIngreso ingreso={ingreso} onIngreso={onIngreso} salida={salida} onSalida={onSalida} />
        <ResultadoIngresoAguinaldo
          salario={salario}
          ingreso={ingreso}
          salida={salida}
          diario={sector === 'privado' && prestacion.piso ? prestacion.diario : undefined}
        />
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
        <PasosCalculo
          pasos={[
            {
              titulo: 'Salario diario',
              formula: `${fmtMoney(salario)} ÷ 30 = ${fmtMoney(diarioCt)}`,
              valor: fmtMoney(diarioCt),
              explicacion: 'Se divide el salario del mes entre 30 días.',
              articulo: 'Art. 198 Código de Trabajo: el aguinaldo se paga en días de salario.',
            },
            {
              titulo: '1 año y menos de 3 años de servicio',
              formula: `${fmtMoney(diarioCt)} × 15 = ${fmtMoney(unoATres)}`,
              valor: fmtMoney(unoATres),
              explicacion: 'Quince días de salario.',
              articulo: 'Art. 198, numeral 1.º',
            },
            {
              titulo: '3 años o más y menos de 10 años de servicio',
              formula: `${fmtMoney(diarioCt)} × 19 = ${fmtMoney(tresADiez)}`,
              valor: fmtMoney(tresADiez),
              explicacion: 'Diecinueve días de salario.',
              articulo: 'Art. 198, numeral 2.º',
            },
            {
              titulo: '10 años o más de servicio',
              formula: `${fmtMoney(diarioCt)} × 21 = ${fmtMoney(diezMas)}`,
              valor: fmtMoney(diezMas),
              explicacion: 'Veintiún días de salario.',
              articulo: 'Art. 198, numeral 3.º. La antigüedad se cuenta al 12 de diciembre (Art. 200, D.L. 669).',
            },
          ]}
        />
        <div>
          <h3 className="mb-1 text-sm font-semibold text-mtps-navy">Aguinaldo proporcional</h3>
          <p className="mb-2 text-[11px] text-slate-500">
            Ciclo al 12 de diciembre de {p.aguinaldoAnio.anio}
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
                    {fmtMoney((diarioCt * 15 * cell.diasLaborados) / p.aguinaldoAnio.diasAnio)}
                </p>
              </li>
              )
            })}
          </ul>
        </div>
        <p className="text-xs text-slate-500">
          Art. 197, 198, 200 y 202 del Código de Trabajo, según el D.L. 669. La fecha de referencia
          es el 12 de diciembre. Si el contrato se renueva cada año, la fecha de ingreso es la del
          primer día, no la de la última renovación. El pago puede hacerse desde el 1 de octubre
          hasta el 20 de diciembre, en un solo pago. Si hay fecha de salida anterior al 12 de
          diciembre, el Art. 202 paga solo la parte proporcional.
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          Esa fecha es según lo indica el campo Fecha que Ingreso a Laborar. Si no cierran un mes de
          30 días, el resultado usa esos días tal como quedaron hasta el 12 de diciembre.
        </p>
      </div>
    )
  }

  if (panel === 'calculo') {
    return <CalculoLiquidacionPanel salarioInicial={salario} rubroInicial={rubro} />
  }

  const q25 = p.quincena25
  const pagosPublicos =
    sector === 'publico' && ingreso
      ? pagosQuincena25Publica(salario, ingreso, new Date(), salida, diasExcluidos, pierdeDerecho)
      : null
  const ocultarEscalaPublica = Boolean(pagosPublicos?.length && pagosPublicos.every((pago) => pago.sinDerecho))
  const pagosPrivados =
    sector === 'privado' && ingreso
      ? pagosQuincena25Privada(salario, ingreso, new Date(), salida)
      : null
  const ocultarEscalaPrivada = Boolean(pagosPrivados?.length && pagosPrivados.every((pago) => pago.sinDerecho))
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
          discrepa, prevalece la ley (Art. 8). Sector privado: (ese 50% × días) / 365, con corte el
          14 de enero. Sector público: desde 180 días el 50% es íntegro; con al menos un mes, esa
          cantidad sobre 180 días (D.L. 761, Art. 3).
        </p>

        {q25.aplica ? (
          <>
            <CampoIngreso ingreso={ingreso} onIngreso={onIngreso} salida={salida} onSalida={onSalida} />
            {sector === 'publico' ? (
              <AjustesPublicos
                diasExcluidos={diasExcluidos}
                onDiasExcluidos={onDiasExcluidos}
                pierdeDerecho={pierdeDerecho}
                onPierdeDerecho={onPierdeDerecho}
              />
            ) : null}
            <ResultadoIngresoQ25
              salario={salario}
              ingreso={ingreso}
              sector={sector}
              salida={salida}
              diasExcluidos={diasExcluidos}
              pierdeDerecho={pierdeDerecho}
            />
            {sector === 'privado' ? (
              ocultarEscalaPrivada ? null : (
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
                      marcado={marcarTarjetaQ25(
                        cell,
                        salario,
                        ingreso,
                        sector,
                        salida,
                        diasExcluidos,
                        pierdeDerecho,
                      )}
                    />
                  ))}
                </ul>
              </div>
              )
            ) : ocultarEscalaPublica ? null : (
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/80">
                  Sector público y municipal
                </h4>
                <p className="text-[11px] text-slate-500">
                  Desde 180 días el pago es el 50% íntegro. Con al menos un mes y menos de seis, la
                  parte proporcional de ese 50% sobre 180 días. D.L. 761, Art. 3; LEQ25, Art. 2 y 3.
                </p>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                  {q25.publico.map((cell) => (
                    <TarjetaQ25
                      key={cell.id}
                      cell={cell}
                      marcado={marcarTarjetaQ25(
                        cell,
                        salario,
                        ingreso,
                        sector,
                        salida,
                        diasExcluidos,
                        pierdeDerecho,
                      )}
                    />
                  ))}
                </ul>
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-slate-500">
              El Art. 3 de la LEQ25 paga la Quincena 25 si el contrato termina con responsabilidad
              del empleador o hay despido de hecho sin causa legal antes del 25 de enero, y se
              cumplió el Art. 2. Una fecha de salida no acredita esa causa. Sector público:
              obligatorio en 2026 (Art. 6). Sector privado: voluntario en 2026 y obligatorio desde
              enero de 2027.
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
  sector: SectorLaboral,
  salida: string,
  diasExcluidos: number,
  pierdeDerecho: boolean,
): boolean {
  const resultado = calcularQuincena25PorIngreso(
    salario,
    ingreso,
    new Date(),
    sector,
    salida,
    diasExcluidos,
    pierdeDerecho,
  )
  const delSector =
    sector === 'publico' ? cell.id.startsWith('publico') : cell.id.startsWith('privado')
  if (!resultado || resultado.dias <= 0 || resultado.sinDerecho) return Boolean(cell.destacado) && !ingreso
  if (!delSector) return false
  if (resultado.integro) return cell.id === 'privado-anio' || cell.id === 'publico-seis'
  return cell.dias === resultado.dias
}

function AguinaldoPublico({
  salario,
  ingreso,
  onIngreso,
  salida,
  onSalida,
  diasExcluidos,
  onDiasExcluidos,
  pierdeDerecho,
  onPierdeDerecho,
}: {
  salario: number
  ingreso: string
  onIngreso: (valor: string) => void
  salida: string
  onSalida: (valor: string) => void
  diasExcluidos: number
  onDiasExcluidos: (valor: number) => void
  pierdeDerecho: boolean
  onPierdeDerecho: (valor: boolean) => void
}) {
  const base = calcularCompensacionPublica(salario)
  const porFecha = calcularCompensacionPublicaPorIngreso(
    salario,
    ingreso,
    new Date(),
    salida,
    diasExcluidos,
    pierdeDerecho,
  )
  return (
    <div className="space-y-4">
      <CampoIngreso ingreso={ingreso} onIngreso={onIngreso} salida={salida} onSalida={onSalida} />
      <AjustesPublicos
        diasExcluidos={diasExcluidos}
        onDiasExcluidos={onDiasExcluidos}
        pierdeDerecho={pierdeDerecho}
        onPierdeDerecho={onPierdeDerecho}
      />
      <ResultadoCompensacion
        salario={salario}
        ingreso={ingreso}
        salida={salida}
        diasExcluidos={diasExcluidos}
        pierdeDerecho={pierdeDerecho}
      />
      <div
        className={`border px-4 py-3 text-sm font-medium ${
          base.topeAplicado
            ? 'border-amber-200 bg-amber-50 text-amber-950'
            : 'border-emerald-200 bg-emerald-50 text-emerald-950'
        }`}
      >
        {base.topeAplicado
          ? `El salario supera el tope de ${fmtMoney(base.techo)}. La compensación íntegra es ese tope.`
          : `El salario de diciembre es menor que el tope de ${fmtMoney(base.techo)}. La compensación íntegra es el salario.`}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
        {base.meses.map((cell) => {
          const marcado =
            porFecha && porFecha.dias > 0
              ? porFecha.tramo === 'integro'
                ? cell.integro
                : porFecha.tramo === 'proporcional' && porFecha.dias === cell.dias
              : cell.integro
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
                {cell.integro ? '6 meses o más' : `${cell.meses} mes${cell.meses > 1 ? 'es' : ''}`}
              </p>
              <p className={`text-[10px] ${marcado ? 'text-white/70' : 'text-slate-500'}`}>
                {cell.dias} días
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
      <p className="text-xs text-slate-500">
        Art. 3, 8, 9 y 11 del D.L. 761. Seis meses o más en {base.anio}: el menor entre el salario
        de diciembre y el 150% de {fmtMoney(base.salarioMinimo)} (D.E. 11, comercio, industria y
        servicios, vigente al 30 de junio de {base.referenciaAnio}). De uno a cinco meses, esa
        cantidad según los días. El pago es antes del 23 de diciembre. No lleva descuento de renta
        y es inembargable (Art. 7).
      </p>
      <p className="text-[11px] leading-relaxed text-slate-500">
        Esa fecha es según lo indica el campo Fecha que Ingreso a Laborar. Los días se cuentan del
        1 de enero al 31 de diciembre de {base.anio}, o hasta la fecha de salida si cae en diciembre.
        Quien sale antes de diciembre no está en servicio ese mes y no genera pago (Art. 3). Menos
        de un mes no genera pago. Las suspensiones y las licencias sin goce de sueldo, salvo
        enfermedad, se restan en el campo de días. Una suspensión mayor de un mes, o la destitución
        por falta en el servicio, quita el derecho.
      </p>
    </div>
  )
}

function ResultadoCompensacion({
  salario,
  ingreso,
  salida,
  diasExcluidos,
  pierdeDerecho,
}: {
  salario: number
  ingreso: string
  salida: string
  diasExcluidos: number
  pierdeDerecho: boolean
}) {
  const resultado = calcularCompensacionPublicaPorIngreso(
    salario,
    ingreso,
    new Date(),
    salida,
    diasExcluidos,
    pierdeDerecho,
  )
  if (!resultado) return null
  const coincideMes =
    resultado.tramo === 'proporcional' && resultado.dias % 30 === 0 && resultado.dias > 0
  const texto =
    resultado.tramo === 'integro'
      ? 'Completa seis meses o más: el pago es la compensación íntegra.'
      : resultado.tramo === 'sinDerecho'
        ? pierdeDerecho
          ? 'La suspensión mayor de un mes o la destitución por falta quita el derecho.'
          : resultado.corte.mes !== 12
            ? 'La salida es anterior a diciembre: no está en servicio ese mes.'
            : 'No completa un mes de servicio en el año: no genera pago.'
        : coincideMes
          ? 'Coincide con un mes cerrado de la cuadrícula.'
          : 'No cierra un mes de 30 días: este monto usa los días exactos sobre 180.'
  return (
    <div className="border border-mtps-navy bg-mtps-navy px-4 py-3 text-white">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
        Resultado según la fecha de ingreso
      </p>
      <p className="mt-1 font-mono text-xl font-bold tabular-nums">
        {resultado.dias} días · {fmtMoney(resultado.monto)}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/80">
        Servicio en {resultado.anio}
        {resultado.corte.mes === 12 ? `, hasta el ${resultado.corte.dia} de diciembre` : ''}. {texto}
      </p>
    </div>
  )
}

function CampoIngreso({
  ingreso,
  onIngreso,
  salida,
  onSalida,
}: {
  ingreso: string
  onIngreso: (valor: string) => void
  salida: string
  onSalida: (valor: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="block max-w-xs flex-1">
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
        <label className="block max-w-xs flex-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
            Fecha de salida
          </span>
          <input
            id="calculadoralaboralsection-salida"
            name="calculadoralaboralsection-salida"
            type="date"
            value={salida}
            onChange={(e) => onSalida(e.target.value)}
            className="mt-1 w-full border border-mtps-line bg-white px-3 py-2 font-mono text-sm text-mtps-navy outline-none focus:border-mtps-navy"
          />
        </label>
      </div>
      <p className="border border-amber-400 bg-amber-100 px-3 py-2 text-sm font-semibold leading-snug text-amber-950">
        La fecha de salida no es necesaria para el cálculo. Déjala vacía si la persona sigue
        laborando. Llénala solo si indica que tiene planeado retirarse.
      </p>
    </div>
  )
}

function AjustesPublicos({
  diasExcluidos,
  onDiasExcluidos,
  pierdeDerecho,
  onPierdeDerecho,
}: {
  diasExcluidos: number
  onDiasExcluidos: (valor: number) => void
  pierdeDerecho: boolean
  onPierdeDerecho: (valor: boolean) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block max-w-xs">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
            Días que no cuentan
          </span>
          <input
            id="calculadoralaboralsection-dias-excluidos"
            name="calculadoralaboralsection-dias-excluidos"
            type="number"
            min={0}
            step={1}
            value={diasExcluidos}
            aria-describedby="calculadoralaboralsection-dias-excluidos-ayuda"
            onChange={(e) => onDiasExcluidos(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 w-full border border-mtps-line bg-white px-3 py-2 font-mono text-sm text-mtps-navy outline-none focus:border-mtps-navy"
          />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-mtps-navy">
          <input
            id="calculadoralaboralsection-pierde-derecho"
            name="calculadoralaboralsection-pierde-derecho"
            type="checkbox"
            checked={pierdeDerecho}
            onChange={(e) => onPierdeDerecho(e.target.checked)}
          />
          Suspensión mayor de un mes o destitución por falta
        </label>
      </div>
      <p
        id="calculadoralaboralsection-dias-excluidos-ayuda"
        className="max-w-3xl text-[11px] leading-relaxed text-slate-500"
      >
        Días de suspensión y de licencia sin goce de sueldo dentro del período. Se restan del tiempo
        de servicio. La licencia por enfermedad sí cuenta, y también la licencia con goce de sueldo
        (Arts. 3 y 4 del D.L. 761).
      </p>
    </div>
  )
}

function ResultadoIngresoAguinaldo({
  salario,
  ingreso,
  salida,
  diario,
}: {
  salario: number
  ingreso: string
  salida: string
  diario?: number
}) {
  const resultado = calcularAguinaldoPorIngreso(salario, ingreso, new Date(), salida, diario)
  if (!resultado) return null
  const coincideMes =
    !resultado.cortado && resultado.tramo === 'proporcional' && resultado.dias % 30 === 0 && resultado.dias > 0
  const tramo =
    resultado.cortado
      ? `La salida es anterior al 12 de diciembre: proporcional de ${resultado.diasPrima || 15} días de salario.`
      : resultado.tramo === 'diezMas'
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
        {resultado.cortado
          ? 'Del ingreso a la salida.'
          : `Del ingreso al 12 de diciembre de ${resultado.corte.anio}.`}{' '}
        {tramo}
      </p>
    </div>
  )
}

function ResultadoIngresoQ25({
  salario,
  ingreso,
  sector,
  salida,
  diasExcluidos,
  pierdeDerecho,
}: {
  salario: number
  ingreso: string
  sector: SectorLaboral
  salida: string
  diasExcluidos: number
  pierdeDerecho: boolean
}) {
  const pagos =
    sector === 'publico'
      ? pagosQuincena25Publica(salario, ingreso, new Date(), salida, diasExcluidos, pierdeDerecho)
      : pagosQuincena25Privada(salario, ingreso, new Date(), salida)
  if (pagos) {
    if (!pagos.length) return null
    return (
      <div className="space-y-2">
        {pagos.map((pago) =>
          pago.sinDerecho ? (
            <div key={pago.pagoAnio} className="border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
              <p className="text-[10px] font-semibold uppercase tracking-wide">
                Pago de enero de {pago.pagoAnio}
              </p>
              <p className="mt-1 text-sm font-semibold">Sin derecho. No se muestra monto.</p>
              <p className="mt-1 text-[11px] leading-relaxed">{pago.motivo}</p>
              <p className="mt-1 text-[11px] font-semibold">{pago.articulo}.</p>
            </div>
          ) : (
            <div key={pago.pagoAnio} className="border border-mtps-navy bg-mtps-navy px-4 py-3 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
                Pago de enero de {pago.pagoAnio}
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {pago.dias} días · {fmtMoney(pago.monto)}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/80">{pago.motivo}</p>
              <p className="mt-1 text-[11px] font-semibold text-white">{pago.articulo}.</p>
            </div>
          ),
        )}
      </div>
    )
  }
  return null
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
  const auth = useAuth()
  const puedeCalculo = canAccessCalculoLiquidacion(auth.profile?.roles)
  const paneles = useMemo(
    () => PANEL_META.filter((m) => m.id !== 'calculo' || puedeCalculo),
    [puedeCalculo],
  )
  const [salarioStr, setSalarioStr] = useState('500')
  const [ingreso, setIngreso] = useState('')
  const [salida, setSalida] = useState('')
  const [sector, setSector] = useState<SectorLaboral>('privado')
  const [rubro, setRubro] = useState<RubroMinimoId>('comercio')
  const [diasExcluidos, setDiasExcluidos] = useState(0)
  const [pierdeDerecho, setPierdeDerecho] = useState(false)
  const [panel, setPanel] = useState<PanelId>('resumen')
  const salario = Math.max(0, Number(salarioStr) || 0)
  const meta = paneles.find((m) => m.id === panel) ?? paneles[0]!

  useEffect(() => {
    if (panel === 'calculo' && !puedeCalculo) setPanel('resumen')
  }, [panel, puedeCalculo])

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

      {panel === 'calculo' ? null : (
            <div className="flex flex-col gap-2 border border-mtps-line bg-white px-4 py-2.5 sm:flex-row sm:items-end sm:justify-between">
              <label className="block min-w-0 flex-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
                  Salario mensual (USD)
                </span>
                <input
              id="calculadoralaboralsection-salariostr"
              name="calculadoralaboralsection-salariostr"
                  type="number"
                  min={0}
                  step={0.01}
                  value={salarioStr}
                  onChange={(e) => setSalarioStr(e.target.value)}
                  className="mt-1 w-full max-w-xs border border-mtps-line bg-mtps-mist/30 px-3 py-2 font-mono text-lg tabular-nums text-mtps-navy outline-none focus:border-mtps-navy"
                />
              </label>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
              Sector
            </span>
            <div className="flex gap-2">
              {(
                [
                  { id: 'privado' as const, label: 'Privado' },
                  { id: 'publico' as const, label: 'Público' },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setSector(op.id)}
                  className={`border px-3 py-1.5 text-xs font-medium ${
                    sector === op.id
                      ? 'border-mtps-navy bg-mtps-navy text-white'
                      : 'border-mtps-line text-mtps-navy hover:bg-mtps-mist'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>
          {sector === 'privado' ? (
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
                Rubro del salario mínimo
              </span>
              <select
                id="calculadoralaboralsection-rubro"
                name="calculadoralaboralsection-rubro"
                value={rubro}
                onChange={(e) => setRubro(e.target.value as RubroMinimoId)}
                className="mt-1 max-w-xs border border-mtps-line bg-white px-3 py-1.5 text-xs text-mtps-navy outline-none focus:border-mtps-navy"
              >
                {RUBROS_SALARIO_MINIMO.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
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
      )}

            <div className="flex flex-col gap-3 lg:flex-row">
              <nav
                className="flex shrink-0 gap-1 overflow-x-auto border border-mtps-line bg-mtps-paper p-1 lg:w-48 lg:flex-col lg:overflow-visible"
                aria-label="Paneles de la calculadora"
              >
          {paneles.map((m) => (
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
            <p className="text-sm text-slate-600">
              {panel === 'aguinaldo' && sector === 'publico'
                ? 'D.L. 761 · compensación adicional en efectivo'
                : meta.sub}
            </p>
          </div>
          <PanelBody
            panel={panel}
            salario={salario}
            ingreso={ingreso}
            onIngreso={setIngreso}
            salida={salida}
            onSalida={setSalida}
            sector={sector}
            rubro={rubro}
            diasExcluidos={diasExcluidos}
            onDiasExcluidos={setDiasExcluidos}
            pierdeDerecho={pierdeDerecho}
            onPierdeDerecho={setPierdeDerecho}
          />
        </section>
      </div>
    </div>
  )
}

const NORMATIVA_VACACIONES: { titulo: string; resumen: string; fuente: string }[] = [
  {
    titulo: 'Art. 177 Código de Trabajo',
    resumen:
      'Tras un año de trabajo continuo con el mismo patrono, corresponden 15 días de vacación, remunerados con el salario ordinario de ese lapso más un 30%. Son 15 días siempre: no aumentan con más años de servicio.',
    fuente:
      'Código de Trabajo, Libro I, Título III, Capítulo V «De la vacación anual remunerada». Texto verificado con la compilación de la Asamblea Legislativa y el PDF del MTPS (Decreto N.º 15).',
  },
  {
    titulo: 'Art. 178 Código de Trabajo',
    resumen:
      'Los asuetos y el descanso semanal que caigan dentro de la vacación no la alargan, pero la vacación no puede empezar en esos días. Los descansos semanales compensatorios no se incluyen en el período de vacaciones.',
    fuente: 'Código de Trabajo, Art. 178. Misma fuente oficial que el Art. 177.',
  },
  {
    titulo: 'Art. 179 Código de Trabajo',
    resumen:
      'El año de trabajo continuo se cuenta desde la fecha en que el trabajador empezó a prestar servicios y vence en la misma fecha de cada año posterior.',
    fuente: 'Código de Trabajo, Art. 179.',
  },
  {
    titulo: 'Art. 180 Código de Trabajo',
    resumen:
      'Para tener derecho a vacaciones hay que acreditar un mínimo de 200 días trabajados en el año, aunque el contrato no exija trabajar todos los días de la semana ni la jornada máxima cada día.',
    fuente: 'Código de Trabajo, Art. 180.',
  },
  {
    titulo: 'Art. 181 Código de Trabajo',
    resumen:
      'La suspensión del contrato no interrumpe la continuidad del trabajo, pero los días de suspensión no se cuentan como días trabajados para el Art. 180.',
    fuente: 'Código de Trabajo, Art. 181.',
  },
  {
    titulo: 'Art. 182 Código de Trabajo',
    resumen:
      'El patrono señala la época de goce y debe avisar la fecha de inicio con al menos 30 días de anticipación. El trabajador debe gozarlas dentro de 4 meses (si hay hasta 100 trabajadores) o 6 meses (si hay más de 100), contados desde que completa el año de servicio.',
    fuente: 'Código de Trabajo, Art. 182.',
  },
  {
    titulo: 'Art. 183 Código de Trabajo',
    resumen:
      'Si el salario es por unidad de tiempo, se toma el salario básico a la fecha en que goza la vacación. En cualquier otra forma de estipulación, el diario sale de dividir los salarios ordinarios de los seis meses anteriores entre los días laborables de ese período.',
    fuente: 'Código de Trabajo, Art. 183, ordinales 1.º y 2.º.',
  },
  {
    titulo: 'Art. 184 Código de Trabajo',
    resumen:
      'Si el patrono da alojamiento, alimentación o ambos, y se interrumpen durante la vacación, la remuneración de las vacaciones sube un 25% por cada una de esas prestaciones.',
    fuente: 'Código de Trabajo, Art. 184.',
  },
  {
    titulo: 'Art. 185 Código de Trabajo',
    resumen:
      'La remuneración de las vacaciones debe pagarse inmediatamente antes de que el trabajador empiece a gozarlas, y cubre todos los días entre la fecha en que se va y aquella en que debe volver al trabajo.',
    fuente: 'Código de Trabajo, Art. 185.',
  },
  {
    titulo: 'Art. 186 Código de Trabajo',
    resumen: 'Esta disposición está derogada.',
    fuente: 'Código de Trabajo, Art. 186: «DEROGADO. (8)».',
  },
  {
    titulo: 'Art. 187 Código de Trabajo',
    resumen:
      'Si el contrato termina con responsabilidad del patrono, o hay despido de hecho sin causa legal, se paga la vacación proporcional al tiempo trabajado. Si ya se cumplió el año continuo de servicio, se paga aunque el contrato termine sin responsabilidad del patrono. Esa proporcional se calcula en la pestaña Cálculo.',
    fuente: 'Código de Trabajo, Art. 187.',
  },
  {
    titulo: 'Art. 188 Código de Trabajo',
    resumen:
      'Se prohíbe compensar las vacaciones en dinero o en especie, y también fraccionarlas o acumularlas. A la obligación del patrono de darlas corresponde la del trabajador de tomarlas.',
    fuente: 'Código de Trabajo, Art. 188.',
  },
  {
    titulo: 'Art. 189 Código de Trabajo',
    resumen:
      'El patrono puede dar vacación colectiva a todo el personal en un mismo período; entonces no se exigen el año del Art. 177 ni los 200 días del Art. 180. También puede, de acuerdo con la mayoría de los trabajadores, fraccionarlas: si son dos períodos, cada uno de al menos 10 días; si son tres o más, al menos 7 días cada uno.',
    fuente:
      'Código de Trabajo, Art. 189. El inciso primero todavía remite al Art. 186, que está derogado; se transcribe así porque ese es el texto vigente.',
  },
  {
    titulo: 'Ley del Seguro Social, Art. 29',
    resumen:
      'Las cuotas se determinan sobre la remuneración afecta al Seguro Social. En el régimen general de salud, el patrono aporta el 7.5% y el trabajador el 3%.',
    fuente: 'Ley del Seguro Social, Art. 29 (inciso del régimen general de salud). También citado en la base legal de INS-A-032.',
  },
  {
    titulo: 'Reglamento de aplicación del Régimen del Seguro Social, Art. 3',
    resumen:
      'Es remuneración afecta la retribución total por los servicios, sea periódica o no, fija o variable, ordinaria o extraordinaria. No lo son los viáticos, los aguinaldos ni las gratificaciones extraordinarias. Por eso esta calculadora cotiza ISSS sobre la vacación y no sobre el aguinaldo.',
    fuente: 'Reglamento para la Aplicación del Régimen del Seguro Social, Art. 3. Compilación ISSS v.2019 y base legal de INS-A-032.',
  },
  {
    titulo: 'Reglamento de aplicación, Art. 4, y tope de $1,000',
    resumen:
      'Si la remuneración del mes supera el límite, el trabajador sigue asegurado, pero solo cotiza y recibe prestaciones hasta ese límite. El límite vigente es $1,000.00 de salario máximo de cotización: 3% del trabajador (máx. $30) y 7.5% del empleador (máx. $75). El tope es mensual: si en la misma planilla se reportan salario y vacación, se suman y solo se cotiza hasta $1,000.',
    fuente:
      'Reglamento, Art. 4 (se cotiza solo hasta el límite). Acuerdo de Consejo Directivo #2015-0907JUL del 27 de julio de 2015, vigente desde las planillas de agosto de 2015, documentado en el Instructivo ISSS INS-A-032 (pestaña Marco institucional). La compilación ISSS v.2019 aún publica el monto histórico en colones; el monto actual se toma del Acuerdo y del instructivo.',
  },
  {
    titulo: 'AFP 7.25% — Ley Integral del Sistema de Pensiones, Arts. 14 y 16',
    resumen:
      'El trabajador cotiza el 7.25% y el empleador el 8.75% (tasa total 16%). El período de vacaciones forma parte del ingreso base de cotización; el aguinaldo no. A diferencia del ISSS, esta ley no establece un salario máximo cotizable: el Art. 14 solo fija un piso (el salario mínimo legal, con las excepciones que indica), no un techo. La pensión máxima de US$ 3,000.00 es un tope del beneficio, no de la base de cotización.',
    fuente:
      'Ley Integral del Sistema de Pensiones (D.L. N.º 614, 20 de diciembre de 2022; vigente, con reformas D.L. 461/2025 y D.L. 672/2026 que no tocaron estos artículos). Art. 14 (ingreso base, inclusive el período de vacaciones; no hay techo) y Art. 16 (7.25% del trabajador). Texto completo en Marco institucional, «Ley Integral Pensiones».',
  },
  {
    titulo: 'Impuesto sobre la Renta — D.E. N.º 10 de 2025',
    resumen:
      'La tabla mensual deja sin retención el tramo hasta $550.00. Las remuneraciones extraordinarias, como las vacaciones, se valoran con esa tabla; si no resulta retención, se suman al salario del mes. Por eso el ISR de la vacación no se calcula aislado en esta pestaña.',
    fuente: 'Decreto Ejecutivo N.º 10 de 2025 (30 de abril de 2025, vigente desde mayo de 2025), Art. 1 literales a) y g).',
  },
]

function NormativaAsesoriaVacaciones() {
  return (
    <section className="border border-mtps-line bg-white px-4 py-3">
      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/60">
        Normativa para la asesoría
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">
        Textos verificados para explicar el derecho y los descuentos. El articulado completo está
        en Normativa (Código de Trabajo y Marco institucional, incluidas la ficha INS-A-032 y la Ley Integral del Sistema de Pensiones).
      </p>
      <ul className="mt-3 space-y-3">
        {NORMATIVA_VACACIONES.map((item) => (
          <li key={item.titulo}>
            <p className="text-sm font-semibold text-mtps-navy">{item.titulo}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-mtps-ink">{item.resumen}</p>
            <p className="mt-0.5 text-xs text-slate-500">{item.fuente}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
