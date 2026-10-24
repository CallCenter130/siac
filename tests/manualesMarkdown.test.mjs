import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { hrefSeguro } from '../src/modules/mantenimiento/lib/hrefSeguro.ts'

describe('enlaces de manuales', () => {
  it('rechaza javascript:, data: y protocolos relativos', () => {
    assert.equal(hrefSeguro('javascript:alert(1)'), null)
    assert.equal(hrefSeguro('data:text/html,hola'), null)
    assert.equal(hrefSeguro('//example.com'), null)
  })

  it('conserva https, ancla y ruta interna', () => {
    assert.equal(hrefSeguro('https://example.com/guia'), 'https://example.com/guia')
    assert.equal(hrefSeguro('#seccion'), '#seccion')
    assert.equal(hrefSeguro('/manuales'), '/manuales')
  })
})
