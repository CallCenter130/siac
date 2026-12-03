import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const GAS = fileURLToPath(new URL('../gas', import.meta.url))

function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory()
      ? archivos(path.join(dir, d.name))
      : d.name.endsWith('.js')
        ? [path.join(dir, d.name)]
        : []
  )
}

/** Carga TODO el proyecto GAS (siac + atus) en un vm con servicios simulados. */
function cargarProyecto({ hoja = null, driveOk = true } = {}) {
  const props = {}
  const cache = {}
  const logs = { log: [], error: [] }
  const llamadas = { openById: 0, drive: 0 }
  const ctx = {
    Date, Math, JSON, Object, String, Number, Array, Boolean, RegExp, Error, TypeError, BigInt,
    isNaN, isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    console: { log: (...a) => logs.log.push(a.join(' ')), error: (...a) => logs.error.push(a.join(' ')), warn() {} },
    Logger: { log() {} },
    ContentService: {
      MimeType: { JSON: 'JSON', JAVASCRIPT: 'JAVASCRIPT', TEXT: 'TEXT' },
      createTextOutput: (s) => ({ s: String(s), m: 'TEXT', setMimeType(m) { this.m = m; return this } }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v) },
        deleteProperty: (k) => { delete props[k] },
        getProperties: () => ({ ...props }),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (k in cache ? cache[k] : null),
        put: (k, v) => { cache[k] = v },
        remove: (k) => { delete cache[k] },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate(d, tz, fmt) {
        const sv = new Date(d.getTime() - (tz === 'UTC' ? 0 : 6) * 3600 * 1000)
        const p = (n) => String(n).padStart(2, '0')
        if (fmt === 'H') return String(sv.getUTCHours())
        if (fmt === 'HH:mm:ss') return `${p(sv.getUTCHours())}:${p(sv.getUTCMinutes())}:${p(sv.getUTCSeconds())}`
        return `${sv.getUTCFullYear()}-${p(sv.getUTCMonth() + 1)}-${p(sv.getUTCDate())}`
      },
      sleep() {},
    },
    Session: { getActiveUser: () => ({ getEmail: () => 'web@dominio.test' }), getScriptTimeZone: () => 'America/El_Salvador' },
    SpreadsheetApp: {
      openById() {
        llamadas.openById += 1
        if (!hoja) throw new Error('Sheet no disponible')
        return { getSheetByName: (n) => (n === 'tbl_transacciones' ? hoja : null) }
      },
    },
    DriveApp: {
      getFileById() {
        llamadas.drive += 1
        if (!driveOk) throw new Error('No se encontró el elemento con el ID especificado, o no tienes permiso para acceder a él.')
        return { getName: () => 'tbl' }
      },
    },
    UrlFetchApp: { fetch() { throw new Error('sin red en pruebas') } },
    ScriptApp: { getProjectTriggers: () => [] },
  }
  vm.createContext(ctx)
  for (const f of archivos(GAS).sort()) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f })
  return { ctx, props, cache, logs, llamadas }
}

function hojaPlanta() {
  const enc = ['rowid', 'fecha', 'hora', 'evento', 'duracion', 'espera']
  const filas = []
  for (let i = 0; i < 30; i++) {
    filas.push([`r${i}`, '2026-12-01', `${8 + (i % 8)}:00:00`, i % 3 ? 'COMPLETADA' : 'ABANDONADA', 60, 10])
  }
  const todas = [enc, ...filas]
  return {
    getLastRow: () => todas.length,
    getLastColumn: () => enc.length,
    getRange(fila, col, nFilas = 1, nCols = 1) {
      const out = []
      for (let r = 0; r < nFilas; r++) out.push((todas[fila - 1 + r] || []).slice(col - 1, col - 1 + nCols))
      return { getValues: () => out }
    },
  }
}

const cuerpoPlanta = JSON.stringify({ action: 'plantaSemanalCc', desde: '2026-11-26', hasta: '2026-12-02', idToken: 'a.b.c' })

describe('Web App SIAC: envoltura de doGet/doPost', () => {
  it('ping sin token responde JSONP normal', () => {
    const { ctx } = cargarProyecto()
    const out = ctx.doGet({ parameter: { page: 'api', action: 'ping', callback: 'cb' } })
    assert.equal(out.m, 'JAVASCRIPT')
    assert.equal(out.s, 'cb({"success":false,"message":"No autorizado"})')
  })

  it('una excepción no capturada en GET se convierte en JSONP con etapa y queda registrada', () => {
    const { ctx, props, logs } = cargarProyecto()
    ctx.siacDoGetRutas_ = () => {
      ctx.siacEtapaWebApp_('planta:leer')
      throw new Error('Argument too large: value')
    }
    const out = ctx.doGet({ parameter: { page: 'api', action: 'plantaSemanalCc', callback: 'cb' } })
    assert.equal(out.m, 'JAVASCRIPT')
    const json = JSON.parse(out.s.replace(/^cb\(/, '').replace(/\)$/, ''))
    assert.equal(json.success, false)
    assert.equal(json.stage, 'planta:leer')
    assert.match(json.message, /Argument too large/)
    assert.match(json.message, /etapa: planta:leer/)
    assert.ok(logs.error.some((l) => l.includes('plantaSemanalCc ERROR etapa=planta:leer')))
    const reg = JSON.parse(props.SIAC_WEBAPP_ERRORES)
    assert.equal(reg.length, 1)
    assert.equal(reg[0].a, 'plantaSemanalCc')
    assert.equal(reg[0].etapa, 'planta:leer')
  })

  it('una excepción no capturada en POST responde JSON (nunca JSONP) con la acción', () => {
    const { ctx } = cargarProyecto()
    ctx.siacDoPostRutas_ = () => {
      throw new Error('boom')
    }
    const out = ctx.doPost({ postData: { contents: cuerpoPlanta } })
    assert.equal(out.m, 'JSON')
    const json = JSON.parse(out.s)
    assert.equal(json.ok, false)
    assert.equal(json.action, 'plantaSemanalCc')
    assert.equal(json.stage, 'inicio')
  })

  it('el registro de errores no guarda idTokens', () => {
    const { ctx, props } = cargarProyecto()
    ctx.siacDoGetRutas_ = () => {
      // Token falso armado en tiempo de ejecución (forma de JWT, sin datos reales).
      const falso = ['ey' + 'J' + 'x'.repeat(16), 'ey' + 'J' + 'y'.repeat(16), 'z'.repeat(16)].join('.')
      throw new Error('token ' + falso)
    }
    ctx.doGet({ parameter: { page: 'api', action: 'x' } })
    assert.doesNotMatch(props.SIAC_WEBAPP_ERRORES, /eyJx/)
    assert.match(props.SIAC_WEBAPP_ERRORES, /\[jwt\]/)
  })

  it('POST plantaSemanalCc con identidad válida devuelve JSON con tiempos por etapa', () => {
    const { ctx, logs } = cargarProyecto({ hoja: hojaPlanta() })
    ctx.exigirIdentidadSiac_ = () => true
    ctx.PropertiesService.getScriptProperties().setProperty('ID_FILE_TRANSACCIONES_CC', 'ID_PRUEBA')
    const out = ctx.doPost({ postData: { contents: cuerpoPlanta } })
    assert.equal(out.m, 'JSON')
    const json = JSON.parse(out.s)
    assert.equal(json.ok, true)
    assert.equal(json.totalLlamadas, 30)
    assert.ok(json.tiempos && typeof json.tiempos.leer === 'number')
    assert.ok(logs.log.some((l) => l.startsWith('[SIAC WebApp] POST plantaSemanalCc OK')))
  })

  it('si la cuenta del Web App no ve el Sheet, no llama a openById y responde un mensaje claro', () => {
    const { ctx, llamadas } = cargarProyecto({ hoja: hojaPlanta(), driveOk: false })
    ctx.exigirIdentidadSiac_ = () => true
    const out = ctx.doPost({ postData: { contents: cuerpoPlanta } })
    const json = JSON.parse(out.s)
    assert.equal(json.ok, false)
    assert.match(json.message, /no puede abrir el Google Sheet de planta/)
    assert.equal(llamadas.openById, 0)
  })

  it('no guarda en CacheService valores de más de 90 000 caracteres', () => {
    const { ctx, cache } = cargarProyecto()
    ctx._informeCcCachePut_('grande', { x: 'a'.repeat(95000) }, 60)
    ctx._informeCcCachePut_('chico', { x: 'a' }, 60)
    assert.equal('grande' in cache, false)
    assert.equal('chico' in cache, true)
  })
})
