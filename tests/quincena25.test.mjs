import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calcularAguinaldoPorIngreso,
  calcularCompensacionPublica,
  calcularCompensacionPublicaPorIngreso,
  calcularQuincena25,
  calcularQuincena25PorIngreso,
  pagosQuincena25Privada,
  pagosQuincena25Publica,
  diarioParaPrestacion,
  corteAguinaldo,
  corteQuincena25,
  techoCompensacionPublica,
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

test('el aguinaldo cuenta hasta el 12 de diciembre y la quincena 25 hasta el 14 de enero', () => {
  const hoy = new Date('2026-10-29T18:00:00Z')
  assert.deepEqual(corteAguinaldo(hoy), { anio: 2026, mes: 12, dia: 12 })
  assert.deepEqual(corteAguinaldo(new Date('2026-12-12T18:00:00Z')), { anio: 2026, mes: 12, dia: 12 })
  assert.deepEqual(corteAguinaldo(new Date('2026-12-13T18:00:00Z')), { anio: 2027, mes: 12, dia: 12 })

  const sueltos = calcularAguinaldoPorIngreso(500, '2026-10-29', hoy)
  assert.equal(sueltos?.dias, 45)
  assert.equal(sueltos?.tramo, 'proporcional')
  assert.ok(Math.abs((sueltos?.monto || 0) - (250 * 45) / 365) < 1e-9)

  const ciclo = calcularAguinaldoPorIngreso(500, '2025-12-12', hoy)
  assert.equal(ciclo?.dias, 366)
  assert.equal(ciclo?.tramo, 'unoATres')
  assert.ok(Math.abs((ciclo?.monto || 0) - 250) < 1e-9)

  const diez = calcularAguinaldoPorIngreso(500, '2016-01-01', hoy)
  assert.equal(diez?.tramo, 'diezMas')
  assert.ok(Math.abs((diez?.monto || 0) - (500 / 30) * 21) < 1e-9)
})

test('la compensacion publica usa el tope del D.E. 11 y seis meses del D.L. 761', () => {
  const hoy = new Date('2026-10-30T18:00:00Z')
  const techo = techoCompensacionPublica()
  assert.ok(Math.abs(techo - 408.8 * 1.5) < 1e-9)
  const bajo = calcularCompensacionPublica(500, hoy)
  assert.equal(bajo.anio, 2026)
  assert.equal(bajo.referenciaAnio, 2025)
  assert.equal(bajo.topeAplicado, false)
  assert.ok(Math.abs(bajo.integro - 500) < 1e-9)
  const alto = calcularCompensacionPublica(1000, hoy)
  assert.equal(alto.topeAplicado, true)
  assert.ok(Math.abs(alto.integro - techo) < 1e-9)

  const seis = calcularCompensacionPublicaPorIngreso(500, '2026-07-01', hoy)
  assert.equal(seis?.dias, 184)
  assert.equal(seis?.tramo, 'integro')
  assert.ok(Math.abs((seis?.monto || 0) - 500) < 1e-9)

  const sueltos = calcularCompensacionPublicaPorIngreso(500, '2026-11-01', hoy)
  assert.equal(sueltos?.dias, 61)
  assert.equal(sueltos?.tramo, 'proporcional')
  assert.ok(Math.abs((sueltos?.monto || 0) - (500 * 61) / 180) < 1e-9)

  const corto = calcularCompensacionPublicaPorIngreso(500, '2026-12-15', hoy)
  assert.equal(corto?.dias, 17)
  assert.equal(corto?.tramo, 'sinDerecho')
  assert.equal(corto?.monto, 0)

  assert.equal(calcularCompensacionPublica(500, new Date('2026-12-24T18:00:00Z')).anio, 2027)

  const antesDeDiciembre = calcularCompensacionPublicaPorIngreso(500, '2026-01-01', hoy, '2026-11-15')
  assert.equal(antesDeDiciembre?.tramo, 'sinDerecho')
  assert.equal(antesDeDiciembre?.monto, 0)
})

test('la quincena 25 publica se integra a los seis meses y el aguinaldo se corta en la salida', () => {
  const hoy = new Date('2026-10-30T18:00:00Z')
  const seis = calcularQuincena25PorIngreso(500, '2026-07-19', hoy, 'publico')
  assert.equal(seis?.dias, 180)
  assert.equal(seis?.integro, true)
  assert.ok(Math.abs((seis?.monto || 0) - 250) < 1e-9)

  const parcial = calcularQuincena25PorIngreso(500, '2026-11-22', hoy, 'publico')
  assert.equal(parcial?.dias, 54)
  assert.equal(parcial?.integro, false)
  assert.ok(Math.abs((parcial?.monto || 0) - (250 * 54) / 180) < 1e-9)

  const corto = calcularQuincena25PorIngreso(500, '2026-12-20', hoy, 'publico')
  assert.equal(corto?.sinDerecho, true)
  assert.equal(corto?.monto, 0)

  const salidaAntes = pagosQuincena25Publica(700, '2026-01-01', hoy, '2026-09-30', 45, false)
  const enero2026 = salidaAntes?.find((pago) => pago.pagoAnio === 2026)
  const enero2027 = salidaAntes?.find((pago) => pago.pagoAnio === 2027)
  assert.equal(enero2026?.dias, 14)
  assert.equal(enero2026?.sinDerecho, true)
  assert.equal(enero2026?.monto, 0)
  assert.match(enero2026?.articulo || '', /Art\. 2/)
  assert.equal(enero2027?.dias, 214)
  assert.equal(enero2027?.sinDerecho, true)
  assert.equal(enero2027?.monto, 0)
  assert.match(enero2027?.motivo || '', /diciembre de 2026/)
  assert.match(enero2027?.articulo || '', /Art\. 3 del D\.L\. 761/)

  const privado = pagosQuincena25Privada(700, '2026-01-01', hoy, '2026-09-30')
  const privado2026 = privado?.find((pago) => pago.pagoAnio === 2026)
  const privado2027 = privado?.find((pago) => pago.pagoAnio === 2027)
  assert.equal(privado2026?.dias, 14)
  assert.equal(privado2026?.sinDerecho, true)
  assert.equal(privado2026?.monto, 0)
  assert.match(privado2026?.articulo || '', /Art\. 6/)
  assert.equal(privado2027?.dias, 259)
  assert.equal(privado2027?.sinDerecho, true)
  assert.equal(privado2027?.monto, 0)
  assert.match(privado2027?.articulo || '', /Art\. 3/)

  const salida = calcularAguinaldoPorIngreso(500, '2020-01-01', hoy, '2026-06-01')
  assert.equal(salida?.cortado, true)
  assert.equal(salida?.diasPrima, 19)
  assert.equal(salida?.tramo, 'proporcional')
  assert.ok((salida?.dias || 0) < 365)
  assert.ok(Math.abs((salida?.monto || 0) - ((500 / 30) * 19 * (salida?.dias || 0)) / 365) < 1e-6)

  const piso = diarioParaPrestacion(300, 'comercio')
  assert.equal(piso.piso, true)
  assert.equal(piso.diario, 13.44)
  const sobre = diarioParaPrestacion(500, 'comercio')
  assert.equal(sobre.piso, false)
})
