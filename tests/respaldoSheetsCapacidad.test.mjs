/**
 * Capacidad y rotación de respaldos en Google Sheets (gas/siac/RespaldoSheetsCapacidad.js,
 * exportación de meta KPI y archivo de gestiones CC), con SpreadsheetApp/DriveApp simulados.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'

const leer = (f) => readFileSync(new URL('../gas/siac/' + f, import.meta.url), 'utf8')

function mundo(props = {}, fs = {}) {
  const archivos = new Map()
  const carpetas = new Map()
  let seq = 0
  function hoja(nombre, filas, cols) {
    const grid = []
    return {
      _grid: grid, _n: nombre, _rows: filas, _cols: cols,
      getName() { return this._n }, setName(n) { this._n = n; return this },
      getMaxRows() { return this._rows }, getMaxColumns() { return this._cols },
      getLastRow() { for (let r = grid.length - 1; r >= 0; r--) if ((grid[r] || []).some((v) => v !== '' && v != null)) return r + 1; return 0 },
      getLastColumn() { let m = 0; for (const r of grid) for (let c = (r || []).length - 1; c >= 0; c--) if (r[c] !== '' && r[c] != null) { m = Math.max(m, c + 1); break } return m },
      getRange(r, c, nr = 1, nc = 1) {
        const sh = this
        return {
          getValues() {
            const out = []
            for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(((grid[r - 1 + i] || [])[c - 1 + j]) ?? ''); out.push(row) }
            return out
          },
          setValues(v) { v.forEach((row, i) => { const rr = r - 1 + i; grid[rr] = grid[rr] || []; row.forEach((val, j) => { grid[rr][c - 1 + j] = val }) }); sh._rows = Math.max(sh._rows, r + nr - 1); sh._cols = Math.max(sh._cols, c + nc - 1); return this },
          clearContent() { for (let i = 0; i < nr; i++) { const rr = r - 1 + i; if (grid[rr]) for (let j = 0; j < nc; j++) grid[rr][c - 1 + j] = '' } return this },
        }
      },
      getDataRange() { return this.getRange(1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)) },
      insertRowsAfter(a, n) { this._rows += n }, insertColumnsAfter(a, n) { this._cols += n },
      deleteRows(p, n) { this._rows -= n; grid.splice(p - 1, n) }, deleteColumns(p, n) { this._cols -= n },
    }
  }
  function crearSs(nombre, filas = 1000, cols = 26) {
    const id = 'ss' + ++seq
    const hojas = [hoja('Hoja 1', filas, cols)]
    const ss = { getId: () => id, getName: () => nombre, _nombre: nombre, getSheets: () => hojas, getSheetByName: (n) => hojas.find((h) => h.getName() === n) || null, insertSheet: (n) => { const h = hoja(n, 1000, 26); hojas.push(h); return h } }
    archivos.set(id, ss)
    return ss
  }
  function carpeta(nombre) {
    const id = 'f' + ++seq
    const hijos = []
    const f = { getId: () => id, getName: () => nombre, createFolder: (n) => { const c = carpeta(n); hijos.push(c); return c }, getFoldersByName: (n) => iter(hijos.filter((h) => h.getName() === n)), getFilesByName: (n) => iter([...archivos.values()].filter((s) => s._carpeta === id && s._nombre === n).map((s) => ({ getId: () => s.getId() }))), _hijos: hijos }
    carpetas.set(id, f)
    return f
  }
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] } }
  const raiz = carpeta('raiz')
  const P = { ...props }
  const escriturasFs = []
  const ctx = {
    console: { log() {} }, Date, Math, JSON, Object, String, Number, Array, isFinite, Logger: { log() {} },
    logAction() {},
    getProp: (k) => P[k] || '',
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = String(v) } }) },
    Utilities: { formatDate: (d, tz, f) => { const s = new Date(d.getTime() - 6 * 3600_000).toISOString(); return f === 'yyyy' ? s.slice(0, 4) : s.slice(0, 10) } },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: { openById: (id) => { if (!archivos.has(id)) throw new Error('no existe ' + id); return archivos.get(id) }, create: (n) => crearSs(n), flush() {} },
    DriveApp: { getRootFolder: () => raiz, getFileById: (id) => ({ moveTo: (c) => { archivos.get(id)._carpeta = c.getId() } }) },
    siacFsGetDocument: (col, id) => ({ success: true, data: fs[`${col}/${id}`] ?? null }),
    siacFsBatchSet: (ops) => { ops.forEach((o) => { fs[`${o.collection}/${o.docId}`] = o.data; escriturasFs.push(o) }) },
    siacFsRunQuery_: (q) => {
      const col = q.from[0].collectionId
      const f = q.where.fieldFilter
      return Object.entries(fs).filter(([k]) => k.startsWith(col + '/')).map(([, v]) => v).filter((v) => v[f.field.fieldPath] === f.value.stringValue).map((v) => ({ document: { fields: v } }))
    },
    _siacFsFromFields_: (f) => f,
  }
  vm.createContext(ctx)
  vm.runInContext(leer('RespaldoSheetsCapacidad.js'), ctx)
  return { ctx, crearSs, archivos, P, fs, escriturasFs, raiz }
}

const H = ['fechaSv', 'a', 'b']

describe('respaldo sheets capacidad', () => {
  it('umbral: Firestore → Script Property → 85, siempre 50–90', () => {
    const m = mundo({ RESPALDO_SHEETS_UMBRAL_PCT: '60' }, { 'ccRespaldoSheetsConfig/umbrales': { umbrales: { TURNOS: 75, KPI_META: 95 } } })
    assert.equal(m.ctx.respaldoSheetsUmbralPct_('TURNOS'), 75)
    assert.equal(m.ctx.respaldoSheetsUmbralPct_('KPI_META'), 60) // 95 fuera de rango: cae a la propiedad
    const m2 = mundo({})
    assert.equal(m2.ctx.respaldoSheetsUmbralPct_('TURNOS'), 85)
  })

  it('rota al alcanzar el umbral: archivo nuevo en 08_BACKUP con encabezados; conserva el anterior', () => {
    const m = mundo({})
    const base = m.crearSs('SIAC_HIST_TURNOS')
    m.P.ID_FILE_HIST_TURNOS = base.getId()
    base.getSheets()[0].setName('DATOS')
    m.ctx.respaldoSheetsAppend_('TURNOS', 'DATOS', H, [['2026-12-01', 1, 2]])
    assert.equal(m.ctx.respaldoSheetsRegistroLeer_('TURNOS').activo.id, base.getId())
    // Llena el archivo base por encima del 85 %: 9 000 000 celdas.
    const sh = base.getSheetByName('DATOS')
    sh._rows = 300000; sh._cols = 30
    m.ctx.respaldoSheetsAppend_('TURNOS', 'DATOS', H, [['2026-12-02', 3, 4]])
    const reg = JSON.parse(m.P.RESPALDO_SHEETS_REGISTRO_TURNOS)
    assert.equal(reg.activo.parte, 2)
    assert.match(reg.activo.nombre, /^SIAC_HIST_TURNOS_2026_parte2$/)
    assert.equal(reg.cerrados.length, 1)
    assert.equal(reg.cerrados[0].id, base.getId())
    const nuevo = m.archivos.get(reg.activo.id)
    assert.ok(nuevo._carpeta, 'nuevo archivo dentro de una carpeta')
    assert.deepEqual(nuevo.getSheets()[0].getDataRange().getValues(), [H, ['2026-12-02', 3, 4]])
    assert.ok(nuevo.getSheets()[0].getMaxRows() <= 2 + 50 + 10, 'recortado')
    assert.equal(base.getSheetByName('DATOS').getLastRow() >= 2, true, 'no se borra el anterior')
    const ids = m.ctx.respaldoSheetsIdsLectura_('TURNOS', base.getId())
    assert.deepEqual([...ids], [base.getId(), reg.activo.id])
    const partes = m.ctx.respaldoSheetsLeerPartes_('TURNOS', base.getId(), 'DATOS')
    assert.deepEqual(partes.map((p) => p[0]), [H[0], '2026-12-01', '2026-12-02'])
    assert.equal(partes[partes.length - 1][0], '2026-12-02')
  })

  it('Gestiones CC nunca rota y alerta al llegar al umbral; estado con archivos e historial', () => {
    const m = mundo({})
    const g = m.crearSs('DB_DatosCCSIAC')
    m.P.ID_FILE_GESTIONES_CC_DRIVE = g.getId()
    g.getSheets()[0]._rows = 250000; g.getSheets()[0]._cols = 40 // 10 M
    const ss = m.ctx.respaldoSheetsArchivoActivo_('GESTIONES_CC', [], '')
    assert.equal(ss.getId(), g.getId())
    const est = m.ctx.respaldoSheetsActualizarEstado_('GESTIONES_CC', ss)
    assert.equal(est.rota, false)
    assert.ok(est.alertas.some((a) => a.includes('archivarGestionesCcAniosCerradosManual')))
    m.ctx.respaldoSheetsActualizarEstado_('GESTIONES_CC', ss)
    assert.equal(m.fs['ccRespaldoSheetsEstado/GESTIONES_CC'].historialPct.length, 2)
    assert.equal(m.fs['ccRespaldoSheetsEstado/GESTIONES_CC'].archivos[0].activo, true)
    assert.equal(m.P.RESPALDO_SHEETS_REGISTRO_GESTIONES_CC === undefined || !JSON.parse(m.P.RESPALDO_SHEETS_REGISTRO_GESTIONES_CC).cerrados.length, true)
  })
})

describe('meta KPI en Sheets', () => {
  it('agrega una fila por colaborador por día cerrado, una sola vez (índice) y no toca filas anteriores', () => {
    const fs = {
      'ccKpiMetaDiaria/dia_2026-12-01': { tipo: 'dia', fechaSv: '2026-12-01', metaDia: 40, origen: 'trigger_gas', agentes: [{ email: 'agente01@x', nombre: 'A', metaAjustadaDia: 40, gestiones: 50 }, { email: 'agente02@x', nombre: 'B', metaAjustadaDia: 38, gestiones: 41 }] },
      'ccKpiMetaDiaria/dia_2026-12-02': { tipo: 'dia', fechaSv: '2026-12-02', metaDia: 35, origen: 'respaldo_acceso', agentes: [{ email: 'agente01@x', nombre: 'A', metaAjustadaDia: 35, gestiones: 36 }] },
      'ccKpiMetaDiaria/2026-12-01_a': { tipo: 'agente', fechaSv: '2026-12-01' },
    }
    const m = mundo({}, fs)
    vm.runInContext(leer('KpiMetaDiariaCc.js'), m.ctx)
    const r1 = m.ctx.exportarKpiMetaCerradaSheets()
    assert.deepEqual([...r1.dias], ['2026-12-01', '2026-12-02'])
    assert.equal(r1.filas, 3)
    const reg = JSON.parse(m.P.RESPALDO_SHEETS_REGISTRO_KPI_META)
    const sh = m.archivos.get(reg.activo.id).getSheets()[0]
    const antes = JSON.stringify(sh.getDataRange().getValues())
    assert.equal(sh.getLastRow(), 4)
    const r2 = m.ctx.exportarKpiMetaCerradaSheets()
    assert.equal(r2.filas, 0)
    assert.equal(JSON.stringify(sh.getDataRange().getValues()), antes)
    fs['ccKpiMetaDiaria/dia_2026-12-03'] = { tipo: 'dia', fechaSv: '2026-12-03', metaDia: 36, agentes: [] }
    const r3 = m.ctx.exportarKpiMetaCerradaSheets()
    assert.deepEqual([...r3.dias], ['2026-12-03'])
    assert.equal(sh.getLastRow(), 5)
    assert.equal(JSON.stringify(sh.getDataRange().getValues().slice(0, 4)), antes)
  })
})

describe('gestiones CC (archivo único)', () => {
  function preparar(filas) {
    const m = mundo({})
    vm.runInContext(leer('GestionesCcDriveAuto.js'), m.ctx)
    const ss = m.crearSs('DB_DatosCCSIAC')
    m.P.ID_FILE_GESTIONES_CC_DRIVE = ss.getId()
    const H2 = [...vm.runInContext('GESTIONES_CC_DRIVE_HEADERS', m.ctx)]
    const sh = ss.getSheets()[0]
    sh.setName(m.ctx._gestCcDriveHoja_())
    const fila = (id, fecha) => { const r = new Array(H2.length).fill(''); r[0] = id; r[H2.indexOf('fecha_sv')] = fecha; return r }
    sh.getRange(1, 1, 1 + filas.length, H2.length).setValues([H2, ...filas.map(([id, f]) => fila(id, f))])
    return { m, ss, sh, H2, fila }
  }

  it('deduplica leyendo solo la columna gestionId y no relee la hoja completa', () => {
    const { m, sh, H2, fila } = preparar([['g1', '2026-12-03'], ['g2', '2026-12-04']])
    m.P.GESTIONES_CC_DRIVE_ESQUEMA_OK = H2.join('|').toLowerCase()
    m.ctx._gestCcDriveLeerGestiones_ = () => ({ success: true, rows: [fila('g2', '2026-12-04'), fila('g3', '2026-12-05')] })
    const orig = sh.getRange.bind(sh)
    const lecturas = []
    sh.getRange = (...a) => { const rg = orig(...a); const gv = rg.getValues; rg.getValues = () => { lecturas.push(a); return gv() }; return rg }
    const r = m.ctx._gestCcDriveExportarRango_('2026-12-03', '2026-12-09')
    assert.equal(r.ok, true, r.message)
    assert.equal(sh.getLastRow(), 4)
    assert.deepEqual(sh.getRange(2, 1, 3, 1).getValues().map((x) => x[0]), ['g1', 'g2', 'g3'])
    // Ninguna lectura abarca todas las columnas con más de una fila.
    assert.ok(lecturas.every((a) => (a[2] ?? 1) === 1 || (a[3] ?? 1) === 1), JSON.stringify(lecturas))
    assert.equal(m.P.GESTIONES_CC_DRIVE_ULTIMA_FECHA, '2026-12-09')
  })

  it('archivo manual mueve solo años cerrados, los excluye del dedupe y conserva la hoja', () => {
    const anio = String(new Date().getUTCFullYear())
    const { m, ss, sh } = preparar([['a1', '2024-05-01'], ['a2', '2025-12-31'], ['b1', `${anio}-01-02`]])
    const r = m.ctx.archivarGestionesCcAniosCerradosManual()
    assert.equal(r.ok, true, r.message)
    assert.equal(r.movidas, 2)
    assert.equal(sh.getLastRow(), 2)
    assert.equal(sh.getRange(2, 1).getValues()[0][0], 'b1')
    assert.equal(ss.getSheetByName(m.ctx._gestCcDriveHoja_()), sh)
    const arch = Object.keys(m.ctx._gestCcDriveIdsArchivados_()).sort()
    assert.deepEqual(arch, ['a1', 'a2'])
    const r2 = m.ctx.archivarGestionesCcAniosCerradosManual()
    assert.equal(r2.movidas, 0)
  })
})

describe('lógica del panel (TS)', async () => {
  const lib = await import('../src/modules/mantenimiento/lib/respaldoSheetsCc.ts')
  it('holgura y niveles', () => {
    // gestiones: mayor corrida 15 000 × 43 = 645 000 celdas.
    assert.equal(lib.evaluarUmbralRespaldo({ dominio: 'GESTIONES_CC', umbral: 85, celdasActivo: 1_000_000, rota: false }).ok, true)
    const bajo = lib.evaluarUmbralRespaldo({ dominio: 'GESTIONES_CC', umbral: 50, celdasActivo: 4_500_000, rota: false })
    assert.equal(bajo.ok, false)
    assert.equal(lib.evaluarUmbralRespaldo({ dominio: 'GESTIONES_CC', umbral: 95, celdasActivo: 0, rota: false }).ok, false)
    assert.equal(lib.evaluarUmbralRespaldo({ dominio: 'GESTIONES_CC', umbral: 49, celdasActivo: 0, rota: false }).ok, false)
    // Dominio que rota y ya está sobre el umbral: abre archivo nuevo.
    assert.equal(lib.evaluarUmbralRespaldo({ dominio: 'TURNOS', umbral: 60, celdasActivo: 7_000_000, rota: true }).ok, true)
    assert.equal(lib.nivelCapacidad(50, 85), 'verde')
    assert.equal(lib.nivelCapacidad(76, 85), 'ambar')
    assert.equal(lib.nivelCapacidad(85, 85), 'rojo')
  })
})
