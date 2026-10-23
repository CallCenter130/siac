import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

function listaPublica() {
  const src = readFileSync('src/modules/mantenimiento/lib/manualesCatalog.ts', 'utf8')
  const bloque = src.match(/export const MANUALES_PUBLICOS = \[([\s\S]*?)\] as const/)
  assert.ok(bloque)
  return new Set([...bloque[1].matchAll(/'([^']+)'/g)].map((m) => m[1]))
}

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) walk(abs, acc)
    else acc.push(abs)
  }
  return acc
}

function listarMd(dir, base, acc = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) listarMd(abs, base, acc)
    else if (ent.name.endsWith('.md')) acc.push(abs.slice(base.length + 1).replace(/\\/g, '/'))
  }
  return acc
}

function marcador(texto, corpus) {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  const largo = Math.min(80, limpio.length)
  if (largo < 24) return null
  for (let i = 0; i + largo <= limpio.length; i += 15) {
    const slice = limpio.slice(i, i + largo)
    if (!corpus.includes(slice)) return slice
  }
  return null
}

describe('bundle sin documentación técnica', () => {
  it('dist no contiene el texto de ningún doc fuera de la lista blanca', () => {
    const dist = join(process.cwd(), 'dist')
    if (!existsSync(dist)) {
      if (process.env.REQUIRE_DIST === '1') assert.fail('falta dist/')
      return
    }
    const publicos = listaPublica()
    const docsDir = join(process.cwd(), 'docs')
    const tecnicos = listarMd(docsDir, docsDir).filter((ruta) => !publicos.has(ruta))
    const publicoTexto = [...publicos]
      .filter((ruta) => existsSync(join(docsDir, ruta)))
      .map((ruta) => readFileSync(join(docsDir, ruta), 'utf8'))
      .join('\n')
    const blobs = walk(dist)
      .filter((abs) => statSync(abs).isFile() && /\.(js|css|html|map|svg|json|txt)$/i.test(abs))
      .map((abs) => readFileSync(abs, 'utf8'))
    const sinMarcador = []
    for (const ruta of tecnicos) {
      const cuerpo = readFileSync(join(docsDir, ruta), 'utf8')
      if (cuerpo.replace(/\s+/g, ' ').trim().length < 24) continue
      const frase = marcador(cuerpo, publicoTexto)
      if (!frase) {
        sinMarcador.push(ruta)
        continue
      }
      assert.equal(blobs.some((blob) => blob.includes(frase)), false, ruta)
    }
    assert.deepEqual(sinMarcador, [])
  })
})
