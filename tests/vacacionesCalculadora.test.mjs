import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PANEL_META,
  TASAS,
  baseCotizableIsss,
  calcularPrestaciones,
  calcularVacacionAnual,
  diarioParaPrestacion,
} from '../src/modules/normativa/lib/calculadoraLaboral.ts'

const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, msg ?? `${a} != ${b}`)

test('vacación Art. 177: 15 días + 30% con salario de $500 da $325.00', () => {
  const v = calcularVacacionAnual(500)
  cerca(v.diario, 500 / 30)
  assert.equal(v.dias, 15)
  cerca(v.salarioDias, 250)
  assert.equal(v.recargoPct, 30)
  cerca(v.recargo, 75)
  cerca(v.total, 325)
  assert.equal(v.total.toFixed(2), '325.00')
})

test('vacación: no hay escala de 20 o 21 días por antigüedad', () => {
  const v = calcularVacacionAnual(500)
  assert.equal(v.dias, 15)
  assert.deepEqual(Object.keys(v).sort(), [
    'afp', 'diario', 'dias', 'isss', 'isssBase', 'isssSaldoTope', 'isssTope',
    'isssTopeAplicado', 'netoSinRenta', 'recargo', 'recargoPct',
    'salarioDias', 'salarioMensual', 'total',
  ])
  const p = calcularPrestaciones(500)
  assert.equal(p.vacaciones.dias, 15)
  assert.equal('dosAnos' in p.vacaciones, false)
  assert.equal('tresAnos' in p.vacaciones, false)
})

test('vacación: total = salario/30 × 15 × 1.30 para otros salarios', () => {
  for (const s of [365, 408.8, 1000, 1234.56]) {
    cerca(calcularVacacionAnual(s).total, (s / 30) * 15 * 1.3)
  }
  assert.equal(calcularVacacionAnual(0).total, 0)
  assert.equal(calcularVacacionAnual(-5).total, 0)
})

test('vacación: descuentos AFP 7.25% e ISSS 3% sobre el total, sin renta', () => {
  const v = calcularVacacionAnual(500)
  cerca(v.afp, 325 * 0.0725)
  cerca(v.isss, 9.75)
  cerca(v.netoSinRenta, 325 - 325 * 0.0725 - 9.75)
  assert.equal(v.netoSinRenta.toFixed(2), '291.69')
})

test('vacación: salario bajo el mínimo usa el diario del D.E. 11, Art. 7', () => {
  const pr = diarioParaPrestacion(200, 'comercio')
  assert.equal(pr.piso, true)
  const v = calcularVacacionAnual(200, pr.diario)
  cerca(v.total, pr.diario * 15 * 1.3)
  assert.ok(v.total > (200 / 30) * 15 * 1.3)
})

test('el subtítulo del panel cita Art. 177 y 183, no 177–181', () => {
  const meta = PANEL_META.find((m) => m.id === 'vacaciones')
  assert.match(meta.sub, /177/)
  assert.doesNotMatch(meta.sub, /177–181/)
})

test('aguinaldo Art. 198: escala 15/19/21 días sin cambios', () => {
  const p = calcularPrestaciones(600)
  cerca(p.aguinaldo.unoATres, 20 * 15)
  cerca(p.aguinaldo.tresADiez, 20 * 19)
  cerca(p.aguinaldo.diezMas, 20 * 21)
})

test('ISR: tabla mensual del D.E. N.º 10 de 2025 (tramo exento $550)', async () => {
  const { calcRenta, ISR_TRAMOS } = await import('../src/modules/normativa/lib/calculadoraLaboral.ts')
  assert.equal(ISR_TRAMOS.t1Max, 550)
  assert.deepEqual(calcRenta(550), { monto: 0, tramo: 1, aplica: false })
  assert.deepEqual(calcRenta(500), { monto: 0, tramo: 1, aplica: false })
  const t2 = calcRenta(600)
  assert.equal(t2.tramo, 2)
  cerca(t2.monto, (600 - 550) * 0.1 + 17.67)
  assert.equal(calcRenta(895.24).tramo, 2)
  const t3 = calcRenta(1000)
  assert.equal(t3.tramo, 3)
  cerca(t3.monto, (1000 - 895.24) * 0.2 + 60)
  assert.equal(calcRenta(2038.1).tramo, 3)
  const t4 = calcRenta(3000)
  assert.equal(t4.tramo, 4)
  cerca(t4.monto, (3000 - 2038.1) * 0.3 + 288.57)
})

test('prestaciones: salario de $500 ya no retiene ISR (base $461.88 < $550)', () => {
  const p = calcularPrestaciones(500)
  assert.equal(p.renta.aplica, false)
  cerca(p.totalDescuentos, 500 * 0.1025)
  cerca(p.isssTrabajador, 15)
  assert.equal(p.isssTopeAplicado, false)
})

test('ISSS: tope mensual de $1,000 (Acuerdo CD #2015-0907JUL / INS-A-032)', () => {
  assert.equal(TASAS.isssSalarioMaximo, 1000)
  cerca(baseCotizableIsss(500), 500)
  cerca(baseCotizableIsss(1000), 1000)
  cerca(baseCotizableIsss(3000), 1000)
  const p = calcularPrestaciones(3000)
  assert.equal(p.isssTopeAplicado, true)
  cerca(p.isssBase, 1000)
  cerca(p.isssTrabajador, 30)
  cerca(p.isssEmpleador, 75)
  cerca(p.isssCombinado, 105)
})

test('AFP: 7.25% sobre el total, sin tope de cotización (Ley Integral Arts. 14 y 16)', () => {
  assert.equal(TASAS.afpTrabajador, 7.25)
  assert.equal(TASAS.afpEmpleador, 8.75)
  const alto = calcularVacacionAnual(3000)
  cerca(alto.total, 1950)
  cerca(alto.afp, 1950 * 0.0725)
  const bajo = calcularVacacionAnual(500)
  cerca(bajo.afp, 325 * 0.0725)
})

test('vacación: salario de $3,000 no suma ISSS adicional (el mes ya cubrió el tope)', () => {
  const v = calcularVacacionAnual(3000)
  cerca(v.diario, 100)
  cerca(v.salarioDias, 1500)
  cerca(v.recargo, 450)
  cerca(v.total, 1950)
  cerca(v.afp, 1950 * 0.0725)
  cerca(v.isssTope, 1000)
  cerca(v.isssSaldoTope, 0)
  cerca(v.isssBase, 0)
  cerca(v.isss, 0)
  assert.equal(v.isssTopeAplicado, true)
  cerca(v.netoSinRenta, 1950 - 1950 * 0.0725)
  assert.equal(v.netoSinRenta.toFixed(2), '1808.63')
})

test('vacación: salario de $800 deja $200 de saldo bajo el tope para el ISSS', () => {
  const v = calcularVacacionAnual(800)
  cerca(v.total, 520)
  cerca(v.isssSaldoTope, 200)
  cerca(v.isssBase, 200)
  cerca(v.isss, 6)
  assert.equal(v.isssTopeAplicado, true)
  cerca(v.netoSinRenta, 520 - 520 * 0.0725 - 6)
})
