import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Puerta de la Web API sin token compartido (gas/siac/SiacApiAuth.js + SiacRoles.js + SiacAuthMode.js).
const TOKEN_SERVICIO = 'ficticio-servicio-0123456789'

function cargar({ modo = 'dual', appCheckOk = true, accionesServicio = [] } = {}) {
  const props = { SIAC_AUTH_MODE: modo }
  const cache = new Map()
  const usuarios = {
    'u-agente': { email: 'agente01@mtps.gob.sv', activo: true, roles: ['AGENTE_CC'] },
    'u-correo': { email: 'agente02@mtps.gob.sv', activo: true, roles: ['CORREO_CC'] },
    'u-inactivo': { email: 'agente03@mtps.gob.sv', activo: false, roles: ['ROOT'] },
  }
  const tokens = { 'id-agente': 'u-agente', 'id-correo': 'u-correo', 'id-inactivo': 'u-inactivo' }
  let ident = null
  const ctx = {
    console: { log() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v) },
        deleteProperty: (k) => { delete props[k] },
      }),
    },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    siacGetSecret_: (n) => (n === 'SIAC_API_TOKEN' ? TOKEN_SERVICIO : ''),
    siacSetSecret_: () => {},
    verificarFirebaseIdTokenSiac_: (t) => {
      const uid = tokens[t]
      if (!uid) throw new Error('ID token rechazado por Firebase.')
      ident = { uid, email: usuarios[uid].email }
      return ident.email
    },
    siacIdentidadVerificada_: () => ident,
    verificarAppCheckTokenSiac_: () => ({ ok: appCheckOk, motivo: appCheckOk ? '' : 'firma' }),
    siacFsGetDocument: (col, uid) => (usuarios[uid] ? { success: true, data: usuarios[uid] } : { success: false }),
  }
  vm.createContext(ctx)
  for (const f of ['SiacAuthMode.js', 'SiacRoles.js', 'SiacApiAuth.js']) {
    vm.runInContext(readFileSync('gas/siac/' + f, 'utf8'), ctx, { filename: f })
  }
  vm.runInContext('SIAC_API_ACCIONES_SERVICIO_ = ' + JSON.stringify(accionesServicio), ctx)
  return ctx
}

const ev = (p) => ({ parameter: p })

test('sin ID token se rechaza, aunque venga un token estático válido', () => {
  const ctx = cargar()
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({}), 'lookupPhone'), /No autorizado/)
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ token: TOKEN_SERVICIO }), 'lookupPhone'), /No autorizado/)
})

test('ID token válido con rol permitido pasa; con otro rol o inválido no', () => {
  const ctx = cargar()
  assert.equal(ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente', appCheckToken: 'ac' }), 'lookupPhone').via, 'usuario')
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente', appCheckToken: 'ac' }), 'listCorreos'), /No autorizado/)
  assert.equal(ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-correo', appCheckToken: 'ac' }), 'listCorreos').via, 'usuario')
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-falso' }), 'lookupPhone'), /No autorizado/)
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-inactivo' }), 'notifyAcceso'), /No autorizado/)
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente' }), 'accionDesconocida'), /No autorizado/)
})

test('un bundle viejo que manda token + ID token sigue funcionando (el token se ignora)', () => {
  const ctx = cargar()
  assert.equal(ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente', token: 'cualquier-cosa-0000000' }), 'notifyGestion').via, 'usuario')
})

test('legacy ya no abre la Web API: igual exige ID token y rol', () => {
  const ctx = cargar({ modo: 'legacy' })
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ token: TOKEN_SERVICIO }), 'lookupPhone'), /No autorizado/)
  assert.equal(ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente' }), 'lookupPhone').via, 'usuario')
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ idToken: 'id-agente' }), 'notifyAcceso'), /No autorizado/)
})

test('strict exige App Check válido', () => {
  const sinApp = cargar({ modo: 'strict', appCheckOk: false })
  assert.throws(() => sinApp.exigirAccesoApiSiac_(ev({ idToken: 'id-agente', appCheckToken: 'malo' }), 'lookupPhone'), /No autorizado/)
  const conApp = cargar({ modo: 'strict', appCheckOk: true })
  assert.equal(conApp.exigirAccesoApiSiac_(ev({ idToken: 'id-agente', appCheckToken: 'ac' }), 'lookupPhone').via, 'usuario')
})

test('el token estático solo vale en acciones marcadas para servicios', () => {
  const ctx = cargar({ accionesServicio: ['ping'] })
  assert.equal(ctx.exigirAccesoApiSiac_(ev({ token: TOKEN_SERVICIO }), 'ping').via, 'servicio')
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ token: 'otro-token-incorrecto-000' }), 'ping'))
  assert.throws(() => ctx.exigirAccesoApiSiac_(ev({ token: TOKEN_SERVICIO }), 'lookupPhone'), /No autorizado/)
})

test('fuentes: ninguna ruta del navegador usa el token estático y todas tienen rol', () => {
  const roles = readFileSync('gas/siac/SiacRoles.js', 'utf8')
  const mapa = JSON.parse(roles.match(/var SIAC_ROLES_POR_ACCION_JSON_ =\s*'([^']+)'/)[1])
  const apiAuth = readFileSync('gas/siac/SiacApiAuth.js', 'utf8')
  assert.match(apiAuth, /var SIAC_API_ACCIONES_SERVICIO_ = \[\];/)
  for (const f of ['WebApi.js', 'BuzonesSiac.js']) {
    const s = readFileSync('gas/siac/' + f, 'utf8')
    assert.doesNotMatch(s, /assertSiacApiToken_|assertSiacBuzonesApi_/, f)
    for (const m of s.matchAll(/exigirAccesoApiSiac_\(e, '([A-Za-z]+)'\)/g)) assert.ok(mapa[m[1]], f + ': ' + m[1] + ' sin rol')
  }
  const buz = readFileSync('gas/siac/BuzonesSiac.js', 'utf8')
  assert.match(buz, /var agente = siacBuzonesAgenteVerificado_\(\);/)
  assert.doesNotMatch(buz, /parameter\.agenteEmail/)
})
