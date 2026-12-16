import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const lib = require(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'SicapRolesPushLib.js'))

const CLAVE = 'clave-de-prueba-NO-USAR-0123456789abcdef'
const ACTION = 'rolesCambioSiac'
const TS = 1792778400000
const EVENT_ID = '00000000-0000-4000-8000-000000000001'
const CUERPO =
  '{"email":"agente.prueba@example.com","roles":["AGENTE_CC"],"sedeIds":["SEDE-PRUEBA"],"activo":true,"version":3}'
const FIRMA = '027d92406981e678c96b126087ec217a350be0d05cf59135ff7ffecc85b288d2'
const HASH_LINEA = '82e70d739406dc02ee7ab91574017087f0fc91eb4e89f234e90363832e61b5d3'

function hmacBytes(canonica, clave) {
  const buf = createHmac('sha256', clave).update(canonica).digest()
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b))
}

function firmar(action, ts, eventId, cuerpo, clave) {
  return lib.hmacHexDesdeBytes_(hmacBytes(lib.canonicaPush_(action, ts, eventId, cuerpo), clave))
}

test('vector HMAC y hash del cuadre', () => {
  assert.equal(firmar(ACTION, TS, EVENT_ID, CUERPO, CLAVE), FIRMA)
  const linea = 'agente.prueba@example.com|AGENTE_CC|SEDE-PRUEBA|true|3'
  assert.equal(createHash('sha256').update(linea).digest('hex'), HASH_LINEA)
  assert.equal(
    lib.listaCanonicaPush_([
      {
        email: 'agente.prueba@example.com',
        roles: ['AGENTE_CC'],
        sedeIds: ['SEDE-PRUEBA'],
        activo: true,
        version: 3,
      },
    ]),
    linea,
  )
})

test('un byte de action, ts, eventId o cuerpo cambia la firma', () => {
  assert.notEqual(firmar('rolesCambioSiaX', TS, EVENT_ID, CUERPO, CLAVE), FIRMA)
  assert.notEqual(firmar(ACTION, TS + 1, EVENT_ID, CUERPO, CLAVE), FIRMA)
  assert.notEqual(firmar(ACTION, TS, EVENT_ID.replace('0001', '0002'), CUERPO, CLAVE), FIRMA)
  assert.notEqual(firmar(ACTION, TS, EVENT_ID, CUERPO.replace('"version":3', '"version":4'), CLAVE), FIRMA)
})

test('otra clave no produce la firma del vector', () => {
  assert.notEqual(firmar(ACTION, TS, EVENT_ID, CUERPO, 'SICAP_SERVICE_TOKEN-distinto-0123456789'), FIRMA)
})

test('bytes con signo pasan a hex con el octeto bajo', () => {
  assert.equal(lib.hmacHexDesdeBytes_([-1, -20, 15]), 'ffec0f')
})

test('lista blanca, orden y correo', () => {
  assert.deepEqual(
    lib.rolesPushNormalizar_(['VENTANILLA', 'ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'AGENTE_CC', 'AGENTE_CC', 'AUDITOR']),
    ['AGENTE_CC', 'AUDITOR'],
  )
  for (const rol of lib.ROLES_PUSH_PROHIBIDOS_) {
    assert.equal(lib.rolesPushNormalizar_([rol, 'CORREO_CC']).includes(rol), false)
  }
  const texto = lib.cuerpoRolesPush_({
    version: 3,
    activo: true,
    sedeIds: ['SEDE-PRUEBA'],
    roles: ['AGENTE_CC'],
    email: '  Agente.Prueba@example.com ',
  })
  assert.equal(texto, CUERPO)
  assert.equal(Object.keys(JSON.parse(texto)).join(','), 'email,roles,sedeIds,activo,version')
  assert.equal(lib.emailPushDominioOk_('agente.prueba@dominio.test'), false)
  assert.equal(lib.emailPushDominioOk_('callcenter@mtps.gob.sv'), true)
  assert.equal(lib.emailPushDominioOk_('agente @dominio.test'), false)
})

test('tabla de reintentos', () => {
  const casos = [
    ['OK', 'ENVIADO', false],
    ['DUPLICADO', 'ENVIADO', false],
    ['VERSION_ANTIGUA', 'SUPERADO', false],
    ['ROL_NO_PERMITIDO', 'FALLIDO', false],
    ['SOLICITUD_INVALIDA', 'FALLIDO', false],
    ['USUARIO_NO_ENCONTRADO', 'ENVIADO', false],
    ['RECEPTOR_DESACTIVADO', 'PENDIENTE', true],
    ['ERROR_INTERNO', 'PENDIENTE', true],
    ['TS_FUERA_DE_VENTANA', 'PENDIENTE', true],
  ]
  for (const [codigo, estado, reintentar] of casos) {
    const d = lib.decidirResultadoPush_({ codigo, aleatorio: 0.5, intentos: 0, intentosFirma: 0 })
    assert.equal(d.estado, estado, codigo)
    assert.equal(d.reintentar, reintentar, codigo)
  }
  assert.equal(lib.decidirResultadoPush_({ codigo: 'USUARIO_NO_ENCONTRADO' }).nota, 'USUARIO_NO_ENCONTRADO')
  const firma1 = lib.decidirResultadoPush_({ codigo: 'FIRMA_INVALIDA', intentosFirma: 0, aleatorio: 0.5 })
  assert.equal(firma1.estado, 'PENDIENTE')
  assert.equal(firma1.intentosFirma, 1)
  assert.equal(firma1.nuevoTs, true)
  assert.equal(firma1.esperaMin, 2)
  const firma3 = lib.decidirResultadoPush_({ codigo: 'FIRMA_INVALIDA', intentosFirma: 2, aleatorio: 0.5 })
  assert.equal(firma3.estado, 'FALLIDO')
  assert.equal(firma3.reintentar, false)
  assert.equal(firma3.alerta, true)
  const tope = lib.decidirResultadoPush_({ codigo: 'ERROR_INTERNO', intentos: 11, aleatorio: 0.5 })
  assert.equal(tope.estado, 'FALLIDO')
  assert.equal(tope.alerta, true)
  const noJson = lib.decidirResultadoPush_({ jsonOk: false, codigo: 'OK' })
  assert.equal(noJson.codigo, 'ERROR_INTERNO')
  assert.equal(noJson.reintentar, true)
  const ts = lib.decidirResultadoPush_({ codigo: 'TS_FUERA_DE_VENTANA', intentos: 0, tsSeguidos: 2, aleatorio: 0.5 })
  assert.equal(ts.nuevoTs, true)
  assert.equal(ts.alerta, true)
  assert.equal(ts.esperaMin, 2)
  const mismo = EVENT_ID
  assert.notEqual(firmar(ACTION, TS, mismo, CUERPO, CLAVE), firmar(ACTION, TS + 5, mismo, CUERPO, CLAVE))
})

test('coalescencia y alerta de baja a los 15 minutos', () => {
  const r = lib.coalescerPorVersion_([
    { email: 'a@dominio.test', version: 1, eventId: 'v1' },
    { email: 'a@dominio.test', version: 3, eventId: 'v3' },
    { email: 'b@dominio.test', version: 2, eventId: 'b2' },
  ])
  assert.deepEqual(r.enviar.map((e) => e.eventId).sort(), ['b2', 'v3'])
  assert.deepEqual(r.superados.map((e) => e.eventId), ['v1'])
  const ahora = Date.parse('2026-10-23T18:00:00.000Z')
  assert.equal(
    lib.bajaPendienteVencida_({ esBaja: true, estado: 'PENDIENTE', creadoAt: '2026-10-23T17:44:00.000Z' }, ahora),
    true,
  )
  assert.equal(
    lib.bajaPendienteVencida_({ esBaja: true, estado: 'PENDIENTE', creadoAt: '2026-10-23T17:50:00.000Z' }, ahora),
    false,
  )
  assert.equal(
    lib.bajaPendienteVencida_({ esBaja: true, estado: 'ENVIADO', creadoAt: '2026-10-23T17:00:00.000Z' }, ahora),
    false,
  )
  const texto = lib.textoAlertaPush_('evt-1', 'ALERTA_BAJA')
  assert.equal(texto.includes('firma'), false)
  assert.equal(texto.includes('{'), false)
})

test('cuadre: páginas, bloques, hash y discrepancias', () => {
  const usuarios = []
  for (let i = 0; i < 650; i++) {
    usuarios.push({
      email: `u${String(i).padStart(4, '0')}@dominio.test`,
      roles: i % 2 ? ['JEFE_CC', 'AGENTE_CC'] : ['AUDITOR'],
      sedeIds: ['s2', 's1'],
      activo: i % 5 !== 0,
      version: 2,
    })
  }
  const paginas = []
  for (let i = 0; i < usuarios.length; i += 300) paginas.push(usuarios.slice(i, i + 300))
  assert.deepEqual(paginas.map((p) => p.length), [300, 300, 50])
  const lista = lib.listaCanonicaPush_(usuarios)
  const hash = createHash('sha256').update(lista).digest('hex')
  assert.equal(lista.endsWith('\n'), false)
  const bloques = lib.bloquesDeCuadre_(usuarios, {
    fecha: '2026-10-23',
    cuadreId: 'cuadre-1',
    hash,
    accion: 'rolesCuadreSiac',
  })
  assert.equal(bloques.length, 2)
  const primero = JSON.parse(bloques[0])
  const segundo = JSON.parse(bloques[1])
  assert.equal(primero.totalBloques, 2)
  assert.equal(segundo.bloque, 2)
  assert.equal(primero.total, 650)
  assert.equal(primero.hash, hash)
  assert.equal(segundo.hash, hash)
  assert.equal(primero.items.length, 500)
  assert.equal(Object.keys(primero.items[0]).join(','), 'email,roles,sedeIds,activo,version')
  assert.deepEqual(primero.items[0].roles, ['AUDITOR'])
  const plan = lib.planReenvioDiscrepancia_({ ...usuarios[3], version: 4 }, 'ABC-EVENTO')
  assert.equal(plan.version, 4)
  assert.equal(plan.incrementaVersion, false)
  assert.equal(plan.eventId, 'abc-evento')
  assert.equal(lib.debeReenviarCuadre_({ hash_ok: false, codigo: 'OK', jsonOk: true }, 0), true)
  assert.equal(lib.debeReenviarCuadre_({ hash_ok: false, codigo: 'OK', jsonOk: true }, 2), false)
  assert.equal(lib.debeReenviarCuadre_({ jsonOk: false, codigo: 'ERROR_INTERNO' }, 1), true)
  const carga = JSON.parse(
    lib.bloquesDeCuadre_(usuarios.slice(0, 1), {
      fecha: '2026-10-23',
      cuadreId: 'carga-1',
      hash,
      accion: 'rolesCargaInicialSiac',
      dryRun: true,
      ticket: 'SIAC-2026-10-0001',
    })[0],
  )
  assert.equal(carga.dryRun, true)
  assert.equal(carga.ticket, 'SIAC-2026-10-0001')
})

test('interruptor apagado no envía', () => {
  assert.equal(lib.pushActivo_(undefined), false)
  assert.equal(lib.pushActivo_(''), false)
  assert.equal(lib.pushActivo_('false'), false)
  assert.equal(lib.pushActivo_('true'), true)
})

test('ordena correos por unidades de código', () => {
  const fila = (email) => ({ email, roles: ['AGENTE_CC'], sedeIds: [], activo: true, version: 1 })
  const correos = ['ab@', 'a_b@', 'a-b@', 'a1@', 'a.b@']
  const lista = lib.listaCanonicaPush_(correos.map(fila))
  assert.deepEqual(
    lista.split('\n').map((l) => l.split('|')[0]),
    ['a-b@', 'a.b@', 'a1@', 'a_b@', 'ab@']
  )
  const bloque = JSON.parse(lib.bloquesDeCuadre_(correos.map(fila), { fecha: '2026-10-23', hash: 'h' })[0])
  assert.deepEqual(
    bloque.items.map((i) => i.email),
    ['a-b@', 'a.b@', 'a1@', 'a_b@', 'ab@']
  )
  const porLinea = lib.listaCanonicaPush_([
    fila('a@dominio'),
    fila('a@dominio.test'),
  ])
  assert.deepEqual(
    porLinea.split('\n').map((l) => l.split('|')[0]),
    ['a@dominio.test', 'a@dominio'],
  )
})

test('el cuadre excluye otro dominio, vacío y repetido', () => {
  const preparado = lib.prepararUsuariosCuadre_(
    [
      { email: '  Otro@example.com ', roles: ['AGENTE_CC'], sedeIds: [], activo: true, version: 2 },
      { email: '', roles: ['AGENTE_CC'], sedeIds: [], activo: true, version: 2 },
      { email: '   ', roles: ['AUDITOR'], sedeIds: [], activo: true, version: 1 },
      {
        email: 'Agente.Prueba@dominio.test',
        roles: ['AGENTE_CC'],
        sedeIds: ['SEDE-PRUEBA'],
        activo: true,
        version: 1,
      },
      {
        email: 'agente.prueba@dominio.test',
        roles: ['JEFE_CC', 'AGENTE_CC'],
        sedeIds: ['SEDE-PRUEBA'],
        activo: true,
        version: 4,
      },
      { email: 'b@dominio.test', roles: ['AUDITOR'], sedeIds: [], activo: false, version: 0 },
    ],
    'dominio.test',
  )
  assert.equal(preparado.excluidos, 3)
  assert.equal(lib.motivoExcluidosCuadre_(preparado.excluidos), 'excluidos=3')
  assert.equal(lib.motivoExcluidosCuadre_(preparado.excluidos).includes('@'), false)
  assert.deepEqual(
    preparado.usuarios.map((u) => u.email),
    ['agente.prueba@dominio.test', 'b@dominio.test'],
  )
  assert.equal(preparado.usuarios[0].version, 4)
  assert.deepEqual(preparado.usuarios[0].roles, ['AGENTE_CC', 'JEFE_CC'])
  assert.equal(preparado.usuarios[1].version, 1)
  assert.equal(preparado.usuarios[1].activo, false)
  const lista = lib.listaCanonicaPush_(preparado.usuarios)
  assert.equal(lista.split('\n')[0].startsWith('agente.prueba@dominio.test|AGENTE_CC,JEFE_CC|'), true)
  assert.equal(JSON.stringify(preparado.usuarios).includes('example.com'), false)
})

test('ERROR_INTERNO reintenta el cuadre y hash_ok falso reenvía discrepancias', () => {
  const interno = lib.decidirReintentoCuadre_({ jsonOk: true, codigo: 'ERROR_INTERNO', hash_ok: false }, 0, 0.5)
  assert.equal(interno.reenviar, true)
  assert.equal(interno.alertar, false)
  assert.equal(interno.esperaMin, 2)
  assert.equal(interno.esperaMs, 120000)
  const red = lib.decidirReintentoCuadre_({ jsonOk: false, codigo: 'ERROR_INTERNO' }, 1, 0.5)
  assert.equal(red.reenviar, true)
  assert.equal(red.codigo, 'ERROR_INTERNO')
  const agotado = lib.decidirReintentoCuadre_({ jsonOk: false }, 2, 0.5)
  assert.equal(agotado.reenviar, false)
  assert.equal(agotado.alertar, true)
  for (const codigo of ['FIRMA_INVALIDA', 'SOLICITUD_INVALIDA', 'RECEPTOR_DESACTIVADO']) {
    const corte = lib.decidirReintentoCuadre_({ jsonOk: true, codigo, hash_ok: false }, 0, 0.5)
    assert.equal(corte.reenviar, false, codigo)
    assert.equal(corte.alertar, true, codigo)
  }
  const hash = lib.decidirReintentoCuadre_(
    { jsonOk: true, codigo: 'OK', hash_ok: false, discrepancias: ['agente.prueba@dominio.test'] },
    0,
    0.5,
  )
  assert.equal(hash.reenviar, true)
  assert.equal(hash.reenviarDiscrepancias, false)
  assert.equal(hash.codigo, 'OK')
  const hashFinal = lib.decidirReintentoCuadre_(
    { jsonOk: true, codigo: 'OK', hash_ok: false, discrepancias: ['agente.prueba@dominio.test'] },
    2,
    0.5,
  )
  assert.equal(hashFinal.reenviar, false)
  assert.equal(hashFinal.reenviarDiscrepancias, true)
  assert.equal(hashFinal.alertar, true)
  assert.equal(hashFinal.codigo, 'HASH_DISTINTO')
  const hashVacio = lib.decidirReintentoCuadre_(
    { jsonOk: true, codigo: 'OK', hash_ok: false, discrepancias: [] },
    0,
    0.5,
  )
  assert.equal(hashVacio.reenviar, true)
  assert.equal(hashVacio.reenviarDiscrepancias, false)
  const hashVacioFinal = lib.decidirReintentoCuadre_(
    { jsonOk: true, codigo: 'OK', hash_ok: false, discrepancias: [] },
    2,
    0.5,
  )
  assert.equal(hashVacioFinal.reenviar, false)
  assert.equal(hashVacioFinal.reenviarDiscrepancias, false)
  assert.equal(hashVacioFinal.alertar, true)
  assert.equal(hashVacioFinal.codigo, 'HASH_DISTINTO')
  const presupuesto = lib.decidirReintentoCuadre_({ jsonOk: true, codigo: 'PRESUPUESTO', hash_ok: false }, 0, 0.5)
  assert.equal(presupuesto.reenviar, true)
  assert.equal(lib.PRESUPUESTO_CUADRE_MS_, 4 * 60 * 1000)
  assert.equal(lib.presupuestoCuadreAgotado_(0, lib.PRESUPUESTO_CUADRE_MS_ - 1), false)
  assert.equal(lib.presupuestoCuadreAgotado_(0, lib.PRESUPUESTO_CUADRE_MS_), true)
  const ok = lib.decidirReintentoCuadre_({ jsonOk: true, codigo: 'OK', hash_ok: true }, 0, 0.5)
  assert.equal(ok.reenviar, false)
  assert.equal(ok.alertar, false)
  assert.equal(ok.reenviarDiscrepancias, true)
})

test('la discrepancia conserva la versión y lleva el contenido actual', () => {
  assert.equal(lib.versionParaCuadre_(undefined, undefined), 1)
  assert.equal(lib.versionParaCuadre_(0, 0), 1)
  assert.equal(lib.versionSiguienteCambio_(lib.versionParaCuadre_(0, 0)), 2)
  assert.equal(lib.versionParaCuadre_(0, 4), 4)
  assert.equal(lib.versionSiguienteCambio_(4), 5)
  const sinVersion = lib.versionesAPersistir_(0, 0)
  assert.equal(sinVersion.version, 1)
  assert.equal(sinVersion.escribirUsuario, true)
  assert.equal(sinVersion.escribirRegistro, true)
  const ya = lib.versionesAPersistir_(3, 3)
  assert.equal(ya.escribirUsuario, false)
  assert.equal(ya.escribirRegistro, false)
  const base = {
    email: 'agente.prueba@dominio.test',
    roles: ['AGENTE_CC'],
    sedeIds: ['SEDE-PRUEBA'],
    activo: true,
    version: 1,
  }
  const actual = { ...base, roles: ['JEFE_CC'], activo: false, version: 1 }
  const plan = lib.planReenvioDiscrepancia_(actual, 'EVT-MISMA-VERSION')
  assert.equal(plan.version, 1)
  assert.equal(plan.incrementaVersion, false)
  const cuerpo = JSON.parse(plan.cuerpo)
  assert.equal(cuerpo.version, 1)
  assert.equal(cuerpo.activo, false)
  assert.deepEqual(cuerpo.roles, ['JEFE_CC'])
  assert.notEqual(plan.cuerpo, lib.cuerpoRolesPush_(base))
})

function cargarOutboxRoles(props, email) {
  const raiz = dirname(fileURLToPath(import.meta.url))
  const store = { ...(props || {}) }
  const context = {
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(key) {
            return store[key] !== undefined ? store[key] : null
          },
          setProperty(key, value) {
            store[key] = value
          },
          deleteProperty(key) {
            delete store[key]
          },
        }
      },
      _store: store,
    },
    Session: {
      getEffectiveUser() {
        return {
          getEmail() {
            return email || ''
          },
        }
      },
    },
    console,
  }
  vm.createContext(context)
  vm.runInContext(readFileSync(join(raiz, '..', 'gas', 'siac', 'SecretosSiac.js'), 'utf8'), context)
  vm.runInContext(readFileSync(join(raiz, '..', 'gas', 'siac', 'SicapRolesPushLib.js'), 'utf8'), context)
  vm.runInContext(readFileSync(join(raiz, '..', 'gas', 'siac', 'SicapOutbox.js'), 'utf8'), context)
  context._store = store
  return context
}

test('rechaza la clave de push igual al token de servicio', () => {
  const servicio = 's'.repeat(40)
  const ctx = cargarOutboxRoles({ SICAP_SERVICE_TOKEN: servicio }, '')
  const igual = ctx.configurarSiacRolesPushToken(servicio)
  assert.equal(igual.success, false)
  assert.equal(ctx._store.SIAC_ROLES_PUSH_TOKEN, undefined)
  assert.equal(String(igual.message).includes(servicio), false)
  const corta = ctx.configurarSiacRolesPushToken('corta')
  assert.equal(corta.success, false)
  assert.equal(ctx._store.SIAC_ROLES_PUSH_TOKEN, undefined)
  const distinta = 'p'.repeat(40)
  const ok = ctx.configurarSiacRolesPushToken(distinta)
  assert.equal(ok.success, true)
  assert.equal(ctx._store.SIAC_ROLES_PUSH_TOKEN, distinta)
  assert.equal(lib.tokenPushAceptable_(servicio, servicio), false)
  assert.equal(lib.tokenPushAceptable_(distinta, servicio), true)
})

test('SEDE_INVALIDA no se reintenta y la sede inválida no se envía', () => {
  const cambio = lib.decidirResultadoPush_({ codigo: 'SEDE_INVALIDA', aleatorio: 0.5, intentos: 0, intentosFirma: 0 })
  assert.equal(cambio.estado, 'FALLIDO')
  assert.equal(cambio.reintentar, false)
  assert.equal(cambio.alerta, true)
  const cuadre = lib.decidirReintentoCuadre_({ jsonOk: true, codigo: 'SEDE_INVALIDA', hash_ok: false }, 0, 0.5)
  assert.equal(cuadre.reenviar, false)
  assert.equal(cuadre.alertar, true)
  const larga = 'S'.repeat(41)
  assert.equal(lib.sedePushValida_(larga), false)
  assert.equal(lib.sedePushValida_('sede mala'), false)
  assert.equal(lib.sedePushValida_('=HOJA'), false)
  assert.equal(lib.sedePushValida_('-guion'), false)
  assert.equal(lib.sedePushValida_('SEDE-PRUEBA'), true)
  assert.equal(lib.cuerpoRolesPush_({
    email: 'agente.prueba@example.com',
    roles: ['AGENTE_CC'],
    sedeIds: ['SEDE-PRUEBA', larga],
    activo: true,
    version: 3,
  }), '')
})

test('San Miguel como única sede no sale y una inválida entre válidas no se recorta', () => {
  const sola = lib.evaluarSedesPush_(['JEFE_CC'], ['San Miguel'])
  assert.equal(sola.enviar, false)
  assert.equal(
    lib.cuerpoRolesPush_({
      email: 'jefe@dominio.test',
      roles: ['JEFE_CC'],
      sedeIds: ['San Miguel'],
      activo: true,
      version: 2,
    }),
    '',
  )
  const mixto = lib.evaluarSedesPush_(['AGENTE_CC'], ['SEDE-PRUEBA', 'San Miguel', 'Usulután', 'S.1'])
  assert.equal(mixto.enviar, false)
  assert.deepEqual(mixto.sedeIds, [])
  assert.equal(
    lib.cuerpoRolesPush_({
      email: 'agente.prueba@dominio.test',
      roles: ['AGENTE_CC'],
      sedeIds: ['SEDE-PRUEBA', 'San Miguel'],
      activo: true,
      version: 3,
    }),
    '',
  )
  assert.equal(lib.evaluarSedesPush_(['JEFE_CC'], []).enviar, false)
  assert.equal(lib.evaluarSedesPush_(['ADMIN_SEDE', 'AGENTE_CC'], []).enviar, false)
  assert.equal(lib.evaluarSedesPush_(['AUDITOR'], []).enviar, true)
  const texto = lib.textoHashSedePush_(['JEFE_CC'], ['San Miguel'], true, 2)
  assert.equal(texto.includes('@'), false)
  assert.equal(texto.includes('San Miguel'), true)
  const plan = lib.planCambioRolesPush_(
    { email: 'callcenter@mtps.gob.sv', roles: [], sedeIds: [], activo: false, rolesVersion: 1 },
    { email: 'callcenter@mtps.gob.sv', roles: ['JEFE_CC'], sedeIds: ['San Miguel'], activo: true, rolesVersion: 2 },
    '',
    'EVT-SEDE',
  )
  assert.equal(plan.enviar, false)
  assert.equal(plan.estado, 'BLOQUEADO')
  assert.equal(plan.cuerpo, '')
  assert.equal(plan.textoHash.includes('@'), false)
  assert.equal(plan.textoHash.includes('callcenter@mtps.gob.sv'), false)
  const preparado = lib.prepararUsuariosCuadre_(
    [
      { email: 'jefe@dominio.test', roles: ['JEFE_CC'], sedeIds: ['San Miguel'], activo: true, version: 1 },
      { email: 'mixto@dominio.test', roles: ['AGENTE_CC'], sedeIds: ['SEDE-PRUEBA', 'S.1'], activo: true, version: 1 },
      { email: 'ok@dominio.test', roles: ['AGENTE_CC'], sedeIds: ['SEDE-PRUEBA'], activo: true, version: 1 },
    ],
    'dominio.test',
  )
  assert.deepEqual(preparado.usuarios.map((u) => u.email), ['ok@dominio.test'])
  assert.equal(preparado.sede, 2)
  assert.match(preparado.motivo, /sede=2/)
  assert.equal(JSON.stringify(preparado.usuarios).includes('San Miguel'), false)
  assert.equal(preparado.textoHashSede.includes('@'), false)
})

test('la regex de correo es la de SICAP y esos correos se cuentan aparte', () => {
  assert.equal(lib.CORREO_PUSH_REGEX_SRC_, '^[a-z0-9._%+\\-]+@')
  assert.equal(lib.emailEnDominioConfigurado_('josé@dominio.test', 'dominio.test'), false)
  assert.equal(lib.emailEnDominioConfigurado_("o'brien@dominio.test", 'dominio.test'), false)
  assert.equal(lib.emailEnDominioConfigurado_('+jefe@dominio.test', 'dominio.test'), true)
  assert.equal(lib.emailEnDominioConfigurado_('-jefe@dominio.test', 'dominio.test'), true)
  assert.equal(lib.emailEnDominioConfigurado_('agente.prueba@dominio.test', 'dominio.test'), true)
  assert.equal(lib.motivoExclusionCorreo_('josé@dominio.test', 'dominio.test'), 'correo')
  assert.equal(lib.motivoExclusionCorreo_("o'brien@dominio.test", 'dominio.test'), 'correo')
  assert.equal(lib.motivoExclusionCorreo_('otro@example.com', 'dominio.test'), 'dominio')
  const preparado = lib.prepararUsuariosCuadre_(
    [
      { email: 'josé@dominio.test', roles: ['AGENTE_CC'], sedeIds: [], activo: true, version: 1 },
      { email: "o'brien@dominio.test", roles: ['AUDITOR'], sedeIds: [], activo: true, version: 1 },
      { email: 'ok@dominio.test', roles: ['AUDITOR'], sedeIds: [], activo: true, version: 1 },
    ],
    'dominio.test',
  )
  assert.equal(preparado.correo, 2)
  assert.equal(preparado.usuarios.length, 1)
  assert.match(preparado.motivo, /correo=2/)
  assert.equal(preparado.motivo.includes('@'), false)
  const doc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'docs', 'API-ROLES-PUSH-SICAP.md'), 'utf8')
  assert.equal(doc.includes(lib.CORREO_PUSH_REGEX_SRC_), true)
})

test('el vector publicado coincide con la implementación', () => {
  const doc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'docs', 'API-ROLES-PUSH-SICAP.md'), 'utf8')
  function campo(nombre) {
    const encontrado = doc.match(new RegExp('^- ' + nombre + ': `([^`]*)`', 'm'))
    assert.ok(encontrado, nombre)
    return encontrado[1]
  }
  const clave = campo('clave')
  const action = campo('action')
  const ts = Number(campo('ts'))
  const eventId = campo('eventId')
  const cuerpo = campo('cuerpo')
  const firma = campo('firma')
  assert.equal(cuerpo.includes('@example.com'), true)
  assert.equal(cuerpo.includes('dominio.test'), false)
  assert.equal(firmar(action, ts, eventId, cuerpo, clave), firma)
  assert.equal(clave, CLAVE)
  assert.equal(action, ACTION)
  assert.equal(ts, TS)
  assert.equal(eventId, EVENT_ID)
  assert.equal(cuerpo, CUERPO)
  assert.equal(firma, FIRMA)
  const outbox = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'SicapOutbox.js'), 'utf8')
  const libSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'SicapRolesPushLib.js'), 'utf8')
  assert.equal(outbox.includes('ROLES_EMAIL_HASH_SAL'), false)
  assert.equal(libSrc.includes('ROLES_EMAIL_HASH_SAL'), false)
  assert.match(outbox, /var hash = siacSha256Hex_\(lista\)/)
  const envio = outbox.slice(outbox.indexOf('function siacEnviarCuadre_'), outbox.indexOf('function siacReencolarDiscrepancias_'))
  assert.doesNotMatch(envio, /siacSha256Hex_\([^)]*\+/)
  const linea = 'agente.prueba@example.com|AGENTE_CC|SEDE-PRUEBA|true|3'
  assert.equal(createHash('sha256').update(linea).digest('hex'), HASH_LINEA)
  assert.equal(lib.listaCanonicaPush_([JSON.parse(cuerpo)]), linea)
})

test('la carga inicial rechaza una cuenta distinta de la esperada', () => {
  const ctx = cargarOutboxRoles(
    { SIAC_ROLES_CUENTA_ESPERADA: 'editor@dominio.test' },
    'otra@dominio.test',
  )
  const r = ctx.cargaInicialRolesSicap('SIAC-2026-10-0001', true)
  assert.equal(r.ok, false)
  assert.equal(r.codigo, 'NO_AUTORIZADO')
  const vacia = cargarOutboxRoles({}, 'editor@dominio.test')
  const sinCuenta = vacia.cargaInicialRolesSicap('SIAC-2026-10-0001', true)
  assert.equal(sinCuenta.ok, false)
  assert.equal(sinCuenta.codigo, 'NO_AUTORIZADO')
})

test('el reintento del cuadre se reprograma y no duerme', () => {
  const sleeps = []
  const triggers = []
  let envios = 0
  const ctx = cargarOutboxRoles({ SIAC_ROLES_PUSH_ACTIVO: 'true' }, '')
  vm.runInContext('Math.random = function () { return 0.5 }', ctx)
  ctx.Utilities = {
    sleep(ms) {
      sleeps.push(ms)
    },
  }
  ctx.ScriptApp = {
    getProjectTriggers() {
      return triggers.slice()
    },
    deleteTrigger(trig) {
      const i = triggers.indexOf(trig)
      if (i >= 0) triggers.splice(i, 1)
    },
    newTrigger(handler) {
      return {
        timeBased() {
          return {
            after(ms) {
              return {
                create() {
                  triggers.push({
                    handler,
                    afterMs: ms,
                    getHandlerFunction() {
                      return handler
                    },
                  })
                },
              }
            },
          }
        },
      }
    },
  }
  ctx.siacUsuariosCuadre_ = () => [
    { email: 'a@dominio.test', roles: ['AGENTE_CC'], sedeIds: ['s1'], activo: true, version: 1 },
  ]
  ctx.siacEnviarCuadre_ = () => {
    envios += 1
    if (envios === 1) return { jsonOk: true, codigo: 'ERROR_INTERNO', hash_ok: false, discrepancias: [] }
    return { jsonOk: true, codigo: 'OK', hash_ok: true, discrepancias: [], cuerpo: { hash_ok: true, discrepancias: [] } }
  }
  ctx.siacReencolarDiscrepancias_ = () => {
    throw new Error('no reencola')
  }
  ctx.siacAlertar_ = () => {
    ctx._alertas = (ctx._alertas || 0) + 1
  }
  const primero = ctx.siacEjecutarCuadre_('rolesCuadreSiac', '', false, 0)
  assert.equal(primero.codigo, 'ERROR_INTERNO')
  assert.deepEqual(sleeps, [])
  assert.equal(triggers.length, 1)
  assert.equal(triggers[0].handler, 'siacReanudarCuadre')
  assert.equal(triggers[0].afterMs, 120000)
  const guardado = JSON.parse(ctx._store.SIAC_ROLES_CUADRE_REINTENTO)
  assert.equal(guardado.intento, 1)
  assert.equal(guardado.accion, 'rolesCuadreSiac')
  assert.equal(JSON.stringify(guardado).includes('@'), false)
  triggers.push({
    handler: 'siacReanudarCuadre_',
    getHandlerFunction() {
      return 'siacReanudarCuadre_'
    },
  })
  const segundo = ctx.siacReanudarCuadre()
  assert.equal(envios, 2)
  assert.equal(segundo.codigo, 'OK')
  assert.equal(triggers.length, 0)
  assert.equal(ctx._store.SIAC_ROLES_CUADRE_REINTENTO, undefined)
  assert.deepEqual(sleeps, [])
  assert.equal(ctx._alertas, undefined)
  const outbox = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'SicapOutbox.js'), 'utf8')
  const inicio = outbox.indexOf('function siacEjecutarCuadre_')
  const fin = outbox.indexOf('function siacGuardarReintentoCuadre_')
  assert.equal(outbox.slice(inicio, fin).includes('Utilities.sleep'), false)
  assert.equal(lib.decisionProgramacionCuadre_({ reenviar: true, esperaMs: 120000 }).handler, 'siacReanudarCuadre')
  assert.equal(outbox.includes('function siacReanudarCuadre()'), true)
  assert.equal(outbox.includes("siacBorrarTriggersHandler_('siacReanudarCuadre')"), true)
  assert.equal(outbox.includes("siacBorrarTriggersHandler_('siacReanudarCuadre_')"), true)
})

test('una baja con San Miguel sale y el cuadre la incluye', () => {
  const cuerpo = lib.cuerpoRolesPush_({
    email: 'callcenter@mtps.gob.sv',
    roles: ['JEFE_CC'],
    sedeIds: ['San Miguel'],
    activo: false,
    version: 0,
  })
  const parsed = JSON.parse(cuerpo)
  assert.equal(parsed.activo, false)
  assert.deepEqual(parsed.sedeIds, [])
  assert.equal(cuerpo.includes('San Miguel'), false)
  const plan = lib.planCambioRolesPush_(
    { email: 'callcenter@mtps.gob.sv', roles: ['JEFE_CC'], sedeIds: ['SEDE-PRUEBA'], activo: true, rolesVersion: 2 },
    { email: 'callcenter@mtps.gob.sv', roles: ['SUPERVISOR_CC'], sedeIds: ['San Miguel'], activo: false, rolesVersion: 0 },
    '',
    'EVT-BAJA',
  )
  assert.equal(plan.enviar, true)
  assert.equal(plan.estado, 'PENDIENTE')
  assert.equal(plan.esBaja, true)
  assert.equal(plan.version, 0)
  const cuerpoPlan = JSON.parse(plan.cuerpo)
  assert.equal(cuerpoPlan.activo, false)
  assert.deepEqual(cuerpoPlan.sedeIds, [])
  assert.equal(plan.cuerpo.includes('San Miguel'), false)
  const preparado = lib.prepararUsuariosCuadre_(
    [
      { email: 'baja@dominio.test', roles: ['JEFE_CC'], sedeIds: ['San Miguel'], activo: false, version: 2 },
      { email: 'activo@dominio.test', roles: ['JEFE_CC'], sedeIds: ['San Miguel'], activo: true, version: 2 },
    ],
    'dominio.test',
  )
  assert.deepEqual(
    preparado.usuarios.map((u) => u.email),
    ['baja@dominio.test'],
  )
  assert.equal(preparado.usuarios[0].activo, false)
  assert.deepEqual(preparado.usuarios[0].sedeIds, [])
  assert.equal(preparado.sede, 1)
  assert.match(preparado.motivo, /sede=1/)
  const linea = lib.listaCanonicaPush_(preparado.usuarios)
  assert.equal(linea.includes('San Miguel'), false)
  assert.match(linea, /baja@dominio\.test\|JEFE_CC\|\|false\|2/)
  const bloques = JSON.parse(
    lib.bloquesDeCuadre_(preparado.usuarios, { fecha: '2026-10-24', cuadreId: 'c', hash: 'h' })[0],
  )
  assert.equal(bloques.items.length, 1)
  assert.equal(bloques.items[0].email, 'baja@dominio.test')
  assert.equal(bloques.items[0].activo, false)
  assert.deepEqual(bloques.items[0].sedeIds, [])
})

test('SUPERVISOR_CC activo sin sedes no sale y se cuenta como sede', () => {
  assert.deepEqual(lib.ROLES_PUSH_EXIGEN_SEDE_, ['ADMIN_SEDE', 'JEFE_CC', 'SUPERVISOR_CC'])
  assert.equal(lib.evaluarSedesPush_(['SUPERVISOR_CC'], []).enviar, false)
  assert.equal(
    lib.cuerpoRolesPush_({
      email: 'sup@dominio.test',
      roles: ['SUPERVISOR_CC'],
      sedeIds: [],
      activo: true,
      version: 1,
    }),
    '',
  )
  const conSede = lib.cuerpoRolesPush_({
    email: 'sup@dominio.test',
    roles: ['SUPERVISOR_CC'],
    sedeIds: ['SEDE-PRUEBA'],
    activo: true,
    version: 1,
  })
  assert.deepEqual(JSON.parse(conSede).sedeIds, ['SEDE-PRUEBA'])
  const preparado = lib.prepararUsuariosCuadre_(
    [{ email: 'sup@dominio.test', roles: ['SUPERVISOR_CC'], sedeIds: [], activo: true, version: 1 }],
    'dominio.test',
  )
  assert.equal(preparado.usuarios.length, 0)
  assert.equal(preparado.sede, 1)
  assert.match(preparado.motivo, /sede=1/)
  const doc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'docs', 'API-ROLES-PUSH-SICAP.md'), 'utf8')
  assert.equal(doc.includes('SUPERVISOR_CC'), true)
  assert.match(doc, /Session\.getActiveUser\(\)/)
  assert.match(doc, /sobre firmado/)
  assert.match(doc, /HASH_DISTINTO/)
})

test('la alerta de sedes sale una vez por cuadre y el hash distinto no dice OK', () => {
  const alertas = []
  const ctx = cargarOutboxRoles({ ALLOWED_DOMAIN: 'dominio.test' }, '')
  ctx.siacFsRunQuery_ = () => []
  ctx.siacFilasQuery_ = () => [
    {
      email: 'jefe@dominio.test',
      roles: ['JEFE_CC'],
      sedeIds: ['San Miguel'],
      activo: true,
      rolesVersion: 2,
      _name: 'projects/p/databases/siac/documents/users/u1',
    },
  ]
  ctx.siacPersistirVersionesCuadre_ = () => {}
  ctx.siacSha256Hex_ = () => 'abc'
  ctx.siacAuditAccion_ = () => {}
  ctx.siacAlertar_ = (_id, codigo) => {
    alertas.push(String(codigo))
  }
  ctx.siacEnviarCuadre_ = () => ({ jsonOk: true, codigo: 'OK', hash_ok: false, discrepancias: ['jefe@dominio.test'] })
  ctx.siacReencolarDiscrepancias_ = () => {}
  ctx.ScriptApp = {
    getProjectTriggers() {
      return []
    },
    deleteTrigger() {},
    newTrigger() {
      return { timeBased() { return { after() { return { create() {} } } } } }
    },
  }
  ctx.siacEjecutarCuadre_('rolesCuadreSiac', '', false, 0)
  ctx.siacEjecutarCuadre_('rolesCuadreSiac', '', false, 1)
  const sedes = alertas.filter((texto) => texto.startsWith('SEDE_INVALIDA'))
  assert.equal(sedes.length, 1)
  assert.equal(sedes[0].includes('@'), false)
  alertas.length = 0
  ctx.siacEjecutarCuadre_('rolesCuadreSiac', '', false, 2)
  assert.equal(alertas.includes('HASH_DISTINTO'), true)
  assert.equal(alertas.includes('OK'), false)
})

function scriptAppDe(triggers) {
  return {
    getProjectTriggers() {
      return triggers.slice()
    },
    deleteTrigger(trig) {
      const i = triggers.indexOf(trig)
      if (i >= 0) triggers.splice(i, 1)
    },
    newTrigger(handler) {
      return {
        timeBased() {
          return {
            after(ms) {
              return {
                create() {
                  triggers.push({
                    handler,
                    afterMs: ms,
                    getHandlerFunction() {
                      return handler
                    },
                  })
                },
              }
            },
          }
        },
      }
    },
  }
}

test('el reencolado va en lotes de 400 y sigue en el activador', () => {
  assert.equal(lib.LOTE_COMMIT_CUADRE_, 400)
  const triggers = []
  const commits = []
  let cola = ''
  let nUuid = 0
  const ctx = cargarOutboxRoles({}, '')
  ctx.ahora = 0
  ctx.lecturas = 0
  vm.runInContext('Date.now = function () { return ahora }', ctx)
  ctx.Utilities = {
    getUuid() {
      nUuid += 1
      return '00000000-0000-4000-8000-' + String(nUuid).padStart(12, '0')
    },
  }
  ctx._siacFsDocName_ = (col, id) => col + '/' + id
  ctx.siacFsCommit_ = (writes) => {
    commits.push(writes)
    const primero = writes[0] || {}
    if (primero.fields && primero.fields.pendiente) cola = primero.fields.pendiente
    if (primero.delete) cola = ''
  }
  ctx.siacFsGetDocument = () => ({ data: { pendiente: cola } })
  ctx.ScriptApp = scriptAppDe(triggers)
  const usuarios = []
  const emails = []
  for (let i = 0; i < 1200; i++) {
    const email = 'u' + i + '@dominio.test'
    emails.push(email)
    usuarios.push({ email, roles: ['AGENTE_CC'], sedeIds: ['SEDE-PRUEBA'], activo: true, version: 1 })
  }
  const completo = ctx.siacReencolarDiscrepancias_(emails, usuarios, '', 0)
  assert.equal(completo.completo, true)
  assert.equal(completo.pendientes, 0)
  assert.equal(commits.length, 3)
  assert.deepEqual(commits.map((lote) => lote.length), [400, 400, 400])
  assert.equal(triggers.length, 0)
  commits.length = 0
  ctx.lecturas = 0
  vm.runInContext(
    'Date.now = function () { lecturas += 1; return lecturas <= 1 ? 0 : 4 * 60 * 1000 }',
    ctx,
  )
  const cortado = ctx.siacReencolarDiscrepancias_(emails, usuarios, '', 0)
  assert.equal(cortado.completo, false)
  assert.equal(cortado.desde, 400)
  assert.equal(cortado.pendientes, 800)
  assert.equal(commits[0].length, 400)
  assert.equal(commits[1].length, 1)
  assert.equal(JSON.parse(commits[1][0].fields.pendiente).length, 800)
  assert.equal(triggers.length, 1)
  assert.equal(triggers[0].handler, 'siacReanudarCuadre')
  const estado = JSON.parse(ctx._store.SIAC_ROLES_CUADRE_REINTENTO)
  assert.equal(estado.fase, 'discrepancias')
  assert.equal(JSON.stringify(estado).includes('@'), false)
  commits.length = 0
  vm.runInContext('Date.now = function () { return 0 }', ctx)
  const seguido = ctx.siacReanudarCuadre()
  assert.equal(seguido.completo, true)
  const lotes = commits.filter((lote) => lote.length === 400)
  assert.equal(lotes.length, 2)
  assert.equal(triggers.length, 0)
  assert.equal(ctx._store.SIAC_ROLES_CUADRE_REINTENTO, undefined)
})

test('ningún activador apunta a una función privada', () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'gas')
  function archivos(dir) {
    const out = []
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre)
      if (statSync(ruta).isDirectory()) out.push(...archivos(ruta))
      else if (nombre.endsWith('.js')) out.push(ruta)
    }
    return out
  }
  const nombres = []
  for (const ruta of archivos(raiz)) {
    const src = readFileSync(ruta, 'utf8')
    for (const encontrado of src.matchAll(/newTrigger\(\s*'([^']+)'\s*\)/g)) nombres.push(encontrado[1])
    for (const encontrado of src.matchAll(/TRIGGER_HANDLER:\s*'([^']+)'/g)) nombres.push(encontrado[1])
    for (const encontrado of src.matchAll(/var handler = '([^']+)'/g)) nombres.push(encontrado[1])
  }
  assert.equal(nombres.length > 0, true)
  for (const nombre of nombres) assert.equal(nombre.endsWith('_'), false, nombre)
  assert.equal(nombres.includes('siacReanudarCuadre_'), false)
})
