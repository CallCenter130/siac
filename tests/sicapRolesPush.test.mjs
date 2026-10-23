import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const lib = require(join(dirname(fileURLToPath(import.meta.url)), '..', 'gas', 'siac', 'SicapRolesPushLib.js'))

const CLAVE = 'clave-de-prueba-NO-USAR-0123456789abcdef'
const ACTION = 'rolesCambioSiac'
const TS = 1792778400000
const EVENT_ID = '00000000-0000-4000-8000-000000000001'
const CUERPO =
  '{"email":"agente.prueba@example.gob.sv","roles":["AGENTE_CC"],"sedeIds":["SEDE-PRUEBA"],"activo":true,"version":3}'
const FIRMA = '104cad46930b4e8e79ce4401ca8d2c567a945bff896f01f6d159af37f243e10c'
const HASH_LINEA = 'b2cb41ed6475774f6354e3da14793e8fd3443f392836420194c6a93c68385390'

function hmacBytes(canonica, clave) {
  const buf = createHmac('sha256', clave).update(canonica).digest()
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b))
}

function firmar(action, ts, eventId, cuerpo, clave) {
  return lib.hmacHexDesdeBytes_(hmacBytes(lib.canonicaPush_(action, ts, eventId, cuerpo), clave))
}

test('vector HMAC y hash del cuadre', () => {
  assert.equal(firmar(ACTION, TS, EVENT_ID, CUERPO, CLAVE), FIRMA)
  const linea = 'agente.prueba@example.gob.sv|AGENTE_CC|SEDE-PRUEBA|true|3'
  assert.equal(createHash('sha256').update(linea).digest('hex'), HASH_LINEA)
  assert.equal(
    lib.listaCanonicaPush_([
      {
        email: 'agente.prueba@example.gob.sv',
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
    email: '  Agente.Prueba@example.gob.sv ',
  })
  assert.equal(texto, CUERPO)
  assert.equal(Object.keys(JSON.parse(texto)).join(','), 'email,roles,sedeIds,activo,version')
  assert.equal(lib.emailPushDominioOk_('agente.prueba@example.gob.sv'), false)
  assert.equal(lib.emailPushDominioOk_('agente@mtps.gob.sv'), true)
  assert.equal(lib.emailPushDominioOk_('agente @mtps.gob.sv'), false)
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
    { email: 'a@mtps.gob.sv', version: 1, eventId: 'v1' },
    { email: 'a@mtps.gob.sv', version: 3, eventId: 'v3' },
    { email: 'b@mtps.gob.sv', version: 2, eventId: 'b2' },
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
      email: `u${String(i).padStart(4, '0')}@mtps.gob.sv`,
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
})
