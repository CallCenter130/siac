import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  CORRECCION,
  esCandidato,
  ejecutar,
  hashCorto,
  resumenPublico,
  rolesSinAdminSede,
  validarEntrada,
} from '../scripts/e0-admin-sede-sin-sede.mjs'

const TICKET = 'SIAC-2026-10-0004'
const ACTOR = 'actor-ejemplo'
const ID_PERFIL = 'perfil-ficticio-001'
const ID_INVITE = 'cuenta.ficticia@dominio.test'

function base(extra = {}) {
  return {
    entorno: 'dev',
    ticket: TICKET,
    modo: 'dryRun',
    correccion: CORRECCION,
    actor: ACTOR,
    proyecto: 'siac-dev-ficticio',
    ...extra,
  }
}

function memoria(inicial) {
  const data = structuredClone(inicial)
  const llamadas = { tx: 0, sets: 0 }
  return {
    llamadas,
    data,
    async listar(coleccion) {
      return Object.entries(data[coleccion] || {}).map(([id, doc]) => ({
        id,
        data: structuredClone(doc),
      }))
    },
    async transaccion(fn) {
      llamadas.tx += 1
      const sets = []
      const tx = {
        async get(coleccion, id) {
          const doc = data[coleccion] && data[coleccion][id]
          return { exists: doc != null, data: doc ? structuredClone(doc) : null }
        },
        set(coleccion, id, valor, opts) {
          sets.push({ coleccion, id, valor, merge: Boolean(opts && opts.merge) })
        },
      }
      const resultado = await fn(tx)
      for (const s of sets) {
        llamadas.sets += 1
        if (!data[s.coleccion]) data[s.coleccion] = {}
        const prev = data[s.coleccion][s.id] || {}
        data[s.coleccion][s.id] = s.merge ? { ...prev, ...s.valor } : s.valor
      }
      return resultado
    },
  }
}

function semilla() {
  return {
    users: {
      [ID_PERFIL]: {
        roles: ['ADMIN_SEDE', 'VENTANILLA'],
        sedeIds: [],
        _rev: 2,
        correoEjemplo: 'cuenta.ficticia@dominio.test',
      },
      'perfil-con-sede': {
        roles: ['ADMIN_SEDE'],
        sedeIds: ['sede-ficticia'],
      },
      'perfil-nacional': {
        roles: ['ADMIN', 'ADMIN_SEDE'],
        sedeIds: ['   '],
      },
      'perfil-ajeno': {
        roles: ['VENTANILLA'],
        sedeIds: [],
      },
      'perfil-sede-texto': {
        roles: ['ADMIN_SEDE'],
        sedeIds: 'sede-ficticia',
      },
    },
    userInvites: {
      [ID_INVITE]: {
        roles: ['ADMIN_SEDE'],
        sedeIds: [],
        status: 'pending',
      },
    },
  }
}

test('ticket inválido falla y no lista', async () => {
  const store = memoria(semilla())
  await assert.rejects(
    () => ejecutar(store, base({ ticket: 'SIAC-2026-13-0001' })),
    /Ticket inválido/,
  )
  await assert.rejects(
    () => ejecutar(store, base({ ticket: 'SICAP-2026-10-0001' })),
    /Ticket inválido/,
  )
  assert.equal(store.llamadas.tx, 0)
  assert.equal(store.llamadas.sets, 0)
})

test('DEV no usa el proyecto de producción y PROD solo ese proyecto', () => {
  assert.throws(() => validarEntrada(base({ proyecto: 'mtpssv' })), /producción/)
  assert.throws(() => validarEntrada(base({ entorno: 'prod', proyecto: 'otro' })), /mtpssv/)
  assert.throws(() => validarEntrada(base({ correccion: 'asignar-sede' })), /No se asigna sede/)
  assert.equal(validarEntrada(base({ modo: '' })).modo, 'dryRun')
})

test('dryRun cuenta hashes y no escribe', async () => {
  const store = memoria(semilla())
  const resumen = await ejecutar(store, base())
  const publico = resumenPublico(resumen)
  const texto = JSON.stringify(publico)
  assert.equal(resumen.modo, 'dryRun')
  assert.equal(resumen.candidatos, 4)
  assert.equal(resumen.adminSedeConSede, 1)
  assert.equal(resumen.modificados, 0)
  assert.equal(store.llamadas.tx, 0)
  assert.equal(store.llamadas.sets, 0)
  assert.equal(texto.includes('@'), false)
  assert.equal(texto.includes(ID_PERFIL), false)
  assert.equal(texto.includes('cuenta.ficticia'), false)
  for (const hash of resumen.hashes) {
    assert.match(hash, /^[0-9a-f]{10}$/)
  }
  assert.ok(resumen.hashes.includes(hashCorto(`users:${ID_PERFIL}`)))
  assert.ok(resumen.hashes.includes(hashCorto(`userInvites:${ID_INVITE}`)))
})

test('aplicar escribe auditoría y la segunda pasada no cambia nada', async () => {
  const store = memoria(semilla())
  const marca = () => ({ tipo: 'serverTimestamp' })
  const primero = await ejecutar(store, base({ modo: 'aplicar' }), { serverTimestamp: marca })
  assert.equal(primero.modificados, 4)
  assert.equal(store.llamadas.tx, 4)

  const perfil = store.data.users[ID_PERFIL]
  assert.deepEqual(perfil.roles, ['VENTANILLA'])
  assert.deepEqual(perfil.sedeIds, [])
  assert.equal(perfil._rev, 3)
  const auditPerfil = store.data.auditLog[`users__${ID_PERFIL}__3`]
  assert.equal(auditPerfil.origen, 'workflow-e0')
  assert.equal(auditPerfil.ticket, TICKET)
  assert.equal(auditPerfil.actorUid, `github:${ACTOR}`)
  assert.equal(auditPerfil.actorEmail, ACTOR)
  assert.equal(auditPerfil.accion, 'actualizar')
  assert.deepEqual(auditPerfil.antes.roles, ['ADMIN_SEDE', 'VENTANILLA'])
  assert.deepEqual(auditPerfil.despues.roles, ['VENTANILLA'])
  assert.equal(auditPerfil.ts.tipo, 'serverTimestamp')
  assert.equal(auditPerfil.despues.updatedAt.tipo, 'serverTimestamp')

  const nacional = store.data.users['perfil-nacional']
  assert.deepEqual(nacional.roles, ['ADMIN'])
  assert.equal(store.data.users['perfil-con-sede'].roles.includes('ADMIN_SEDE'), true)
  assert.equal(store.data.users['perfil-ajeno'].roles.includes('VENTANILLA'), true)
  assert.deepEqual(store.data.users['perfil-sede-texto'].roles, [])
  assert.equal(store.data.users['perfil-sede-texto'].sedeIds, 'sede-ficticia')
  assert.deepEqual(store.data.userInvites[ID_INVITE].roles, [])

  const setsAntes = store.llamadas.sets
  const segundo = await ejecutar(store, base({ modo: 'aplicar' }), { serverTimestamp: marca })
  assert.equal(segundo.candidatos, 0)
  assert.equal(segundo.modificados, 0)
  assert.equal(store.llamadas.sets, setsAntes)
  assert.equal(Object.keys(store.data.auditLog).length, 4)
})

test('un perfil que ya no es candidato dentro de la transacción no se reescribe', async () => {
  const store = memoria({
    users: {
      [ID_PERFIL]: { roles: ['ADMIN_SEDE'], sedeIds: [], _rev: 1 },
    },
    userInvites: {},
  })
  const original = store.transaccion.bind(store)
  store.transaccion = async (fn) => {
    store.data.users[ID_PERFIL].roles = ['VENTANILLA']
    return original(fn)
  }
  const resumen = await ejecutar(store, base({ modo: 'aplicar' }))
  assert.equal(resumen.modificados, 0)
  assert.equal(store.data.auditLog, undefined)
  assert.deepEqual(store.data.users[ID_PERFIL].roles, ['VENTANILLA'])
})

test('el workflow y el runbook dejan la corrección auditada', () => {
  const wf = readFileSync('.github/workflows/e0-admin-sede-sin-sede.yml', 'utf8')
  assert.match(wf, /environment: \$\{\{ inputs\.entorno == 'prod' && 'production-e0'/)
  assert.match(wf, /group: siac-e0-admin-sede/)
  assert.match(wf, /cancel-in-progress: false/)
  assert.match(wf, /default: dryRun/)
  assert.match(wf, /FIREBASE_SERVICE_ACCOUNT_SIAC_DEV/)
  assert.match(wf, /SIAC_GCLOUD_PROJECT_DEV/)
  assert.equal(wf.includes('corregir a mano'), false)

  const deploy = readFileSync('.github/workflows/firebase-deploy.yml', 'utf8')
  const sync = readFileSync('.github/workflows/sync-identity-json.yml', 'utf8')
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  const guard = readFileSync('.github/workflows/guard-cost.yml', 'utf8')
  for (const yml of [deploy, sync, ci, guard]) {
    assert.match(yml, /vars\.VITE_SIAC_ACCESO_GAS/)
    assert.match(yml, /bandera-acceso|verificar-bandera-acceso/)
  }

  const runbook = readFileSync('docs/seguridad/F0-SEG-despliegue.md', 'utf8')
  assert.equal(runbook.includes('corregir a mano'), false)
  assert.match(runbook, /production-e0/)
  assert.match(runbook, /bandera_acceso_efectiva/)
  assert.match(runbook, /reglas-e2/)
  assert.match(runbook, /gestionarAccesoUsuario/)
  assert.match(runbook, /quitar-admin-sede/)
  assert.match(runbook, /requireAck` es bool/)
})

test('roles sin el rol de sede y candidato sin lista de sedes', () => {
  assert.deepEqual(rolesSinAdminSede(['ADMIN_SEDE', 'ADMIN_SEDE', 'VENTANILLA']), ['VENTANILLA'])
  assert.equal(esCandidato({ roles: 'ADMIN_SEDE', sedeIds: [] }), false)
  assert.equal(esCandidato({ roles: ['ADMIN_SEDE'], sedeIds: ['sede-ficticia'] }), false)
  assert.equal(esCandidato({ roles: ['ADMIN_SEDE'], sedeIds: [] }), true)
})
