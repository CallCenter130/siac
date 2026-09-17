import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  analizarTelefonoCc,
  normalizarTelefonoCc,
  stripPrefijoTroncalIntl,
} from '../src/modules/callcenter/lib/telefonoFmtCc.ts'

describe('troncal intl 50300', () => {
  it('stripPrefijoTroncalIntl quita 50300', () => {
    assert.equal(stripPrefijoTroncalIntl('503001525551234'), '1525551234')
    assert.equal(stripPrefijoTroncalIntl('50300'), '')
    assert.equal(stripPrefijoTroncalIntl('50370123456'), null)
  })

  it('50300 + número extranjero → INTERNACIONAL (no LOCAL_503)', () => {
    const a = analizarTelefonoCc('503001525551234')
    assert.equal(a.tipo, 'INTERNACIONAL')
    assert.equal(a.troncalIntl, true)
    assert.equal(a.digits, '1525551234')
    assert.equal(normalizarTelefonoCc('503001525551234'), '1525551234')
  })

  it('503 + 8 nacionales sigue siendo LOCAL_503', () => {
    const a = analizarTelefonoCc('50370123456')
    assert.equal(a.tipo, 'LOCAL_503')
    assert.equal(a.local8, '70123456')
    assert.ok(!a.troncalIntl)
  })

  it('50300 solo (sin ANI) queda INVALIDO hasta completar', () => {
    assert.equal(analizarTelefonoCc('50300').tipo, 'INVALIDO')
  })
})
