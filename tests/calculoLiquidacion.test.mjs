import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calcularLiquidacion,
  datosLiquidacionVacios,
  diarioTopeLiquidacion,
  montoDespido58,
  montoPrestacionRenuncia,
  montoSalarioMesEnCurso,
  montoVacacionProporcional,
  promedioDiarioComisiones,
} from '../src/modules/normativa/lib/calculoLiquidacion.ts'

function base(extra = {}) {
  return {
    ...datosLiquidacionVacios(),
    empresa: 'ACME',
    nombre: 'Ana',
    dui: '00000000-0',
    cargo: 'Agente',
    genero: 'Femenino',
    salarioMensual: 500,
    ingresoIso: '2022-05-02',
    salidaIso: '2026-01-29',
    ...extra,
  }
}

test('Art. 58 aplica tope de 4 veces el minimo diario del rubro', () => {
  const tope = diarioTopeLiquidacion('despido_58', 'comercio')
  assert.equal(tope.factor, 4)
  assert.ok(Math.abs(tope.diario - 13.44 * 4) < 1e-9)

  const alto = calcularLiquidacion(
    base({
      salarioMensual: 2000,
      ingresoIso: '2020-01-01',
      salidaIso: '2026-01-01',
      motivo: 'despido_58',
    }),
  )
  assert.ok(alto)
  assert.ok(alto.diarioTope <= tope.diario + 1e-9)
  assert.ok(alto.prestacion && alto.prestacion.monto > 0)
  assert.equal(alto.quincena25?.monto, 0)
  const esperado = montoDespido58(alto.diasServicio, alto.diarioTope)
  assert.ok(Math.abs(alto.prestacion.monto - esperado) < 1e-6)

  const conQ25 = calcularLiquidacion(
    base({
      salarioMensual: 500,
      ingresoIso: '2020-01-01',
      salidaIso: '2026-01-01',
      motivo: 'despido_58',
    }),
  )
  assert.ok(conQ25?.quincena25 && conQ25.quincena25.monto > 0)
})

test('D.L. 592 exige dos anos y tope de 2 veces el minimo', () => {
  const tope = diarioTopeLiquidacion('renuncia_592', 'comercio')
  assert.equal(tope.factor, 2)

  const corto = montoPrestacionRenuncia('renuncia_592', 400, tope.diario)
  assert.equal(corto.elegible, false)
  assert.equal(corto.monto, 0)

  const largo = calcularLiquidacion(base({ motivo: 'renuncia_592' }))
  assert.ok(largo)
  assert.ok(largo.diasServicio >= 730)
  assert.ok(largo.prestacion && largo.prestacion.monto > 0)
  assert.ok(largo.quincena25)
  assert.ok(largo.documentos.includes('preaviso'))
})

test('Art. 54 solo paga salario del mes; sin vacacion ni aguinaldo proporcionales', () => {
  const r = calcularLiquidacion(
    base({
      ingresoIso: '2020-01-01',
      salidaIso: '2026-06-15',
      motivo: 'renuncia_54',
      vacacionPeriodoAnteriorAdeudada: false,
      aguinaldoCicloAdeudado: false,
    }),
  )
  assert.ok(r)
  assert.equal(r.prestacion, null)
  assert.equal(r.vacaciones, null)
  assert.equal(r.aguinaldo, null)
  assert.equal(r.quincena25, null)
  assert.ok(r.salarioMes)
  const mes = montoSalarioMesEnCurso(500, { anio: 2026, mes: 6, dia: 15 })
  assert.equal(r.salarioMes.dias, mes.dias)
  assert.ok(Math.abs(r.salarioMes.monto - mes.monto) < 1e-9)
  assert.ok(Math.abs(r.total - mes.monto) < 1e-9)
  assert.ok(r.avisos.some((a) => /Art\. 187/.test(a)))
  assert.ok(r.avisos.some((a) => /Art\. 202/.test(a)))
})

test('Art. 54 con vacacion adeudada del periodo anterior', () => {
  const r = calcularLiquidacion(
    base({
      ingresoIso: '2020-01-01',
      salidaIso: '2026-06-15',
      motivo: 'renuncia_54',
      vacacionPeriodoAnteriorAdeudada: true,
      aguinaldoCicloAdeudado: false,
    }),
  )
  assert.ok(r)
  assert.ok(r.vacaciones && r.vacaciones.monto > 0)
  assert.match(r.vacaciones.articulo, /187/)
  assert.equal(r.aguinaldo, null)
})

test('Art. 54 comisiones son adeudo, no promedio diario', () => {
  const comisiones = [
    { mes: '2026-01', monto: 100, diasLaborados: 30 },
    { mes: '2026-02', monto: 50, diasLaborados: 20 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
  ]
  const r = calcularLiquidacion(
    base({
      ingresoIso: '2020-01-01',
      salidaIso: '2026-06-15',
      motivo: 'renuncia_54',
      comisiones,
      vacacionPeriodoAnteriorAdeudada: false,
      aguinaldoCicloAdeudado: false,
    }),
  )
  assert.ok(r)
  assert.equal(r.diarioComision, 0)
  assert.ok(r.comisionesAdeudo)
  assert.equal(r.comisionesAdeudo.monto, 150)
  assert.ok(Math.abs(r.total - (r.salarioMes.monto + 150)) < 1e-9)
  assert.ok(r.avisos.some((a) => /adeudadas/i.test(a)))
})

test('promedio de comisiones = suma montos / suma dias (Excel)', () => {
  const p = promedioDiarioComisiones([
    { mes: '2026-01', monto: 300, diasLaborados: 30 },
    { mes: '2026-02', monto: 150, diasLaborados: 20 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
    { mes: '', monto: 0, diasLaborados: 30 },
  ])
  assert.equal(p.total, 450)
  assert.equal(p.dias, 50)
  assert.ok(Math.abs(p.diario - 9) < 1e-9)
})

test('vacacion proporcional usa factor 1.30 sobre el periodo en curso', () => {
  const vac = montoVacacionProporcional(
    { anio: 2025, mes: 1, dia: 1 },
    { anio: 2025, mes: 7, dia: 1 },
    20,
  )
  assert.equal(vac.dias, 182)
  assert.ok(Math.abs(vac.monto - (15 / 365) * 182 * 20 * 1.3) < 1e-9)
})

test('aguinaldo se corta en despido anterior al 12 de diciembre', () => {
  const r = calcularLiquidacion(
    base({
      ingresoIso: '2024-01-01',
      salidaIso: '2026-06-15',
      motivo: 'despido_58',
    }),
  )
  assert.ok(r)
  assert.match(r.aguinaldo?.concepto || '', /proporcional/i)
  assert.ok((r.aguinaldo?.monto || 0) > 0)
})

test('D.L. 593 y 594 usan tope de comercio y servicios', () => {
  const p = diarioTopeLiquidacion('renuncia_593', 'agropecuario')
  const m = diarioTopeLiquidacion('renuncia_594', 'maquila')
  assert.equal(p.etiqueta, 'Comercio y servicios')
  assert.equal(m.etiqueta, 'Comercio y servicios')
  assert.ok(Math.abs(p.diario - m.diario) < 1e-9)
})
