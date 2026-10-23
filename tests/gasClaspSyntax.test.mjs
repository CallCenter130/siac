import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const GAS = fileURLToPath(new URL('../gas/', import.meta.url))

function archivosJs(dir) {
  const out = []
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) out.push(...archivosJs(full))
    else if (name.endsWith('.js') || name.endsWith('.gs')) out.push(full)
  }
  return out
}

/** Código sin comentarios ni strings, para no marcar un 0n citado en un texto. */
function codigo(src) {
  let out = ''
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '"' || c === "'" || c === '`') {
      const q = c
      out += "''"
      i += 1
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2
          continue
        }
        if (src[i] === q) {
          i += 1
          break
        }
        i += 1
      }
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i += 1
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2
      while (i + 1 < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1
      i += 2
      continue
    }
    out += c
    i += 1
  }
  return out
}

describe('sintaxis que clasp/esprima rechaza en gas/', () => {
  const files = archivosJs(GAS)

  it('no hay literales BigInt (sufijo n)', () => {
    const rx = /(?<![\w$])\d+n\b/g
    const mal = []
    for (const file of files) {
      const hits = codigo(fs.readFileSync(file, 'utf8')).match(rx)
      if (hits) mal.push(`${path.relative(GAS, file)}: ${hits.join(', ')}`)
    }
    assert.deepEqual(mal, [])
  })
})
