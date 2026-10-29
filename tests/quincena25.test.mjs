import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calcularAguinaldoPorIngreso,
  calcularQuincena25,
  calcularQuincena25PorIngreso,
  corteAguinaldo,
  corteQuincena25,
} from '../src/modules/normativa/lib/calculadoraLaboral.ts'

test('quincena 25 sigue el Instructivo 01/2026', () => {
  const q = calcularQuincena25(500)
  assert.equal(q.aplica, true)
  assert.equal(q.monto, 250)
  const seis = q.privado.find((c) => c.titulo === '6 meses')
  assert.ok(seis)
  assert.equal(seis.dias, 180)
  assert.ok(Math.abs(seis.monto - (250 * 180) / 365) < 1e-9)
  assert.match(seis.articulo, /4\.5/)
  assert.match(seis.articulo, /4\.12\.b/)
  const anio = q.privado.find((c) => c.id === 'privado-anio')
  assert.equal(anio?.monto, 250)
  assert.equal(anio?.dias, 365)
  assert.match(anio?.articulo || '', /3\.1/)
  const pub6 = q.publico.find((c) => c.id === 'publico-seis')
  assert.equal(pub6?.monto, 250)
  assert.match(pub6?.articulo || '', /4\.6\.b/)
  const pub1 = q.publico.find((c) => c.titulo === '1 mes')
  assert.equal(pub1?.dias, 30)
  assert.match(pub1?.articulo || '', /4\.9\.c\.1/)

  const tope = calcularQuincena25(1500)
  assert.equal(tope.aplica, true)
  assert.equal(tope.monto, 750)

  const fuera = calcularQuincena25(1500.01)
  assert.equal(fuera.aplica, false)
  assert.equal(fuera.monto, 0)
  assert.equal(fuera.privado.at(-1)?.monto, 0)
})

test('el ingreso con dias sueltos no se redondea al mes de 30', () => {
  const corte = corteQuincena25(new Date('2026-10-29T18:00:00Z'))
  assert.deepEqual(corte, { anio: 2027, mes: 1, dia: 14 })
  const veinticinco = calcularQuincena25PorIngreso(500, '2026-12-21', new Date('2026-10-29T18:00:00Z'))
  assert.equal(veinticinco?.dias, 25)
  assert.ok(Math.abs((veinticinco?.monto || 0) - (250 * 25) / 365) < 1e-9)
  assert.equal(veinticinco?.integro, false)
  const cincuentaYcuatro = calcularQuincena25PorIngreso(500, '2026-11-22', new Date('2026-10-29T18:00:00Z'))
  assert.equal(cincuentaYcuatro?.dias, 54)
  assert.ok(Math.abs((cincuentaYcuatro?.monto || 0) - (250 * 54) / 365) < 1e-9)
})

test('el aguinaldo cuenta hasta el 11 de diciembre y la quincena 25 hasta el 14 de enero', () => {
  const hoy = new Date('2026-10-29T18:00:00Z')
  assert.deepEqual(corteAguinaldo(hoy), { anio: 2026, mes: 12, dia: 11 })
  assert.deepEqual(corteAguinaldo(new Date('2026-12-11T18:00:00Z')), { anio: 2026, mes: 12, dia: 11 })
  assert.deepEqual(corteAguinaldo(new Date('2026-12-12T18:00:00Z')), { anio: 2027, mes: 12, dia: 11 })

  const sueltos = calcularAguinaldoPorIngreso(500, '2026-10-29', hoy)
  assert.equal(sueltos?.dias, 44)
  assert.equal(sueltos?.tramo, 'proporcional')
  assert.ok(Math.abs((sueltos?.monto || 0) - (250 * 44) / 365) < 1e-9)

  const ciclo = calcularAguinaldoPorIngreso(500, '2025-12-12', hoy)
  assert.equal(ciclo?.dias, 365)
  assert.equal(ciclo?.tramo, 'unoATres')
  assert.ok(Math.abs((ciclo?.monto || 0) - 250) < 1e-9)

  const diez = calcularAguinaldoPorIngreso(500, '2016-01-01', hoy)
  assert.equal(diez?.tramo, 'diezMas')
  assert.ok(Math.abs((diez?.monto || 0) - (500 / 30) * 21) < 1e-9)
})
