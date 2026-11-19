/**
 * Pruebas unitarias para ImportGestionesAtus (Apps Script y script local).
 * Utiliza datos sintéticos (DUI-000000000, agente1@dominio.test).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'
import {
  normalizarTramiteCod,
  padronClaveValida,
  parseFilaGestion,
} from '../scripts/importar-gestiones-legado-atus.mjs'

describe('ImportGestionesAtus — verificación estática', () => {
  const src = readFileSync('gas/atus/ImportGestionesAtus.js', 'utf8')

  it('declara dryRun, candado, cursor y no escribe la hoja', () => {
    assert.match(src, /function importarGestionesAtus/)
    assert.match(src, /dryRun !== false/)
    assert.match(src, /LockService\.getScriptLock/)
    assert.match(src, /ATUS_GESTIONES_IMPORT_CURSOR/)
    assert.match(src, /importRuns/)
    assert.doesNotMatch(src, /appendRow|setValues|setValue/)
    assert.doesNotMatch(src, /SpreadsheetApp\.openById\([\s\S]*setValues/)
  })

  it('el menú ofrece simulación, contar y aplicar', () => {
    assert.match(src, /function importarGestionesAtusDryRun/)
    assert.match(src, /function importarGestionesAtusContar/)
    assert.match(src, /function importarGestionesAtusAplicar/)
    const menu = readFileSync('gas/siac/Menu.js', 'utf8')
    assert.match(menu, /'importarGestionesAtusDryRun'/)
    assert.match(menu, /'importarGestionesAtusContar'/)
    assert.match(menu, /'importarGestionesAtusAplicar'/)
  })
})

const CABECERA = [
  'KEY_ATUS',
  'FECHA_REG',
  'AGENTE_REG',
  'TIPO_TRAMITE',
  'INSTITUCION',
  'DIRECCION',
  'TIPO_AUDIENCIA',
  'FECHA_DOC',
  'REF_DOC',
  'REMITENTE_DOC',
  'DESTINATARIO_DOC',
  'ASUNTO_DOC',
  'TIPO_DOC',
  'COMENTARIO',
  'ROWID',
]

function filaGestion(key, rowId, tramite = 'AUDIENCIA DE CONCILIACION') {
  return [
    key,
    '2026-05-10T14:30:00.000Z',
    'agente1@dominio.test',
    tramite,
    'EMPRESA EJEMPLO S.A.',
    'DIRECCION DE PRUEBA',
    'PRIMERA AUDIENCIA',
    '2026-05-09',
    'REF-001',
    'REMITENTE PRUEBA',
    'DESTINATARIO PRUEBA',
    'ASUNTO PRUEBA',
    'MEMORANDUM',
    'COMENTARIO PRUEBA',
    rowId,
  ]
}

function importadorGestiones(filas, { existentes = {}, fallar = () => null, maxFilas = '200', cursor } = {}) {
  const props = { ATUS_SHEET_ID: 'sheet', ATUS_GESTIONES_IMPORT_MAX_FILAS: maxFilas }
  if (cursor !== undefined) props.ATUS_GESTIONES_IMPORT_CURSOR = String(cursor)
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
    fmtDate: () => '2026-01-01T00:00:00.000Z',
    _ticketSiacOk_: () => true,
    _padronClaveValida_: (k) => /^(DUI-\d{9}|(?:RES|DCA|PAS)-[A-Z0-9]{5,20})$/.test(String(k || '')),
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
  vm.runInContext(readFileSync('gas/atus/ImportGestionesAtus.js', 'utf8'), ctx)
  return { ctx, props, escrituras, corridas, lecturas }
}

describe('ImportGestionesAtus — ejecución y mapeo', () => {
  it('mapea correctamente los campos hacia el esquema de gestiones', () => {
    const { ctx, escrituras } = importadorGestiones([filaGestion('DUI-000000000', 'ROW123')])
    const r = ctx.importarGestionesAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 1)
    assert.equal(escrituras.length, 1)

    const doc = escrituras[0]
    assert.equal(doc.collection, 'gestiones')
    assert.equal(doc.docId, 'ATUS_ROW123')
    assert.equal(doc.precondicion.exists, false)
    assert.equal(doc.data.keyAtus, 'DUI-000000000')
    assert.equal(doc.data.tramiteCod, 'AUDIENCIA_DE_CONCILIACION')
    assert.equal(doc.data.tramiteNombre, 'AUDIENCIA DE CONCILIACION')
    assert.equal(doc.data.proviene, 'EMPRESA EJEMPLO S.A.')
    assert.equal(doc.data.oficinaNombre, 'DIRECCION DE PRUEBA')
    assert.equal(doc.data.tipoAudienciaNombre, 'PRIMERA AUDIENCIA')
    assert.equal(doc.data.origen, 'ATUS')
    assert.equal(doc.data.fuente, 'ATUS_LEGACY')
  })

  it('detecta claves inválidas y no las escribe', () => {
    const { ctx, escrituras } = importadorGestiones([
      filaGestion('DUI-000000000', 'ROW1'),
      filaGestion('INVALID-KEY', 'ROW2'),
    ])
    const r = ctx.importarGestionesAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 1)
    assert.equal(r.clavesInvalidas, 1)
    assert.equal(escrituras.length, 1)
  })

  it('si el documento ya existe no lo sobreescribe y lo marca como conflicto', () => {
    const { ctx, escrituras } = importadorGestiones([filaGestion('DUI-000000000', 'ROW1')], {
      existentes: { 'gestiones/ATUS_ROW1': { id: 'ATUS_ROW1' } },
    })
    const r = ctx.importarGestionesAtus({ dryRun: false, ticket: 'SIAC-2026-10-0001' })
    assert.equal(r.creados, 0)
    assert.equal(r.conflictos, 1)
    assert.equal(escrituras.length, 0)
  })

  it('dryRun simula sin escribir documentos', () => {
    const { ctx, escrituras, props } = importadorGestiones([filaGestion('DUI-000000000', 'ROW1')])
    const r = ctx.importarGestionesAtus({ dryRun: true })
    assert.equal(r.dryRun, true)
    assert.equal(r.creados, 1)
    assert.equal(escrituras.length, 0)
    assert.equal('ATUS_GESTIONES_IMPORT_CURSOR' in props, false)
  })

  it('contar analiza la hoja completa sin lecturas ni escrituras a Firestore', () => {
    const { ctx, lecturas, escrituras } = importadorGestiones([
      filaGestion('DUI-000000000', 'ROW1'),
      filaGestion('DUI-000000000', 'ROW2'),
    ])
    const r = ctx.importarGestionesAtus({ contar: true })
    assert.equal(r.filasEnHoja, 2)
    assert.equal(r.creados, 2)
    assert.equal(lecturas.length, 0)
    assert.equal(escrituras.length, 0)
  })
})

describe('scripts/importar-gestiones-legado-atus.mjs — funciones puras', () => {
  it('padronClaveValida valida correctamente', () => {
    assert.equal(padronClaveValida('DUI-000000000'), true)
    assert.equal(padronClaveValida('PAS-AB12345'), true)
    assert.equal(padronClaveValida('12345'), false)
  })

  it('normalizarTramiteCod normaliza texto a código', () => {
    assert.equal(normalizarTramiteCod('Audiencia de Conciliación'), 'AUDIENCIA_DE_CONCILIACION')
    assert.equal(normalizarTramiteCod('Correspondencia Recibida'), 'CORRESPONDENCIA_RECIBIDA')
  })

  it('parseFilaGestion estructura los datos correctamente', () => {
    const res = parseFilaGestion({
      KEY_ATUS: 'DUI-000000000',
      ROWID: 'ROW999',
      TIPO_TRAMITE: 'CONSULTA LABORAL',
      INSTITUCION: 'EMPRESA PRUEBA',
    })
    assert.equal(res.invalida, undefined)
    assert.equal(res.docId, 'ATUS_ROW999')
    assert.equal(res.data.keyAtus, 'DUI-000000000')
    assert.equal(res.data.tramiteCod, 'CONSULTA_LABORAL')
    assert.equal(res.data.proviene, 'EMPRESA PRUEBA')
    assert.equal(res.data.origen, 'ATUS')
    assert.equal(res.data.fuente, 'ATUS_LEGACY')
  })
})
