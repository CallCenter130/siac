import { closeSync, openSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RUTA = join(tmpdir(), 'siac-arbol-versionado.lock')

/** Evita que un test reescriba firebase.json mientras otro lee el árbol. */
export function conCandadoArbol(fn) {
  const inicio = Date.now()
  let fd
  while (true) {
    try {
      fd = openSync(RUTA, 'wx')
      break
    } catch (err) {
      if (!err || err.code !== 'EEXIST') throw err
      if (Date.now() - inicio > 60_000) throw new Error('candado del árbol')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40)
    }
  }
  try {
    return fn()
  } finally {
    closeSync(fd)
    try {
      unlinkSync(RUTA)
    } catch {
      /* otro proceso ya lo soltó */
    }
  }
}
