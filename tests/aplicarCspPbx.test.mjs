import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { conCandadoArbol } from './candadoArbol.mjs'

/** Misma expresión que el escáner. No incluye una dirección literal. */
const IP_PRIVADA = /\b(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})\b/

function aplicar(envExtra) {
  return spawnSync(process.execPath, ['scripts/aplicarCspPbx.mjs'], {
    env: { ...process.env, ...envExtra },
    encoding: 'utf8',
  })
}

describe('aplicarCspPbx y el escáner', () => {
  it('con la variable vacía el respaldo queda en la cabecera y el árbol pasa', () => {
    const original = readFileSync('firebase.json')
    conCandadoArbol(() => {
      try {
        const aplicado = aplicar({ SIAC_PBX_FRAME_ORIGINS: '' })
        assert.equal(aplicado.status, 0, aplicado.stderr)
        assert.equal(aplicado.stderr, '')
        assert.match(aplicado.stdout, /^origenes=4 sha=[0-9a-f]{8}\n$/)
        assert.doesNotMatch(`${aplicado.stdout}${aplicado.stderr}`, IP_PRIVADA)
        assert.doesNotMatch(aplicado.stdout, /:\/\//)
        const texto = readFileSync('firebase.json', 'utf8')
        assert.equal(texto.includes('__SIAC_PBX_FRAME_SRC__'), false)
        assert.match(texto, /frame-src/)
        assert.match(texto, /connect-src/)
        const escaneo = spawnSync(process.execPath, ['scripts/checks/anti-datos-personales.mjs'], {
          encoding: 'utf8',
        })
        assert.equal(escaneo.status, 0, escaneo.stderr)
      } finally {
        writeFileSync('firebase.json', original)
      }
    })
  })

  it('enmascara la variable y el resumen no lleva orígenes', () => {
    const original = readFileSync('firebase.json')
    const origenes = 'https://pbx.example.com https://pbx.example.com:*'
    const sha = createHash('sha256').update(origenes, 'utf8').digest('hex').slice(0, 8)
    conCandadoArbol(() => {
      try {
        const aplicado = aplicar({ SIAC_PBX_FRAME_ORIGINS: origenes })
        assert.equal(aplicado.status, 0, aplicado.stderr)
        assert.equal(aplicado.stderr, '')
        const lineas = aplicado.stdout.trim().split('\n')
        assert.equal(lineas[0], `::add-mask::${origenes}`)
        assert.ok(lineas.includes('::add-mask::https://pbx.example.com'))
        assert.ok(lineas.includes('::add-mask::https://pbx.example.com:*'))
        assert.ok(lineas.includes('::add-mask::pbx.example.com'))
        assert.equal(lineas.at(-1), `origenes=2 sha=${sha}`)
        assert.doesNotMatch(lineas.at(-1), /:\/\/|example\.com/)
        assert.doesNotMatch(`${aplicado.stdout}${aplicado.stderr}`, IP_PRIVADA)
        const texto = readFileSync('firebase.json', 'utf8')
        assert.equal(texto.includes(origenes), true)
        assert.equal(texto.includes('__SIAC_PBX_FRAME_SRC__'), false)
      } finally {
        writeFileSync('firebase.json', original)
      }
    })
  })

  it('un origen inválido no se imprime ni se escribe', () => {
    const original = readFileSync('firebase.json')
    conCandadoArbol(() => {
      try {
        const aplicado = aplicar({ SIAC_PBX_FRAME_ORIGINS: 'ftp://pbx.example.com' })
        assert.equal(aplicado.status, 1)
        assert.equal(aplicado.stderr, 'Origen CSP rechazado.\n')
        assert.match(aplicado.stdout, /^::add-mask::ftp:\/\/pbx\.example\.com\n/)
        assert.doesNotMatch(`${aplicado.stdout}${aplicado.stderr}`, IP_PRIVADA)
        assert.equal(readFileSync('firebase.json', 'utf8'), original.toString('utf8'))
      } finally {
        writeFileSync('firebase.json', original)
      }
    })
  })
})
