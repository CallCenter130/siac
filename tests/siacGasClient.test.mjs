import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { attachSiacGasToken } from '../src/core/siacGasClient.ts'

describe('attachSiacGasToken', () => {
  it('añade token cuando hay valor', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    attachSiacGasToken(u, '  secreto-de-prueba-16  ')
    assert.equal(u.searchParams.get('token'), 'secreto-de-prueba-16')
  })

  it('no añade token vacío (fail-closed en GAS, no en la URL)', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    attachSiacGasToken(u, '   ')
    assert.equal(u.searchParams.get('token'), null)
  })
})
