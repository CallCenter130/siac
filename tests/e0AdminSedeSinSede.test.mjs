import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  CORRECCION,
  afirmarProyectoCuenta,
  codigoPublico,
  esCandidato,
  ejecutar,
  hashCorto,
  resumenPublico,
  rolesSinAdminSede,
  validarEntrada,
} from '../scripts/e0-admin-sede-sin-sede.mjs'

const CLAVE = 'clave-ficticia-e0'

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
  const llamadas = { tx: 0, sets: 0, creates: 0 }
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
      const creates = []
      const tx = {
        async get(coleccion, id) {
          const doc = data[coleccion] && data[coleccion][id]
          return { exists: doc != null, data: doc ? structuredClone(doc) : null }
        },
        set(coleccion, id, valor, opts) {
          sets.push({ coleccion, id, valor, merge: Boolean(opts && opts.merge) })
        },
        create(coleccion, id, valor) {
          creates.push({ coleccion, id, valor })
        },
      }
      const resultado = await fn(tx)
      for (const c of creates) {
        const prev = data[c.coleccion] && data[c.coleccion][c.id]
        if (prev != null) {
          const err = new Error('already exists')
          err.code = 'ALREADY_EXISTS'
          throw err
        }
      }
      for (const s of sets) {
        llamadas.sets += 1
        if (!data[s.coleccion]) data[s.coleccion] = {}
        const prev = data[s.coleccion][s.id] || {}
        data[s.coleccion][s.id] = s.merge ? { ...prev, ...s.valor } : s.valor
      }
      for (const c of creates) {
        llamadas.creates += 1
        if (!data[c.coleccion]) data[c.coleccion] = {}
        data[c.coleccion][c.id] = c.valor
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
        rolesVersion: 4,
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
        rolesVersion: 2,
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
  assert.equal(store.llamadas.creates, 0)
})

test('DEV no usa el proyecto de producción y PROD solo ese proyecto', () => {
  assert.throws(() => validarEntrada(base({ proyecto: 'mtpssv' })), /producción/)
  assert.throws(() => validarEntrada(base({ entorno: 'prod', proyecto: 'otro' })), /mtpssv/)
  assert.throws(() => validarEntrada(base({ correccion: 'asignar-sede' })), /No se asigna sede/)
  assert.equal(validarEntrada(base({ modo: '' })).modo, 'dryRun')
})

test('dryRun con clave lista hashes HMAC solo de users y no escribe', async () => {
  const store = memoria(semilla())
  const resumen = await ejecutar(store, base(), { hashKey: CLAVE })
  const publico = resumenPublico(resumen)
  const texto = JSON.stringify(publico)
  assert.equal(resumen.modo, 'dryRun')
  assert.equal(resumen.candidatos, 4)
  assert.equal(resumen.candidatosUsers, 3)
  assert.equal(resumen.candidatosInvites, 1)
  assert.equal(resumen.adminSedeConSede, 1)
  assert.equal(resumen.modificados, 0)
  assert.equal(store.llamadas.tx, 0)
  assert.equal(store.llamadas.sets, 0)
  assert.equal(store.llamadas.creates, 0)
  assert.equal(texto.includes('@'), false)
  assert.equal(texto.includes(ID_PERFIL), false)
  assert.equal(texto.includes('cuenta.ficticia'), false)
  assert.equal(texto.includes(CLAVE), false)
  assert.equal(resumen.hashes.length, 3)
  for (const hash of resumen.hashes) {
    assert.match(hash, /^[0-9a-f]{10}$/)
  }
  const hashUser = hashCorto(`users:${ID_PERFIL}`, CLAVE)
  assert.ok(resumen.hashes.includes(hashUser))
  assert.equal(resumen.hashes.includes(hashCorto(`userInvites:${ID_INVITE}`, CLAVE)), false)
  assert.equal(hashCorto(`users:${ID_PERFIL}`, ''), null)
})

test('sin clave el dryRun imprime conteos y no hashes', async () => {
  const store = memoria(semilla())
  const resumen = await ejecutar(store, base(), { hashKey: '' })
  const publico = resumenPublico(resumen)
  const texto = JSON.stringify(publico)
  assert.equal(resumen.candidatos, 4)
  assert.equal(resumen.candidatosInvites, 1)
  assert.equal(resumen.hashes, undefined)
  assert.equal(Object.prototype.hasOwnProperty.call(publico, 'hashes'), false)
  assert.equal(texto.includes('@'), false)
  assert.equal(store.llamadas.sets, 0)
  assert.equal(store.llamadas.creates, 0)
})

test('aplicar escribe auditoría y la segunda pasada no cambia nada', async () => {
  const store = memoria(semilla())
  const marca = () => ({ tipo: 'serverTimestamp' })
  const primero = await ejecutar(store, base({ modo: 'aplicar' }), { serverTimestamp: marca, hashKey: CLAVE })
  assert.equal(primero.modificados, 4)
  assert.equal(store.llamadas.tx, 4)
  assert.equal(store.llamadas.creates, 4)
  assert.equal(primero.hashes.length, 3)
  assert.equal(JSON.stringify(resumenPublico(primero)).includes('@'), false)

  const perfil = store.data.users[ID_PERFIL]
  assert.deepEqual(perfil.roles, ['VENTANILLA'])
  assert.deepEqual(perfil.sedeIds, [])
  assert.equal(perfil._rev, 3)
  assert.equal(perfil.rolesVersion, 5)
  assert.equal(perfil.updatedBy, ACTOR)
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
  assert.equal(nacional.rolesVersion, 1)
  assert.equal(store.data.users['perfil-con-sede'].roles.includes('ADMIN_SEDE'), true)
  assert.equal(store.data.users['perfil-con-sede'].rolesVersion, undefined)
  assert.equal(store.data.users['perfil-ajeno'].roles.includes('VENTANILLA'), true)
  assert.deepEqual(store.data.users['perfil-sede-texto'].roles, [])
  assert.equal(store.data.users['perfil-sede-texto'].sedeIds, 'sede-ficticia')
  assert.equal(store.data.users['perfil-sede-texto'].rolesVersion, 1)
  const invite = store.data.userInvites[ID_INVITE]
  assert.deepEqual(invite.roles, [])
  assert.equal(invite.rolesVersion, 3)
  assert.equal(auditPerfil.despues.rolesVersion, 5)

  const setsAntes = store.llamadas.sets
  const createsAntes = store.llamadas.creates
  const segundo = await ejecutar(store, base({ modo: 'aplicar' }), { serverTimestamp: marca, hashKey: CLAVE })
  assert.equal(segundo.candidatos, 0)
  assert.equal(segundo.modificados, 0)
  assert.equal(store.llamadas.sets, setsAntes)
  assert.equal(store.llamadas.creates, createsAntes)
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
  assert.match(wf, /SIAC_E0_HASH_KEY/)
  assert.equal(wf.includes('id-token:'), false)
  assert.equal(wf.includes('corregir a mano'), false)

  const deploy = readFileSync('.github/workflows/firebase-deploy.yml', 'utf8')
  const sync = readFileSync('.github/workflows/sync-identity-json.yml', 'utf8')
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  const guard = readFileSync('.github/workflows/guard-cost.yml', 'utf8')
  for (const yml of [deploy, sync, ci, guard]) {
    assert.match(yml, /vars\.VITE_SIAC_ACCESO_GAS/)
    assert.match(yml, /bandera-acceso|verificar-bandera-acceso/)
  }
  const iScan = sync.indexOf('node scripts/checks/anti-datos-personales.mjs\n')
  const iDist = sync.indexOf('node scripts/checks/anti-datos-personales.mjs --dir dist')
  const iDeploy = sync.indexOf('firebase deploy')
  assert.ok(iScan >= 0 && iDist > iScan && iDeploy > iDist)
  assert.match(deploy, /node scripts\/checks\/anti-datos-personales\.mjs\n/)
  assert.match(deploy, /anti-datos-personales\.mjs --dir dist/)
  assert.equal(/export\s+\w+="\$\(/.test(guard), false)
  assert.match(guard, /BANDERA="\$\(node scripts\/verificar-bandera-acceso\.mjs --valor\)"/)
  assert.match(guard, /export VITE_SIAC_ACCESO_GAS="\$BANDERA"/)

  const runbook = readFileSync('docs/seguridad/F0-SEG-despliegue.md', 'utf8')
  assert.equal(runbook.includes('corregir a mano'), false)
  assert.match(runbook, /production-e0/)
  assert.match(runbook, /bandera_acceso_efectiva/)
  assert.match(runbook, /reglas-e2/)
  assert.match(runbook, /gestionarAccesoUsuario/)
  assert.match(runbook, /quitar-admin-sede/)
  assert.match(runbook, /requireAck` es bool/)
  assert.match(runbook, /SIAC_E0_HASH_KEY/)
  assert.match(runbook, /actorEmail/)
  assert.match(runbook, /updatedBy/)
  assert.match(runbook, /github\.actor/)
  assert.match(runbook, /tx\.create\(\)/)
  assert.match(runbook, /rolesVersion/)
  assert.match(runbook, /FIREBASE_SERVICE_ACCOUNT_SIAC` debería pasar a ser secreto del environment `production-e0/)
  assert.match(runbook, /Este paso lo hace el dueño/)
  assert.match(runbook, /lo trata como `false`/)
})

test('la cuenta de servicio aborta si su proyecto no es el validado', () => {
  assert.doesNotThrow(() => afirmarProyectoCuenta({ project_id: 'siac-dev-ficticio' }, 'siac-dev-ficticio'))
  assert.doesNotThrow(() => afirmarProyectoCuenta({}, 'siac-dev-ficticio'))
  assert.doesNotThrow(() => afirmarProyectoCuenta({ project_id: '  ' }, 'siac-dev-ficticio'))
  assert.throws(
    () => afirmarProyectoCuenta({ project_id: 'mtpssv' }, 'siac-dev-ficticio'),
    (err) => err.code === 'PROYECTO_SA',
  )
})

test('el texto público del error es el código o el tipo, nunca el mensaje', () => {
  const conRuta = new Error('projects/x/documents/userInvites/cuenta.ficticia@dominio.test')
  conRuta.code = 'PROYECTO_SA'
  assert.equal(codigoPublico(conRuta), 'PROYECTO_SA')
  assert.equal(codigoPublico(conRuta).includes('@'), false)
  const firebase = new Error('7 PERMISSION_DENIED: userInvites/cuenta.ficticia@dominio.test')
  firebase.name = 'FirebaseError'
  firebase.code = 7
  assert.equal(codigoPublico(firebase), 'code=7')
  const soloTipo = new Error('userInvites/cuenta.ficticia@dominio.test')
  soloTipo.name = 'FirebaseError'
  assert.equal(codigoPublico(soloTipo), 'FirebaseError')
  const envenenado = new Error('userInvites/cuenta.ficticia@dominio.test')
  envenenado.name = 'cuenta.ficticia@dominio.test'
  envenenado.code = 'userInvites/cuenta.ficticia@dominio.test'
  assert.equal(codigoPublico(envenenado).includes('@'), false)
  assert.equal(codigoPublico(envenenado), 'Error')
})

test('roles sin el rol de sede y candidato sin lista de sedes', () => {
  assert.deepEqual(rolesSinAdminSede(['ADMIN_SEDE', 'ADMIN_SEDE', 'VENTANILLA']), ['VENTANILLA'])
  assert.equal(esCandidato({ roles: 'ADMIN_SEDE', sedeIds: [] }), false)
  assert.equal(esCandidato({ roles: ['ADMIN_SEDE'], sedeIds: ['sede-ficticia'] }), false)
  assert.equal(esCandidato({ roles: ['ADMIN_SEDE'], sedeIds: [] }), true)
})
