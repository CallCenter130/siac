import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { attachSiacGasToken } from '../src/core/siacGasClient.ts'

/** Espejo de fechaOperativaSv (src/core/asistencia/primerAccesoSicap.ts) sin tirar de @/roles. */
function fechaOperativaSv(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

describe('fechaOperativaSv (contrato America/El_Salvador)', () => {
  it('devuelve yyyy-MM-dd', () => {
    const d = new Date('2026-10-14T06:00:00.000Z')
    assert.equal(fechaOperativaSv(d), '2026-10-14')
  })

  it('cambia de día a medianoche SV, no UTC', () => {
    assert.equal(fechaOperativaSv(new Date('2026-10-15T05:59:00.000Z')), '2026-10-14')
    assert.equal(fechaOperativaSv(new Date('2026-10-15T06:00:00.000Z')), '2026-10-15')
  })
})

describe('attachSiacGasToken (regresión siacGasClient)', () => {
  it('añade token cuando hay valor', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    attachSiacGasToken(u, '  secreto-de-prueba-16  ')
    assert.equal(u.searchParams.get('token'), 'secreto-de-prueba-16')
  })

  it('no añade token vacío', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    attachSiacGasToken(u, '   ')
    assert.equal(u.searchParams.get('token'), null)
  })
})
