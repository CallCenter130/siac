import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { conCandadoArbol } from './candadoArbol.mjs'

describe('aplicarCspPbx y el escáner', () => {
  it('con la variable vacía el respaldo queda en la cabecera y el árbol pasa', () => {
    const original = readFileSync('firebase.json')
    conCandadoArbol(() => {
      try {
        const env = { ...process.env, SIAC_PBX_FRAME_ORIGINS: '' }
        const aplicado = spawnSync(process.execPath, ['scripts/aplicarCspPbx.mjs'], {
          env,
          encoding: 'utf8',
        })
        assert.equal(aplicado.status, 0, aplicado.stderr)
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
})
