import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizarBandera, textoTieneMarca } from '../scripts/verificar-bandera-acceso.mjs'

test('la bandera vacía o rara no se enciende', () => {
  assert.equal(normalizarBandera(undefined), 'false')
  assert.equal(normalizarBandera(''), 'false')
  assert.equal(normalizarBandera(' FALSE '), 'false')
  assert.equal(normalizarBandera('TRUE'), 'true')
  assert.throws(() => normalizarBandera('si'), /true o false/)
})

test('el bundle tiene una sola marca', () => {
  assert.equal(textoTieneMarca('prefijo bandera-acceso=false sufijo', 'false'), true)
  assert.equal(textoTieneMarca('bandera-acceso=true y bandera-acceso=false', 'true'), false)
  assert.equal(textoTieneMarca('import.meta.env.VITE_SIAC_ACCESO_GAS', 'false'), false)
})
