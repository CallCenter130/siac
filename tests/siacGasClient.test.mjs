import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  aplicarAppCheckSiCabe,
  attachSiacGasToken,
  esAvisoTransporteGas,
  mensajeFalloTransporteGas,
  SIAC_GAS_JSONP_MAX_URL,
  urlJsonpExcedeTope,
} from '../src/core/siacGasClient.ts'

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

describe('mensajeFalloTransporteGas', () => {
  it('traduce timeout, red JSONP y HTML de error a un aviso accionable', () => {
    assert.match(mensajeFalloTransporteGas(new Error('Timeout JSONP hacia GAS SIAC')), /tiempo de espera/i)
    assert.match(mensajeFalloTransporteGas(new Error('Fallo de red JSONP hacia GAS SIAC')), /falló la conexión/i)
    assert.match(mensajeFalloTransporteGas(new Error('Respuesta no JSON del Web App')), /página de error/i)
    assert.match(mensajeFalloTransporteGas(new Error('URL demasiado larga para JSONP hacia GAS SIAC')), /respaldo JSONP/i)
    assert.equal(mensajeFalloTransporteGas(new Error('Rango desde/hasta inválido')), 'Rango desde/hasta inválido')
  })

  it('detecta avisos de transporte para no confundirlos con "sin filas"', () => {
    assert.equal(esAvisoTransporteGas('Fallo de red JSONP hacia GAS SIAC'), true)
    assert.equal(
      esAvisoTransporteGas(mensajeFalloTransporteGas(new Error('Fallo de red JSONP hacia GAS SIAC'))),
      true
    )
    assert.equal(esAvisoTransporteGas('Google Sheet tbl_transacciones aún sin registros para el período seleccionado.'), false)
    assert.equal(esAvisoTransporteGas(''), false)
  })
})

describe('urlJsonpExcedeTope', () => {
  it('marca URLs que no caben en el query del Web App', () => {
    assert.equal(urlJsonpExcedeTope('https://script.google.com/macros/s/x/exec?a=1'), false)
    assert.equal(urlJsonpExcedeTope('https://script.google.com/macros/s/x/exec?' + 'a'.repeat(8000)), true)
    assert.equal(SIAC_GAS_JSONP_MAX_URL, 7500)
  })
})
