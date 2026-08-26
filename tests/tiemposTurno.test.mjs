import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  formatDuracionMs,
  promedioMs,
  tiemposAlCerrar,
  tiemposEnVivo,
} from '../src/modules/presencial/lib/tiemposTurno.ts'

describe('tiemposTurno', () => {
  it('tiemposEnVivo cuenta espera desde primer llamado', () => {
    const t0 = Date.parse('2026-08-24T12:00:00.000Z')
    const ahora = t0 + 45_000
    const r = tiemposEnVivo(
      { llamadoAt: '2026-08-24T12:00:00.000Z' },
      ahora,
      false
    )
    assert.equal(r.esperaTrasLlamadoMs, 45_000)
    assert.equal(r.atencionMs, null)
  })

  it('tiemposEnVivo congela espera al iniciar atención', () => {
    const ahora = Date.parse('2026-08-24T12:02:00.000Z')
    const r = tiemposEnVivo(
      {
        llamadoAt: '2026-08-24T12:00:00.000Z',
        inicioAtencionAt: '2026-08-24T12:01:00.000Z',
      },
      ahora,
      true
    )
    assert.equal(r.esperaTrasLlamadoMs, 60_000)
    assert.equal(r.atencionMs, 60_000)
  })

  it('tiemposAlCerrar calcula AWT y AST una sola vez', () => {
    const r = tiemposAlCerrar(
      {
        llamadoAt: '2026-08-24T12:00:00.000Z',
        inicioAtencionAt: '2026-08-24T12:01:30.000Z',
        finAtencionAt: '2026-08-24T12:05:00.000Z',
      },
      '2026-08-24T12:05:00.000Z'
    )
    assert.equal(r.esperaTrasLlamadoMs, 90_000)
    assert.equal(r.atencionMs, 210_000)
  })

  it('tiemposAlCerrar sin inicio solo cuenta espera (no presentado)', () => {
    const r = tiemposAlCerrar(
      {
        llamadoAt: '2026-08-24T12:00:00.000Z',
        finAtencionAt: '2026-08-24T12:03:00.000Z',
      },
      '2026-08-24T12:03:00.000Z'
    )
    assert.equal(r.esperaTrasLlamadoMs, 180_000)
    assert.equal(r.atencionMs, null)
  })

  it('promedioMs y formatDuracionMs', () => {
    assert.equal(promedioMs(90_000, 3), 30_000)
    assert.equal(promedioMs(0, 0), null)
    assert.equal(formatDuracionMs(90_000), '01:30')
    assert.equal(formatDuracionMs(null), '—')
  })
})
