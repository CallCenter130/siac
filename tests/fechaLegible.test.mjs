import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fechaIso, fechaLegible } from '../src/core/fechaLegible.ts'

describe('fecha legible', () => {
  it('muestra una marca de tiempo como fecha y no como objeto', () => {
    const marca = { seconds: Date.UTC(2026, 9, 24, 15, 4) / 1000, nanoseconds: 0 }
    const texto = fechaLegible(marca)
    assert.match(texto, /2026/)
    assert.equal(texto.includes('seconds'), false)
    assert.equal(texto.includes('[object Object]'), false)
    assert.equal(fechaIso(marca), '2026-10-24T15:04:00.000Z')
  })
})
