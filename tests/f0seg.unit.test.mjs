import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
import { rolesAsignablesPor, esAdminSedePuro, SIAC_ROLES } from '../src/core/auth/roles.ts'
import { armarEntradaHistorialTurno } from '../src/core/seguridad/historialTurno.ts'
import {
  SIAC_ROLES_POR_ACCION,
  backoffMinutos,
  coalescerPorVersion,
  listaCanonicaRoles,
  hashLista,
  consultaRolesSicap,
  decidirCacheToken,
  respuestaAcceso,
  planAuditoria,
} from './f0segPuro.mjs'

test('rolesAsignablesPor y esAdminSedePuro', () => {
  assert.deepEqual(rolesAsignablesPor(['ROOT']), [...SIAC_ROLES])
  assert.equal(rolesAsignablesPor(['ADMIN']).includes('ROOT'), false)
  assert.deepEqual(rolesAsignablesPor(['ADMIN_SEDE']), ['SUPERVISOR', 'VENTANILLA'])
  assert.deepEqual(rolesAsignablesPor(['VENTANILLA']), [])
  assert.equal(esAdminSedePuro(['ADMIN_SEDE']), true)
  assert.equal(esAdminSedePuro(['ADMIN_SEDE', 'VENTANILLA']), false)
  assert.equal(esAdminSedePuro(['ADMIN']), false)
})

test('paridad de matriz front y GAS', () => {
  const gas = readFileSync(join('gas', 'siac', 'UsuariosRolesSiac.js'), 'utf8')
  const encontrado = gas.match(/var SIAC_MATRIZ_ASIGNACION_JSON_ =\s*'([^']+)'/)
  assert.ok(encontrado)
  const matriz = JSON.parse(encontrado[1])
  assert.deepEqual(matriz.ROOT, rolesAsignablesPor(['ROOT']))
  assert.deepEqual(matriz.ADMIN, rolesAsignablesPor(['ADMIN']))
  assert.deepEqual(matriz.ADMIN_SEDE, rolesAsignablesPor(['ADMIN_SEDE']))
  const rolesGas = readFileSync(join('gas', 'siac', 'SiacRoles.js'), 'utf8')
  const mapa = rolesGas.match(/var SIAC_ROLES_POR_ACCION_JSON_ =\s*'([^']+)'/)
  assert.ok(mapa)
  assert.deepEqual(JSON.parse(mapa[1]), SIAC_ROLES_POR_ACCION)
})

test('backoff y jitter acotado', () => {
  assert.equal(backoffMinutos(0, 0.5), 1)
  assert.equal(backoffMinutos(10, 0.5), 60)
  assert.ok(backoffMinutos(3, 0) >= 8 * 0.8)
  assert.ok(backoffMinutos(3, 1) <= 8 * 1.2)
})

test('coalescencia por versión', () => {
  const r = coalescerPorVersion([
    { email: 'a@dominio.test', version: 1, eventId: 'v1' },
    { email: 'a@dominio.test', version: 3, eventId: 'v3' },
    { email: 'b@dominio.test', version: 2, eventId: 'b2' },
  ])
  assert.deepEqual(r.enviar.map((e) => e.eventId).sort(), ['b2', 'v3'])
  assert.deepEqual(r.superados.map((e) => e.eventId), ['v1'])
})

test('lista canónica y hash del cuadre', () => {
  const lista = listaCanonicaRoles([
    { email: 'b@dominio.test', roles: ['JEFE_CC', 'AGENTE_CC'], sedeIds: ['s2', 's1'], activo: true, version: 2 },
    { email: 'a@dominio.test', roles: ['AUDITOR'], sedeIds: [], activo: false, version: 1 },
  ])
  assert.equal(lista.split('\n')[0], 'a@dominio.test|AUDITOR||false|1')
  assert.equal(hashLista(lista), hashLista(lista))
  assert.equal(hashLista(lista).length, 64)
})

test('consultaRolesSicap uniforme', () => {
  assert.deepEqual(consultaRolesSicap({}), { ok: false, codigo: 'NO_AUTORIZADO' })
  const ok = consultaRolesSicap({ email: 'a@dominio.test', roles: ['AGENTE_CC', 'ROOT'], usados: 0, limite: 2 })
  assert.equal(ok.ok, true)
  if (ok.ok) assert.deepEqual(ok.roles, ['AGENTE_CC'])
  assert.deepEqual(consultaRolesSicap({ email: 'a@dominio.test', roles: [], usados: 2, limite: 2 }), {
    ok: false,
    codigo: 'LIMITE',
  })
})

test('caché del token y respuesta de acceso', () => {
  assert.equal(decidirCacheToken('tok', 100, 200).renovar, false)
  assert.equal(decidirCacheToken(null, 100, 0).clave, 'siacFsTok')
  assert.equal(decidirCacheToken(null, 100, 0).ttlSeg, 3000)
  assert.deepEqual(respuestaAcceso(true, 4, 9), { ok: true, rev: 4, rolesVersion: 9 })
  assert.deepEqual(respuestaAcceso(false), { ok: false, codigo: 'NO_AUTORIZADO' })
})

test('plan de auditoría y entrada de historial', () => {
  assert.deepEqual(planAuditoria({ existe: false, revActual: 0, coleccion: 'sedes', docId: 's1', accion: 'crear' }), {
    rev: 1,
    auditId: 'sedes__s1__1',
  })
  assert.throws(() => planAuditoria({ existe: true, revActual: 1, coleccion: 'sedes', docId: 's1', accion: 'crear' }))
  const entrada = armarEntradaHistorialTurno(
    { estado: 'ESPERA', historial: {} },
    { estado: 'LLAMADO', reencolados: 1 },
    { uid: 'u1', email: 'Agente@dominio.test' }
  )
  assert.equal(entrada.clave, '1')
  assert.deepEqual(entrada.campos, ['estado', 'reencolados'])
  assert.deepEqual(entrada.antes, { estado: 'ESPERA' })
  assert.deepEqual(entrada.despues, { estado: 'LLAMADO' })
  assert.equal(entrada.actorEmail, 'agente@dominio.test')
  const ausente = armarEntradaHistorialTurno(
    { estado: 'ESPERA' },
    { estado: 'ESPERA', colaId: null },
    { uid: 'u1', email: 'agente@dominio.test' }
  )
  assert.deepEqual(ausente.campos, ['colaId'])
  assert.deepEqual(ausente.antes, { colaId: null })
  assert.deepEqual(ausente.despues, { colaId: null })
})

test('logAdminAction ya no se usa en el código', () => {
  const raiz = join('src')
  const pila = [raiz]
  while (pila.length) {
    const dir = pila.pop()
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre)
      if (statSync(ruta).isDirectory()) {
        pila.push(ruta)
        continue
      }
      if (!/\.(ts|tsx|js|mjs)$/.test(nombre)) continue
      const texto = readFileSync(ruta, 'utf8')
      assert.equal(texto.includes('logAdminAction'), false, ruta)
      assert.equal(/SIAC-\d{4}-\d{2}-\d{4}/.test(texto), false, ruta)
    }
  }
})

function cuerpoFuncion(src, nombre) {
  const inicio = src.indexOf('function ' + nombre)
  assert.notEqual(inicio, -1, nombre)
  let i = src.indexOf('{', inicio)
  let nivel = 0
  for (; i < src.length; i++) {
    if (src[i] === '{') nivel++
    else if (src[i] === '}') {
      nivel--
      if (nivel === 0) return src.slice(inicio, i + 1)
    }
  }
  throw new Error('sin cierre ' + nombre)
}

test('el actor se verifica y legacy no autoriza', () => {
  const acceso = readFileSync(join('gas', 'siac', 'UsuariosRolesSiac.js'), 'utf8')
  const roles = readFileSync(join('gas', 'siac', 'SiacRoles.js'), 'utf8')
  for (const cuerpo of [cuerpoFuncion(acceso, 'siacGestionarAcceso_'), cuerpoFuncion(roles, 'exigirRolSiac_') + cuerpoFuncion(roles, 'siacExigirRolPorAccion_')]) {
    assert.match(cuerpo, /verificarFirebaseIdTokenSiac_\(/)
    assert.doesNotMatch(cuerpo, /siacJwtPayload_/)
    assert.match(cuerpo, /legacy/)
    assert.match(cuerpo, /NO_AUTORIZADO|No autorizado/)
  }
})

test('la respuesta de acceso conserva rev y rolesVersion', () => {
  const { respuestaAccesoUsuarioSiac_ } = require('../gas/siac/UsuariosRolesSiac.js')
  assert.deepEqual(respuestaAccesoUsuarioSiac_({ ok: true, rev: 2, rolesVersion: 3, extra: 'no' }), {
    ok: true,
    rev: 2,
    rolesVersion: 3,
  })
  assert.deepEqual(respuestaAccesoUsuarioSiac_({ ok: false }), { ok: false, codigo: 'NO_AUTORIZADO' })
})

test('ADMIN_SEDE no toca otra sede y ADMIN no toca una invitación ROOT', () => {
  const { siacPuedeTocarUsuario_ } = require('../gas/siac/UsuariosRolesSiac.js')
  assert.equal(
    siacPuedeTocarUsuario_(
      { roles: ['ADMIN_SEDE'], sedeIds: ['SEDE-A'] },
      { roles: ['VENTANILLA'], sedeIds: ['SEDE-B'] },
      ['SUPERVISOR', 'VENTANILLA']
    ),
    false
  )
  assert.equal(
    siacPuedeTocarUsuario_(
      { roles: ['ADMIN'], sedeIds: [] },
      { roles: ['ROOT'], sedeIds: [] },
      ['ADMIN', 'VENTANILLA']
    ),
    false
  )
  const invitacion = cuerpoFuncion(readFileSync(join('gas', 'siac', 'UsuariosRolesSiac.js'), 'utf8'), 'siacGuardarInvitacion_')
  assert.match(invitacion, /emailPushDominioOk_\(/)
  assert.doesNotMatch(invitacion, /indexOf\('@mtps\.gob\.sv'\)/)
})

test('el timestamp de Firestore va y vuelve', () => {
  const { _siacFsFromValue_, _siacFsToValue_ } = require('../gas/siac/Firestore.js')
  const original = { timestampValue: '2026-10-23T20:00:00.000Z' }
  assert.deepEqual(_siacFsToValue_(_siacFsFromValue_(original)), original)
  const punto = { geoPointValue: { latitude: 13.7, longitude: -89.2 } }
  assert.deepEqual(_siacFsToValue_(_siacFsFromValue_(punto)), punto)
})

test('el outbox no retiene el ScriptLock durante UrlFetch', () => {
  const src = readFileSync(join('gas', 'siac', 'SicapOutbox.js'), 'utf8')
  const proceso = cuerpoFuncion(src, 'procesarSicapOutbox')
  const lease = cuerpoFuncion(src, 'siacReclamarLease_')
  assert.match(proceso, /siacOutboxLease|siacReclamarLease_/)
  assert.doesNotMatch(proceso, /getScriptLock/)
  assert.match(lease, /siacOutboxLease/)
  assert.match(lease, /releaseLock/)
  assert.doesNotMatch(lease, /UrlFetchApp/)
  assert.match(src, /ALERTA_15/)
  assert.match(src, /creadoAt/)
  const cuadre = cuerpoFuncion(src, 'siacEjecutarCuadre_')
  assert.match(cuadre, /rolesCargaInicialSiac/)
  assert.match(cuadre, /decidirReintentoCuadre_/)
  assert.match(cuadre, /siacProgramarReintentoCuadre_/)
  assert.doesNotMatch(cuadre, /Utilities\.sleep/)
  assert.doesNotMatch(cuadre, /codigo !== 'OK'/)
  const carga = cuerpoFuncion(src, 'cargaInicialRolesSicap')
  assert.match(carga, /siacCuentaPushAutorizada_/)
})

test('los motivos de acceso coinciden con GAS', async () => {
  const { MOTIVOS_ACCESO, motivoAccesoValido, fijarTicketMotivo, exigirTicketMotivo } = await import(
    '../src/core/ticketMotivo.ts'
  )
  const gas = readFileSync(join('gas', 'siac', 'UsuariosRolesSiac.js'), 'utf8')
  const bloque = gas.match(/var SIAC_MOTIVOS_ACCESO_ = \[([\s\S]*?)\];/)
  assert.ok(bloque)
  const lista = [...bloque[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.deepEqual([...MOTIVOS_ACCESO], lista)
  assert.equal(motivoAccesoValido('completar ficha'), true)
  assert.equal(motivoAccesoValido('texto libre'), false)
  fijarTicketMotivo('SIAC-2026-10-0001', 'texto libre')
  assert.throws(() => exigirTicketMotivo(), /lista/)
  fijarTicketMotivo('SIAC-2026-10-0001', 'completar ficha')
  assert.equal(exigirTicketMotivo().motivo, 'completar ficha')
})
