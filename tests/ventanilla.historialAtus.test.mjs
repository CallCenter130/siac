import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'
import {
  AVISO_ATUS_NO_RESPONDE,
  keyConsultableEnAtus,
  normalizarGestionesAtus,
  unirHistorial,
} from '../src/modules/atus/lib/historialUnificado.ts'
import { CacheSesion } from '../src/modules/atus/lib/cacheSesion.ts'
import {
  configurarVinculoAtusParaPruebas,
  leerVinculo,
  olvidarVinculo,
  recordarVinculo,
  vinculoAplica,
} from '../src/modules/atus/lib/vinculoAtus.ts'

const KEY = 'DUI-000000000'

function almacenMemoria() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _m: m,
  }
}

describe('historial unificado ATUS + SIAC', () => {
  it('une, marca origen y ordena por fecha descendente', () => {
    const siac = [
      { id: 'G-1', tipo: 'GESTION', origen: 'SIAC', ts: '2026-11-10T15:00:00.000Z', titulo: 'Orientación' },
      { id: 'T-1', tipo: 'TURNO', origen: 'SIAC', ts: '2026-11-18T15:00:00.000Z', titulo: 'Turno A-001' },
    ]
    const atus = normalizarGestionesAtus([
      { rowId: 'R2', fechaReg: '2025-03-01T16:00:00.000Z', tipoTramite: 'CORRESPONDENCIA', asunto: 'X' },
      { rowId: 'R1', fechaReg: '2026-11-12T16:00:00.000Z', tipoTramite: 'AUDIENCIA', direccion: 'DGT' },
    ])
    const r = unirHistorial(siac, atus)
    assert.deepEqual(
      r.map((e) => [e.id, e.origen]),
      [
        ['T-1', 'SIAC'],
        ['A-R1', 'ATUS'],
        ['G-1', 'SIAC'],
        ['A-R2', 'ATUS'],
      ]
    )
    assert.equal(r[1].titulo, 'AUDIENCIA')
    assert.match(r[3].detalle, /Asunto: X/)
  })

  it('no duplica una gestión del legado ya importada a SIAC (legacyRowId)', () => {
    const siac = [
      { id: 'G-9', tipo: 'GESTION', origen: 'ATUS', ts: '2025-01-01T00:00:00.000Z', titulo: 'T', legacyRowId: 'R1' },
    ]
    const atus = normalizarGestionesAtus([{ rowId: 'R1', fechaReg: '2025-01-01T00:00:00.000Z' }])
    assert.equal(unirHistorial(siac, atus).length, 1)
  })

  it('fecha del legado no interpretable queda al final con su texto', () => {
    const atus = normalizarGestionesAtus([{ rowId: 'R3', fechaReg: 'ayer', fechaRegTexto: 'ayer' }])
    const r = unirHistorial(
      [{ id: 'G-1', tipo: 'GESTION', origen: 'SIAC', ts: '2026-01-01T00:00:00.000Z', titulo: 'x' }],
      atus
    )
    assert.equal(r[1].id, 'A-R3')
    assert.equal(r[1].ts, '')
    assert.equal(r[1].fechaTexto, 'ayer')
  })

  it('respuesta cruda inválida no rompe y TEL-/MAIL- no se consultan en ATUS', () => {
    assert.deepEqual(normalizarGestionesAtus(null), [])
    assert.deepEqual(normalizarGestionesAtus([null, 3]), [])
    assert.equal(keyConsultableEnAtus(KEY), true)
    assert.equal(keyConsultableEnAtus('TEL-50300000000'), false)
    assert.equal(keyConsultableEnAtus('MAIL-ABCDEF'), false)
    assert.equal(keyConsultableEnAtus(''), false)
    assert.ok(AVISO_ATUS_NO_RESPONDE.includes('SIAC'))
  })
})

describe('caché de sesión', () => {
  it('expira por TTL y persiste en el almacén si se pide', () => {
    let t = 1000
    const st = almacenMemoria()
    const c = new CacheSesion({ prefijo: 'p.', ttlMs: 100, persistir: true, almacen: () => st, ahora: () => t })
    c.set('a', { n: 1 })
    assert.deepEqual(c.get('a'), { n: 1 })
    // Otra instancia (recarga de página) lee del almacén.
    const c2 = new CacheSesion({ prefijo: 'p.', ttlMs: 100, persistir: true, almacen: () => st, ahora: () => t })
    assert.deepEqual(c2.get('a'), { n: 1 })
    t += 101
    assert.equal(c2.get('a'), undefined)
    assert.equal(st._m.size, 0)
  })

  it('sin persistir no toca el almacén', () => {
    const st = almacenMemoria()
    const c = new CacheSesion({ prefijo: 'p.', ttlMs: 100, almacen: () => st })
    c.set('a', 1)
    assert.equal(st._m.size, 0)
    assert.equal(c.get('a'), 1)
  })
})

describe('vínculo ATUS persistente', () => {
  it('sobrevive a una "recarga" y se borra con Limpiar', () => {
    const st = almacenMemoria()
    configurarVinculoAtusParaPruebas(st)
    recordarVinculo('ventanilla', {
      keyAtus: KEY.toLowerCase(),
      tipoDoc: 'DUI-',
      docNorm: '000000000',
      fuente: 'espejo',
      enAtus: true,
      turnoId: 'T1',
    })
    configurarVinculoAtusParaPruebas(st) // nueva instancia, mismo sessionStorage
    const v = leerVinculo('ventanilla')
    assert.equal(v.keyAtus, KEY)
    assert.equal(v.enAtus, true)
    assert.equal(vinculoAplica(v, 'T1'), true)
    assert.equal(vinculoAplica(v, 'T2'), false)
    assert.equal(vinculoAplica(v, undefined), false)
    assert.equal(leerVinculo('atus'), null)
    // No guarda nombre ni datos de ficha.
    assert.equal(JSON.stringify([...st._m.values()]).includes('nombre'), false)
    olvidarVinculo('ventanilla')
    assert.equal(leerVinculo('ventanilla'), null)
  })
})

function cargarGasHistorial({ props = {}, filas = [] } = {}) {
  const cacheStore = new Map()
  let lecturas = 0
  const encabezado = ['KEY_ATUS', 'FECHA_REG', 'AGENTE_REG', 'TIPO_TRAMITE', 'DIRECCION', 'COMENTARIO', 'ROWID']
  const datos = [encabezado, ...filas]
  const rango = (r, c, nr, nc) => ({
    getValues() {
      lecturas += 1
      return datos.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc))
    },
    createTextFinder(txt) {
      const api = {
        matchCase: () => api,
        matchEntireCell: () => api,
        findAll() {
          const out = []
          for (let i = r - 1; i < r - 1 + nr; i++) {
            if (String(datos[i][c - 1]).toUpperCase() === txt) out.push({ getRow: () => i + 1 })
          }
          return out
        },
      }
      return api
    },
  })
  const sheet = {
    getLastRow: () => datos.length,
    getLastColumn: () => encabezado.length,
    getRange: rango,
  }
  const ctx = {
    getProp: (k) => (props[k] !== undefined ? props[k] : null),
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => cacheStore.set(k, v),
      }),
    },
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: (n) => (n === (props.ATUS_GESTION_SHEET_TAB || 'Gestion') ? sheet : null) }),
    },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
    Logger: { log: () => {} },
    PropertiesService: { getScriptProperties: () => ({ setProperty: () => {} }) },
  }
  vm.createContext(ctx)
  vm.runInContext(fs.readFileSync('gas/atus/HistorialGestionesAtus.js', 'utf8'), ctx)
  return { ctx, lecturas: () => lecturas }
}

describe('GAS historialGestionesAtus_', () => {
  it('sin ATUS_GESTION_SHEET_ID responde no configurado', () => {
    const { ctx } = cargarGasHistorial()
    // El código trae un ID por defecto (9b328b4); se anula para probar la rama "no configurado".
    vm.runInContext("ATUS_HIST.DEFAULT_SHEET_ID = ''", ctx)
    const r = ctx.historialGestionesAtus_(KEY)
    assert.equal(r.success, false)
    assert.equal(r.configurado, false)
  })

  it('lee solo las filas de la KEY, más recientes primero, y cachea', () => {
    const filas = [
      [KEY, '05/03/2025 10:00', 'a@dominio.test', 'AUDIENCIA', 'DGT', 'c1', 'R1'],
      ['DUI-111111111', '06/03/2025 10:00', 'a@dominio.test', 'OTRO', 'DGT', 'c2', 'R2'],
      [KEY, '2026-11-12 09:30:00', 'a@dominio.test', 'CORRESPONDENCIA', 'DGIRL', 'c3', 'R3'],
    ]
    const { ctx, lecturas } = cargarGasHistorial({ props: { ATUS_GESTION_SHEET_ID: 'x'.repeat(30) }, filas })
    const r = ctx.historialGestionesAtus_(KEY.toLowerCase())
    assert.equal(r.success, true)
    assert.equal(r.total, 2)
    assert.deepEqual(Array.from(r.gestiones, (g) => g.rowId), ['R3', 'R1'])
    // 10:00 en El Salvador = 16:00 UTC
    assert.equal(r.gestiones[1].fechaReg, '2025-03-05T16:00:00.000Z')
    const antes = lecturas()
    const r2 = ctx.historialGestionesAtus_(KEY)
    assert.equal(r2.cache, true)
    assert.equal(lecturas(), antes)
  })

  it('KEY inválida o TEL- no abre la hoja', () => {
    const { ctx, lecturas } = cargarGasHistorial({ props: { ATUS_GESTION_SHEET_ID: 'x'.repeat(30) } })
    assert.equal(ctx.historialGestionesAtus_('TEL-50300000000').omitido, true)
    assert.equal(ctx.historialGestionesAtus_('../../x').omitido, true)
    assert.equal(lecturas(), 0)
  })
})
