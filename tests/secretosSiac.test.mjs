/**
 * Secretos fuera de Script Properties (gas/siac/SecretosSiac.js + gas/siac/Firestore.js).
 * Todos los valores usados aquí son ficticios.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'

const SRC_SECRETOS = fs.readFileSync(new URL('../gas/siac/SecretosSiac.js', import.meta.url), 'utf8')
const SRC_FS = fs.readFileSync(new URL('../gas/siac/Firestore.js', import.meta.url), 'utf8')
const SRC_CONFIG = fs.readFileSync(new URL('../gas/siac/Config.js', import.meta.url), 'utf8')

function crearLibro(filas, opciones = {}) {
  const datos = [['CLAVE', 'VALOR'], ...filas]
  const hoja = {
    getLastRow: () => datos.length,
    getRange(r, c, nr = 1, nc = 1) {
      return {
        getValues: () => datos.slice(r - 1, r - 1 + nr).map((f) => f.slice(c - 1, c - 1 + nc)),
        setValues(v) { v.forEach((fila, i) => { datos[r - 1 + i] = [...fila] }); return this },
        setValue(v) { datos[r - 1] = datos[r - 1] || []; datos[r - 1][c - 1] = v; return this },
        setNumberFormat() { return this },
      }
    },
    appendRow(f) { datos.push([...f]) },
    setName() {},
  }
  return {
    _datos: datos,
    getId: () => 'libro-ficticio',
    getSheetByName: () => hoja,
    getSheets: () => [hoja],
    insertSheet: () => hoja,
  }
}

function entorno({ scriptProps = {}, libro = null, sinAcceso = false, fetch } = {}) {
  const sp = { ...scriptProps }
  const userCache = new Map()
  const logs = []
  const libros = libro ? { 'libro-ficticio': libro } : {}
  const ctx = {
    console: { log: (m) => logs.push(String(m)), warn: (m) => logs.push(String(m)), error: (m) => logs.push(String(m)) },
    Logger: { log: (m) => logs.push(String(m)) },
    JSON, String, Number, Object, Array, Date, Math,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (sp[k] !== undefined ? sp[k] : null),
        setProperty: (k, v) => { sp[k] = String(v) },
        deleteProperty: (k) => { delete sp[k] },
        getProperties: () => ({ ...sp }),
      }),
    },
    CacheService: {
      getUserCache: () => ({
        get: (k) => (userCache.has(k) ? userCache.get(k) : null),
        put: (k, v) => userCache.set(k, v),
        remove: (k) => userCache.delete(k),
      }),
      getScriptCache: () => ({ get: () => null, put() {}, remove() {} }),
    },
    SpreadsheetApp: {
      openById(id) {
        if (sinAcceso || !libros[id]) throw new Error('sin permiso')
        return libros[id]
      },
      create() {
        const l = crearLibro([])
        libros['libro-ficticio'] = l
        ctx._libro = l
        return l
      },
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'agente01@example.com' }) },
    ScriptApp: { getOAuthToken: () => 'oauth-ficticio' },
    UrlFetchApp: { fetch: fetch || (() => ({ getResponseCode: () => 200, getContentText: () => '{}' })) },
    Utilities: {},
  }
  ctx._libro = libro
  vm.createContext(ctx)
  vm.runInContext(SRC_CONFIG, ctx)
  vm.runInContext(SRC_FS, ctx)
  vm.runInContext(SRC_SECRETOS, ctx)
  ctx._sp = sp
  ctx._logs = logs
  ctx._userCache = userCache
  return ctx
}

describe('siacGetSecret_', () => {
  it('sin libro configurado usa Script Properties (compatibilidad antes de migrar)', () => {
    const ctx = entorno({ scriptProps: { SIAC_API_TOKEN: 'valor-ficticio-sp-0001' } })
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
  })

  it('con libro configurado prefiere el libro', () => {
    const libro = crearLibro([['SIAC_API_TOKEN', 'valor-ficticio-libro-01']])
    const ctx = entorno({
      scriptProps: { SIAC_SECRETOS_SS_ID: 'libro-ficticio', SIAC_API_TOKEN: 'valor-ficticio-sp-0001' },
      libro,
    })
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-libro-01')
  })

  it('si la cuenta no puede abrir el libro, cae a Script Properties', () => {
    const ctx = entorno({
      scriptProps: { SIAC_SECRETOS_SS_ID: 'libro-ficticio', SIAC_API_TOKEN: 'valor-ficticio-sp-0001' },
      sinAcceso: true,
    })
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
  })

  it('clave ausente en el libro cae a Script Properties', () => {
    const libro = crearLibro([['NUM_LOOKUP_API_KEY', 'ficticio-num']])
    const ctx = entorno({
      scriptProps: { SIAC_SECRETOS_SS_ID: 'libro-ficticio', SICAP_SERVICE_TOKEN: 'ficticio-sicap-000001' },
      libro,
    })
    assert.equal(ctx.siacGetSecret_('SICAP_SERVICE_TOKEN'), 'ficticio-sicap-000001')
  })

  it('usa caché por usuario y no relee la hoja en cada llamada', () => {
    let lecturas = 0
    const libro = crearLibro([['SIAC_API_TOKEN', 'valor-ficticio-libro-01']])
    const orig = libro.getSheetByName
    libro.getSheetByName = (...a) => { lecturas++; return orig(...a) }
    const ctx = entorno({ scriptProps: { SIAC_SECRETOS_SS_ID: 'libro-ficticio' }, libro })
    ctx.siacGetSecret_('SIAC_API_TOKEN')
    ctx._siacSecretosMemo_ = null
    ctx.siacGetSecret_('SIAC_API_TOKEN')
    assert.equal(lecturas, 1)
  })
})

describe('migración y retiro', () => {
  const props = {
    SIAC_API_TOKEN: 'ficticio-api-token-0001',
    SIAC_BUZONES_TOKEN: 'ficticio-api-token-0001',
    SICAP_SERVICE_TOKEN: 'ficticio-sicap-000001',
    CHAT_CAPTURAS_WEBHOOK_URL: 'https://example.invalid/hook-ficticio',
    FIREBASE_SA_JSON: '{"ficticio":true}',
    ID_FILE_LOG: 'id-no-secreto',
  }

  it('migra solo nombres de secretos, no borra Script Properties y no registra valores', () => {
    const ctx = entorno({ scriptProps: props })
    const r = ctx.migrarSecretosSiacAHoja()
    assert.equal(r.libroCreado, true)
    assert.deepEqual([...r.copiados].sort(), ['CHAT_CAPTURAS_WEBHOOK_URL', 'SIAC_API_TOKEN', 'SIAC_BUZONES_TOKEN', 'SICAP_SERVICE_TOKEN'])
    assert.equal(ctx._sp.SIAC_API_TOKEN, props.SIAC_API_TOKEN)
    assert.equal(ctx._sp.SIAC_SECRETOS_SS_ID, 'libro-ficticio')
    const claves = ctx._libro._datos.map((f) => f[0])
    assert.ok(!claves.includes('FIREBASE_SA_JSON'))
    assert.ok(!claves.includes('ID_FILE_LOG'))
    const texto = JSON.stringify(r) + ctx._logs.join('\n')
    for (const v of ['ficticio-api-token-0001', 'ficticio-sicap-000001', 'hook-ficticio']) assert.ok(!texto.includes(v), v)
  })

  it('retira de Script Properties solo lo que coincide en el libro', () => {
    const libro = crearLibro([
      ['SIAC_API_TOKEN', 'ficticio-api-token-0001'],
      ['SICAP_SERVICE_TOKEN', 'otro-valor-ficticio'],
    ])
    const ctx = entorno({ scriptProps: { ...props, SIAC_SECRETOS_SS_ID: 'libro-ficticio' }, libro })
    const r = ctx.retirarSecretosSiacDeScriptProperties()
    assert.deepEqual([...r.borrados], ['SIAC_API_TOKEN'])
    assert.ok(r.noBorrados.includes('SICAP_SERVICE_TOKEN'))
    assert.equal(ctx._sp.SICAP_SERVICE_TOKEN, props.SICAP_SERVICE_TOKEN)
    assert.equal(ctx._sp.SIAC_API_TOKEN, undefined)
    assert.equal(ctx._sp.FIREBASE_SA_JSON, props.FIREBASE_SA_JSON)
  })

  it('verificarSecretosSiac informa por nombre, sin valores', () => {
    const libro = crearLibro([['SIAC_API_TOKEN', 'ficticio-api-token-0001']])
    const ctx = entorno({ scriptProps: { ...props, SIAC_SECRETOS_SS_ID: 'libro-ficticio' }, libro })
    const r = ctx.verificarSecretosSiac()
    assert.equal(r.libro.legible, true)
    assert.equal(r.secretos.SIAC_API_TOKEN.enLibro, true)
    assert.equal(r.firestoreConOauth.ok, true)
    const texto = JSON.stringify(r) + ctx._logs.join('\n')
    assert.ok(!texto.includes('ficticio-api-token-0001'))
  })

  it('retirarFirebaseSaJsonSiac borra solo si OAuth responde', () => {
    const ok = entorno({ scriptProps: { FIREBASE_SA_JSON: '{"ficticio":true}' } })
    assert.equal(ok.retirarFirebaseSaJsonSiac().borrado, true)
    assert.equal(ok._sp.FIREBASE_SA_JSON, undefined)
    const mal = entorno({
      scriptProps: { FIREBASE_SA_JSON: '{"ficticio":true}' },
      fetch: () => ({ getResponseCode: () => 403, getContentText: () => '{}' }),
    })
    assert.equal(mal.retirarFirebaseSaJsonSiac().borrado, false)
    assert.ok(mal._sp.FIREBASE_SA_JSON)
  })
})

describe('Config.js y secretos', () => {
  it('getConfigForAdmin oculta valores de secretos', () => {
    const ctx = entorno({ scriptProps: { SIAC_API_TOKEN: 'ficticio-api-token-0001', ID_FILE_LOG: 'abc' } })
    const r = ctx.getConfigForAdmin()
    assert.equal(r.scriptProperties.SIAC_API_TOKEN, '[oculto]')
    assert.equal(r.scriptProperties.ID_FILE_LOG, 'abc')
  })

  it('getProp lee el secreto desde el libro', () => {
    const libro = crearLibro([['NUM_LOOKUP_API_KEY', 'ficticio-num']])
    const ctx = entorno({ scriptProps: { SIAC_SECRETOS_SS_ID: 'libro-ficticio' }, libro })
    assert.equal(ctx.getProp('NUM_LOOKUP_API_KEY'), 'ficticio-num')
  })
})

describe('Firestore con OAuth', () => {
  it('usa OAuth primero y cae a la cuenta de servicio solo ante 401/403 si sigue FIREBASE_SA_JSON', () => {
    const llamadas = []
    const ctx = entorno({
      scriptProps: { FIREBASE_SA_JSON: JSON.stringify({ client_email: 'x', private_key: 'y' }) },
      fetch: (url, opts) => {
        llamadas.push(opts.headers && opts.headers.Authorization)
        if (String(url).includes('oauth2.googleapis.com')) return { getResponseCode: () => 200, getContentText: () => '{"access_token":"sa-ficticio"}' }
        if (opts.headers && opts.headers.Authorization === 'Bearer oauth-ficticio') return { getResponseCode: () => 403, getContentText: () => '{}' }
        return { getResponseCode: () => 200, getContentText: () => '{}' }
      },
    })
    ctx.Utilities.base64EncodeWebSafe = (s) => Buffer.from(s).toString('base64url')
    ctx.Utilities.computeRsaSha256Signature = () => [1, 2, 3]
        ctx._siacFsFetch_('/x', { method: 'get' })
    assert.equal(llamadas[0], 'Bearer oauth-ficticio')
    assert.equal(llamadas[llamadas.length - 1], 'Bearer sa-ficticio')
  })

  it('sin FIREBASE_SA_JSON no intenta la cuenta de servicio', () => {
    const ctx = entorno({ fetch: () => ({ getResponseCode: () => 403, getContentText: () => '{}' }) })
    assert.throws(() => ctx._siacFsFetch_('/x', { method: 'get' }), /403/)
  })
})

describe('lecturas directas de secretos', () => {
  it('ningún archivo GAS lee secretos directo de Script Properties', () => {
    const dir = new URL('../gas/', import.meta.url)
    const archivos = []
    const walk = (u) => {
      for (const n of fs.readdirSync(u)) {
        const f = new URL(n + (fs.statSync(new URL(n, u)).isDirectory() ? '/' : ''), u)
        if (fs.statSync(f).isDirectory()) walk(f)
        else if (/\.js$/.test(n)) archivos.push(f)
      }
    }
    walk(dir)
    const nombres = 'SIAC_API_TOKEN|SIAC_BUZONES_TOKEN|SIAC_API_TOKEN_ANTERIOR|SICAP_SERVICE_TOKEN|SICAP_SERVICE_TOKEN_ANTERIOR|SIAC_ROLES_PUSH_TOKEN|SIAC_ROLES_PUSH_TOKEN_ANTERIOR|CHAT_CAPTURAS_WEBHOOK_URL|NUM_LOOKUP_API_KEY|FIREBASE_WEB_API_KEY'
    const re = new RegExp(`getProperty\\(\\s*['\"](${nombres})['\"]`)
    const malos = archivos
      .filter((f) => !f.pathname.endsWith('SecretosSiac.js'))
      .filter((f) => re.test(fs.readFileSync(f, 'utf8')) || /getProperty\(\s*(keys\[i\]|SICAP_SERVICE_TOKEN)/.test(fs.readFileSync(f, 'utf8')) && !/siacGetSecret_/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => f.pathname)
    assert.deepEqual(malos, [])
  })
})
