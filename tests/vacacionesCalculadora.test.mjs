import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PANEL_META,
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
    'afp', 'diario', 'dias', 'isss', 'netoSinRenta', 'recargo', 'recargoPct',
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
