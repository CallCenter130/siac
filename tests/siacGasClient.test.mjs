import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  aplicarAppCheckSiCabe,
  conIdentidadSiac,
  esAvisoTransporteGas,
  mensajeFalloTransporteGas,
  SIAC_GAS_JSONP_MAX_URL,
  urlJsonpExcedeTope,
} from '../src/core/siacGasClient.ts'

function archivosSrc(dir) {
  const out = []
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) out.push(...archivosSrc(p))
    else if (/\.(ts|tsx|js|mjs)$/.test(n)) out.push(p)
  }
  return out
}

describe('sin token compartido en el navegador', () => {
  it('el frontend no lee VITE_*_TOKEN ni manda token= a GAS', () => {
    for (const f of archivosSrc('src')) {
      const s = readFileSync(f, 'utf8')
      assert.doesNotMatch(s, /import\.meta\.env\.VITE_[A-Z0-9_]*(TOKEN|SECRET|PASSWORD|PRIVATE)/, f)
      assert.doesNotMatch(s, /VITE_SIAC_BUZONES_TOKEN|VITE_CALLCENTER_BUZONES_TOKEN/, f)
      assert.doesNotMatch(s, /searchParams\.set\(\s*['"]token['"]/, f)
    }
  })

  it('siacGasClient ya no exporta el token compartido', async () => {
    const mod = await import('../src/core/siacGasClient.ts')
    for (const n of ['siacGasToken', 'attachSiacGasToken', 'applySiacGasAuth']) assert.equal(n in mod, false, n)
  })

  it('conIdentidadSiac solo agrega idToken y App Check', () => {
    const out = conIdentidadSiac({ action: 'listCorreos' }, { idToken: 'id-1', appCheckToken: 'ac-1' })
    assert.deepEqual(out, { action: 'listCorreos', idToken: 'id-1', appCheckToken: 'ac-1' })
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
