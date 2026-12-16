import test from 'node:test'
import assert from 'node:assert/strict'
import { escanearTexto, escanearDir } from '../scripts/checks/secretos-scan.mjs'

// Valores sintéticos armados en tiempo de ejecución (no hay secretos en el repo).
const hex64 = 'ab'.repeat(32)
const pem = '-----BEGIN ' + 'PRIVATE KEY-----'
const oauth = 'ya' + '29.' + 'x'.repeat(40)
const webhook = 'https://chat.googleapis.com/v1/spaces/AAAA/messages?' + 'key=' + 'k'.repeat(30) + '&token=' + 't'.repeat(30)
const aiza = 'AI' + 'za' + 'B'.repeat(35)

test('detecta material secreto sin devolver el texto', () => {
  for (const s of [pem, oauth, webhook]) {
    const h = escanearTexto('const x = "' + s + '"', false)
    assert.ok(h.length >= 1)
    assert.ok(!JSON.stringify(h).includes(s.slice(5, 25)))
  }
})

test('dist (no estricto) admite la apiKey pública; GAS (estricto) no', () => {
  assert.equal(escanearTexto(aiza, false).length, 0)
  assert.equal(escanearTexto('a = "' + hex64 + '"', true).length, 1)
  assert.equal(escanearTexto('a = "' + aiza + '"', true).length, 1)
  assert.equal(escanearTexto('a = "' + 'ab'.repeat(33) + '"', true).length, 0)
})

test('las fuentes GAS del repo no tienen secretos', () => {
  assert.deepEqual(escanearDir('gas', true), [])
})

test('dist: falla con cualquier token de la Web API incrustado', () => {
  const tok = 'f'.repeat(8) + '-' + 'e'.repeat(27)
  const casos = [
    'function t(){return String("' + tok + '"||"").trim()} var x={token:"' + tok + '"}',
    'u.searchParams.set("token","' + tok + '")',
    'fetch("https://script.google.com/macros/s/X/exec?page=api&token=' + tok + '")',
    'const n="VITE_SIAC_' + 'BUZONES_TOKEN"',
    'var h="' + hex64 + '"',
  ]
  casos.push('function Jm(){const e="' + tok + '.x".trim();return e}')
  for (const c of casos) assert.ok(escanearTexto(c, false).length >= 1, c.slice(0, 40))
  // idToken / appCheckToken como nombres de campo no son hallazgos
  assert.equal(escanearTexto('const u="https://script.google.com/macros/s/AAAAAAAAAAAAAAAA/exec".trim()', false).length, 0)
  assert.equal(escanearTexto('body.idToken=t; u.searchParams.set("idToken", v); x.appCheckToken', false).length, 0)
})
