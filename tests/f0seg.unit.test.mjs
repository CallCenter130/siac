import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { rolesAsignablesPor, esAdminSedePuro, SIAC_ROLES } from '../src/core/auth/roles.ts'
import { armarEntradaHistorialTurno } from '../src/core/seguridad/historialTurno.ts'
import {
  VECTOR_FIRMA_HEX,
  VECTOR_FIRMA_MSG,
  VECTOR_FIRMA_TOKEN,
  SIAC_ROLES_POR_ACCION,
  firmaRolesPush,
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

test('HMAC con vector fijo', () => {
  assert.equal(firmaRolesPush(VECTOR_FIRMA_MSG, VECTOR_FIRMA_TOKEN), VECTOR_FIRMA_HEX)
})

test('backoff y jitter acotado', () => {
  assert.equal(backoffMinutos(0, 0.5), 1)
  assert.equal(backoffMinutos(10, 0.5), 60)
  assert.ok(backoffMinutos(3, 0) >= 8 * 0.8)
  assert.ok(backoffMinutos(3, 1) <= 8 * 1.2)
})

test('coalescencia por versión', () => {
  const r = coalescerPorVersion([
    { email: 'a@mtps.gob.sv', version: 1, eventId: 'v1' },
    { email: 'a@mtps.gob.sv', version: 3, eventId: 'v3' },
    { email: 'b@mtps.gob.sv', version: 2, eventId: 'b2' },
  ])
  assert.deepEqual(r.enviar.map((e) => e.eventId).sort(), ['b2', 'v3'])
  assert.deepEqual(r.superados.map((e) => e.eventId), ['v1'])
})

test('lista canónica y hash del cuadre', () => {
  const lista = listaCanonicaRoles([
    { email: 'b@mtps.gob.sv', roles: ['JEFE_CC', 'AGENTE_CC'], sedeIds: ['s2', 's1'], activo: true, version: 2 },
    { email: 'a@mtps.gob.sv', roles: ['AUDITOR'], sedeIds: [], activo: false, version: 1 },
  ])
  assert.equal(lista.split('\n')[0].startsWith('a@mtps.gob.sv|AUDITOR||0|1'), true)
  assert.equal(hashLista(lista), hashLista(lista))
  assert.equal(hashLista(lista).length, 64)
})

test('consultaRolesSicap uniforme', () => {
  assert.deepEqual(consultaRolesSicap({}), { ok: false, codigo: 'NO_AUTORIZADO' })
  const ok = consultaRolesSicap({ email: 'a@mtps.gob.sv', roles: ['AGENTE_CC', 'ROOT'], usados: 0, limite: 2 })
  assert.equal(ok.ok, true)
  if (ok.ok) assert.deepEqual(ok.roles, ['AGENTE_CC'])
  assert.deepEqual(consultaRolesSicap({ email: 'a@mtps.gob.sv', roles: [], usados: 2, limite: 2 }), {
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
    { uid: 'u1', email: 'Agente@mtps.gob.sv' }
  )
  assert.equal(entrada.clave, '1')
  assert.deepEqual(entrada.campos, ['estado', 'reencolados'])
  assert.deepEqual(entrada.antes, { estado: 'ESPERA' })
  assert.deepEqual(entrada.despues, { estado: 'LLAMADO' })
  assert.equal(entrada.actorEmail, 'agente@mtps.gob.sv')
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
    }
  }
})
