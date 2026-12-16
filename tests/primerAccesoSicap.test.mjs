import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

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
