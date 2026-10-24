/**
 * F5 — el importador no escribe la hoja y arranca en dryRun.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

describe('F5 ImportPadronAtus', () => {
  const src = readFileSync('gas/atus/ImportPadronAtus.js', 'utf8')

  it('declara dryRun, candado, cursor y no escribe la hoja', () => {
    assert.match(src, /function importarPadronAtus/)
    assert.match(src, /dryRun !== false/)
    assert.match(src, /LockService\.getScriptLock/)
    assert.match(src, /ATUS_IMPORT_CURSOR/)
    assert.match(src, /importRuns/)
    assert.doesNotMatch(src, /appendRow|setValues|setValue/)
    assert.match(src, /MASCULINO/)
    assert.match(src, /EMBARAZO/)
    assert.doesNotMatch(src, /SpreadsheetApp\.openById\([\s\S]*setValues/)
  })

  it('el menú ofrece simulación y aplicar; aplicar toma el ticket de una propiedad', () => {
    assert.match(src, /function importarPadronAtusDryRun\(\) \{\s*return _importarMostrar_\(importarPadronAtus\(\{ dryRun: true \}\)\)/)
    assert.match(src, /function importarPadronAtusContar/)
    assert.match(src, /function importarPadronAtusAplicar/)
    assert.match(src, /getProp\('ATUS_IMPORT_TICKET'\)/)
    const menu = readFileSync('gas/siac/Menu.js', 'utf8')
    assert.match(menu, /'importarPadronAtusDryRun'/)
    assert.match(menu, /'importarPadronAtusAplicar'/)
    assert.match(menu, /'importarPadronAtusContar'/)
  })
})

// ---------- Comportamiento (contexto aislado, datos sintéticos) ----------
import vm from 'node:vm'

const CABECERA = ['KEY_ATUS', 'TIPO_ID', 'ID_USUARIO', 'NOMBRE', 'APELLIDO', 'SEXO']

function fila(tipo, num, { key } = {}) {
  return [key ?? `${tipo}${num}`, tipo, num, 'ANA', 'PRUEBA', 'FEMENINO']
}

function importador(filas, { existentes = {}, fallar = () => null, maxFilas = '200', cursor } = {}) {
  const props = { ATUS_SHEET_ID: 'sheet', ATUS_IMPORT_MAX_FILAS: maxFilas }
  if (cursor !== undefined) props.ATUS_IMPORT_CURSOR = String(cursor)
  const escrituras = []
  const corridas = []
  const lecturas = []
  const ctx = {
    Logger: { log: () => {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => {
          props[k] = v
        },
      }),
    },
    Utilities: { formatDate: () => '20261024030000' },
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: () => ({ getDataRange: () => ({ getValues: () => [CABECERA, ...filas] }) }),
      }),
    },
    getProp: (k) => (k in props ? props[k] : null),
    fmtDate: () => '2026-01-01 00:00:00',
    siacFsGetDocument: (col, id) => {
      lecturas.push(`${col}/${id}`)
      return { success: true, data: existentes[`${col}/${id}`] || null }
    },
    siacFsBatchSet: (w) => {
      corridas.push(...w)
      return { success: true, count: w.length }
    },
    siacFsBatchSetEstricto: (w) => {
      const fallidos = []
      let count = 0
      for (const x of w) {
        const code = fallar(x)
        if (code) fallidos.push({ collection: x.collection, docId: x.docId, code, message: 'x' })
        else {
          escrituras.push(x)
          count++
        }
      }
      return { success: !fallidos.length, count, fallidos }
    },
  }
  vm.createContext(ctx)
  vm.runInContext(readFileSync('gas/atus/ImportPadronAtus.js', 'utf8'), ctx)
  return { ctx, props, escrituras, corridas, lecturas }
}

describe('F5 validación de la clave', () => {
  const { ctx } = importador([])
  it('acepta DUI de 9 dígitos y RES/DCA/PAS alfanuméricos', () => {
    assert.equal(ctx._padronClaveValida_('DUI-012345678', 'DUI-', '012345678'), true)
    assert.equal(ctx._padronClaveValida_('PAS-AB12345', 'PAS-', 'AB12345'), true)
    assert.equal(ctx._padronClaveValida_('RES-A1B2C', '', ''), true)
    assert.equal(ctx._padronClaveValida_('DCA-12345678901234567890', 'DCA-', ''), true)
  })
  it('rechaza claves mal formadas o que no coinciden con tipo y número', () => {
    assert.equal(ctx._padronClaveValida_('DUI-12345678', '', ''), false)
    assert.equal(ctx._padronClaveValida_('DUI-0123456789', '', ''), false)
    assert.equal(ctx._padronClaveValida_('XXX-12345', '', ''), false)
    assert.equal(ctx._padronClaveValida_('PAS-AB 1', '', ''), false)
    assert.equal(ctx._padronClaveValida_('PAS-ABC/12', '', ''), false)
    assert.equal(ctx._padronClaveValida_('RES-ABCD', '', ''), false)
    assert.equal(ctx._padronClaveValida_('DUI-012345678', 'PAS-', ''), false)
    assert.equal(ctx._padronClaveValida_('DUI-012345678', 'DUI-', '999999999'), false)
    assert.equal(ctx._padronClaveValida_('../ciudadanos', '', ''), false)
  })
  it('el importador cuenta las claves inválidas y no escribe ficha para ellas', () => {
    const { ctx: c, escrituras } = importador([
      fila('DUI-', '012345678'),
      fila('DUI-', '12345'),
      fila('PAS-', 'AB/CD1', {}),
      fila('DUI-', '111111111', { key: 'DUI-222222222' }),
    ])
    const r = c.importarPadronAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 1)
    assert.equal(r.clavesInvalidas, 3)
    assert.deepEqual(Array.from(r.filasInvalidas), [3, 4, 5])
    assert.ok(escrituras.every((w) => !w.docId.includes('/')))
  })
})

describe('F5 escritura segura', () => {
  it('las altas llevan precondición exists:false', () => {
    const { ctx, escrituras } = importador([fila('DUI-', '012345678')])
    const r = ctx.importarPadronAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 1)
    assert.ok(escrituras.length >= 1)
    assert.ok(escrituras.every((w) => w.precondicion && w.precondicion.exists === false))
  })

  it('si el documento aparece entre la lectura y la escritura se cuenta como conflicto', () => {
    const { ctx } = importador([fila('DUI-', '012345678')], {
      fallar: (w) => (w.collection === 'ciudadanos' ? 6 : null),
    })
    const r = ctx.importarPadronAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 0)
    assert.equal(r.conflictos, 1)
    assert.equal(r.errores, 0)
  })

  it('una escritura fallida por otra causa es error y no mueve el cursor', () => {
    const { ctx, props } = importador([fila('DUI-', '012345678'), fila('DUI-', '012345679')], {
      fallar: (w) => (w.docId === 'DUI-012345679' && w.collection === 'ciudadanos' ? 13 : null),
    })
    const r = ctx.importarPadronAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.success, false)
    assert.equal(r.errores, 1)
    assert.equal('ATUS_IMPORT_CURSOR' in props, false)
  })

  it('el código usa el escritor estricto y no el batchSet ciego para las fichas', () => {
    const src = readFileSync('gas/atus/ImportPadronAtus.js', 'utf8')
    assert.match(src, /siacFsBatchSetEstricto\(writes\)/)
    assert.match(src, /exists: false/)
  })
})

describe('F5 cursor y dryRun', () => {
  const filas = Array.from({ length: 10 }, (_, i) => fila('DUI-', String(100000000 + i)))

  it('el dryRun no avanza el cursor ni escribe fichas', () => {
    const { ctx, props, escrituras } = importador(filas, { maxFilas: '4' })
    const a = ctx.importarPadronAtus({})
    const b = ctx.importarPadronAtus({})
    assert.equal(a.dryRun, true)
    assert.equal(a.cursorDesde, 1)
    assert.equal(b.cursorDesde, 1)
    assert.equal('ATUS_IMPORT_CURSOR' in props, false)
    assert.equal(escrituras.length, 0)
  })

  it('acepta `desde` para simular ventanas posteriores', () => {
    const { ctx } = importador(filas, { maxFilas: '4' })
    const a = ctx.importarPadronAtus({})
    const b = ctx.importarPadronAtus({ desde: a.cursorHasta })
    assert.equal(a.cursorHasta, 5)
    assert.equal(b.cursorDesde, 5)
    assert.equal(b.cursorHasta, 9)
    const c = ctx.importarPadronAtus({ desde: b.cursorHasta })
    assert.equal(c.terminado, true)
  })

  it('contar recorre TODA la hoja sin leer ni escribir Firestore', () => {
    const conRepetida = [...filas, fila('DUI-', '100000000'), fila('DUI-', '12')]
    const { ctx, lecturas, escrituras, corridas, props } = importador(conRepetida, { maxFilas: '3' })
    const r = ctx.importarPadronAtus({ contar: true })
    assert.equal(r.filasEnHoja, 12)
    assert.equal(r.terminado, true)
    assert.equal(r.duplicados, 2)
    assert.equal(r.clavesInvalidas, 1)
    assert.equal(r.creados, 9)
    assert.equal(lecturas.length, 0)
    assert.equal(escrituras.length, 0)
    assert.equal(corridas.length, 0)
    assert.equal('ATUS_IMPORT_CURSOR' in props, false)
  })

  it('una clave repetida en otra ventana también se omite', () => {
    const rep = [fila('DUI-', '100000000'), ...Array.from({ length: 5 }, (_, i) => fila('DUI-', String(200000000 + i))), fila('DUI-', '100000000')]
    const { ctx } = importador(rep, { maxFilas: '3' })
    const a = ctx.importarPadronAtus({})
    assert.equal(a.duplicados, 1)
    assert.equal(a.creados, 2)
  })

  it('aplicar avanza el cursor y exige ticket', () => {
    const { ctx, props } = importador(filas, { maxFilas: '4' })
    assert.equal(ctx.importarPadronAtus({ dryRun: false }).success, false)
    const r = ctx.importarPadronAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.cursorHasta, 5)
    assert.equal(props.ATUS_IMPORT_CURSOR, '5')
  })

  it('el resultado no incluye nombres ni claves', () => {
    const { ctx } = importador(filas)
    const r = ctx.importarPadronAtus({})
    assert.doesNotMatch(JSON.stringify(r), /ANA|PRUEBA|DUI-1/)
  })
})
