import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  TICKET_REF_REGEX,
  TICKET_SIAC_REGEX,
  armarTicketSiac,
  periodoTicketSiac,
  ticketRefValido,
  ticketSiacValido,
} from '../src/core/tickets.ts'

const require = createRequire(import.meta.url)
const gas = require(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'Tickets.js'))

const casos = [
  ['SIAC-2026-10-0001', true, true],
  ['SIAC-2026-01-0001', true, true],
  ['SIAC-2026-12-9999', true, true],
  ['SIAC-2026-13-0001', false, false],
  ['SIAC-2026-00-0001', false, false],
  ['SICAP-2026-10-0002', false, true],
  ['SICAP-2026-13-0002', false, false],
  ['CC-2026-10-0001', false, false],
  ['SIAC-2026-1-0001', false, false],
]

test('el ticket automatico usa el ano y el mes de El Salvador', () => {
  assert.equal(armarTicketSiac('2026', '10', 1), 'SIAC-2026-10-0001')
  assert.equal(ticketSiacValido(armarTicketSiac('2026', '10', 42)), true)
  const periodo = periodoTicketSiac(new Date('2026-10-29T18:00:00Z'))
  assert.equal(periodo.anio, '2026')
  assert.equal(periodo.mes, '10')
  assert.throws(() => armarTicketSiac('2026', '13', 1))
})

test('las dos expresiones y el mes coinciden', () => {
  assert.equal(TICKET_SIAC_REGEX.source, gas.TICKET_SIAC_REGEX_SRC_)
  assert.equal(TICKET_REF_REGEX.source, gas.TICKET_REF_REGEX_SRC_)
  for (const [ticket, siac, ref] of casos) {
    assert.equal(ticketSiacValido(ticket), siac, ticket)
    assert.equal(gas.ticketSiacValido_(ticket), siac, 'gas ' + ticket)
    assert.equal(ticketRefValido(ticket), ref, 'ref ' + ticket)
    assert.equal(gas.ticketRefValido_(ticket), ref, 'gas ref ' + ticket)
  }
})
