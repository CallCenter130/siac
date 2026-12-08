import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CC_TIEMPO_OBJETIVO_CAPTURA_MIN,
  CC_TIEMPO_OBJETIVO_CAPTURA_SEG,
  calcularTiempoCaptura,
  capturaExcedida,
  claveLlamadaCaptura,
  etiquetaTiempoCaptura,
  formatearMmSs,
  segundosCaptura,
} from '../src/modules/callcenter/lib/tiempoCapturaCc.ts'

const T0 = Date.parse('2026-12-08T18:00:00.000Z')

test('el objetivo es una sola constante de 7 minutos', () => {
  assert.equal(CC_TIEMPO_OBJETIVO_CAPTURA_MIN, 7)
  assert.equal(CC_TIEMPO_OBJETIVO_CAPTURA_SEG, 420)
})

test('segundosCaptura: enteros, sin negativos y sin inicio', () => {
  assert.equal(segundosCaptura(T0, T0 + 61_900), 61)
  assert.equal(segundosCaptura(T0, T0 - 5_000), 0)
  assert.equal(segundosCaptura(null, T0), 0)
  assert.equal(segundosCaptura(undefined, T0), 0)
  assert.equal(segundosCaptura(Number.NaN, T0), 0)
})

test('formatearMmSs', () => {
  assert.equal(formatearMmSs(0), '00:00')
  assert.equal(formatearMmSs(65), '01:05')
  assert.equal(formatearMmSs(420), '07:00')
  assert.equal(formatearMmSs(4503), '75:03')
  assert.equal(formatearMmSs(-3), '00:00')
  assert.equal(formatearMmSs(Number.NaN), '00:00')
})

test('capturaExcedida: alerta desde 07:00 exactos', () => {
  assert.equal(capturaExcedida(419), false)
  assert.equal(capturaExcedida(420), true)
  assert.equal(capturaExcedida(900), true)
  assert.equal(capturaExcedida(60, 30), true)
})

test('calcularTiempoCaptura devuelve ISO y duración', () => {
  const r = calcularTiempoCaptura(T0, T0 + 425_400)
  assert.deepEqual(r, {
    inicioCapturaEn: '2026-12-08T18:00:00.000Z',
    finCapturaEn: '2026-12-08T18:07:05.400Z',
    duracionCapturaSeg: 425,
  })
})

test('calcularTiempoCaptura: sin inicio no inventa datos; fin anterior da 0', () => {
  assert.equal(calcularTiempoCaptura(null, T0), null)
  assert.equal(calcularTiempoCaptura(undefined, T0), null)
  const r = calcularTiempoCaptura(T0, T0 - 10_000)
  assert.equal(r.duracionCapturaSeg, 0)
  assert.equal(r.finCapturaEn, r.inicioCapturaEn)
})

test('claveLlamadaCaptura: callId manda sobre el teléfono', () => {
  assert.equal(claveLlamadaCaptura('1795636152', '50378387546'), 'id:1795636152')
  assert.equal(claveLlamadaCaptura('', '+503 7838-7546'), 'tel:50378387546')
  assert.equal(claveLlamadaCaptura('  ', ''), '')
  assert.notEqual(claveLlamadaCaptura('A', ''), claveLlamadaCaptura('B', ''))
})

test('etiquetaTiempoCaptura', () => {
  assert.equal(etiquetaTiempoCaptura(445), 'Tiempo de captura: 07:25')
  assert.equal(etiquetaTiempoCaptura(undefined), '')
  assert.equal(etiquetaTiempoCaptura(-1), '')
  assert.equal(etiquetaTiempoCaptura('420'), '')
})

test('las reglas validan los tres campos y el servicio los envía solo si existen', () => {
  for (const archivo of ['firestore.rules', 'firestore.rules.e2']) {
    const reglas = readFileSync(archivo, 'utf8')
    assert.match(reglas, /function tiempoCapturaCcOk\(\)/, archivo)
    assert.match(reglas, /&& tiempoCapturaCcOk\(\)/, archivo)
    for (const campo of ['inicioCapturaEn', 'finCapturaEn', 'duracionCapturaSeg']) {
      assert.ok(reglas.includes(campo), `${campo} en ${archivo}`)
    }
  }
  const api = readFileSync('src/modules/callcenter/api/gestionesCc.ts', 'utf8')
  assert.match(api, /duracionCapturaSeg: input\.duracionCapturaSeg/)
  const form = readFileSync('src/modules/callcenter/components/FormularioCapturaCc.tsx', 'utf8')
  assert.match(form, /calcularTiempoCaptura\(/)
  assert.match(form, /tiempo\.detener\(\)/)
})
