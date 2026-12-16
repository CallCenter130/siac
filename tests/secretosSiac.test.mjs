/**
 * Secretos cifrados (gas/siac/SecretosSiac.js), Firestore con OAuth (gas/siac/Firestore.js)
 * y Config.js. Todos los valores son ficticios.
 */
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'

const leer = (f) => fs.readFileSync(new URL('../gas/siac/' + f, import.meta.url), 'utf8')
const SRC_SECRETOS = leer('SecretosSiac.js')
const SRC_FS = leer('Firestore.js')
const SRC_CONFIG = leer('Config.js')

const s8 = (v) => ((v & 255) > 127 ? (v & 255) - 256 : v & 255)
const aBuf = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map((b) => b & 255)))
const deBuf = (b) => [...b].map(s8)

function utilidades() {
  return {
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' },
    computeHmacSha256Signature: (v, k) => deBuf(crypto.createHmac('sha256', aBuf(k)).update(aBuf(v)).digest()),
    computeDigest: (_a, v) => deBuf(crypto.createHash('sha256').update(aBuf(v)).digest()),
    getUuid: () => crypto.randomUUID(),
    formatDate: (d) => new Date(d).toISOString(),
    newBlob: (x) => ({ getBytes: () => deBuf(aBuf(x)), getDataAsString: () => aBuf(x).toString('utf8') }),
    base64Encode: (x) => aBuf(x).toString('base64'),
    base64Decode: (s) => deBuf(Buffer.from(String(s), 'base64')),
    base64EncodeWebSafe: (s) => Buffer.from(s).toString('base64url'),
  }
}

function crearHoja(filas) {
  const datos = filas.map((f) => [...f])
  return {
    _datos: datos,
    getLastRow: () => datos.length,
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => datos.slice(r - 1, r - 1 + nr).map((f) => f.slice(c - 1, c - 1 + nc)),
    }),
    appendRow: (f) => datos.push([...f]),
    deleteRow: (n) => datos.splice(n - 1, 1),
    setName() {},
  }
}

function crearLibro(hojas) {
  return {
    getId: () => 'id-libro',
    getSheetByName: (n) => hojas[n] || null,
    getSheets: () => Object.values(hojas),
    insertSheet: (n) => (hojas[n] = crearHoja([])),
    _hojas: hojas,
  }
}

/** Entorno con Firestore simulado (sin reglas: GAS entra por IAM). */
function entorno({ sp = {}, libros = {}, sinAcceso = [], fsCaido = false, perfiles = {}, idTokens = {} } = {}) {
  const props = { ...sp }
  const fsDocs = {}
  const logs = []
  const scriptCache = new Map()
  const userCache = new Map()
  const cache = (m) => ({ get: (k) => (m.has(k) ? m.get(k) : null), put: (k, v) => m.set(k, String(v)), remove: (k) => m.delete(k) })
  const ctx = {
    console: { log: (m) => logs.push(String(m)), warn: (m) => logs.push(String(m)), error: (m) => logs.push(String(m)) },
    Logger: { log: (m) => logs.push(String(m)) },
    Utilities: utilidades(),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v) },
        setProperties: (o) => Object.assign(props, o),
        deleteProperty: (k) => { delete props[k] },
        getProperties: () => ({ ...props }),
      }),
    },
    CacheService: { getScriptCache: () => cache(scriptCache), getUserCache: () => cache(userCache) },
    SpreadsheetApp: {
      openById(id) {
        if (sinAcceso.includes(id) || !libros[id]) throw new Error('sin permiso')
        return libros[id]
      },
      create() {
        const l = crearLibro({ Hoja1: crearHoja([]) })
        l.getSheets = () => [{ setName: (n) => { l._hojas[n] = l._hojas.Hoja1; delete l._hojas.Hoja1 } }]
        libros['id-libro'] = l
        return l
      },
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'agente01@example.com' }) },
    ScriptApp: { getOAuthToken: () => 'oauth-ficticio' },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' }) },
    _siacFsBaseUrl: () => 'https://fs.invalid/docs',
    _siacFsDocName_: (c, id) => c + '/' + id,
    _siacFsFromFields_: (f) => ({ ...f }),
    _siacFsFetch_(path) {
      if (fsCaido) throw new Error('Firestore HTTP 403')
      const col = String(path).split('?')[0].replace(/^\//, '')
      const documents = Object.entries(fsDocs)
        .filter(([k]) => k.startsWith(col + '/'))
        .map(([k, v]) => ({ name: 'x/' + k, fields: v }))
      return documents.length ? { documents } : {}
    },
    siacFsCommit_(writes) {
      if (fsCaido) throw new Error('Firestore HTTP 403')
      for (const w of writes) {
        if (w.delete) delete fsDocs[w.delete]
        else {
          const f = { ...w.fields }
          for (const t of w.transforms || []) f[t] = '2026-12-16T17:00:00.000Z'
          fsDocs[w.name] = f
        }
      }
    },
    siacFsGetDocument: (col, id) => ({ success: true, data: perfiles[id] || null }),
    siacFsRunQuery_: () =>
      Object.entries(fsDocs)
        .filter(([k]) => k.startsWith('ccSecretosSiacAuditoria/'))
        .map(([, v]) => ({ document: { fields: v } })),
    siacJwtPayload_: (t) => {
      if (!idTokens[t]) throw new Error('mal formado')
      return idTokens[t].claims
    },
    verificarFirebaseIdTokenSiac_: (t) => {
      if (!idTokens[t] || idTokens[t].invalido) throw new Error('rechazado')
      ctx._ident = { uid: idTokens[t].claims.sub, email: idTokens[t].email }
      return idTokens[t].email
    },
    siacIdentidadVerificada_: () => ctx._ident,
    webhookCapturasOk_: (u) => /^https:\/\/chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages\?/.test(u) && u.includes('key=') && u.includes('token='),
    tokenPushAceptable_: (v, s) => v.length >= 32 && v !== s,
  }
  vm.createContext(ctx)
  vm.runInContext(SRC_CONFIG, ctx)
  vm.runInContext(SRC_SECRETOS, ctx)
  Object.assign(ctx, { _props: props, _fs: fsDocs, _logs: logs, _libros: libros, _scriptCache: scriptCache, _userCache: userCache })
  return ctx
}

const DEK = Buffer.alloc(32, 7).toString('base64')
const libroLlave = (dek = DEK) => crearLibro({ LLAVE: crearHoja([['CLAVE', 'VALOR'], ['DEK_V1', dek]]) })

describe('cifrado autenticado', () => {
  const ctx = entorno()
  const dek = deBuf(Buffer.alloc(32, 3))
  it('ida y vuelta, IV distinto en cada cifrado', () => {
    const texto = 'valor-ficticio-ñandú-0001-' + 'x'.repeat(100)
    const a = ctx.siacCifrarSecreto_('SIAC_API_TOKEN', texto, dek)
    const b = ctx.siacCifrarSecreto_('SIAC_API_TOKEN', texto, dek)
    assert.notEqual(a.iv, b.iv)
    assert.notEqual(a.ct, b.ct)
    assert.ok(!a.ct.includes(Buffer.from(texto).toString('base64').slice(0, 12)))
    assert.equal(ctx.siacDescifrarSecreto_('SIAC_API_TOKEN', a, dek), texto)
  })
  it('detecta alteraciones del cifrado, del IV y del tag', () => {
    const s = ctx.siacCifrarSecreto_('SIAC_API_TOKEN', 'valor-ficticio-0002', dek)
    const voltear = (b64) => { const b = Buffer.from(b64, 'base64'); b[0] ^= 1; return b.toString('base64') }
    for (const campo of ['ct', 'iv', 'tag']) {
      assert.throws(() => ctx.siacDescifrarSecreto_('SIAC_API_TOKEN', { ...s, [campo]: voltear(s[campo]) }, dek), /alterado/)
    }
  })
  it('falla con otra llave o con otro nombre (el nombre va atado)', () => {
    const s = ctx.siacCifrarSecreto_('SIAC_API_TOKEN', 'valor-ficticio-0003', dek)
    assert.throws(() => ctx.siacDescifrarSecreto_('SIAC_API_TOKEN', s, deBuf(Buffer.alloc(32, 4))), /alterado/)
    assert.throws(() => ctx.siacDescifrarSecreto_('SICAP_SERVICE_TOKEN', s, dek), /alterado/)
  })
  it('la huella es corta, estable y depende de la llave', () => {
    const h = ctx.siacHuellaSecreto_('valor-ficticio-0004', dek)
    assert.match(h, /^[0-9a-f]{8}$/)
    assert.equal(h, ctx.siacHuellaSecreto_('valor-ficticio-0004', dek))
    assert.notEqual(h, ctx.siacHuellaSecreto_('valor-ficticio-0004', deBuf(Buffer.alloc(32, 9))))
  })
})

describe('siacGetSecret_ y almacenes', () => {
  it('antes de migrar usa Script Properties', () => {
    const ctx = entorno({ sp: { SIAC_API_TOKEN: 'valor-ficticio-sp-0001' } })
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
  })
  it('migra cifrando sin borrar Script Properties; Firestore guarda solo cifrado', () => {
    const ctx = entorno({ sp: { SIAC_API_TOKEN: 'valor-ficticio-sp-0001', NUM_LOOKUP_API_KEY: 'ficticio-num-01', ID_FILE_LOG: 'id-no-secreto' } })
    const r = ctx.migrarSecretosSiacCifrados()
    assert.equal(r.libroCreado, true)
    assert.deepEqual([...r.cifrados].sort(), ['NUM_LOOKUP_API_KEY', 'SIAC_API_TOKEN'])
    assert.equal(ctx._props.SIAC_API_TOKEN, 'valor-ficticio-sp-0001')
    const crudo = JSON.stringify(ctx._fs)
    assert.ok(!crudo.includes('valor-ficticio-sp-0001'))
    assert.ok(!crudo.includes('ficticio-num-01'))
    assert.ok(ctx._fs['ccSecretosSiac/SIAC_API_TOKEN'].ct)
    const hojaLlave = JSON.stringify(ctx._libros['id-libro']._hojas)
    assert.ok(!hojaLlave.includes('valor-ficticio-sp-0001'))
    delete ctx._props.SIAC_API_TOKEN
    ctx._siacSecretosCtMemo_ = null
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
    const texto = JSON.stringify(r) + ctx._logs.join('\n')
    assert.ok(!texto.includes('valor-ficticio-sp-0001') && !texto.includes('ficticio-num-01'))
  })
  it('migra desde TBL_CONFIGURACION si no está en Script Properties', () => {
    const config = crearLibro({ TBL_CONFIGURACION: crearHoja([['CLAVE', 'VALOR'], ['SICAP_SERVICE_TOKEN', 'ficticio-sicap-0000001'], ['ID_FILE_LOG', 'x']]) })
    const ctx = entorno({ sp: { ID_FILE_CONFIGURACION: 'id-config', SIAC_SECRETOS_SS_ID: 'id-llave' }, libros: { 'id-config': config, 'id-llave': libroLlave() } })
    const r = ctx.migrarSecretosSiacCifrados()
    assert.deepEqual([...r.cifrados], ['SICAP_SERVICE_TOKEN'])
    assert.equal(ctx.siacGetSecret_('SICAP_SERVICE_TOKEN'), 'ficticio-sicap-0000001')
  })
  it('sin acceso a la llave cae a Script Properties', () => {
    const ctx = entorno({ sp: { SIAC_SECRETOS_SS_ID: 'id-llave', SIAC_API_TOKEN: 'valor-ficticio-sp-0001' }, libros: { 'id-llave': libroLlave() }, sinAcceso: ['id-llave'] })
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
  })
  it('cifrado con llave equivocada no se usa: cae a Script Properties', () => {
    const ctx = entorno({ sp: { SIAC_SECRETOS_SS_ID: 'id-llave' }, libros: { 'id-llave': libroLlave() } })
    ctx.siacSetSecret_('SIAC_API_TOKEN', 'valor-ficticio-cif-001', {})
    ctx._libros['id-llave'] = libroLlave(Buffer.alloc(32, 8).toString('base64'))
    ctx._siacSecretosDekMemo_ = null
    ctx._userCache.clear()
    ctx._props.SIAC_API_TOKEN = 'valor-ficticio-sp-0001'
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-sp-0001')
  })
  it('usa caché y no relee Firestore ni la hoja en cada llamada', () => {
    const ctx = entorno({ sp: { SIAC_SECRETOS_SS_ID: 'id-llave' }, libros: { 'id-llave': libroLlave() } })
    ctx.siacSetSecret_('SIAC_API_TOKEN', 'valor-ficticio-cif-001', {})
    let lecturasFs = 0
    const fetchOrig = ctx._siacFsFetch_
    ctx._siacFsFetch_ = (...a) => { lecturasFs++; return fetchOrig(...a) }
    let lecturasHoja = 0
    const openOrig = ctx.SpreadsheetApp.openById
    ctx.SpreadsheetApp.openById = (id) => { lecturasHoja++; return openOrig(id) }
    ctx._siacSecretosDekMemo_ = null
    for (let i = 0; i < 3; i++) {
      ctx._siacSecretosCtMemo_ = null
      ctx._siacSecretosDekMemo_ = null
      assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'valor-ficticio-cif-001')
    }
    assert.ok(lecturasFs <= 1, 'Firestore ' + lecturasFs)
    assert.equal(lecturasHoja, 0)
  })
})

describe('retiro', () => {
  it('retira de Script Properties solo lo que coincide y limpia TBL_CONFIGURACION (solo nombres en registros)', () => {
    const hojaCfg = crearHoja([['CLAVE', 'VALOR'], ['SICAP_SERVICE_TOKEN', 'ficticio-sicap-0000001'], ['INFORME_CC_MENSUAL_SS_ID', 'a'], ['INFORME_CC_MENSUAL_SS_ID', 'a']])
    const ctx = entorno({
      sp: { ID_FILE_CONFIGURACION: 'id-config', SIAC_API_TOKEN: 'valor-ficticio-sp-0001', NUM_LOOKUP_API_KEY: 'ficticio-num-01' },
      libros: { 'id-config': crearLibro({ TBL_CONFIGURACION: hojaCfg }) },
    })
    ctx.migrarSecretosSiacCifrados()
    ctx._props.NUM_LOOKUP_API_KEY = 'otro-valor-ficticio'
    const r = ctx.retirarSecretosSiacDeScriptProperties()
    assert.deepEqual([...r.borrados].sort(), ['SIAC_API_TOKEN'])
    assert.deepEqual([...r.noBorrados], ['NUM_LOOKUP_API_KEY'])
    assert.equal(ctx._props.SIAC_API_TOKEN, undefined)
    assert.deepEqual([...r.hojaConfig.borrados], ['SICAP_SERVICE_TOKEN'])
    assert.deepEqual(hojaCfg._datos.map((f) => f[0]), ['CLAVE', 'INFORME_CC_MENSUAL_SS_ID', 'INFORME_CC_MENSUAL_SS_ID'])
    const texto = JSON.stringify(r) + ctx._logs.join('\n') + JSON.stringify(ctx._fs)
    for (const v of ['valor-ficticio-sp-0001', 'ficticio-sicap-0000001', 'ficticio-num-01', 'otro-valor-ficticio']) assert.ok(!texto.includes(v), v)
  })
  it('syncConfigFromSheet nunca copia secretos ni FIREBASE_SA_JSON a Script Properties', () => {
    const hojaCfg = crearHoja([['CLAVE', 'VALOR'], ['SICAP_SERVICE_TOKEN', 'ficticio-sicap-0000001'], ['FIREBASE_SA_JSON', '{}'], ['ID_FILE_LOG', 'abc']])
    const ctx = entorno({ sp: { ID_FILE_CONFIGURACION: 'id-config' }, libros: { 'id-config': crearLibro({ TBL_CONFIGURACION: hojaCfg }) } })
    ctx.SpreadsheetApp.openById('id-config').getSheetByName('TBL_CONFIGURACION').getDataRange = () => ({ getValues: () => hojaCfg._datos })
    const r = ctx.syncConfigFromSheet()
    assert.equal(r.success, true, String(r.error))
    assert.equal(ctx._props.ID_FILE_LOG, 'abc')
    assert.equal(ctx._props.SICAP_SERVICE_TOKEN, undefined)
    assert.equal(ctx._props.FIREBASE_SA_JSON, undefined)
  })
  it('getConfigForAdmin oculta valores de secretos', () => {
    const ctx = entorno({ sp: { SIAC_API_TOKEN: 'valor-ficticio-sp-0001', FIREBASE_SA_JSON: '{}', ID_FILE_LOG: 'abc' } })
    const r = ctx.getConfigForAdmin()
    assert.equal(r.scriptProperties.SIAC_API_TOKEN, '[oculto]')
    assert.equal(r.scriptProperties.FIREBASE_SA_JSON, '[oculto]')
    assert.equal(r.scriptProperties.ID_FILE_LOG, 'abc')
  })
})

describe('Mantenimiento (Web App)', () => {
  const ahora = () => Math.floor(Date.now() / 1000)
  function conRoot(extra = {}) {
    const idTokens = {
      'tok-root': { email: 'agente04@mtps.gob.sv', claims: { sub: 'u-root', auth_time: ahora() - 30 } },
      'tok-root-viejo': { email: 'agente04@mtps.gob.sv', claims: { sub: 'u-root', auth_time: ahora() - 3600 } },
      'tok-admin': { email: 'agente05@mtps.gob.sv', claims: { sub: 'u-admin', auth_time: ahora() - 30 } },
      'tok-malo': { email: 'x', invalido: true, claims: { sub: 'u-x', auth_time: ahora() } },
    }
    const perfiles = {
      'u-root': { email: 'agente04@mtps.gob.sv', roles: ['ROOT'], activo: true },
      'u-admin': { email: 'agente05@mtps.gob.sv', roles: ['ADMIN'], activo: true },
    }
    return entorno({ sp: { SIAC_SECRETOS_SS_ID: 'id-llave', ...(extra.sp || {}) }, libros: { 'id-llave': libroLlave() }, perfiles, idTokens })
  }
  const post = (ctx, body) => JSON.parse(JSON.stringify(ctx.handleSecretosSiacPost_(body)))

  it('solo ROOT; ADMIN y tokens inválidos reciben No autorizado', () => {
    const ctx = conRoot()
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-admin' }).codigo, 'NO_AUTORIZADO')
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-malo' }).codigo, 'NO_AUTORIZADO')
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: '' }).codigo, 'NO_AUTORIZADO')
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-root' }).ok, true)
  })
  it('exige reautenticación reciente para escribir', () => {
    const ctx = conRoot()
    const r = post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root-viejo', nombre: 'NUM_LOOKUP_API_KEY', valor: 'ficticio-num-02' })
    assert.equal(r.codigo, 'REAUTENTICAR')
  })
  it('guarda cifrado, nunca devuelve el valor y deja bitácora sin valor', () => {
    const ctx = conRoot({ sp: { NUM_LOOKUP_API_KEY: 'ficticio-num-viejo' } })
    const r = post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root', nombre: 'NUM_LOOKUP_API_KEY', valor: 'ficticio-num-02' })
    assert.equal(r.ok, true)
    assert.equal(ctx._props.NUM_LOOKUP_API_KEY, undefined)
    const est = post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-root' })
    const fila = est.secretos.find((s) => s.nombre === 'NUM_LOOKUP_API_KEY')
    assert.equal(fila.almacen, 'cifrado')
    assert.equal(fila.actualizadoPor, 'agente04@mtps.gob.sv')
    const aud = post(ctx, { action: 'secretosSiacAuditoria', idToken: 'tok-root' })
    assert.equal(aud.auditoria[0].accion, 'GUARDAR')
    assert.equal(aud.auditoria[0].origen, 'mantenimiento')
    const todo = JSON.stringify([r, est, aud, ctx._fs]) + ctx._logs.join('\n')
    assert.ok(!todo.includes('ficticio-num-02'))
    ctx._siacSecretosCtMemo_ = null
    assert.equal(ctx.siacGetSecret_('NUM_LOOKUP_API_KEY'), 'ficticio-num-02')
  })
  it('rechaza nombres fuera de la lista y valores inválidos', () => {
    const ctx = conRoot()
    assert.equal(post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root', nombre: 'ID_FILE_LOG', valor: 'x'.repeat(20) }).codigo, 'NOMBRE')
    assert.equal(post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root', nombre: 'SIAC_API_TOKEN', valor: 'corto' }).codigo, 'VALOR')
    assert.equal(post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root', nombre: 'CHAT_CAPTURAS_WEBHOOK_URL', valor: 'https://example.invalid/' + 'x'.repeat(40) }).codigo, 'VALOR')
  })
  it('rota: el vigente pasa a ANTERIOR y el espejo recibe el nuevo', () => {
    const ctx = conRoot()
    ctx.siacSetSecret_('SIAC_API_TOKEN', 'ficticio-token-viejo-01', {})
    const r = post(ctx, { action: 'secretosSiacRotar', idToken: 'tok-root', nombre: 'SIAC_API_TOKEN', valor: 'ficticio-token-nuevo-01' })
    assert.equal(r.ok, true)
    ctx._siacSecretosCtMemo_ = null
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN'), 'ficticio-token-nuevo-01')
    assert.equal(ctx.siacGetSecret_('SIAC_BUZONES_TOKEN'), 'ficticio-token-nuevo-01')
    assert.equal(ctx.siacGetSecret_('SIAC_API_TOKEN_ANTERIOR'), 'ficticio-token-viejo-01')
  })
  it('borra un secreto', () => {
    const ctx = conRoot()
    ctx.siacSetSecret_('NUM_LOOKUP_API_KEY', 'ficticio-num-02', {})
    assert.equal(post(ctx, { action: 'secretosSiacBorrar', idToken: 'tok-root', nombre: 'NUM_LOOKUP_API_KEY' }).ok, true)
    ctx._siacSecretosCtMemo_ = null
    assert.equal(ctx.siacGetSecret_('NUM_LOOKUP_API_KEY'), '')
  })
  it('no escribe en claro si el almacén cifrado no está listo', () => {
    const ctx = conRoot()
    ctx._libros['id-llave'] = crearLibro({ LLAVE: crearHoja([]) })
    ctx._siacSecretosDekMemo_ = null
    ctx._userCache.clear()
    const r = post(ctx, { action: 'secretosSiacGuardar', idToken: 'tok-root', nombre: 'NUM_LOOKUP_API_KEY', valor: 'ficticio-num-02' })
    assert.equal(r.ok, false)
    assert.equal(ctx._props.NUM_LOOKUP_API_KEY, undefined)
  })
  it('bloquea tras 5 fallos seguidos', () => {
    const ctx = conRoot()
    for (let i = 0; i < 5; i++) post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-admin' })
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-admin' }).codigo, 'BLOQUEADO')
    assert.equal(post(ctx, { action: 'secretosSiacEstado', idToken: 'tok-root' }).ok, true)
  })
})

describe('Firestore con OAuth', () => {
  function cargarFs(sp, fetch) {
    const ctx = {
      console, JSON, String, Number, Object, Array, Date, Math, Logger: { log() {} },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (sp[k] !== undefined ? sp[k] : null) }) },
      CacheService: { getUserCache: () => ({ get: () => null, put() {}, remove() {} }), getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
      ScriptApp: { getOAuthToken: () => 'oauth-ficticio' },
      Utilities: { ...utilidades(), computeRsaSha256Signature: () => [1, 2, 3] },
      UrlFetchApp: { fetch },
      SpreadsheetApp: {},
      Session: { getEffectiveUser: () => ({ getEmail: () => '' }) },
    }
    vm.createContext(ctx)
    vm.runInContext(SRC_CONFIG, ctx)
    vm.runInContext(SRC_FS, ctx)
    vm.runInContext(SRC_SECRETOS, ctx)
    return ctx
  }
  it('usa OAuth primero y cae a la cuenta de servicio solo ante 401/403 si sigue FIREBASE_SA_JSON', () => {
    const llamadas = []
    const ctx = cargarFs({ FIREBASE_SA_JSON: JSON.stringify({ client_email: 'x', private_key: 'y' }) }, (url, opts) => {
      llamadas.push(opts.headers && opts.headers.Authorization)
      if (String(url).includes('oauth2.googleapis.com')) return { getResponseCode: () => 200, getContentText: () => '{"access_token":"sa-ficticio"}' }
      if (opts.headers && opts.headers.Authorization === 'Bearer oauth-ficticio') return { getResponseCode: () => 403, getContentText: () => '{}' }
      return { getResponseCode: () => 200, getContentText: () => '{}' }
    })
    ctx._siacFsFetch_('/x', { method: 'get' })
    assert.equal(llamadas[0], 'Bearer oauth-ficticio')
    assert.equal(llamadas[llamadas.length - 1], 'Bearer sa-ficticio')
  })
  it('sin FIREBASE_SA_JSON no intenta la cuenta de servicio', () => {
    const ctx = cargarFs({}, () => ({ getResponseCode: () => 403, getContentText: () => '{}' }))
    assert.throws(() => ctx._siacFsFetch_('/x', { method: 'get' }), /403/)
  })
})

describe('código fuente', () => {
  const archivos = []
  const walk = (u) => {
    for (const n of fs.readdirSync(u)) {
      const f = new URL(n, u)
      if (fs.statSync(f).isDirectory()) walk(new URL(n + '/', u))
      else if (n.endsWith('.js')) archivos.push(f)
    }
  }
  walk(new URL('../gas/', import.meta.url))
  it('ningún archivo GAS lee o escribe un secreto directo en Script Properties', () => {
    const nombres = Object.keys(entorno().SIAC_SECRETOS_DEF_).join('|')
    const re = new RegExp("(get|set|delete)Property\\(\\s*['\"](" + nombres + ")['\"]")
    const malos = archivos.filter((f) => !f.pathname.endsWith('SecretosSiac.js') && re.test(fs.readFileSync(f, 'utf8'))).map((f) => f.pathname)
    assert.deepEqual(malos, [])
  })
  it('la lista de secretos de GAS coincide con la del panel de Mantenimiento', async () => {
    const { SECRETOS_SIAC } = await import('../src/modules/mantenimiento/lib/secretosSiac.ts')
    assert.deepEqual(SECRETOS_SIAC.map((s) => s.nombre), Object.keys(entorno().SIAC_SECRETOS_DEF_))
    const gas = entorno().SIAC_SECRETOS_DEF_
    for (const s of SECRETOS_SIAC) assert.equal(s.min, gas[s.nombre].min, s.nombre)
  })
})
