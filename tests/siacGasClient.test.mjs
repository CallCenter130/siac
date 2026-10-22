import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { aplicarAppCheckSiCabe, attachSiacGasToken } from '../src/core/siacGasClient.ts'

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

describe('aplicarAppCheckSiCabe', () => {
  it('agrega App Check si la URL cabe', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    assert.equal(aplicarAppCheckSiCabe(u, 'tok-app-check', 7500), true)
    assert.equal(u.searchParams.get('appCheckToken'), 'tok-app-check')
  })

  it('omite App Check si la URL se pasa del tope (el ID token tiene prioridad)', () => {
    const u = new URL('https://script.google.com/macros/s/x/exec')
    u.searchParams.set('idToken', 'a'.repeat(200))
    assert.equal(aplicarAppCheckSiCabe(u, 'b'.repeat(200), 280), false)
    assert.equal(u.searchParams.get('appCheckToken'), null)
    assert.equal(u.searchParams.get('idToken').length, 200)
  })
})
