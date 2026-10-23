import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

function rutasDelCatalogo() {
  const src = readFileSync('src/modules/mantenimiento/lib/manualesCatalog.ts', 'utf8')
  const bloque = src.match(/export const MANUALES_PUBLICOS = \[([\s\S]*?)\] as const/)
  assert.ok(bloque, 'falta MANUALES_PUBLICOS')
  const lista = [...bloque[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  const globs = [...src.matchAll(/import\.meta\.glob\('\.\.\/\.\.\/\.\.\/\.\.\/docs\/([^']+)'/g)].map((m) => m[1])
  return { lista, globs }
}

describe('catálogo de manuales públicos', () => {
  it('el glob solo incluye rutas de la lista blanca', () => {
    const { lista, globs } = rutasDelCatalogo()
    assert.deepEqual([...globs].sort(), [...lista].sort())
    for (const id of globs) {
      assert.equal(id.startsWith('manuales/tecnicos/'), false)
      assert.equal(id.includes('**'), false)
    }
  })

  it('coincide con scripts/checks/manuales-publicos.json', () => {
    const { lista } = rutasDelCatalogo()
    const json = JSON.parse(readFileSync('scripts/checks/manuales-publicos.json', 'utf8'))
    assert.deepEqual([...lista].sort(), [...json.rutas].sort())
  })
})
