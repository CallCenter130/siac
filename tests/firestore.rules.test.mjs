/**

 * Pruebas de reglas Firestore SIAC (emulador, DB `siac`).

 * Ejecutar: npm run test:rules

 */

import { readFileSync } from 'node:fs'

import { resolve } from 'node:path'

import {

  assertFails,

  assertSucceeds,

  initializeTestEnvironment,

} from '@firebase/rules-unit-testing'

import {

  addDoc,

  doc,

  getDoc,

  getDocs,

  collection,

  query,
  orderBy,
  limit,

  setDoc,

  updateDoc,

  deleteDoc,

  deleteField,

  where,

  serverTimestamp,

  writeBatch,
  runTransaction,

} from 'firebase/firestore'



const PROJECT_ID = 'siac-rules-test'

/**
 * Sin RULES_FILE corre contra los dos archivos: firestore.rules (E4) y firestore.rules.e2 (E2, la
 * etapa que rige en PROD). Con RULES_FILE corre solo contra ese.
 */
const ARCHIVOS_REGLAS = process.env.RULES_FILE
  ? [process.env.RULES_FILE]
  : ['firestore.rules', 'firestore.rules.e2']

let RULES_FILE = ARCHIVOS_REGLAS[0]

let RULES = ''

let ES_E2 = false



const TURNO_BASE = {

  turnoId: 'T-001',

  sedeId: 'sede-centro',

  colaId: 'cola-a',

  servicioId: 'srv-1',

  codigo: 'A-001',

  prefijo: 'A',

  secuencia: 1,

  fecha: '2026-07-29',

  estado: 'ESPERA',

  prioridad: false,

  origenLlegada: 'KIOSCO',

  tomadoAt: '2026-07-29T10:00:00.000Z',

  vecesLlamado: 0,

  reencolados: 0,

}



const COLA_STATE_BASE = {

  sedeId: 'sede-centro',

  colaId: 'cola-a',

  prefijo: 'A',

  fecha: '2026-07-29',

  secuencia: 0,

  llamando: null,

  espera: [],

  atendidosRecientes: [],

  totalEmitidos: 0,

  totalAtendidos: 0,

  mensajeTicker: '',

  version: 1,

  actualizadoEn: '2026-07-29T08:00:00.000Z',

}



let testEnv



function db(ctx) {

  // `initializeTestEnvironment` carga firestore.rules en la base por defecto del
  // proyecto de prueba, no en la base nombrada `siac` que usa producción.

  return ctx.firestore()

}



async function before() {

  testEnv = await initializeTestEnvironment({

    projectId: PROJECT_ID,

    firestore: { rules: RULES },

  })

  await testEnv.clearFirestore()

}



async function after() {

  await testEnv?.cleanup()

}



async function seedStaff(uid, roles, email = 'agente01@mtps.gob.sv', extra = {}) {

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), `users/${uid}`), {

      uid,

      email,

      activo: true,

      roles,

      sedeIds: extra.sedeIds || ['sede-centro'],

      unidadIds: extra.unidadIds || [],

    })

  })

}

/** Contexto autenticado con dominio institucional (lo exige `isMtps`). */
function ctxStaff(uid, email = 'agente01@mtps.gob.sv') {

  return testEnv.authenticatedContext(uid, { email, email_verified: true })

}

function parcheTurnoConHistorial(prev, cambios, uid, email) {
  const vigilados = ['estado', 'colaId', 'puestoId', 'agenteEmail', 'prioridad', 'servicioId']
  const campos = Object.keys(cambios).filter((k) => {
    if (k === 'historial') return false
    if (!(k in prev)) return true
    return JSON.stringify(prev[k]) !== JSON.stringify(cambios[k])
  })
  const antes = {}
  const despues = {}
  for (const k of vigilados) {
    if (!campos.includes(k)) continue
    antes[k] = k in prev ? prev[k] : null
    despues[k] = cambios[k]
  }
  return {
    ...cambios,
    historial: {
      '1': {
        ts: serverTimestamp(),
        actorUid: uid,
        actorEmail: email,
        campos,
        antes,
        despues,
      },
    },
  }
}



async function testAtusEspejoGetAllowed() {

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), 'atusEspejo/DUI-001234567'), {

      keyAtus: 'DUI-001234567',

      tipoDoc: 'DUI-',

      docNorm: '001234567',

      nombre: 'PRUEBA',

      actualizadoEn: new Date().toISOString(),

      fuente: 'TEST',

    })

  })

  const anon = testEnv.unauthenticatedContext()

  await assertSucceeds(getDoc(doc(db(anon), 'atusEspejo/DUI-001234567')))

}



async function testAtusEspejoListDenied() {

  const anon = testEnv.unauthenticatedContext()

  await assertFails(getDocs(collection(db(anon), 'atusEspejo')))

}

async function testAtusTelIndexStaffGet() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'atusTelIndex/70001111'), {
      telefono: '70001111',
      candidatos: [
        {
          keyAtus: 'DUI-000000001',
          tipoDoc: 'DUI-',
          docNorm: '000000001',
          nombre: 'PRUEBA TEL',
          fuente: 'ATUS_SHEET',
        },
      ],
      actualizadoEn: new Date().toISOString(),
      fuente: 'ATUS_SHEET',
    })
  })
  await seedStaff('cc-tel', ['AGENTE_CC'], 'agente01@mtps.gob.sv')
  const staff = ctxStaff('cc-tel', 'agente01@mtps.gob.sv')
  await assertSucceeds(getDoc(doc(db(staff), 'atusTelIndex/70001111')))
  const anon = testEnv.unauthenticatedContext()
  await assertFails(getDoc(doc(db(anon), 'atusTelIndex/70001111')))
  await assertFails(getDocs(collection(db(staff), 'atusTelIndex')))
}

async function testTurnoEmisionAnonima() {

  const anon = testEnv.unauthenticatedContext()

  await assertSucceeds(setDoc(doc(db(anon), 'turnos/T-001'), TURNO_BASE))

}

async function testTurnoGrupoColectivoPermitido() {
  const anon = testEnv.unauthenticatedContext()
  await assertSucceeds(
    setDoc(doc(db(anon), 'turnos/T-GRP'), {
      ...TURNO_BASE,
      turnoId: 'T-GRP',
      ciudadanoNombre: 'REP EMPRESA',
      ciudadanoDui: '000000012',
      ciudadanoTipoDoc: 'DUI-',
      ciudadanoDocNorm: '000000012',
      ciudadanoKeyAtus: 'DUI-000000012',
      grupoId: 'GRP_2026-08-26_abc123',
      grupoEtiqueta: 'EMPRESA X',
      grupoEsRepresentante: true,
    })
  )
  await assertFails(
    setDoc(doc(db(anon), 'turnos/T-GRP-BAD'), {
      ...TURNO_BASE,
      turnoId: 'T-GRP-BAD',
      grupoId: 'GRP_2026-08-26_abc123',
      campoProhibido: true,
    })
  )
}



async function testTurnoUpdateRequiereStaff() {

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), 'turnos/T-001'), TURNO_BASE)

  })

  const anon = testEnv.unauthenticatedContext()

  await assertFails(

    updateDoc(doc(db(anon), 'turnos/T-001'), { estado: 'LLAMADO', reencolados: 1 })

  )

}



async function testTurnoUpdateStaffReencolado() {

  await seedStaff('staff-1', ['VENTANILLA'])

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), 'turnos/T-001'), TURNO_BASE)

  })

  const staff = testEnv.authenticatedContext('staff-1', {

    email: 'agente01@mtps.gob.sv',

    email_verified: true,

  })

  await assertSucceeds(

    updateDoc(doc(db(staff), 'turnos/T-001'), parcheTurnoConHistorial(TURNO_BASE, { estado: 'ESPERA', reencolados: 1 }, 'staff-1', 'agente01@mtps.gob.sv'))

  )

}

/** Reencolar con los null de reencolarTurno sobre un turno que no trae esos campos. */
async function testReencolarSinDestinoPermitido() {
  await seedStaff('staff-reenc', ['VENTANILLA'], 'agente01@mtps.gob.sv')
  const prev = { ...TURNO_BASE, turnoId: 'T-REENC' }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'turnos/T-REENC'), prev)
  })
  const staff = ctxStaff('staff-reenc', 'agente01@mtps.gob.sv')
  const parche = parcheTurnoConHistorial(
    prev,
    {
      reencolados: 1,
      colaDestinoId: null,
      servicioDestinoId: null,
      agentePreferidoUid: null,
      agentePreferidoEmail: null,
    },
    'staff-reenc',
    'agente01@mtps.gob.sv'
  )
  await assertSucceeds(updateDoc(doc(db(staff), 'turnos/T-REENC'), parche))
}

async function testNivelPuestoTrasFichaDenegado() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/agente-ficha'), {
      uid: 'agente-ficha',
      email: 'agente01@mtps.gob.sv',
      activo: true,
      roles: ['VENTANILLA'],
      sedeIds: ['sede-centro'],
      unidadIds: [],
      nivelPuesto: 'Analista',
      fichaCompletadaAt: '2026-08-01T00:00:00.000Z',
    })
  })
  const yo = ctxStaff('agente-ficha', 'agente01@mtps.gob.sv')
  await assertFails(updateDoc(doc(db(yo), 'users/agente-ficha'), { nivelPuesto: 'Director' }))
}

async function testBorrarFichaCompletadaAtDenegado() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/agente-cierre'), {
      uid: 'agente-cierre',
      email: 'agente01@mtps.gob.sv',
      activo: true,
      roles: ['VENTANILLA'],
      sedeIds: ['sede-centro'],
      unidadIds: [],
      nivelPuesto: 'Analista',
      fichaCompletadaAt: '2026-08-01T00:00:00.000Z',
    })
  })
  const yo = ctxStaff('agente-cierre', 'agente01@mtps.gob.sv')
  await assertFails(updateDoc(doc(db(yo), 'users/agente-cierre'), { fichaCompletadaAt: deleteField() }))
}

async function testBorrarAlertaRequireAckDirectorDenegado() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/dir-alerta'), {
      uid: 'dir-alerta',
      email: 'agente04@mtps.gob.sv',
      activo: true,
      roles: ['VENTANILLA'],
      sedeIds: ['sede-centro'],
      unidadIds: [],
      nivelPuesto: 'Director',
    })
    await setDoc(doc(db(ctx), 'alertasSiac/ack-1'), {
      requireAck: true,
      activa: true,
      titulo: 'Aviso',
    })
  })
  const dir = ctxStaff('dir-alerta', 'agente04@mtps.gob.sv')
  await assertFails(deleteDoc(doc(db(dir), 'alertasSiac/ack-1')))
}

async function testSubirAlertaARequireAckDenegado() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/dir-sube'), {
      uid: 'dir-sube',
      email: 'agente04@mtps.gob.sv',
      activo: true,
      roles: ['VENTANILLA'],
      sedeIds: ['sede-centro'],
      unidadIds: [],
      nivelPuesto: 'Director',
    })
    await setDoc(doc(db(ctx), 'alertasSiac/normal-1'), {
      requireAck: false,
      activa: true,
      titulo: 'Aviso general',
    })
  })
  const dir = ctxStaff('dir-sube', 'agente04@mtps.gob.sv')
  await assertFails(updateDoc(doc(db(dir), 'alertasSiac/normal-1'), { requireAck: true }))
}

async function testRequireAckDebeSerBool() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/dir-ack-tipo'), {
      uid: 'dir-ack-tipo',
      email: 'agente04@mtps.gob.sv',
      activo: true,
      roles: ['VENTANILLA'],
      sedeIds: ['sede-centro'],
      unidadIds: [],
      nivelPuesto: 'Director',
    })
    await setDoc(doc(db(ctx), 'users/admin-ack-tipo'), {
      uid: 'admin-ack-tipo',
      email: 'agente05@mtps.gob.sv',
      activo: true,
      roles: ['ADMIN'],
      sedeIds: [],
      unidadIds: [],
    })
    await setDoc(doc(db(ctx), 'alertasSiac/ack-bool-base'), {
      titulo: 'Aviso general',
      activa: true,
      requireAck: false,
    })
    await setDoc(doc(db(ctx), 'alertasSiac/ack-string-viejo'), {
      titulo: 'Viejo',
      activa: true,
      requireAck: 'si',
    })
  })
  const dir = ctxStaff('dir-ack-tipo', 'agente04@mtps.gob.sv')
  const admin = ctxStaff('admin-ack-tipo', 'agente05@mtps.gob.sv')
  await assertFails(setDoc(doc(db(dir), 'alertasSiac/ack-string'), {
    titulo: 'Aviso',
    activa: true,
    requireAck: 'si',
  }))
  await assertSucceeds(setDoc(doc(db(dir), 'alertasSiac/ack-false'), {
    titulo: 'Aviso',
    activa: true,
    requireAck: false,
  }))
  await assertSucceeds(setDoc(doc(db(dir), 'alertasSiac/ack-ausente'), {
    titulo: 'Aviso',
    activa: true,
  }))
  await assertFails(updateDoc(doc(db(dir), 'alertasSiac/ack-bool-base'), { requireAck: 'si' }))
  await assertFails(deleteDoc(doc(db(dir), 'alertasSiac/ack-string-viejo')))
  await assertSucceeds(setDoc(doc(db(admin), 'alertasSiac/ack-true'), {
    titulo: 'Aviso',
    activa: true,
    requireAck: true,
  }))
  await assertFails(setDoc(doc(db(admin), 'alertasSiac/ack-true-string'), {
    titulo: 'Aviso',
    activa: true,
    requireAck: 'true',
  }))
  await assertSucceeds(deleteDoc(doc(db(admin), 'alertasSiac/ack-string-viejo')))
}



async function testColaStateEmisionDiaNuevo() {

  const stateId = 'sede-centro_cola-a'

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), `colaState/${stateId}`), {

      ...COLA_STATE_BASE,

      secuencia: 42,

      totalEmitidos: 42,

      totalAtendidos: 10,

      espera: ['A-040', 'A-041'],

      atendidosRecientes: ['A-039'],

      version: 5,

    })

  })

  const anon = testEnv.unauthenticatedContext()

  await assertSucceeds(

    updateDoc(doc(db(anon), `colaState/${stateId}`), {

      ...COLA_STATE_BASE,

      fecha: '2026-07-30',

      secuencia: 1,

      totalEmitidos: 1,

      totalAtendidos: 0,

      espera: ['A-001'],

      atendidosRecientes: [],

      version: 6,

      actualizadoEn: '2026-07-30T08:00:00.000Z',

    })

  )

}



const TURNO_PUBLICO_BASE = {

  turnoId: 'T-001',

  sedeId: 'sede-centro',

  colaId: 'cola-a',

  codigo: 'A-001',

  estado: 'ESPERA',

  prioridad: false,

  fecha: '2026-07-29',

  actualizadoEn: '2026-07-29T10:00:00.000Z',

}



/** La fila virtual del móvil se lee sin sesión: es lo mismo que ya muestra la TV en sala. */

async function testTurnoPublicoGetAnonimo() {

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), 'turnosPublicos/T-001'), TURNO_PUBLICO_BASE)

  })

  const anon = testEnv.unauthenticatedContext()

  await assertSucceeds(getDoc(doc(db(anon), 'turnosPublicos/T-001')))

}



/** Nadie debe poder recorrer los turnos del día, ni siquiera sin PII. */

async function testTurnoPublicoListDenegado() {

  const anon = testEnv.unauthenticatedContext()

  await assertFails(getDocs(collection(db(anon), 'turnosPublicos')))

}



/** La whitelist debe rechazar cualquier intento de copiar datos personales acá. */

async function testTurnoPublicoRechazaPii() {

  const anon = testEnv.unauthenticatedContext()

  await assertFails(

    setDoc(doc(db(anon), 'turnosPublicos/T-002'), {

      ...TURNO_PUBLICO_BASE,

      turnoId: 'T-002',

      ciudadanoNombre: 'JUAN PEREZ',

    })

  )

}

/** Finalizar toca tres documentos; si uno falla, Firestore revierte toda la transacción. */
async function testFinalizarVentanillaPermitidoEnTresColecciones() {

  await seedStaff('ventanilla-finaliza', ['VENTANILLA'])

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), 'turnos/T-FIN'), {
      ...TURNO_BASE,
      turnoId: 'T-FIN',
      estado: 'ATENDIENDO',
      llamadoAt: '2026-07-29T10:05:00.000Z',
      inicioAtencionAt: '2026-07-29T10:06:00.000Z',
    })

    await setDoc(doc(db(ctx), 'turnosPublicos/T-FIN'), {
      ...TURNO_PUBLICO_BASE,
      turnoId: 'T-FIN',
      estado: 'ATENDIENDO',
      puestoEtiqueta: 'Ventanilla 1',
    })

    await setDoc(doc(db(ctx), 'colaState/sede-centro_cola-a'), {
      ...COLA_STATE_BASE,
      secuencia: 1,
      totalEmitidos: 1,
      llamando: {
        turnoId: 'T-FIN',
        codigo: 'A-001',
        puestoEtiqueta: 'Ventanilla 1',
        ts: '2026-07-29T10:05:00.000Z',
        atendiendo: true,
      },
      version: 3,
    })

  })

  const staff = testEnv.authenticatedContext('ventanilla-finaliza', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })

  await assertSucceeds(
    updateDoc(doc(db(staff), 'turnos/T-FIN'), parcheTurnoConHistorial(
      { ...TURNO_BASE, turnoId: 'T-FIN', estado: 'ATENDIENDO' },
      { estado: 'ATENDIDO', finAtencionAt: '2026-07-29T10:15:00.000Z' },
      'ventanilla-finaliza',
      'agente01@mtps.gob.sv'
    ))
  )

  await assertSucceeds(
    updateDoc(doc(db(staff), 'turnosPublicos/T-FIN'), {
      estado: 'ATENDIDO',
      actualizadoEn: '2026-07-29T10:15:00.000Z',
    })
  )

  await assertSucceeds(
    updateDoc(doc(db(staff), 'colaState/sede-centro_cola-a'), {
      ...COLA_STATE_BASE,
      secuencia: 1,
      totalEmitidos: 1,
      totalAtendidos: 1,
      llamando: null,
      atendidosRecientes: [
        {
          turnoId: 'T-FIN',
          codigo: 'A-001',
          puestoEtiqueta: 'Ventanilla 1',
          ts: '2026-07-29T10:15:00.000Z',
        },
      ],
      version: 4,
      actualizadoEn: '2026-07-29T10:15:00.000Z',
    })
  )

}

/** Un perfil de solo lectura no puede fabricar peticiones operativas fuera de la UI. */
async function testAuditorNoPuedeOperarTurnos() {

  await seedStaff('auditor-1', ['AUDITOR'])

  const auditor = testEnv.authenticatedContext('auditor-1', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })

  await assertFails(updateDoc(doc(db(auditor), 'turnos/T-FIN'), { estado: 'CANCELADO' }))

  await assertFails(
    updateDoc(doc(db(auditor), 'turnosPublicos/T-FIN'), {
      estado: 'CANCELADO',
      actualizadoEn: '2026-07-29T10:16:00.000Z',
    })
  )

  await assertFails(
    updateDoc(doc(db(auditor), 'colaState/sede-centro_cola-a'), {
      version: 5,
      actualizadoEn: '2026-07-29T10:16:00.000Z',
    })
  )

}

/** Aun un operador debe respetar la forma pública y no puede filtrar PII. */
async function testVentanillaNoPuedeFiltrarPiiEnTurnoPublico() {

  await seedStaff('ventanilla-pii', ['VENTANILLA'])

  const staff = testEnv.authenticatedContext('ventanilla-pii', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })

  await assertFails(
    updateDoc(doc(db(staff), 'turnosPublicos/T-FIN'), {
      ciudadanoNombre: 'NOMBRE QUE NO DEBE SER PUBLICO',
    })
  )

}

/** Todos los perfiles que acceden a Ventanilla deben poder operar, no solo VENTANILLA. */
async function testTodosLosRolesOperativosPuedenActualizar() {

  const roles = ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA']

  for (let i = 0; i < roles.length; i += 1) {

    const role = roles[i]
    const uid = `operador-${role.toLowerCase()}`
    const turnoId = `T-ROL-${i}`
    const stateId = `sede-centro_cola-rol-${i}`

    await seedStaff(uid, [role])

    await testEnv.withSecurityRulesDisabled(async (ctx) => {

      await setDoc(doc(db(ctx), `turnos/${turnoId}`), {
        ...TURNO_BASE,
        turnoId,
        colaId: `cola-rol-${i}`,
      })

      await setDoc(doc(db(ctx), `turnosPublicos/${turnoId}`), {
        ...TURNO_PUBLICO_BASE,
        turnoId,
        colaId: `cola-rol-${i}`,
      })

      await setDoc(doc(db(ctx), `colaState/${stateId}`), {
        ...COLA_STATE_BASE,
        colaId: `cola-rol-${i}`,
      })

    })

    const staff = testEnv.authenticatedContext(uid, {
      email: 'agente01@mtps.gob.sv',
      email_verified: true,
    })

    await assertSucceeds(
      updateDoc(doc(db(staff), `turnos/${turnoId}`), parcheTurnoConHistorial(
        { ...TURNO_BASE, turnoId, colaId: `cola-rol-${i}` },
        { estado: 'LLAMADO', llamadoAt: '2026-07-29T11:00:00.000Z' },
        uid,
        'agente01@mtps.gob.sv'
      ))
    )

    await assertSucceeds(
      updateDoc(doc(db(staff), `turnosPublicos/${turnoId}`), {
        estado: 'LLAMADO',
        actualizadoEn: '2026-07-29T11:00:00.000Z',
      })
    )

    await assertSucceeds(
      updateDoc(doc(db(staff), `colaState/${stateId}`), {
        llamando: {
          turnoId,
          codigo: 'A-001',
          ts: '2026-07-29T11:00:00.000Z',
        },
        version: 2,
        actualizadoEn: '2026-07-29T11:00:00.000Z',
      })
    )

  }

}



async function testMetricsDailyOperadorPuedeEscribir() {
  await seedStaff('metrics-op', ['VENTANILLA'])
  const staff = testEnv.authenticatedContext('metrics-op', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })
  await assertSucceeds(
    setDoc(doc(db(staff), 'metricsDaily/sede-centro_2026-07-29'), {
      sedeId: 'sede-centro',
      fecha: '2026-07-29',
      porCola: { 'cola-a': { emitidos: 1, iniciados: 0, finalizados: 0, reencolados: 0, noPresentados: 0 } },
      porAgente: {},
      reencoladosA: {},
      version: 1,
      actualizadoEn: '2026-07-29T12:00:00.000Z',
    })
  )
}

async function testPresenceSoloPropioUid() {
  await seedStaff('pres-a', ['VENTANILLA'])
  await seedStaff('pres-b', ['VENTANILLA'])
  const a = testEnv.authenticatedContext('pres-a', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })
  const b = testEnv.authenticatedContext('pres-b', {
    email: 'agente05@mtps.gob.sv',
    email_verified: true,
  })
  await assertSucceeds(
    setDoc(doc(db(a), 'agentPresence/pres-a'), {
      uid: 'pres-a',
      email: 'agente01@mtps.gob.sv',
      sedeId: 'sede-centro',
      colaIds: ['cola-a'],
      sessionId: 's1',
      lastSeenAt: '2026-07-29T12:00:00.000Z',
    })
  )
  await assertFails(
    setDoc(doc(db(b), 'agentPresence/pres-a'), {
      uid: 'pres-a',
      email: 'agente05@mtps.gob.sv',
      sedeId: 'sede-centro',
      colaIds: [],
      sessionId: 's2',
      lastSeenAt: '2026-07-29T12:01:00.000Z',
    })
  )
}

async function testAssignmentSoloSupervisor() {
  await seedStaff('asig-vent', ['VENTANILLA'])
  await seedStaff('asig-sup', ['SUPERVISOR'])
  const vent = testEnv.authenticatedContext('asig-vent', {
    email: 'agente01@mtps.gob.sv',
    email_verified: true,
  })
  const sup = testEnv.authenticatedContext('asig-sup', {
    email: 'agente05@mtps.gob.sv',
    email_verified: true,
  })
  await assertFails(
    setDoc(doc(db(vent), 'agentAssignments/asig-vent'), {
      uid: 'asig-vent',
      sedeId: 'sede-centro',
      colaId: 'cola-a',
      puestoEtiqueta: 'Ventanilla 1',
      assignedByUid: 'asig-vent',
      assignedAt: '2026-07-29T12:00:00.000Z',
      revision: 1,
    })
  )
  await assertSucceeds(
    setDoc(doc(db(sup), 'agentAssignments/asig-vent'), {
      uid: 'asig-vent',
      sedeId: 'sede-centro',
      colaId: 'cola-a',
      puestoEtiqueta: 'Ventanilla 2',
      assignedByUid: 'asig-sup',
      assignedByEmail: 'agente05@mtps.gob.sv',
      assignedAt: '2026-07-29T12:00:00.000Z',
      revision: 1,
    })
  )
}

/** Supervisión lista la presencia de su sede; un agente no puede recorrerla. */
async function testPresenceListSoloSupervision() {
  await seedStaff('pres-list-sup', ['SUPERVISOR'], 'agente01@mtps.gob.sv')
  await seedStaff('pres-list-vent', ['VENTANILLA'], 'agente02@mtps.gob.sv')

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'agentPresence/pres-list-vent'), {
      uid: 'pres-list-vent',
      email: 'agente02@mtps.gob.sv',
      sedeId: 'sede-centro',
      colaIds: ['cola-a'],
      sessionId: 's-list',
      lastSeenAt: '2026-07-29T12:00:00.000Z',
    })
  })

  const sup = ctxStaff('pres-list-sup', 'agente01@mtps.gob.sv')
  const vent = ctxStaff('pres-list-vent', 'agente02@mtps.gob.sv')

  await assertSucceeds(
    getDocs(query(collection(db(sup), 'agentPresence'), where('sedeId', '==', 'sede-centro')))
  )
  await assertFails(getDocs(collection(db(vent), 'agentPresence')))
  // El agente sí puede leer su propio documento (Ventanilla muestra su estado).
  await assertSucceeds(getDoc(doc(db(vent), 'agentPresence/pres-list-vent')))
}

/** Marcas de pendientes del supervisor CC: cada supervisor escribe y lee solo las suyas; la jefatura lee todas. */
async function testPendientesSupMarcas() {
  await seedStaff('pm-sup1', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('pm-sup2', ['SUPERVISOR_CC'], 'agente02@mtps.gob.sv')
  await seedStaff('pm-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('pm-agente', ['AGENTE_CC'], 'agente04@mtps.gob.sv')
  const sup1 = ctxStaff('pm-sup1', 'agente01@mtps.gob.sv')
  const sup2 = ctxStaff('pm-sup2', 'agente02@mtps.gob.sv')
  const jefe = ctxStaff('pm-jefe', 'agente03@mtps.gob.sv')
  const agente = ctxStaff('pm-agente', 'agente04@mtps.gob.sv')
  const id1 = '2026-12-08_agente01_mtps_gob_sv'
  const datos = (email) => ({
    fecha: '2026-12-08',
    supervisorEmail: email,
    marcas: { 'gestiones-largas': { en: '2026-12-08T22:00:00.000Z', revisadas: 2 } },
    actualizadoEn: '2026-12-08T22:00:00.000Z',
  })

  await assertSucceeds(setDoc(doc(db(sup1), `ccPendientesSupMarcas/${id1}`), datos('agente01@mtps.gob.sv')))
  // Actualiza el suyo.
  await assertSucceeds(setDoc(doc(db(sup1), `ccPendientesSupMarcas/${id1}`), { ...datos('agente01@mtps.gob.sv'), marcas: {} }))
  // No puede escribir a nombre de otro supervisor ni tocar el de otro.
  await assertFails(setDoc(doc(db(sup2), 'ccPendientesSupMarcas/2026-12-08_agente01x'), datos('agente01@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(sup2), `ccPendientesSupMarcas/${id1}`), datos('agente02@mtps.gob.sv')))
  // El id debe empezar con la fecha del documento y no admite campos extra.
  await assertFails(setDoc(doc(db(sup2), 'ccPendientesSupMarcas/otro_id'), datos('agente02@mtps.gob.sv')))
  await assertFails(
    setDoc(doc(db(sup2), 'ccPendientesSupMarcas/2026-12-08_agente02_mtps_gob_sv'), { ...datos('agente02@mtps.gob.sv'), extra: 1 })
  )
  // El colaborador no escribe ni lee.
  await assertFails(setDoc(doc(db(agente), 'ccPendientesSupMarcas/2026-12-08_agente04'), datos('agente04@mtps.gob.sv')))
  await assertFails(getDoc(doc(db(agente), `ccPendientesSupMarcas/${id1}`)))
  // Lectura: el dueño y la jefatura sí; otro supervisor no.
  await assertSucceeds(getDoc(doc(db(sup1), `ccPendientesSupMarcas/${id1}`)))
  await assertFails(getDoc(doc(db(sup2), `ccPendientesSupMarcas/${id1}`)))
  await assertSucceeds(getDoc(doc(db(jefe), `ccPendientesSupMarcas/${id1}`)))
  await assertSucceeds(
    getDocs(
      query(
        collection(db(jefe), 'ccPendientesSupMarcas'),
        where('fecha', '>=', '2026-12-01'),
        where('fecha', '<=', '2026-12-31')
      )
    )
  )
  await assertFails(getDocs(collection(db(sup2), 'ccPendientesSupMarcas')))
}

/** Evaluación semanal del supervisor por la jefatura: solo ROOT, ADMIN y JEFE_CC; el jefe firma como él mismo. */
async function testEvaluacionesJefeSup() {
  await seedStaff('ej-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('ej-sup', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('ej-agente', ['AGENTE_CC'], 'agente04@mtps.gob.sv')
  const jefe = ctxStaff('ej-jefe', 'agente03@mtps.gob.sv')
  const sup = ctxStaff('ej-sup', 'agente01@mtps.gob.sv')
  const agente = ctxStaff('ej-agente', 'agente04@mtps.gob.sv')
  const id = '2026-12-03_agente01_mtps_gob_sv'
  const datos = (jefeEmail) => ({
    periodo: '2026-12-03',
    supervisorEmail: 'agente01@mtps.gob.sv',
    jefeEmail,
    accion: 'retroalimentacion',
    comentario: 'Revisar la apertura de turno.',
    compromiso: 'Apertura antes de las 07:00.',
    comunicado: true,
    actualizadoEn: '2026-12-10T20:00:00.000Z',
  })
  await assertSucceeds(setDoc(doc(db(jefe), `ccEvaluacionesJefeSup/${id}`), datos('agente03@mtps.gob.sv')))
  await assertSucceeds(setDoc(doc(db(jefe), `ccEvaluacionesJefeSup/${id}`), { ...datos('agente03@mtps.gob.sv'), comunicado: false }))
  // El supervisor y el colaborador no leen ni escriben.
  await assertFails(getDoc(doc(db(sup), `ccEvaluacionesJefeSup/${id}`)))
  await assertFails(getDocs(query(collection(db(sup), 'ccEvaluacionesJefeSup'), where('periodo', '==', '2026-12-03'))))
  await assertFails(setDoc(doc(db(sup), 'ccEvaluacionesJefeSup/2026-12-03_x'), datos('agente01@mtps.gob.sv')))
  await assertFails(getDoc(doc(db(agente), `ccEvaluacionesJefeSup/${id}`)))
  // No puede firmar a nombre de otro jefe, ni usar una acción desconocida, ni un id con otro periodo.
  await assertFails(setDoc(doc(db(jefe), 'ccEvaluacionesJefeSup/2026-12-03_otro'), datos('agente09@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccEvaluacionesJefeSup/2026-12-03_acc'), { ...datos('agente03@mtps.gob.sv'), accion: 'otra' }))
  await assertFails(setDoc(doc(db(jefe), 'ccEvaluacionesJefeSup/2026-12-10_per'), datos('agente03@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccEvaluacionesJefeSup/2026-12-03_extra'), { ...datos('agente03@mtps.gob.sv'), extra: 1 }))
  await assertSucceeds(getDocs(query(collection(db(jefe), 'ccEvaluacionesJefeSup'), where('periodo', '==', '2026-12-03'))))
}

/** Revisión de quejas (control de calidad): supervisor y jefatura revisan; historial inmutable ligado al cambio. */
async function testQuejasRevision() {
  await seedStaff('qr-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('qr-sup', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('qr-sup2', ['SUPERVISOR_CC'], 'agente05@mtps.gob.sv')
  await seedStaff('qr-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  const jefe = ctxStaff('qr-jefe', 'agente03@mtps.gob.sv')
  const sup = ctxStaff('qr-sup', 'agente01@mtps.gob.sv')
  const sup2 = ctxStaff('qr-sup2', 'agente05@mtps.gob.sv')
  const ag = ctxStaff('qr-ag', 'agente02@mtps.gob.sv')
  const base = (por, extra = {}) => ({
    gestionId: 'G1',
    fechaSv: '2026-12-08',
    ticket: 'CC_TEST0001',
    agenteEmail: 'agente02@mtps.gob.sv',
    estado: 'APROBADA',
    comentario: '',
    resultado: '',
    observacionMonitoreo: '',
    revisadoPorEmail: por,
    revisadoPorNombre: 'REVISOR DE PRUEBA',
    revisadoEn: '2026-12-10T15:00:00.000Z',
    version: 1,
    enviadoMonitoreoPorEmail: '',
    enviadoMonitoreoPorNombre: '',
    correccionDireccion: null,
    correccionSede: null,
    correccionMotivos: null,
    ...extra,
  })
  const hist = (por, accion, estadoAnterior, extra = {}) => ({ ...base(por, extra), accion, estadoAnterior, cambiosDatos: [] })
  const escribir = async (ctx, id, actual, h) => {
    const b = writeBatch(db(ctx))
    b.set(doc(db(ctx), `ccQuejasRevision/${id}`), actual)
    b.set(doc(db(ctx), `ccQuejasRevision/${id}/historial/${actual.version}`), h)
    await b.commit()
  }
  const sinHist = (ctx, id, actual) => setDoc(doc(db(ctx), `ccQuejasRevision/${id}`), actual)

  // El supervisor aprueba con su historial en el mismo lote.
  await assertSucceeds(escribir(sup, 'G1', base('agente01@mtps.gob.sv'), hist('agente01@mtps.gob.sv', 'APROBAR', 'PENDIENTE_REVISION')))
  // Sin entrada de historial no se puede cambiar el estado.
  await assertFails(sinHist(sup, 'G2', base('agente01@mtps.gob.sv', { gestionId: 'G2' })))
  // El colaborador no revisa ni lee; nadie firma a nombre de otro; no se revisa la queja propia.
  await assertFails(escribir(ag, 'G3', base('agente02@mtps.gob.sv', { gestionId: 'G3' }), hist('agente02@mtps.gob.sv', 'APROBAR', 'PENDIENTE_REVISION', { gestionId: 'G3' })))
  await assertFails(getDoc(doc(db(ag), 'ccQuejasRevision/G1')))
  await assertFails(escribir(sup, 'G4', base('agente09@mtps.gob.sv', { gestionId: 'G4' }), hist('agente09@mtps.gob.sv', 'APROBAR', 'PENDIENTE_REVISION', { gestionId: 'G4' })))
  await assertFails(escribir(sup, 'G5', base('agente01@mtps.gob.sv', { gestionId: 'G5', agenteEmail: 'agente01@mtps.gob.sv' }), hist('agente01@mtps.gob.sv', 'APROBAR', 'PENDIENTE_REVISION', { gestionId: 'G5', agenteEmail: 'agente01@mtps.gob.sv' })))
  // Pasar a Monitoreo exige un motivo de 10+ caracteres.
  await assertFails(escribir(sup, 'G6', base('agente01@mtps.gob.sv', { gestionId: 'G6', estado: 'EN_MONITOREO', comentario: 'corto' }), hist('agente01@mtps.gob.sv', 'ENVIAR_MONITOREO', 'PENDIENTE_REVISION', { gestionId: 'G6', estado: 'EN_MONITOREO', comentario: 'corto' })))
  const mon = { gestionId: 'G6', estado: 'EN_MONITOREO', comentario: 'Trato indebido según la grabación', enviadoMonitoreoPorEmail: 'agente01@mtps.gob.sv' }
  await assertSucceeds(escribir(sup, 'G6', base('agente01@mtps.gob.sv', mon), hist('agente01@mtps.gob.sv', 'ENVIAR_MONITOREO', 'PENDIENTE_REVISION', mon)))
  // El historial es inmutable.
  await assertFails(setDoc(doc(db(jefe), 'ccQuejasRevision/G6/historial/1'), hist('agente03@mtps.gob.sv', 'ENVIAR_MONITOREO', 'PENDIENTE_REVISION', mon)))
  await assertFails(deleteDoc(doc(db(jefe), 'ccQuejasRevision/G6/historial/1')))
  await assertFails(deleteDoc(doc(db(jefe), 'ccQuejasRevision/G6')))
  // El supervisor que pasó la queja a Monitoreo (sup) no registra su resultado; otro supervisor (sup2) y la jefatura sí.
  const res = { ...mon, estado: 'MONITOREADA', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el trato indebido', version: 2, enviadoMonitoreoPorEmail: 'agente01@mtps.gob.sv' }
  await assertFails(escribir(sup, 'G6', base('agente01@mtps.gob.sv', res), hist('agente01@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', res)))
  // El resultado sale de la evaluación QA vinculada (ccMonitoreoCalidad/G_G6): sin ella, o con otro puntaje, se rechaza.
  const res2 = { ...res, version: 2, monitoreoId: 'G_G6', monitoreoFolio: 'MQ-2026-00009', monitoreoScore: 72, monitoreoClasificacion: 'Requiere mejora' }
  await assertFails(escribir(sup2, 'G6', base('agente05@mtps.gob.sv', res2), hist('agente05@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', res2)))
  // Quien pasó la queja a Monitoreo tampoco puede ser el evaluador de la QA vinculada.
  await assertSucceeds(setDoc(doc(db(sup), 'ccMonitoreoCalidad/G_G6'), {
    fecha: '2026-12-10', agenteEmail: 'agente02@mtps.gob.sv', evaluadorEmail: 'agente01@mtps.gob.sv', score: 72,
    items: { saludo: 3 }, creadoEn: '2026-12-10T15:00:00Z', gestionId: 'G6', origenEvaluacion: 'QUEJA',
  }))
  await assertFails(escribir(sup2, 'G6', base('agente05@mtps.gob.sv', res2), hist('agente05@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', res2)))
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await deleteDoc(doc(db(ctx), 'ccMonitoreoCalidad/G_G6'))
  })
  await assertSucceeds(setDoc(doc(db(sup2), 'ccMonitoreoCalidad/G_G6'), {
    fecha: '2026-12-10', agenteEmail: 'agente02@mtps.gob.sv', evaluadorEmail: 'agente05@mtps.gob.sv', score: 72,
    items: { saludo: 3 }, creadoEn: '2026-12-10T15:00:00Z', gestionId: 'G6', origenEvaluacion: 'QUEJA',
  }))
  await assertFails(escribir(sup2, 'G6', base('agente05@mtps.gob.sv', { ...res2, monitoreoScore: 90 }), hist('agente05@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', { ...res2, monitoreoScore: 90 })))
  await assertSucceeds(escribir(sup2, 'G6', base('agente05@mtps.gob.sv', res2), hist('agente05@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', res2)))
  await assertFails(escribir(jefe, 'G6', base('agente03@mtps.gob.sv', { ...res, observacionMonitoreo: 'corta' }), hist('agente03@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', { ...res, observacionMonitoreo: 'corta' })))
  await assertFails(escribir(jefe, 'G6', base('agente03@mtps.gob.sv', { ...res, version: 5 }), hist('agente03@mtps.gob.sv', 'REGISTRAR_RESULTADO', 'EN_MONITOREO', { ...res, version: 5 })))
  // Una queja ya aprobada no la cambia el supervisor; la jefatura la reabre con comentario.
  const cambio = { estado: 'EN_MONITOREO', comentario: 'Quiero cambiarla a monitoreo', version: 2 }
  await assertFails(escribir(sup2, 'G1', base('agente05@mtps.gob.sv', cambio), hist('agente05@mtps.gob.sv', 'ENVIAR_MONITOREO', 'APROBADA', cambio)))
  const reabre = { estado: 'PENDIENTE_REVISION', comentario: 'Falta revisar el audio', version: 2 }
  await assertSucceeds(escribir(jefe, 'G1', base('agente03@mtps.gob.sv', reabre), hist('agente03@mtps.gob.sv', 'REABRIR', 'APROBADA', reabre)))
  // Corrección de datos: el supervisor completa motivo/dirección/sede sin cambiar el estado; queda en el historial.
  const corr = { gestionId: 'G7', estado: 'PENDIENTE_REVISION', correccionDireccion: 'DIRECCIÓN GENERAL DE TRABAJO', correccionMotivos: ['DEMORA EN EL TRÁMITE O EN LA RESPUESTA'] }
  await assertSucceeds(escribir(sup, 'G7', base('agente01@mtps.gob.sv', corr), hist('agente01@mtps.gob.sv', 'CORREGIR_DATOS', 'PENDIENTE_REVISION', corr)))
  // Pendiente sin ser corrección no se puede crear.
  const pend = { gestionId: 'G8', estado: 'PENDIENTE_REVISION' }
  await assertFails(escribir(sup, 'G8', base('agente01@mtps.gob.sv', pend), hist('agente01@mtps.gob.sv', 'APROBAR', 'PENDIENTE_REVISION', pend)))
  const corr2 = { ...corr, version: 2, correccionSede: 'Sede Central — San Salvador' }
  await assertSucceeds(escribir(sup2, 'G7', base('agente05@mtps.gob.sv', corr2), hist('agente05@mtps.gob.sv', 'CORREGIR_DATOS', 'PENDIENTE_REVISION', corr2)))
  // Historial con más de 3 cambios de datos no se permite.
  const corr3 = { ...corr, version: 3 }
  await assertFails(escribir(sup, 'G7', base('agente01@mtps.gob.sv', corr3), { ...hist('agente01@mtps.gob.sv', 'CORREGIR_DATOS', 'PENDIENTE_REVISION', corr3), cambiosDatos: [1, 2, 3, 4] }))

  // Lectura: jefatura y supervisores.
  await assertSucceeds(getDoc(doc(db(sup2), 'ccQuejasRevision/G1')))
  await assertSucceeds(getDocs(query(collection(db(sup), 'ccQuejasRevision'), where('fechaSv', '>=', '2026-12-03'), where('fechaSv', '<=', '2026-12-09'))))
  await assertSucceeds(getDocs(collection(db(jefe), 'ccQuejasRevision/G6/historial')))
  await assertFails(getDocs(collection(db(ag), 'ccQuejasRevision/G6/historial')))
}

/** KPI recálculo aplicado: leen los usuarios activos; escriben ROOT/ADMIN/JEFE_CC; historial solo se crea. */
async function testKpiRecalculoAplicado() {
  await seedStaff('kr-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('kr-sup', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('kr-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  const jefe = ctxStaff('kr-jefe', 'agente03@mtps.gob.sv')
  const sup = ctxStaff('kr-sup', 'agente01@mtps.gob.sv')
  const ag = ctxStaff('kr-ag', 'agente02@mtps.gob.sv')
  const datos = (por, extra = {}) => ({
    colaboradoresEvaluados: 5,
    pisoGestionesDia: 35,
    cicloDesde: '2026-12-03',
    cicloHasta: '2026-12-09',
    aplicadoPorEmail: por,
    aplicadoEn: '2026-12-10T15:00:00.000Z',
    ...extra,
  })
  await assertSucceeds(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/actual'), datos('agente03@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(sup), 'ccKpiRecalculoAplicado/actual'), datos('agente01@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/otro'), datos('agente03@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/actual'), datos('agente09@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/actual'), datos('agente03@mtps.gob.sv', { colaboradoresEvaluados: 0 })))
  await assertSucceeds(getDoc(doc(db(ag), 'ccKpiRecalculoAplicado/actual')))
  await assertSucceeds(getDoc(doc(db(sup), 'ccKpiRecalculoAplicado/actual')))
  const h = 'ccKpiRecalculoAplicado/actual/historial/h1'
  await assertSucceeds(setDoc(doc(db(jefe), h), { ...datos('agente03@mtps.gob.sv'), anterior: null }))
  await assertFails(setDoc(doc(db(sup), 'ccKpiRecalculoAplicado/actual/historial/h2'), { ...datos('agente01@mtps.gob.sv'), anterior: null }))
  await assertFails(setDoc(doc(db(jefe), h), { ...datos('agente03@mtps.gob.sv', { pisoGestionesDia: 40 }), anterior: null }))
  await assertFails(deleteDoc(doc(db(jefe), h)))
}

/** KPI meta de correos: recálculo aplicado en el doc «correos» con su historial; mismas reglas que «actual». */
async function testKpiRecalculoCorreosAplicado() {
  await seedStaff('kc-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('kc-sup', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('kc-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  const jefe = ctxStaff('kc-jefe', 'agente03@mtps.gob.sv')
  const sup = ctxStaff('kc-sup', 'agente01@mtps.gob.sv')
  const ag = ctxStaff('kc-ag', 'agente02@mtps.gob.sv')
  const datos = (por, extra = {}) => ({
    colaboradoresEvaluadosCorreos: 4,
    pisoCorreosDia: 2,
    cicloDesde: '2026-12-10',
    cicloHasta: '2026-12-16',
    aplicadoPorEmail: por,
    aplicadoEn: '2026-12-16T15:00:00.000Z',
    ...extra,
  })
  await assertSucceeds(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente03@mtps.gob.sv')))
  await assertSucceeds(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente03@mtps.gob.sv', { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 0 })))
  await assertFails(setDoc(doc(db(sup), 'ccKpiRecalculoAplicado/correos'), datos('agente01@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente09@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente03@mtps.gob.sv', { colaboradoresEvaluadosCorreos: 0 })))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente03@mtps.gob.sv', { pisoCorreosDia: -1 })))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/correos'), datos('agente03@mtps.gob.sv', { colaboradoresEvaluados: 5 })))
  await assertFails(setDoc(doc(db(jefe), 'ccKpiRecalculoAplicado/actual'), datos('agente03@mtps.gob.sv')))
  await assertSucceeds(getDoc(doc(db(ag), 'ccKpiRecalculoAplicado/correos')))
  const h = 'ccKpiRecalculoAplicado/correos/historial/h1'
  await assertSucceeds(setDoc(doc(db(jefe), h), { ...datos('agente03@mtps.gob.sv'), anterior: null }))
  await assertFails(setDoc(doc(db(sup), 'ccKpiRecalculoAplicado/correos/historial/h2'), { ...datos('agente01@mtps.gob.sv'), anterior: null }))
  await assertFails(setDoc(doc(db(jefe), h), { ...datos('agente03@mtps.gob.sv', { pisoCorreosDia: 3 }), anterior: null }))
  await assertFails(deleteDoc(doc(db(jefe), h)))
  await assertSucceeds(getDoc(doc(db(sup), h)))
}

/** Alertas quitadas por la jefatura: solo ROOT/ADMIN/JEFE_CC escriben firmando como ellos; el supervisor lee solo las suyas. */
async function testAlertasQuitadasSup() {
  await seedStaff('aq-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('aq-sup1', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('aq-sup2', ['SUPERVISOR_CC'], 'agente02@mtps.gob.sv')
  const jefe = ctxStaff('aq-jefe', 'agente03@mtps.gob.sv')
  const sup1 = ctxStaff('aq-sup1', 'agente01@mtps.gob.sv')
  const sup2 = ctxStaff('aq-sup2', 'agente02@mtps.gob.sv')
  const id = '2026-12-08_apertura_agente01_mtps_gob_sv'
  const datos = (por, extra = {}) => ({
    fecha: '2026-12-08',
    tareaId: 'apertura',
    supervisorEmail: 'agente01@mtps.gob.sv',
    tipo: 'tarea',
    motivo: 'no_registrado',
    comentario: '',
    quitadaPorEmail: por,
    quitadaEn: '2026-12-09T15:00:00.000Z',
    activa: true,
    ...extra,
  })
  await assertSucceeds(setDoc(doc(db(jefe), `ccAlertasQuitadasSup/${id}`), datos('agente03@mtps.gob.sv')))
  // Reactivar (update) por la jefatura.
  await assertSucceeds(setDoc(doc(db(jefe), `ccAlertasQuitadasSup/${id}`), datos('agente03@mtps.gob.sv', { activa: false })))
  // El supervisor no puede quitar alertas (ni las suyas).
  await assertFails(setDoc(doc(db(sup1), 'ccAlertasQuitadasSup/2026-12-08_huddle_agente01_mtps_gob_sv'), datos('agente01@mtps.gob.sv', { tareaId: 'huddle' })))
  await assertFails(setDoc(doc(db(sup1), `ccAlertasQuitadasSup/${id}`), datos('agente01@mtps.gob.sv')))
  // No se puede firmar a nombre de otro jefe; motivo inválido; «otro» sin comentario; id con otra fecha.
  await assertFails(setDoc(doc(db(jefe), 'ccAlertasQuitadasSup/2026-12-08_firma'), datos('agente09@mtps.gob.sv')))
  await assertFails(setDoc(doc(db(jefe), 'ccAlertasQuitadasSup/2026-12-08_mot'), datos('agente03@mtps.gob.sv', { motivo: 'xxx' })))
  await assertFails(setDoc(doc(db(jefe), 'ccAlertasQuitadasSup/2026-12-08_otro'), datos('agente03@mtps.gob.sv', { motivo: 'otro' })))
  await assertFails(setDoc(doc(db(jefe), 'ccAlertasQuitadasSup/2026-12-09_fecha'), datos('agente03@mtps.gob.sv')))
  // Lectura: jefatura sí; el supervisor al que corresponde sí; otro supervisor no.
  await assertSucceeds(getDoc(doc(db(jefe), `ccAlertasQuitadasSup/${id}`)))
  await assertSucceeds(getDoc(doc(db(sup1), `ccAlertasQuitadasSup/${id}`)))
  await assertFails(getDoc(doc(db(sup2), `ccAlertasQuitadasSup/${id}`)))
  await assertSucceeds(
    getDocs(
      query(
        collection(db(sup1), 'ccAlertasQuitadasSup'),
        where('supervisorEmail', '==', 'agente01@mtps.gob.sv')
      )
    )
  )
  await assertFails(getDocs(collection(db(sup1), 'ccAlertasQuitadasSup')))
  await assertSucceeds(getDocs(collection(db(jefe), 'ccAlertasQuitadasSup')))
  // Tarea de equipo (supervisorEmail ''): cualquier supervisor la lee y puede consultarla por supervisorEmail == ''.
  const idEq = '2026-12-08_cortes-planta_equipo'
  await assertSucceeds(
    setDoc(doc(db(jefe), `ccAlertasQuitadasSup/${idEq}`), datos('agente03@mtps.gob.sv', { tareaId: 'cortes-planta', supervisorEmail: '' }))
  )
  await assertSucceeds(getDoc(doc(db(sup2), `ccAlertasQuitadasSup/${idEq}`)))
  await assertSucceeds(getDocs(query(collection(db(sup2), 'ccAlertasQuitadasSup'), where('supervisorEmail', '==', ''))))
  await assertFails(setDoc(doc(db(sup2), 'ccAlertasQuitadasSup/2026-12-08_pausas_equipo'), datos('agente02@mtps.gob.sv', { tareaId: 'pausas-pendientes', supervisorEmail: '' })))
  // Nadie borra salvo ROOT.
  await assertFails(deleteDoc(doc(db(jefe), `ccAlertasQuitadasSup/${id}`)))
  await assertFails(deleteDoc(doc(db(sup1), `ccAlertasQuitadasSup/${id}`)))
}

/** El agente lee su asignación; solo Supervisión recorre todas. */
async function testAssignmentListSoloSupervision() {
  await seedStaff('asig-list-sup', ['SUPERVISOR'], 'agente01@mtps.gob.sv')
  await seedStaff('asig-list-vent', ['VENTANILLA'], 'agente02@mtps.gob.sv')

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'agentAssignments/asig-list-vent'), {
      uid: 'asig-list-vent',
      sedeId: 'sede-centro',
      colaId: 'cola-a',
      puestoEtiqueta: 'Ventanilla 3',
      assignedByUid: 'asig-list-sup',
      assignedAt: '2026-07-29T12:00:00.000Z',
      revision: 1,
    })
  })

  const sup = ctxStaff('asig-list-sup', 'agente01@mtps.gob.sv')
  const vent = ctxStaff('asig-list-vent', 'agente02@mtps.gob.sv')

  await assertSucceeds(getDocs(collection(db(sup), 'agentAssignments')))
  await assertSucceeds(getDoc(doc(db(vent), 'agentAssignments/asig-list-vent')))
  await assertFails(getDocs(collection(db(vent), 'agentAssignments')))
}

const CIUDADANO_BASE = {
  keyAtus: 'DUI-009998887',
  tipoDoc: 'DUI-',
  docNorm: '009998887',
  nombres: 'ANA',
  apellidos: 'PEREZ',
  nombreCompleto: 'ANA PEREZ',
  sexo: 'M',
  origen: 'SIAC',
  activo: true,
  creadoEn: '2026-07-29T12:00:00.000Z',
  actualizadoEn: '2026-07-29T12:00:00.000Z',
}

const TICKET_PRUEBA = 'SIAC-2026-10-0001'

/** Arma el lote que escribe el cliente: ficha con _rev/_auditId + su entrada de auditLog. */
function loteFicha(firestore, actor, id, previo, cambios, opciones = {}) {
  const rev = opciones.rev ?? Number(previo?._rev || 0) + 1
  const auditId = opciones.auditId ?? `ciudadanos__${id}__${rev}`
  const cuerpo = {
    ...(previo || { ...CIUDADANO_BASE, docNorm: id.replace(/^[A-Z]+-/, '') }),
    keyAtus: id,
    ...cambios,
    _rev: rev,
    _auditId: auditId,
  }
  const lote = writeBatch(firestore)
  lote.set(doc(firestore, 'ciudadanos', id), cuerpo)
  if (!opciones.sinAudit) {
    lote.set(doc(firestore, 'auditLog', auditId), {
      ts: serverTimestamp(),
      actorUid: actor.uid,
      actorEmail: actor.email,
      coleccion: 'ciudadanos',
      docId: id,
      rev,
      accion: previo ? 'actualizar' : 'crear',
      antes: previo ?? null,
      despues: cuerpo,
      motivo: opciones.motivo ?? (previo ? 'completar ficha en ventanilla' : 'alta en ventanilla'),
      origen: 'web',
      ...(opciones.ticket ? { ticket: opciones.ticket } : {}),
    })
  }
  return lote
}

async function sembrarFicha(id, extra = {}) {
  const ficha = { ...CIUDADANO_BASE, keyAtus: id, docNorm: id.replace(/^[A-Z]+-/, ''), ...extra }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'ciudadanos', id), ficha)
  })
  return ficha
}

/** El agente de sala registra padrón con auditoría; el auditor no, y el sexo es cerrado. */
async function testCiudadanosSoloOperadores() {
  await seedStaff('civ-vent', ['VENTANILLA'], 'agente01@mtps.gob.sv')
  await seedStaff('civ-audit', ['AUDITOR'], 'agente02@mtps.gob.sv')

  const vent = ctxStaff('civ-vent', 'agente01@mtps.gob.sv')
  const audit = ctxStaff('civ-audit', 'agente02@mtps.gob.sv')
  const actorVent = { uid: 'civ-vent', email: 'agente01@mtps.gob.sv' }

  await assertSucceeds(loteFicha(db(vent), actorVent, 'DUI-009998887', null, {}).commit())
  await assertSucceeds(
    addDoc(collection(db(vent), 'ciudadanos/DUI-009998887/versiones'), {
      ...CIUDADANO_BASE,
      versionAt: '2026-07-29T12:00:00.000Z',
    })
  )
  // Negativa: la ficha sola, sin auditLog, ya no se guarda.
  await assertFails(setDoc(doc(db(vent), 'ciudadanos/DUI-009998886'), CIUDADANO_BASE))
  await assertFails(
    loteFicha(db(vent), actorVent, 'DUI-009998885', null, {}, { sinAudit: true }).commit()
  )
  // Auditor es personal de lectura: ve el padrón pero no lo modifica.
  await assertSucceeds(getDoc(doc(db(audit), 'ciudadanos/DUI-009998887')))
  await assertFails(
    loteFicha(db(audit), { uid: 'civ-audit', email: 'agente02@mtps.gob.sv' }, 'DUI-000000001', null, {}).commit()
  )
  // `sexo` fuera de H/M se rechaza para no contaminar la migración legacy.
  await assertFails(
    loteFicha(db(vent), actorVent, 'DUI-000000002', null, { sexo: 'FEMENINO' }).commit()
  )
}

async function testImportRunsSoloLecturaStaff() {
  await seedStaff('imp-aud', ['AUDITOR'], 'agente01@mtps.gob.sv')
  await seedStaff('imp-vent', ['VENTANILLA'], 'agente02@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'importRuns/IMP_20261024030000'), {
      runId: 'IMP_20261024030000',
      dryRun: true,
      creados: 0,
      omitidos: 0,
      conflictos: 0,
      duplicados: 0,
    })
  })
  const aud = ctxStaff('imp-aud', 'agente01@mtps.gob.sv')
  const vent = ctxStaff('imp-vent', 'agente02@mtps.gob.sv')
  await assertSucceeds(getDoc(doc(db(aud), 'importRuns/IMP_20261024030000')))
  await assertFails(getDoc(doc(db(vent), 'importRuns/IMP_20261024030000')))
  await assertFails(
    setDoc(doc(db(aud), 'importRuns/IMP_20261024030001'), { runId: 'IMP_20261024030001', dryRun: true })
  )
}

/** Nombre corto en el espejo, identidad de la ficha y auditoría obligatoria. */
async function testFichaAtusIdentidadYEspejo() {
  await seedStaff('ficha-vent', ['VENTANILLA'], 'agente01@mtps.gob.sv')
  await seedStaff('ficha-sup', ['SUPERVISOR'], 'agente02@mtps.gob.sv')
  await seedStaff('ficha-cc', ['AGENTE_CC'], 'agente03@mtps.gob.sv')
  const vent = ctxStaff('ficha-vent', 'agente01@mtps.gob.sv')
  const sup = ctxStaff('ficha-sup', 'agente02@mtps.gob.sv')
  const cc = ctxStaff('ficha-cc', 'agente03@mtps.gob.sv')
  const aVent = { uid: 'ficha-vent', email: 'agente01@mtps.gob.sv' }
  const aSup = { uid: 'ficha-sup', email: 'agente02@mtps.gob.sv' }

  await assertFails(
    setDoc(doc(db(vent), 'atusEspejo/DUI-000000000'), {
      keyAtus: 'DUI-000000000',
      nombre: 'ANA LOPEZ',
      tipoDoc: 'DUI-',
      docNorm: '000000000',
      actualizadoEn: '2026-10-24T12:00:00.000Z',
      fuente: 'SIAC',
    })
  )
  await assertSucceeds(
    setDoc(doc(db(vent), 'atusEspejo/DUI-000000000'), {
      keyAtus: 'DUI-000000000',
      registrado: true,
      nombreCorto: 'ANA L.',
      actualizadoEn: '2026-10-24T12:00:00.000Z',
      fuente: 'SIAC',
    })
  )
  const anon = testEnv.unauthenticatedContext()
  await assertSucceeds(getDoc(doc(db(anon), 'atusEspejo/DUI-000000000')))

  // Alta diaria: auditLog sin ticket.
  await assertSucceeds(loteFicha(db(vent), aVent, 'DUI-000000004', null, {}).commit())
  // Una inicial no es un apellido.
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000006', null, { apellidos: 'P.', nombreCompleto: 'ANA P.' }).commit())
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000006', null, { apellidos: 'P', nombreCompleto: 'ANA P' }).commit())
  // Campos fuera de la lista no entran.
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000007', null, { notaLibre: 'x' }).commit())

  // Completar contacto en una ficha existente: auditLog sin ticket.
  const f3 = await sembrarFicha('DUI-000000003', { _rev: 1, _auditId: 'ciudadanos__DUI-000000003__1' })
  await assertSucceeds(loteFicha(db(vent), aVent, 'DUI-000000003', f3, { telefono: '70000000' }).commit())

  // Negativa: actualizar sin entrada de auditLog.
  const f8 = await sembrarFicha('DUI-000000008', { _rev: 1, _auditId: 'ciudadanos__DUI-000000008__1' })
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000008', f8, { telefono: '70000001' }, { sinAudit: true }).commit())
  // Negativa: saltar la revisión o desalinear el id de auditoría.
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000008', f8, { telefono: '70000001' }, { rev: 5 }).commit())
  await assertFails(
    loteFicha(db(vent), aVent, 'DUI-000000008', f8, { telefono: '70000001' }, { auditId: 'ciudadanos__DUI-000000008__9' }).commit()
  )

  // Negativa: cambio de apellido sin ticket, ni VENTANILLA ni SUPERVISOR.
  const cambioApellido = { apellidos: 'GARCIA', nombreCompleto: 'ANA GARCIA' }
  await assertFails(loteFicha(db(vent), aVent, 'DUI-000000008', f8, cambioApellido).commit())
  await assertFails(loteFicha(db(sup), aSup, 'DUI-000000008', f8, cambioApellido).commit())
  await assertFails(
    loteFicha(db(sup), aSup, 'DUI-000000008', f8, cambioApellido, { motivo: 'corrección en ventanilla' }).commit()
  )
  // Con ticket, VENTANILLA sigue sin poder cambiar identidad; SUPERVISOR sí.
  await assertFails(
    loteFicha(db(vent), aVent, 'DUI-000000008', f8, cambioApellido, { ticket: TICKET_PRUEBA, motivo: 'corrección en ventanilla' }).commit()
  )
  await assertSucceeds(
    loteFicha(db(sup), aSup, 'DUI-000000008', f8, cambioApellido, { ticket: TICKET_PRUEBA, motivo: 'corrección en ventanilla' }).commit()
  )
  // Ticket con mes fuera de rango.
  const f9 = await sembrarFicha('DUI-000000009', { _rev: 1, _auditId: 'ciudadanos__DUI-000000009__1' })
  await assertFails(
    loteFicha(db(sup), aSup, 'DUI-000000009', f9, cambioApellido, { ticket: 'SIAC-2026-13-0001', motivo: 'corrección en ventanilla' }).commit()
  )

  // Ficha importada (sin _rev): la primera edición auditada es la revisión 1.
  const importada = await sembrarFicha('DUI-000000010')
  delete importada._rev
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'ciudadanos/DUI-000000010'), importada)
  })
  await assertSucceeds(loteFicha(db(vent), aVent, 'DUI-000000010', importada, { correo: 'x@dominio.test' }).commit())

  // Captura del Call Center: la misma regla auditada vale para los roles CC.
  const aCc = { uid: 'ficha-cc', email: 'agente03@mtps.gob.sv' }
  await assertSucceeds(loteFicha(db(cc), aCc, 'DUI-000000011', null, {}).commit())
  await assertFails(
    setDoc(doc(db(cc), 'ciudadanos/DUI-000000012'), { ...CIUDADANO_BASE, keyAtus: 'DUI-000000012', docNorm: '000000012' })
  )
}

const FICHA_TEL = {
  tipoDoc: 'TEL-',
  nombres: 'ANÓNIMO',
  apellidos: 'CC',
  nombreCompleto: 'ANÓNIMO CC',
  caracteristica: 'ANONIMO',
  origen: 'SIAC',
}

/** Captura CC (TEL-, anónima, agregar teléfono) con todas las combinaciones de roles. */
async function testCapturaCcAuditadaTodosLosRoles() {
  const casos = [
    { uid: 'cap-root', roles: ['ROOT'], email: 'agente10@mtps.gob.sv' },
    { uid: 'cap-admin', roles: ['ADMIN'], email: 'agente11@mtps.gob.sv' },
    { uid: 'cap-sede', roles: ['ADMIN_SEDE'], email: 'agente12@mtps.gob.sv' },
    { uid: 'cap-cc', roles: ['AGENTE_CC'], email: 'agente13@mtps.gob.sv' },
    { uid: 'cap-cc-sup', roles: ['AGENTE_CC', 'SUPERVISOR'], email: 'agente14@mtps.gob.sv' },
    { uid: 'cap-cc-vent', roles: ['AGENTE_CC', 'VENTANILLA'], email: 'agente15@mtps.gob.sv' },
    { uid: 'cap-jefe', roles: ['JEFE_CC', 'SUPERVISOR', 'VENTANILLA'], email: 'agente16@mtps.gob.sv' },
    { uid: 'cap-correo', roles: ['CORREO_CC'], email: 'agente17@mtps.gob.sv' },
    { uid: 'cap-sup-cc', roles: ['SUPERVISOR_CC'], email: 'agente18@mtps.gob.sv' },
  ]
  let n = 0
  for (const c of casos) {
    await seedStaff(c.uid, c.roles, c.email)
    const ctx = ctxStaff(c.uid, c.email)
    const actor = { uid: c.uid, email: c.email }
    n += 1
    const tel = `7${String(1000000 + n)}`
    // Alta TEL- con nombre y alta anónima.
    await assertSucceeds(
      loteFicha(db(ctx), actor, `TEL-${tel}`, null, { tipoDoc: 'TEL-', origen: 'SIAC', nombres: 'LUIS', apellidos: 'MEJIA', nombreCompleto: 'LUIS MEJIA', telefono: tel }, { motivo: 'alta captura Call Center' }).commit()
    )
    const telAnon = `7${String(2000000 + n)}`
    await assertSucceeds(
      loteFicha(db(ctx), actor, `TEL-${telAnon}`, null, { ...FICHA_TEL, telefono: telAnon }, { motivo: 'alta captura Call Center' }).commit()
    )
    // Misma clave otra vez con otro nombre: seudo-identidad, auditada y sin ticket.
    const previa = await sembrarFichaTel(`TEL-${telAnon}`)
    await assertSucceeds(
      loteFicha(db(ctx), actor, `TEL-${telAnon}`, previa, { nombres: 'ROSA', apellidos: 'CRUZ', nombreCompleto: 'ROSA CRUZ' }, { motivo: 'actualizar captura Call Center' }).commit()
    )
    // Agregar teléfono a una ficha documental ya guardada.
    const idDui = `DUI-0${String(10000000 + n)}`
    const f = await sembrarFicha(idDui, { _rev: 1, _auditId: `ciudadanos__${idDui}__1` })
    await assertSucceeds(
      loteFicha(db(ctx), actor, idDui, f, { telefono: tel, actualizadoPor: c.email }, { motivo: 'agregar teléfono (captura Call Center)' }).commit()
    )
    // Alta desde candidato ATUS (hidratación).
    const idHid = `DUI-0${String(20000000 + n)}`
    await assertSucceeds(
      loteFicha(db(ctx), actor, idHid, null, { origen: 'ATUS_LEGACY', telefono: tel }, { motivo: 'alta desde candidato (captura Call Center)' }).commit()
    )
    // Negativas: sin auditLog no se guarda, para ningún rol.
    await assertFails(loteFicha(db(ctx), actor, `TEL-${tel}9`, null, { ...FICHA_TEL }, { sinAudit: true }).commit())
    await assertFails(
      setDoc(doc(db(ctx), `ciudadanos/${idDui}`), { ...f, telefono: '79999999' })
    )
    // Un cambio de identidad de una ficha documental sigue exigiendo ticket y rol.
    await assertFails(
      loteFicha(db(ctx), actor, idDui, f, { apellidos: 'OTRO', nombreCompleto: 'ANA OTRO' }, { motivo: 'x' }).commit()
    )
  }
}

/** La clave del documento queda atada a tipoDoc/docNorm; TEL-/MAIL- no se usan para esquivar el ticket. */
async function testClaveFichaAtadaATipoDoc() {
  const casos = [
    { uid: 'clave-vent', roles: ['VENTANILLA'], email: 'agente30@mtps.gob.sv' },
    { uid: 'clave-admin', roles: ['ADMIN'], email: 'agente31@mtps.gob.sv' },
    { uid: 'clave-cc', roles: ['AGENTE_CC'], email: 'agente32@mtps.gob.sv' },
  ]
  for (const c of casos) {
    await seedStaff(c.uid, c.roles, c.email)
    const ctx = ctxStaff(c.uid, c.email)
    const actor = { uid: c.uid, email: c.email }
    const dui = `DUI-0${String(30000000 + casos.indexOf(c))}`

    // Alta coherente: pasa.
    await assertSucceeds(loteFicha(db(ctx), actor, dui, null, {}, { motivo: 'alta' }).commit())
    await assertSucceeds(
      loteFicha(db(ctx), actor, `TEL-7${40000000 + casos.indexOf(c)}`, null, { ...FICHA_TEL }, { motivo: 'alta' }).commit()
    )
    await assertSucceeds(
      loteFicha(db(ctx), actor, `MAIL-ana${casos.indexOf(c)}@dominio.test`, null, { ...FICHA_TEL, tipoDoc: 'MAIL-' }, { motivo: 'alta' }).commit()
    )

    // Un DUI- declarado TEL- no se crea.
    await assertFails(
      loteFicha(db(ctx), actor, `DUI-0${String(50000000 + casos.indexOf(c))}`, null, { tipoDoc: 'TEL-' }, { motivo: 'alta' }).commit()
    )
    // Un DUI- con docNorm distinto de la clave no se crea.
    await assertFails(
      loteFicha(db(ctx), actor, `DUI-0${String(60000000 + casos.indexOf(c))}`, null, { docNorm: '000000001' }, { motivo: 'alta' }).commit()
    )
    // Prefijo que no coincide con el tipo declarado.
    await assertFails(
      loteFicha(db(ctx), actor, `MAIL-x${casos.indexOf(c)}@dominio.test`, null, { ...FICHA_TEL, tipoDoc: 'TEL-' }, { motivo: 'alta' }).commit()
    )
    await assertFails(
      loteFicha(db(ctx), actor, `TEL-7${70000000 + casos.indexOf(c)}`, null, { ...FICHA_TEL, tipoDoc: 'MAIL-' }, { motivo: 'alta' }).commit()
    )
    // Ningún tipoDoc fuera de la lista esquiva la atadura.
    await assertFails(
      loteFicha(db(ctx), actor, `DUI-0${String(51000000 + casos.indexOf(c))}`, null, { tipoDoc: 'XX-' }, { motivo: 'alta' }).commit()
    )
    await assertFails(
      loteFicha(db(ctx), actor, `DUI-0${String(52000000 + casos.indexOf(c))}`, null, { tipoDoc: 'DUI' }, { motivo: 'alta' }).commit()
    )
    // Un prefijo fuera de la lista pero coherente (clave = tipoDoc + docNorm) sí se crea.
    await assertSucceeds(
      loteFicha(db(ctx), actor, `NIT-12${casos.indexOf(c)}`, null, { tipoDoc: 'NIT-', docNorm: `12${casos.indexOf(c)}` }, { motivo: 'alta' }).commit()
    )
    // Clave TEL- sin cuerpo tras el prefijo.
    await assertFails(
      loteFicha(db(ctx), actor, 'TEL-', null, { ...FICHA_TEL, docNorm: 'x' }, { motivo: 'alta' }).commit()
    )

    // Renombrar sin ticket una ficha documental no pasa.
    const dui2 = `DUI-0${String(80000000 + casos.indexOf(c))}`
    const f = await sembrarFicha(dui2, { _rev: 1, _auditId: `ciudadanos__${dui2}__1` })
    await assertFails(
      loteFicha(db(ctx), actor, dui2, f, { nombres: 'OTRA', nombreCompleto: 'OTRA PEREZ' }, { motivo: 'renombrar' }).commit()
    )
    // Ni siquiera si la ficha heredada dice tipoDoc TEL- (la clave sigue siendo DUI-).
    const dui3 = `DUI-0${String(90000000 + casos.indexOf(c))}`
    const g = await sembrarFicha(dui3, { tipoDoc: 'TEL-', _rev: 1, _auditId: `ciudadanos__${dui3}__1` })
    await assertFails(
      loteFicha(db(ctx), actor, dui3, g, { nombres: 'OTRA', nombreCompleto: 'OTRA PEREZ' }, { motivo: 'renombrar' }).commit()
    )
  }
}

/** Cambiar tipoDoc o docNorm de una ficha existente: sin ticket nunca; con ticket solo si la clave sigue coherente. */
async function testCambioIdentidadFichaSinTicketFalla() {
  const casos = [
    { uid: 'idn-vent', roles: ['VENTANILLA'], email: 'agente35@mtps.gob.sv' },
    { uid: 'idn-cc', roles: ['AGENTE_CC'], email: 'agente36@mtps.gob.sv' },
    { uid: 'idn-cc-sup', roles: ['AGENTE_CC', 'SUPERVISOR'], email: 'agente37@mtps.gob.sv' },
  ]
  let n = 0
  for (const c of casos) {
    await seedStaff(c.uid, c.roles, c.email)
    const ctx = ctxStaff(c.uid, c.email)
    const actor = { uid: c.uid, email: c.email }
    n += 1
    const dui = `DUI-0${String(41000000 + n)}`
    const fDui = await sembrarFicha(dui, { _rev: 1, _auditId: `ciudadanos__${dui}__1` })
    await assertFails(loteFicha(db(ctx), actor, dui, fDui, { docNorm: '099999999' }, { motivo: 'x' }).commit())
    await assertFails(loteFicha(db(ctx), actor, dui, fDui, { tipoDoc: 'TEL-' }, { motivo: 'x' }).commit())
    await assertFails(loteFicha(db(ctx), actor, dui, fDui, { tipoDoc: 'RES-' }, { motivo: 'x' }).commit())
    const tel = `TEL-7${42000000 + n}`
    const fTel = await sembrarFichaTel(tel)
    await assertFails(loteFicha(db(ctx), actor, tel, fTel, { docNorm: '70000099' }, { motivo: 'x' }).commit())
    await assertFails(loteFicha(db(ctx), actor, tel, fTel, { tipoDoc: 'MAIL-' }, { motivo: 'x' }).commit())
    await assertFails(loteFicha(db(ctx), actor, tel, fTel, { tipoDoc: 'DUI-', docNorm: tel.slice(4) }, { motivo: 'x' }).commit())
  }

  // Con ticket y rol, un cambio que dejaría la clave incoherente tampoco pasa: corregir el
  // documento de una ficha documental implica una ficha nueva.
  await seedStaff('idn-admin', ['ADMIN'], 'agente38@mtps.gob.sv')
  const admin = ctxStaff('idn-admin', 'agente38@mtps.gob.sv')
  const aAdmin = { uid: 'idn-admin', email: 'agente38@mtps.gob.sv' }
  const dui = 'DUI-043000001'
  const f = await sembrarFicha(dui, { _rev: 1, _auditId: `ciudadanos__${dui}__1` })
  await assertFails(loteFicha(db(admin), aAdmin, dui, f, { docNorm: '099999999' }, { ticket: TICKET_PRUEBA, motivo: 'corrección' }).commit())
  await assertFails(loteFicha(db(admin), aAdmin, dui, f, { tipoDoc: 'TEL-' }, { ticket: TICKET_PRUEBA, motivo: 'corrección' }).commit())
  // Reparar una ficha heredada con docNorm vacío al valor que dicta su clave sí pasa, con ticket.
  const rota = 'DUI-043000002'
  const fRota = await sembrarFicha(rota, { docNorm: '', _rev: 1, _auditId: `ciudadanos__${rota}__1` })
  await assertSucceeds(loteFicha(db(admin), aAdmin, rota, fRota, { docNorm: '043000002' }, { ticket: TICKET_PRUEBA, motivo: 'corrección' }).commit())
}

/** Una entrada de auditLog de ficha usa el id canónico y viaja con su ficha: no se reserva por adelantado. */
async function testAuditLogFichaIdCanonico() {
  await seedStaff('aud-vent', ['VENTANILLA'], 'agente33@mtps.gob.sv')
  const ctx = ctxStaff('aud-vent', 'agente33@mtps.gob.sv')
  const actor = { uid: 'aud-vent', email: 'agente33@mtps.gob.sv' }
  const entrada = (docId, rev) => ({
    ts: serverTimestamp(),
    actorUid: actor.uid,
    actorEmail: actor.email,
    coleccion: 'ciudadanos',
    docId,
    rev,
    accion: 'crear',
    antes: null,
    despues: { ...CIUDADANO_BASE, keyAtus: docId },
    motivo: 'alta en ventanilla',
    origen: 'web',
  })
  const objetivo = 'DUI-000000777'
  // Reservar por adelantado el id de una ficha que aún no existe.
  await assertFails(setDoc(doc(db(ctx), 'auditLog', `ciudadanos__${objetivo}__1`), entrada(objetivo, 1)))
  // Id que no es el canónico.
  await assertFails(setDoc(doc(db(ctx), 'auditLog', 'entrada-libre-1'), entrada(objetivo, 1)))
  // Entrada canónica sin la ficha en el mismo lote.
  await sembrarFicha('DUI-000000778', { _rev: 1, _auditId: 'ciudadanos__DUI-000000778__1' })
  await assertFails(setDoc(doc(db(ctx), 'auditLog', 'ciudadanos__DUI-000000778__2'), { ...entrada('DUI-000000778', 2), accion: 'actualizar' }))
  // El lote completo sí pasa.
  await assertSucceeds(loteFicha(db(ctx), actor, 'DUI-000000779', null, {}, { motivo: 'alta en ventanilla' }).commit())

  // Ficha viva en rev 1: nadie congela la revisión 2 con una entrada creada por adelantado.
  const vivo = 'DUI-000000780'
  const fichaViva = await sembrarFicha(vivo, { _rev: 1, _auditId: `ciudadanos__${vivo}__1` })
  const idRev2 = `ciudadanos__${vivo}__2`
  await assertFails(
    setDoc(doc(db(ctx), 'auditLog', idRev2), { ...entrada(vivo, 2), accion: 'eliminar', antes: fichaViva, despues: null })
  )
  // Actualizar la ficha sola apuntando _auditId a esa entrada inexistente.
  await assertFails(
    setDoc(doc(db(ctx), 'ciudadanos', vivo), { ...fichaViva, telefono: '70000001', _rev: 2, _auditId: idRev2 })
  )
  // Mismo id con otra coleccion, o sin coleccion.
  await assertFails(
    setDoc(doc(db(ctx), 'auditLog', idRev2), { ...entrada(vivo, 2), coleccion: 'gestiones', accion: 'actualizar', antes: fichaViva })
  )
  const sinColeccion = { ...entrada(vivo, 2), accion: 'actualizar', antes: fichaViva }
  delete sinColeccion.coleccion
  await assertFails(setDoc(doc(db(ctx), 'auditLog', idRev2), sinColeccion))
  // Tras esos intentos el lote legítimo de la revisión 2 pasa.
  await assertSucceeds(
    loteFicha(db(ctx), actor, vivo, fichaViva, { telefono: '70000001' }, { motivo: 'agregar teléfono' }).commit()
  )

  // ROOT borra la ficha con su entrada 'eliminar' (rev = _rev + 1) en el mismo lote.
  await seedStaff('aud-root', ['ROOT'], 'agente34@mtps.gob.sv')
  const root = ctxStaff('aud-root', 'agente34@mtps.gob.sv')
  const loteBaja = (firestore, id, ficha, rev) => {
    const lote = writeBatch(firestore)
    lote.delete(doc(firestore, 'ciudadanos', id))
    lote.set(doc(firestore, 'auditLog', `ciudadanos__${id}__${rev}`), {
      ts: serverTimestamp(),
      actorUid: 'aud-root',
      actorEmail: 'agente34@mtps.gob.sv',
      coleccion: 'ciudadanos',
      docId: id,
      rev,
      accion: 'eliminar',
      antes: ficha,
      despues: null,
      motivo: 'baja de ficha duplicada',
      ticket: TICKET_PRUEBA,
      origen: 'web',
    })
    return lote
  }
  const bajaOk = 'DUI-000000781'
  const fBajaOk = await sembrarFicha(bajaOk, { _rev: 1, _auditId: `ciudadanos__${bajaOk}__1` })
  await assertSucceeds(loteBaja(db(root), bajaOk, fBajaOk, 2).commit())
  // La misma baja con una revisión equivocada falla.
  const bajaMal = 'DUI-000000782'
  const fBajaMal = await sembrarFicha(bajaMal, { _rev: 1, _auditId: `ciudadanos__${bajaMal}__1` })
  await assertFails(loteBaja(db(root), bajaMal, fBajaMal, 3).commit())
}

/** Fichas viejas o importadas con valores que hoy no pasarían: agregar un teléfono no se bloquea. */
async function testFichasHeredadasInvalidasAceptanTelefono() {
  const casos = [
    { uid: 'her-cc', roles: ['AGENTE_CC'], email: 'agente20@mtps.gob.sv' },
    { uid: 'her-cc-sup', roles: ['AGENTE_CC', 'SUPERVISOR'], email: 'agente21@mtps.gob.sv' },
    { uid: 'her-vent', roles: ['VENTANILLA'], email: 'agente22@mtps.gob.sv' },
    { uid: 'her-admin', roles: ['ADMIN'], email: 'agente23@mtps.gob.sv' },
  ]
  const heredadas = [
    ['apellido de una inicial', { apellidos: 'P.', nombreCompleto: 'ANA P.' }, { apellidos: 'Q.' }],
    ['nombres de más de 60 caracteres', { nombres: 'A'.repeat(61) }, { nombres: 'B'.repeat(70) }],
    ['docNorm vacío (hidratación vieja)', { docNorm: '' }, { docNorm: 'AB' }],
    ['docNorm fuera de rango', { docNorm: 'X'.repeat(30) }, { docNorm: 'Y'.repeat(30) }],
    ['característica no homologada', { caracteristica: 'EMBARAZO' }, { caracteristica: 'OTRA' }],
    ['clave heredada fuera de la lista', { notaVieja: 'x' }, { notaNueva: 'y' }],
    ['correo de más de 120 caracteres', { correo: `${'c'.repeat(125)}@dominio.test` }, { correo: `${'d'.repeat(125)}@dominio.test` }],
  ]
  let n = 0
  for (const c of casos) {
    await seedStaff(c.uid, c.roles, c.email)
    const ctx = ctxStaff(c.uid, c.email)
    const actor = { uid: c.uid, email: c.email }
    for (const [etiqueta, heredado, intento] of heredadas) {
      n += 1
      const id = `DUI-0${String(30000000 + n)}`
      const prev = await sembrarFicha(id, { _rev: 1, _auditId: `ciudadanos__${id}__1`, ...heredado })
      // Agregar teléfono (y completar paisId) deja pasar lo heredado que no se toca.
      await assertSucceeds(
        loteFicha(db(ctx), actor, id, prev, { telefono: '70000000', actualizadoPor: c.email }, { motivo: `agregar teléfono (${etiqueta})` }).commit()
      )
      // Sin auditLog sigue sin guardarse.
      const prev2 = await sembrarFicha(`${id}X`, { _rev: 1, _auditId: `ciudadanos__${id}X__1`, ...heredado })
      await assertFails(loteFicha(db(ctx), actor, `${id}X`, prev2, { telefono: '70000000' }, { sinAudit: true }).commit())
      // Si el campo heredado se toca, ahora sí se valida (las identidades además piden ticket y rol).
      if (!('notaVieja' in heredado)) {
        const id3 = `${id}Y`
        const prev3 = await sembrarFicha(id3, { _rev: 1, _auditId: `ciudadanos__${id3}__1`, ...heredado })
        await assertFails(loteFicha(db(ctx), actor, id3, prev3, { ...intento, nombreCompleto: 'ANA OTRO' }, { ticket: TICKET_PRUEBA, motivo: 'corrección' }).commit())
      } else {
        const id3 = `${id}Y`
        const prev3 = await sembrarFicha(id3, { _rev: 1, _auditId: `ciudadanos__${id3}__1`, ...heredado })
        await assertFails(loteFicha(db(ctx), actor, id3, prev3, { ...intento }, { motivo: 'x' }).commit())
      }
    }
    // Un teléfono de más de 20 caracteres se rechaza porque ese campo sí cambia.
    const idT = `DUI-0${String(39000000 + n)}`
    const prevT = await sembrarFicha(idT, { _rev: 1, _auditId: `ciudadanos__${idT}__1`, apellidos: 'P.' })
    await assertFails(loteFicha(db(ctx), actor, idT, prevT, { telefono: '7'.repeat(21) }, { motivo: 'x' }).commit())
  }
}

async function sembrarFichaTel(id) {
  const ficha = {
    ...CIUDADANO_BASE,
    ...FICHA_TEL,
    keyAtus: id,
    docNorm: id.replace(/^TEL-/, ''),
    _rev: 1,
    _auditId: `ciudadanos__${id}__1`,
  }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'ciudadanos', id), ficha)
  })
  return ficha
}

/** La bitácora queda atada al agente que la registra. */
async function testGestionesAtadasAlAgente() {
  await seedStaff('gest-vent', ['VENTANILLA'], 'agente01@mtps.gob.sv')
  await seedStaff('gest-audit', ['AUDITOR'], 'agente02@mtps.gob.sv')

  const vent = ctxStaff('gest-vent', 'agente01@mtps.gob.sv')
  const audit = ctxStaff('gest-audit', 'agente02@mtps.gob.sv')

  const base = {
    keyAtus: 'DUI-009998887',
    tramiteCod: 'ORI_LABORAL',
    tramiteNombre: 'ORIENTACION LABORAL',
    registradoEn: '2026-07-29T12:05:00.000Z',
  }

  await assertSucceeds(
    addDoc(collection(db(vent), 'gestiones'), {
      ...base,
      agenteEmail: 'agente01@mtps.gob.sv',
    })
  )
  // No se puede firmar una gestión con el correo de otro agente.
  await assertFails(
    addDoc(collection(db(vent), 'gestiones'), {
      ...base,
      agenteEmail: 'agente05@mtps.gob.sv',
    })
  )
  await assertFails(
    addDoc(collection(db(audit), 'gestiones'), {
      ...base,
      agenteEmail: 'agente02@mtps.gob.sv',
    })
  )
}

/** Auditor y Comunicaciones no pueden alterar las métricas del día. */
async function testMetricsDailyNiegaLectores() {
  await seedStaff('met-audit', ['AUDITOR'], 'agente01@mtps.gob.sv')
  await seedStaff('met-com', ['ADMIN_COMUNICACION'], 'agente02@mtps.gob.sv')

  const payload = {
    sedeId: 'sede-centro',
    fecha: '2026-07-29',
    porCola: {},
    porAgente: {},
    reencoladosA: {},
    version: 1,
    actualizadoEn: '2026-07-29T12:00:00.000Z',
  }

  for (const [uid, email] of [
    ['met-audit', 'agente01@mtps.gob.sv'],
    ['met-com', 'agente02@mtps.gob.sv'],
  ]) {
    const ctx = ctxStaff(uid, email)
    await assertSucceeds(getDoc(doc(db(ctx), 'metricsDaily/sede-centro_2026-07-29')))
    await assertFails(setDoc(doc(db(ctx), 'metricsDaily/sede-centro_2026-07-29'), payload))
  }
}

/** La auditoría es append-only y queda atada al autor. */
async function testAuditLogAppendOnly() {
  await seedStaff('audit-actor', ['ADMIN'], 'agente01@mtps.gob.sv')
  const actor = ctxStaff('audit-actor', 'agente01@mtps.gob.sv')

  await assertFails(
    addDoc(collection(db(actor), 'auditLog'), {
      ts: '2026-07-29T12:00:00.000Z',
      actorEmail: 'agente01@mtps.gob.sv',
      modulo: 'atus',
      accion: 'crear',
      entidad: 'ciudadanos',
      entidadId: 'DUI-009998887',
      detalle: 'ANA PEREZ',
    })
  )
  await assertFails(
    addDoc(collection(db(actor), 'auditLog'), {
      ts: '2026-07-29T12:00:00.000Z',
      actorEmail: 'agente05@mtps.gob.sv',
      modulo: 'atus',
      accion: 'crear',
      entidad: 'ciudadanos',
      entidadId: 'DUI-009998887',
      detalle: 'suplantacion',
    })
  )
}

async function testF0SegAlcanceYAuditoria() {
  await seedStaff('sede-admin', ['ADMIN_SEDE'], 'agente06@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  await seedStaff('nacional', ['ADMIN'], 'agente04@mtps.gob.sv')
  const sedeAdmin = ctxStaff('sede-admin', 'agente06@mtps.gob.sv')
  const nacional = ctxStaff('nacional', 'agente04@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'turnos/T-SEDE'), { ...TURNO_BASE, turnoId: 'T-SEDE', sedeId: 'sede-centro' })
    await setDoc(doc(db(ctx), 'turnos/T-OTRA'), { ...TURNO_BASE, turnoId: 'T-OTRA', sedeId: 'sede-otra' })
  })
  await assertSucceeds(getDoc(doc(db(sedeAdmin), 'turnos/T-SEDE')))
  await assertFails(getDoc(doc(db(sedeAdmin), 'turnos/T-OTRA')))
  await assertFails(getDocs(collection(db(sedeAdmin), 'turnos')))
  await assertSucceeds(getDoc(doc(db(nacional), 'turnos/T-OTRA')))
  await assertFails(
    loteCrearAuditado(db(sedeAdmin), 'listasMaestras', 'X', { nombre: 'no' }, 'sede-admin', 'agente06@mtps.gob.sv')
  )
  await assertSucceeds(
    loteCrearAuditado(db(sedeAdmin), 'sedes', 'sede-centro', { sedeId: 'sede-centro', nombre: 'Centro' }, 'sede-admin', 'agente06@mtps.gob.sv')
  )
  await assertFails(
    loteCrearAuditado(db(sedeAdmin), 'sedes', 'sede-otra', { sedeId: 'sede-otra', nombre: 'Otra' }, 'sede-admin', 'agente06@mtps.gob.sv')
  )
  await assertSucceeds(
    loteCrearAuditado(
      db(nacional),
      'orgUnidades',
      'unidad-ticket-ok',
      { nombre: 'Nacional', tipo: 'DIRECCION' },
      'nacional',
      'agente04@mtps.gob.sv',
    ),
  )
  await assertFails(
    loteCrearAuditado(
      db(nacional),
      'orgUnidades',
      'unidad-ticket-malo',
      { nombre: 'Mala', tipo: 'DIRECCION' },
      'nacional',
      'agente04@mtps.gob.sv',
      'SIAC-2026-13-0001',
    ),
  )
  await assertFails(setDoc(doc(db(nacional), 'users/nacional'), { roles: ['ROOT'] }, { merge: true }))
  await assertFails(setDoc(doc(db(nacional), 'userInvites/agente08@mtps.gob.sv'), { email: 'agente08@mtps.gob.sv', roles: ['VENTANILLA'] }))
  await assertFails(setDoc(doc(db(nacional), 'sicapOutbox/e1'), { eventId: 'e1' }))
  await assertFails(
    updateDoc(doc(db(sedeAdmin), 'turnos/T-SEDE'), { estado: 'LLAMADO' })
  )
}

/** #24: la transacción de registrarGestion lee un id libre antes de crear; ADMIN_SEDE puro debe poder. */
async function testGestionAdminSedePuroTransaccion() {
  await seedStaff('gest-sede', ['ADMIN_SEDE'], 'agente06@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  const sede = ctxStaff('gest-sede', 'agente06@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'gestiones/G_PROPIA'), { keyAtus: 'DUI-000000000', tramiteCod: 'X', sedeId: 'sede-centro', registradoEn: '2026-10-19T15:00:00.000Z', agenteEmail: 'a@dominio.test' })
    await setDoc(doc(db(ctx), 'gestiones/G_AJENA'), { keyAtus: 'DUI-000000000', tramiteCod: 'X', sedeId: 'sede-otra', registradoEn: '2026-10-19T15:00:00.000Z', agenteEmail: 'a@dominio.test' })
  })
  const nueva = doc(db(sede), 'gestiones/G_NUEVA')
  await assertSucceeds(
    runTransaction(db(sede), async (tx) => {
      const previo = await tx.get(nueva)
      if (previo.exists()) throw new Error('ya existe')
      tx.set(nueva, {
        keyAtus: 'DUI-000000000',
        tramiteCod: 'CONSULTA',
        sedeId: 'sede-centro',
        registradoEn: '2026-10-19T16:00:00.000Z',
        agenteEmail: 'agente06@mtps.gob.sv',
      })
    })
  )
  await assertSucceeds(getDoc(doc(db(sede), 'gestiones/G_PROPIA')))
  // E2 no acota por sede (ADMIN_SEDE lee todo con isStaff); el alcance es propio de E4.
  if (!ES_E2) {
    await assertFails(getDoc(doc(db(sede), 'gestiones/G_AJENA')))
    await assertFails(getDocs(collection(db(sede), 'gestiones')))
    await assertFails(
      getDocs(query(collection(db(sede), 'gestiones'), where('sedeId', '==', 'sede-otra')))
    )
  }
}

/** Consulta de gestiones por usuario: jefatura y supervisión CC leen con igualdad exacta; el resto no. */
async function testConsultaGestionesUsuarioSoloJefaturaSupervision() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'gestiones/CG-1'), {
      origen: 'CALLCENTER',
      keyAtus: 'TEL-70001234',
      tramiteCod: 'CONSULTA',
      telefonoLlamada: '70001234',
      correoRemitenteNotify: 'ciudadano@example.com',
      casoId: 'CC_ABC12345678',
      sedeId: 'sede-centro',
      registradoEn: '2026-12-01T15:00:00.000Z',
      agenteEmail: 'agente01@mtps.gob.sv',
    })
  })
  const col = (c) => collection(db(c), 'gestiones')
  const consultas = (c) => [
    query(col(c), where('origen', '==', 'CALLCENTER'), where('keyAtus', '==', 'TEL-70001234'), orderBy('registradoEn', 'desc'), limit(50)),
    query(col(c), where('telefonoLlamada', 'in', ['70001234', '50370001234']), orderBy('registradoEn', 'desc'), limit(50)),
    query(col(c), where('correoRemitenteNotify', '==', 'ciudadano@example.com'), orderBy('registradoEn', 'desc'), limit(50)),
    query(col(c), where('casoId', '==', 'CC_ABC12345678'), limit(50)),
    query(col(c), where('origen', '==', 'CALLCENTER'), where('agenteEmail', '==', 'agente01@mtps.gob.sv'), orderBy('registradoEn', 'desc'), limit(50)),
  ]
  const permitidos = [
    ['cg-root', ['ROOT'], 'agente01@mtps.gob.sv'],
    ['cg-admin', ['ADMIN'], 'agente09@mtps.gob.sv'],
    ['cg-jefe', ['JEFE_CC'], 'agente07@mtps.gob.sv'],
    ['cg-sup', ['SUPERVISOR_CC'], 'agente11@mtps.gob.sv'],
  ]
  for (const [uid, roles, email] of permitidos) {
    await seedStaff(uid, roles, email)
    const ctx = ctxStaff(uid, email)
    for (const q of consultas(ctx)) {
      const snap = await assertSucceeds(getDocs(q))
      if (snap.size !== 1) throw new Error(`consulta de gestiones: se esperaba 1 y llegaron ${snap.size}`)
    }
  }
  // Sin sesión, sin rol de personal o con correo ajeno al dominio: sin lectura.
  await seedStaff('cg-sinrol', ['CIUDADANO'], 'agente12@mtps.gob.sv')
  for (const q of consultas(ctxStaff('cg-sinrol', 'agente12@mtps.gob.sv'))) await assertFails(getDocs(q))
  await seedStaff('cg-ajeno', ['JEFE_CC'], 'jefe@dominio.test')
  for (const q of consultas(ctxStaff('cg-ajeno', 'jefe@dominio.test'))) await assertFails(getDocs(q))
  for (const q of consultas(testEnv.unauthenticatedContext())) await assertFails(getDocs(q))
}

/**
 * /ranking-cc: el ranking del día lee la colección "gestiones" por fechaSv (no existe una colección
 * gestionesDiaCc). Agente CC, supervisión, jefatura, ADMIN y ROOT leen; sin sesión, sin rol, con ficha
 * inactiva o con correo ajeno al dominio no.
 */
async function testRankingCcLecturaPorRol() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'gestiones/RK-1'), {
      origen: 'CALLCENTER',
      keyAtus: 'TEL-70001234',
      tramiteCod: 'CONSULTA',
      sedeId: 'sede-centro',
      fechaSv: '2026-12-15',
      registradoEn: '2026-12-15T15:00:00.000Z',
      agenteEmail: 'agente02@mtps.gob.sv',
      agenteNombre: 'Agente Dos',
    })
  })
  const hoy = (c) => query(collection(db(c), 'gestiones'), where('fechaSv', '==', '2026-12-15'))
  const permitidos = [
    ['rk-agente', ['AGENTE_CC'], 'agente01@mtps.gob.sv'],
    ['rk-sup', ['SUPERVISOR_CC'], 'agente11@mtps.gob.sv'],
    ['rk-jefe', ['JEFE_CC'], 'agente07@mtps.gob.sv'],
    ['rk-admin', ['ADMIN'], 'agente09@mtps.gob.sv'],
    ['rk-root', ['ROOT'], 'agente05@mtps.gob.sv'],
  ]
  for (const [uid, roles, email] of permitidos) {
    await seedStaff(uid, roles, email)
    const snap = await assertSucceeds(getDocs(hoy(ctxStaff(uid, email))))
    if (snap.size !== 1) throw new Error('ranking-cc: se esperaba 1 gestión y llegaron ' + snap.size)
  }
  // El agente CC no puede borrar gestiones (solo ROOT). La vista /ranking-cc no escribe nada.
  const agente = ctxStaff('rk-agente', 'agente01@mtps.gob.sv')
  await assertFails(deleteDoc(doc(db(agente), 'gestiones/RK-1')))
  // Sin sesión, sin rol de personal, ficha inactiva o correo ajeno al dominio: sin lectura.
  await assertFails(getDocs(hoy(testEnv.unauthenticatedContext())))
  await seedStaff('rk-sinrol', ['CIUDADANO'], 'agente12@mtps.gob.sv')
  await assertFails(getDocs(hoy(ctxStaff('rk-sinrol', 'agente12@mtps.gob.sv'))))
  await seedStaff('rk-ajeno', ['AGENTE_CC'], 'agente@dominio.test')
  await assertFails(getDocs(hoy(ctxStaff('rk-ajeno', 'agente@dominio.test'))))
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/rk-inactivo'), {
      uid: 'rk-inactivo',
      email: 'agente13@mtps.gob.sv',
      activo: false,
      roles: ['AGENTE_CC'],
      sedeIds: [],
      unidadIds: [],
    })
  })
  await assertFails(getDocs(hoy(ctxStaff('rk-inactivo', 'agente13@mtps.gob.sv'))))
}

/** F7: la consulta del reporte Atención al Usuario respeta rol y sede. */
async function testF7ReporteAtencionUsuario() {
  await seedStaff('f7-sede', ['ADMIN_SEDE'], 'agente05@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  await seedStaff('f7-sup', ['SUPERVISOR'], 'agente18@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  await seedStaff('f7-nac', ['ADMIN'], 'agente09@mtps.gob.sv')
  const sede = ctxStaff('f7-sede', 'agente05@mtps.gob.sv')
  const sup = ctxStaff('f7-sup', 'agente18@mtps.gob.sv')
  const nac = ctxStaff('f7-nac', 'agente09@mtps.gob.sv')
  const anon = testEnv.unauthenticatedContext()
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const base = { keyAtus: 'DUI-000000000', tramiteCod: 'CONSULTA', agenteEmail: 'agente33@mtps.gob.sv' }
    await setDoc(doc(db(ctx), 'gestiones/F7-A'), { ...base, sedeId: 'sede-centro', registradoEn: '2026-10-19T15:00:00.000Z' })
    await setDoc(doc(db(ctx), 'gestiones/F7-B'), { ...base, sedeId: 'sede-otra', registradoEn: '2026-10-19T16:00:00.000Z' })
    await setDoc(doc(db(ctx), 'metricsDaily/sede-centro_2026-10-19'), { sedeId: 'sede-centro', fecha: '2026-10-19', porCola: {} })
    await setDoc(doc(db(ctx), 'ciudadanos/DUI-000000000'), { keyAtus: 'DUI-000000000', tipoDoc: 'DUI-' })
  })
  const consulta = (c, sedeId) =>
    getDocs(
      query(
        collection(db(c), 'gestiones'),
        where('sedeId', '==', sedeId),
        where('registradoEn', '>=', '2026-10-19T06:00:00.000Z'),
        where('registradoEn', '<', '2026-10-20T06:00:00.000Z'),
        orderBy('registradoEn', 'asc')
      )
    )
  const r = await assertSucceeds(consulta(sede, 'sede-centro'))
  if (r.size !== 1) throw new Error('F7: la consulta de sede debe devolver 1 gestión')
  if (!ES_E2) await assertFails(consulta(sede, 'sede-otra'))
  await assertSucceeds(consulta(sup, 'sede-otra'))
  await assertSucceeds(consulta(nac, 'sede-otra'))
  await assertFails(consulta(anon, 'sede-centro'))
  await assertSucceeds(getDoc(doc(db(sede), 'metricsDaily/sede-centro_2026-10-19')))
  await assertSucceeds(getDoc(doc(db(sede), 'ciudadanos/DUI-000000000')))
  await assertFails(setDoc(doc(db(sede), 'gestiones/F7-X'), { keyAtus: 'DUI-000000000', sedeId: 'sede-centro' }))
}

function loteCrearAuditado(firestore, coleccion, id, datos, uid, email, ticket = 'SIAC-2026-10-0001') {
  const auditId = `${coleccion}__${id}__1`
  const cuerpo = {
    ...datos,
    _rev: 1,
    _auditId: auditId,
    updatedBy: email.toLowerCase(),
    updatedAt: serverTimestamp(),
  }
  const batch = writeBatch(firestore)
  batch.set(doc(firestore, coleccion, id), cuerpo)
  batch.set(doc(firestore, 'auditLog', auditId), {
    ts: serverTimestamp(),
    actorUid: uid,
    actorEmail: email.toLowerCase(),
    coleccion,
    docId: id,
    rev: 1,
    accion: 'crear',
    antes: null,
    despues: { ...cuerpo, updatedAt: serverTimestamp() },
    motivo: 'prueba',
    ticket,
    origen: 'web',
  })
  return batch.commit()
}

async function testF0SegGestionHistorial() {
  await seedStaff('agente-cc', ['AGENTE_CC'], 'agente01@mtps.gob.sv')
  const cc = ctxStaff('agente-cc', 'agente01@mtps.gob.sv')
  const antes = {
    gestionId: 'G-1',
    origen: 'CALLCENTER',
    agenteEmail: 'agente01@mtps.gob.sv',
    estado: 'ABIERTA',
    keyAtus: 'DUI-1',
  }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'gestiones/G-1'), antes)
  })
  const patch = {
    estado: 'CERRADA',
    actualizadoEn: '2026-10-23T12:00:00.000Z',
    actualizadoPor: 'agente01@mtps.gob.sv',
    _rev: 1,
    _histId: 'gestiones__G-1__1',
  }
  const despues = { ...antes, ...patch }
  const batch = writeBatch(db(cc))
  batch.update(doc(db(cc), 'gestiones/G-1'), patch)
  batch.set(doc(db(cc), 'gestiones/G-1/historial/1'), {
    rev: 1,
    ts: serverTimestamp(),
    actorUid: 'agente-cc',
    actorEmail: 'agente01@mtps.gob.sv',
    accion: 'actualizar',
    antes,
    despues,
  })
  await assertSucceeds(batch.commit())
  await assertFails(updateDoc(doc(db(cc), 'gestiones/G-1'), { comentarioUsuario: 'fuera', _rev: 2, _histId: 'gestiones__G-1__2' }))
  await assertFails(updateDoc(doc(db(cc), 'gestiones/G-1/historial/1'), { rev: 9 }))
}

function kbFichaBase(servicioId, direccionId, extra = {}) {
  return {
    servicioId,
    nombre: 'Aguinaldo',
    direccionId,
    sedeCasaId: 'SS-CENTRAL',
    estado: 'BORRADOR',
    visibilidadDefault: 'INTERNO',
    canales: ['TELEFONO'],
    version: 1,
    ...extra,
  }
}

/** F8.2: EDITOR_DG escribe su Dirección; no la ajena. ADMIN_SEDE no toca la ficha. */
async function testKbFichasAlcanceDireccion() {
  await seedStaff('kb-ed', ['EDITOR_DG'], 'agente01@mtps.gob.sv', { unidadIds: ['DIR-DGT'] })
  await seedStaff('kb-ed2', ['EDITOR_DG'], 'agente01@mtps.gob.sv', { unidadIds: ['DIR-DGIT'] })
  await seedStaff('kb-rev', ['REVISOR_DG'], 'agente01@mtps.gob.sv', { unidadIds: ['DIR-DGT'] })
  await seedStaff('kb-sede', ['ADMIN_SEDE'], 'agente01@mtps.gob.sv', {
    sedeIds: ['SS-SANTA-ANA'],
  })
  await seedStaff('kb-cc', ['AGENTE_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('kb-adm', ['ADMIN'], 'agente01@mtps.gob.sv')

  const ed = ctxStaff('kb-ed', 'agente01@mtps.gob.sv')
  const ed2 = ctxStaff('kb-ed2', 'agente01@mtps.gob.sv')
  const rev = ctxStaff('kb-rev', 'agente01@mtps.gob.sv')
  const sede = ctxStaff('kb-sede', 'agente01@mtps.gob.sv')
  const cc = ctxStaff('kb-cc', 'agente01@mtps.gob.sv')
  const adm = ctxStaff('kb-adm', 'agente01@mtps.gob.sv')

  await assertSucceeds(
    setDoc(doc(db(ed), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT'))
  )
  await assertFails(
    setDoc(doc(db(ed), 'kbFichas/SRV-INSP'), kbFichaBase('SRV-INSP', 'DIR-DGIT'))
  )
  await assertSucceeds(getDoc(doc(db(ed), 'kbFichas/SRV-AGUI')))
  await assertSucceeds(getDoc(doc(db(rev), 'kbFichas/SRV-AGUI')))
  await assertFails(
    setDoc(doc(db(rev), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { nombre: 'X' }))
  )
  await assertFails(getDoc(doc(db(ed2), 'kbFichas/SRV-AGUI')))
  await assertFails(
    setDoc(doc(db(sede), 'kbFichas/SRV-AGUI2'), kbFichaBase('SRV-AGUI2', 'DIR-DGT'))
  )
  await assertFails(getDoc(doc(db(cc), 'kbFichas/SRV-AGUI')))

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'kbPublicado/SRV-AGUI'), {
      servicioId: 'SRV-AGUI',
      nombre: 'Aguinaldo',
      direccionId: 'DIR-DGT',
      version: 1,
      publicadoAt: '2026-08-18T00:00:00.000Z',
    })
  })
  await assertSucceeds(getDoc(doc(db(cc), 'kbPublicado/SRV-AGUI')))
  await assertFails(
    setDoc(doc(db(cc), 'kbPublicado/SRV-AGUI'), { servicioId: 'SRV-AGUI', nombre: 'Hack' })
  )

  await assertSucceeds(
    setDoc(doc(db(sede), 'ofertaSede/SS-SANTA-ANA_SRV-AGUI'), {
      sedeId: 'SS-SANTA-ANA',
      servicioId: 'SRV-AGUI',
      direccionId: 'DIR-DGT',
      activo: true,
    })
  )
  await assertFails(
    setDoc(doc(db(sede), 'ofertaSede/SS-CENTRAL_SRV-AGUI'), {
      sedeId: 'SS-CENTRAL',
      servicioId: 'SRV-AGUI',
      direccionId: 'DIR-DGT',
      activo: true,
    })
  )
  await assertFails(
    setDoc(doc(db(ed), 'ofertaSede/SS-CENTRAL_SRV-AGUI'), {
      sedeId: 'SS-CENTRAL',
      servicioId: 'SRV-AGUI',
      direccionId: 'DIR-DGT',
      activo: true,
    })
  )
  await assertSucceeds(
    setDoc(doc(db(sede), 'enlaceSedeDir/SS-SANTA-ANA_DIR-DGT'), {
      sedeId: 'SS-SANTA-ANA',
      direccionId: 'DIR-DGT',
      enlaceNombre: 'Enlace DGT Santa Ana',
      telefono: '2440-0000',
      celular: '',
      correo: 'agente01@mtps.gob.sv',
      extension: '123',
      activo: true,
    })
  )
  await assertFails(
    setDoc(doc(db(sede), 'enlaceSedeDir/SS-CENTRAL_DIR-DGT'), {
      sedeId: 'SS-CENTRAL',
      direccionId: 'DIR-DGT',
      enlaceNombre: 'Hack',
      activo: true,
    })
  )
  await assertFails(
    setDoc(doc(db(ed), 'enlaceSedeDir/SS-CENTRAL_DIR-DGT'), {
      sedeId: 'SS-CENTRAL',
      direccionId: 'DIR-DGT',
      enlaceNombre: 'Editor no es encargado',
      activo: true,
    })
  )
  await assertSucceeds(
    setDoc(doc(db(adm), 'kbFichas/SRV-NAC'), kbFichaBase('SRV-NAC', 'DIR-DGIT'))
  )

  await assertSucceeds(
    setDoc(doc(db(ed), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { estado: 'EN_REVISION' }))
  )
  await assertFails(
    setDoc(doc(db(ed), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { estado: 'VIGENTE' }))
  )
  await assertSucceeds(
    setDoc(doc(db(rev), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { estado: 'APROBADO' }))
  )
  await assertSucceeds(
    setDoc(doc(db(rev), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { estado: 'VIGENTE' }))
  )
  await assertSucceeds(
    setDoc(doc(db(rev), 'kbPublicado/SRV-AGUI'), {
      servicioId: 'SRV-AGUI',
      nombre: 'Aguinaldo',
      direccionId: 'DIR-DGT',
      version: 1,
      publicadoAt: '2026-08-18T00:00:00.000Z',
    })
  )
  await assertFails(
    setDoc(doc(db(ed), 'kbPublicado/SRV-HACK'), {
      servicioId: 'SRV-HACK',
      nombre: 'Hack',
      direccionId: 'DIR-DGT',
      version: 1,
    })
  )
  await assertSucceeds(
    setDoc(doc(db(ed), 'kbFichas/SRV-AGUI'), kbFichaBase('SRV-AGUI', 'DIR-DGT', { estado: 'BORRADOR', version: 2 }))
  )
}

/** CC es staff: lee padrón, escribe ciudadanos (captura 130) y gestiones CALLCENTER; no ATUS ni turnos. */
async function testAgenteCcEsStaffSinOperar() {
  await seedStaff('cc-agent', ['AGENTE_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('cc-vent', ['VENTANILLA'], 'agente02@mtps.gob.sv')

  const cc = ctxStaff('cc-agent', 'agente01@mtps.gob.sv')
  const vent = ctxStaff('cc-vent', 'agente02@mtps.gob.sv')

  await assertSucceeds(
    loteFicha(db(vent), { uid: 'cc-vent', email: 'agente02@mtps.gob.sv' }, 'DUI-CC0000001', null, {
      docNorm: 'CC0000001',
    }).commit()
  )
  await assertSucceeds(getDoc(doc(db(cc), 'ciudadanos/DUI-CC0000001')))
  // Captura CC: alta de padrón permitida (canOperarCC · escritorio 130), con auditLog en el mismo lote.
  await assertSucceeds(
    loteFicha(db(cc), { uid: 'cc-agent', email: 'agente01@mtps.gob.sv' }, 'DUI-CC0000002', null, {
      docNorm: 'CC0000002',
    }).commit()
  )
  await assertFails(
    setDoc(doc(db(cc), 'ciudadanos/DUI-CC0000003'), {
      ...CIUDADANO_BASE,
      keyAtus: 'DUI-CC0000003',
      docNorm: 'CC0000003',
    })
  )
  // Forma ATUS: denegada a AGENTE_CC
  await assertFails(
    addDoc(collection(db(cc), 'gestiones'), {
      keyAtus: 'DUI-CC0000001',
      tramiteCod: 'ORI_LABORAL',
      tramiteNombre: 'ORIENTACION LABORAL',
      registradoEn: '2026-07-29T12:05:00.000Z',
      agenteEmail: 'agente01@mtps.gob.sv',
    })
  )
  // Forma CALLCENTER: permitida
  await assertSucceeds(
    addDoc(collection(db(cc), 'gestiones'), {
      origen: 'CALLCENTER',
      keyAtus: 'DUI-CC0000001',
      canal: 'LLAMADA ENTRANTE',
      tipoServicio: 'ASESORIA',
      tramiteCod: 'ASESORIA',
      tramiteNombre: 'ASESORIA',
      estado: 'ABIERTA',
      comentarioUsuario: 'Consulta laboral',
      respuestaColaborador: 'Orientado',
      registradoEn: '2026-07-29T12:05:00.000Z',
      agenteEmail: 'agente01@mtps.gob.sv',
    })
  )
}

/** Tiempo de captura CC: campos opcionales, pero con tipo correcto si vienen. */
async function testGestionCcTiempoCaptura() {
  await seedStaff('cc-tiempo', ['AGENTE_CC'], 'agente41@mtps.gob.sv')
  const cc = ctxStaff('cc-tiempo', 'agente41@mtps.gob.sv')
  const base = {
    origen: 'CALLCENTER',
    keyAtus: 'DUI-CC0000041',
    canal: 'LLAMADA ENTRANTE',
    tipoServicio: 'ASESORIA',
    tramiteCod: 'ASESORIA',
    tramiteNombre: 'ASESORIA',
    estado: 'CERRADA',
    comentarioUsuario: 'Consulta laboral',
    respuestaColaborador: 'Orientado',
    registradoEn: '2026-12-08T18:10:00.000Z',
    agenteEmail: 'agente41@mtps.gob.sv',
  }
  const col = collection(db(cc), 'gestiones')
  // Sin campos (gestión antigua o captura sin medición): permitida.
  await assertSucceeds(addDoc(col, base))
  // Con los tres campos válidos (incluye 0 y más de 7 minutos).
  await assertSucceeds(
    addDoc(col, {
      ...base,
      inicioCapturaEn: '2026-12-08T18:03:00.000Z',
      finCapturaEn: '2026-12-08T18:10:00.000Z',
      duracionCapturaSeg: 420,
    })
  )
  await assertSucceeds(addDoc(col, { ...base, duracionCapturaSeg: 0 }))
  await assertSucceeds(addDoc(col, { ...base, duracionCapturaSeg: 1830.5 }))
  // Tipos inválidos o negativos: denegado.
  await assertFails(addDoc(col, { ...base, duracionCapturaSeg: -1 }))
  await assertFails(addDoc(col, { ...base, duracionCapturaSeg: '420' }))
  await assertFails(addDoc(col, { ...base, inicioCapturaEn: 123 }))
  await assertFails(addDoc(col, { ...base, finCapturaEn: true }))
  await assertFails(addDoc(col, { ...base, inicioCapturaEn: 'x'.repeat(41) }))
}

async function testCcBuzonDiaAperturaCongelada() {
  await seedStaff('cc-mail', ['CORREO_CC'], 'agente01@mtps.gob.sv')
  const cc = ctxStaff('cc-mail', 'agente01@mtps.gob.sv')
  const cero = { total: 0, asesoria: 0, buzon: 0 }
  const carga = { total: 3, asesoria: 2, buzon: 1 }
  const base = {
    fecha: '2026-08-31',
    acarreo: cero,
    nuevos: carga,
    carga,
    gestionados: cero,
    pendientes: carga,
    abiertoEn: '2026-08-31T13:00:00.000Z',
    abiertoPor: 'agente01@mtps.gob.sv',
  }
  await assertSucceeds(setDoc(doc(db(cc), 'ccBuzonDia/2026-08-31'), base))
  await assertSucceeds(
    updateDoc(doc(db(cc), 'ccBuzonDia/2026-08-31'), {
      gestionados: { total: 1, asesoria: 1, buzon: 0 },
      pendientes: { total: 2, asesoria: 1, buzon: 1 },
      actualizadoEn: '2026-08-31T14:00:00.000Z',
    })
  )
  await assertFails(
    updateDoc(doc(db(cc), 'ccBuzonDia/2026-08-31'), {
      carga: { total: 9, asesoria: 9, buzon: 9 },
    })
  )
}

/** manualesTecnicos: solo ROOT con correo verificado. El cliente no escribe. */
async function testManualesTecnicosSoloRoot() {
  await seedStaff('root-man', ['ROOT'], 'agente01@mtps.gob.sv')
  await seedStaff('agente-man', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  await seedStaff('admin-man', ['ADMIN'], 'agente05@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'manualesTecnicos/demo'), {
      slug: 'demo',
      titulo: 'Demo',
      ruta: 'demo.md',
      cuerpo: 'texto',
    })
  })
  const root = ctxStaff('root-man', 'agente01@mtps.gob.sv')
  const agente = ctxStaff('agente-man', 'agente02@mtps.gob.sv')
  const admin = ctxStaff('admin-man', 'agente05@mtps.gob.sv')
  const anon = testEnv.unauthenticatedContext()
  await assertSucceeds(getDoc(doc(db(root), 'manualesTecnicos/demo')))
  await assertFails(getDoc(doc(db(agente), 'manualesTecnicos/demo')))
  await assertFails(getDoc(doc(db(admin), 'manualesTecnicos/demo')))
  await assertFails(getDoc(doc(db(anon), 'manualesTecnicos/demo')))
  await assertFails(setDoc(doc(db(root), 'manualesTecnicos/demo'), { cuerpo: 'x' }))
}

/** ROOT sin email_verified no lee manuales técnicos. */
async function testManualesTecnicosRootSinCorreoVerificado() {
  await seedStaff('root-noverif', ['ROOT'], 'agente01@mtps.gob.sv')
  await seedStaff('root-sinclaim', ['ROOT'], 'agente01@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'manualesTecnicos/demo-noverif'), {
      slug: 'demo-noverif',
      titulo: 'Demo',
      ruta: 'demo.md',
      cuerpo: 'texto',
    })
  })
  const sinVerificar = testEnv.authenticatedContext('root-noverif', {
    email: 'agente01@mtps.gob.sv',
    email_verified: false,
  })
  const sinClaim = testEnv.authenticatedContext('root-sinclaim', {
    email: 'agente01@mtps.gob.sv',
  })
  await assertFails(getDoc(doc(db(sinVerificar), 'manualesTecnicos/demo-noverif')))
  await assertFails(getDoc(doc(db(sinClaim), 'manualesTecnicos/demo-noverif')))
}

/** La variante E2 que se publica como rollback conserva el acceso de ROOT a los manuales. */
async function testManualesTecnicosEnReglasE2() {
  const rulesE2 = readFileSync(resolve(process.cwd(), 'firestore.rules.e2'), 'utf8')
  const env = await initializeTestEnvironment({
    projectId: 'siac-rules-e2',
    firestore: { rules: rulesE2 },
  })
  try {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const base = { activo: true, sedeIds: ['sede-centro'], unidadIds: [] }
      await setDoc(doc(ctx.firestore(), 'users/root-e2'), {
        ...base,
        uid: 'root-e2',
        email: 'agente01@mtps.gob.sv',
        roles: ['ROOT'],
      })
      await setDoc(doc(ctx.firestore(), 'users/agente-e2'), {
        ...base,
        uid: 'agente-e2',
        email: 'agente02@mtps.gob.sv',
        roles: ['AGENTE_CC'],
      })
      await setDoc(doc(ctx.firestore(), 'manualesTecnicos/demo-e2'), {
        slug: 'demo-e2',
        titulo: 'Demo',
        ruta: 'demo.md',
        cuerpo: 'texto',
      })
    })
    const root = env.authenticatedContext('root-e2', {
      email: 'agente01@mtps.gob.sv',
      email_verified: true,
    })
    const agente = env.authenticatedContext('agente-e2', {
      email: 'agente02@mtps.gob.sv',
      email_verified: true,
    })
    const sinVerificar = env.authenticatedContext('root-e2', {
      email: 'agente01@mtps.gob.sv',
      email_verified: false,
    })
    await assertSucceeds(getDoc(doc(root.firestore(), 'manualesTecnicos/demo-e2')))
    await assertFails(getDoc(doc(agente.firestore(), 'manualesTecnicos/demo-e2')))
    await assertFails(getDoc(doc(sinVerificar.firestore(), 'manualesTecnicos/demo-e2')))
    await assertFails(setDoc(doc(root.firestore(), 'manualesTecnicos/demo-e2'), { cuerpo: 'x' }))
  } finally {
    await env.cleanup()
  }
}

async function testRevisionPr16() {
  await seedStaff('admin-pr16', ['ADMIN'], 'agente04@mtps.gob.sv')
  await seedStaff('root-pr16', ['ROOT'], 'agente01@mtps.gob.sv')
  await seedStaff('sede-pr16', ['ADMIN_SEDE'], 'agente06@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  await seedStaff('editor-pr16', ['EDITOR_DG'], 'agente07@mtps.gob.sv', { unidadIds: ['dir-pr16'] })
  const admin = ctxStaff('admin-pr16', 'agente04@mtps.gob.sv')
  const root = ctxStaff('root-pr16', 'agente01@mtps.gob.sv')
  const sede = ctxStaff('sede-pr16', 'agente06@mtps.gob.sv')
  const editor = ctxStaff('editor-pr16', 'agente07@mtps.gob.sv')

  await assertFails(setDoc(doc(db(admin), 'auditLog/sedes__sede-sola__1'), {
    ts: serverTimestamp(),
    actorUid: 'admin-pr16',
    actorEmail: 'agente04@mtps.gob.sv',
    coleccion: 'sedes',
    docId: 'sede-sola',
    rev: 1,
    accion: 'crear',
    antes: null,
    despues: { nombre: 'Sola', _rev: 1, _auditId: 'sedes__sede-sola__1' },
    motivo: 'prueba',
    ticket: 'SIAC-2026-10-0001',
    origen: 'web',
  }))

  const futuro = { nombre: 'Futuro', _rev: 1, _auditId: 'sedes__sede-futuro__5', updatedBy: 'agente04@mtps.gob.sv' }
  const loteFuturo = writeBatch(db(admin))
  loteFuturo.set(doc(db(admin), 'sedes/sede-futuro'), futuro)
  loteFuturo.set(doc(db(admin), 'auditLog/sedes__sede-futuro__5'), {
    ts: serverTimestamp(),
    actorUid: 'admin-pr16',
    actorEmail: 'agente04@mtps.gob.sv',
    coleccion: 'sedes',
    docId: 'sede-futuro',
    rev: 5,
    accion: 'crear',
    antes: null,
    despues: futuro,
    motivo: 'prueba',
    ticket: 'SIAC-2026-10-0001',
    origen: 'web',
  })
  await assertFails(loteFuturo.commit())

  await assertFails(updateDoc(doc(db(root), 'users/root-pr16'), { roles: ['ADMIN'] }))

  const antes = { nombre: 'Borrar', _rev: 1 }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'sedes/sede-borrar'), antes)
    await setDoc(doc(db(ctx), 'orgUnidades/dir-pr16'), { tipo: 'DIRECCION', nombre: 'Direccion', activo: true })
    await setDoc(doc(db(ctx), 'colaState/sede-otra_cola-a'), {
      sedeId: 'sede-otra',
      colaId: 'cola-a',
      fecha: '2026-10-23',
      secuencia: 1,
      version: 1,
      espera: [],
      atendidosRecientes: [],
      llamando: null,
    })
    await setDoc(doc(db(ctx), 'turnos/T-OTRA'), { ...TURNO_BASE, turnoId: 'T-OTRA', sedeId: 'sede-otra', historial: {} })
    await setDoc(doc(db(ctx), 'turnos/T-PROPIA'), { ...TURNO_BASE, turnoId: 'T-PROPIA', sedeId: 'sede-centro', historial: {} })
  })
  const baja = writeBatch(db(admin))
  baja.delete(doc(db(admin), 'sedes/sede-borrar'))
  baja.set(doc(db(admin), 'auditLog/sedes__sede-borrar__2'), {
    ts: serverTimestamp(),
    actorUid: 'admin-pr16',
    actorEmail: 'agente04@mtps.gob.sv',
    coleccion: 'sedes',
    docId: 'sede-borrar',
    rev: 2,
    accion: 'eliminar',
    antes,
    despues: null,
    motivo: 'prueba',
    ticket: 'SIAC-2026-10-0001',
    origen: 'web',
  })
  await assertSucceeds(baja.commit())

  await assertFails(updateDoc(doc(db(sede), 'colaState/sede-otra_cola-a'), { secuencia: 2 }))
  const prevTurno = { ...TURNO_BASE, turnoId: 'T-OTRA', sedeId: 'sede-otra', historial: {} }
  await assertFails(updateDoc(
    doc(db(sede), 'turnos/T-OTRA'),
    parcheTurnoConHistorial(prevTurno, { estado: 'LLAMADO' }, 'sede-pr16', 'agente06@mtps.gob.sv')
  ))
  const prevPropia = { ...TURNO_BASE, turnoId: 'T-PROPIA', sedeId: 'sede-centro', historial: {} }
  await assertFails(updateDoc(
    doc(db(sede), 'turnos/T-PROPIA'),
    parcheTurnoConHistorial(prevPropia, { estado: 'LLAMADO' }, 'sede-pr16', 'agente05@mtps.gob.sv')
  ))

  await assertSucceeds(setDoc(doc(db(editor), 'orgUnidades/jef-pr16'), {
    tipo: 'JEFATURA',
    parentId: 'dir-pr16',
    nombre: 'Jefatura',
    activo: true,
  }))
  await assertFails(setDoc(doc(db(editor), 'orgUnidades/jef-rev'), {
    tipo: 'JEFATURA',
    parentId: 'dir-pr16',
    nombre: 'Jefatura',
    activo: true,
    _rev: 1,
  }))
}

// Endurecimientos de F0-SEG que E2 (instantánea previa) no lleva a propósito: alcance de ADMIN_SEDE
// por sede, auditLog estricto, historial de turnos y reglas de alertas/fichas de nivel.
const E4_SOLO = new Set([
  'testNivelPuestoTrasFichaDenegado',
  'testBorrarFichaCompletadaAtDenegado',
  'testBorrarAlertaRequireAckDirectorDenegado',
  'testRequireAckDebeSerBool',
  'testAuditLogAppendOnly',
  'testF0SegAlcanceYAuditoria',
  'testRevisionPr16',
  'testF0SegGestionHistorial',
])

/**
 * Blindaje de `excedeCantidad`: toda alta de pausa que cuenta va en lote con su conteo diario
 * (`pausasConteoCantidad/{id}`), igual que hace la app.
 */
async function crearPausaConConteo(ctx, col, id, data) {
  const d = db(ctx)
  const cc = col === 'ccLlamadasDia'
  const area = cc ? 'CC' : data.area
  const clave = cc ? String(data.agenteEmail).toLowerCase() : data.uid
  const tipo = cc ? data.pausaTipo : data.tipo
  const cid = cc
    ? `CC_${data.fecha}_${clave}_${tipo}`
    : `${area}_${data.fecha}_${clave}_${tipo}`
  const cref = doc(d, `pausasConteoCantidad/${cid}`)
  const prev = await getDoc(cref)
  const ids = prev.exists() && Array.isArray(prev.data().ids) ? prev.data().ids : []
  const lote = writeBatch(d)
  lote.set(doc(d, `${col}/${id}`), data)
  const cuenta = data.authEstado !== 'RECHAZADA' && data.authEstado !== 'CANCELADA' && data.impuesta !== true
  if (cuenta && !ids.includes(id)) {
    lote.set(cref, { area, fecha: data.fecha, clave, tipo, ids: [...ids, id], ultimaPausaId: id })
  }
  return lote.commit()
}

/** Cancelación / rechazo de una pausa contada: sale del conteo en el mismo lote. */
async function actualizarPausaQuitandoConteo(ctx, col, id, patch) {
  const d = db(ctx)
  const snap = await getDoc(doc(d, `${col}/${id}`))
  const data = snap.data()
  const cc = col === 'ccLlamadasDia'
  const area = cc ? 'CC' : data.area
  const clave = cc ? String(data.agenteEmail).toLowerCase() : data.uid
  const tipo = cc ? data.pausaTipo : data.tipo
  const cid = cc
    ? `CC_${data.fecha}_${clave}_${tipo}`
    : `${area}_${data.fecha}_${clave}_${tipo}`
  const cref = doc(d, `pausasConteoCantidad/${cid}`)
  const prev = await getDoc(cref)
  const lote = writeBatch(d)
  lote.update(doc(d, `${col}/${id}`), patch)
  if (prev.exists() && Array.isArray(prev.data().ids) && prev.data().ids.includes(id)) {
    lote.set(cref, { ...prev.data(), ids: prev.data().ids.filter((x) => x !== id), ultimaPausaId: id })
  }
  return lote.commit()
}

async function testPausaDescansoAutorizacion() {
  await seedStaff('pa-ag', ['AGENTE_CC'], 'agente04@mtps.gob.sv')
  await seedStaff('pa-ag2', ['AGENTE_CC'], 'agente05@mtps.gob.sv')
  await seedStaff('pa-sup', ['SUPERVISOR_CC'], 'agente06@mtps.gob.sv')
  const ag = ctxStaff('pa-ag', 'agente04@mtps.gob.sv')
  const sup = ctxStaff('pa-sup', 'agente06@mtps.gob.sv')
  const ahora = '2026-12-03T15:00:00.000Z'
  const base = (id) => ({
    fecha: '2026-12-03',
    agenteEmail: 'agente04@mtps.gob.sv',
    telefono: 'PAUSA:DESCANSO',
    startedAt: ahora,
    estadoLlamada: 'CONTESTADA',
    registroTipo: 'PAUSA_CC',
    pausaTipo: 'DESCANSO',
    endedAt: null,
    actualizadoEn: ahora,
    id,
  })
  const ref = (c, id) => doc(db(c), `ccLlamadasDia/${id}`)

  // El agente NO puede iniciar Descanso directo ni autoautorizarse al crear.
  await assertFails(setDoc(ref(ag, 'pa-directo'), base('pa-directo')))
  await assertFails(
    setDoc(ref(ag, 'pa-auto'), {
      ...base('pa-auto'),
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente04@mtps.gob.sv',
    })
  )
  // Solicitud PENDIENTE sí.
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pa-1', {
      ...base('pa-1'),
      authEstado: 'PENDIENTE',
      solicitadoEn: ahora,
      autorizadoPorEmail: null,
      autorizadoEn: null,
    })
  )
  // El agente no puede autorizarse ni cambiar la hora de inicio de la solicitud.
  await assertFails(
    updateDoc(ref(ag, 'pa-1'), {
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente04@mtps.gob.sv',
    })
  )
  await assertFails(updateDoc(ref(ag, 'pa-1'), { startedAt: '2026-12-03T15:30:00.000Z' }))
  // Otro agente tampoco.
  const ag2 = ctxStaff('pa-ag2', 'agente05@mtps.gob.sv')
  await assertFails(updateDoc(ref(ag2, 'pa-1'), { authEstado: 'AUTORIZADA' }))
  // El supervisor autoriza dejando su correo; no puede firmar con el correo de otro.
  await assertFails(
    updateDoc(ref(sup, 'pa-1'), {
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente07@mtps.gob.sv',
    })
  )
  await assertSucceeds(
    updateDoc(ref(sup, 'pa-1'), {
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente06@mtps.gob.sv',
      autorizadoEn: ahora,
      startedAt: ahora,
    })
  )
  // Una vez autorizada el agente sí puede finalizarla (campos de cierre) sin tocar la autorización.
  await assertSucceeds(updateDoc(ref(ag, 'pa-1'), { endedAt: ahora, duracionSeg: 60 }))
  await assertFails(updateDoc(ref(ag, 'pa-1'), { authEstado: 'RECHAZADA' }))

  // El agente puede cancelar su propia solicitud pendiente; el supervisor puede rechazar otra.
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pa-2', {
      ...base('pa-2'),
      authEstado: 'PENDIENTE',
      autorizadoPorEmail: null,
    })
  )
  await assertSucceeds(
    actualizarPausaQuitandoConteo(ag, 'ccLlamadasDia', 'pa-2', { authEstado: 'CANCELADA', endedAt: ahora, duracionSeg: 0 })
  )
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pa-3', {
      ...base('pa-3'),
      authEstado: 'PENDIENTE',
      autorizadoPorEmail: null,
    })
  )
  await assertSucceeds(
    actualizarPausaQuitandoConteo(sup, 'ccLlamadasDia', 'pa-3', {
      authEstado: 'RECHAZADA',
      autorizadoPorEmail: 'agente06@mtps.gob.sv',
      endedAt: ahora,
    })
  )
  // Un supervisor puede iniciar su propio Descanso ya autorizado por él mismo.
  await assertSucceeds(
    crearPausaConConteo(sup, 'ccLlamadasDia', 'pa-sup', {
      ...base('pa-sup'),
      agenteEmail: 'agente06@mtps.gob.sv',
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente06@mtps.gob.sv',
    })
  )
  // Otros tipos de pausa siguen iniciando al instante.
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pa-bano', {
      ...base('pa-bano'),
      pausaTipo: 'BANO',
      telefono: 'PAUSA:BANO',
    })
  )

  // Campanita / Supervisión: la consulta de pausas abiertas del día (endedAt == null)
  // es legible para supervisor, jefe y también para el agente (isStaff). Anónimo no.
  await seedStaff('pa-jefe', ['JEFE_CC'], 'agente07@mtps.gob.sv')
  const jefe = ctxStaff('pa-jefe', 'agente07@mtps.gob.sv')
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pa-campana', {
      ...base('pa-campana'),
      authEstado: 'PENDIENTE',
      solicitadoEn: ahora,
      autorizadoPorEmail: null,
      autorizadoEn: null,
    })
  )
  const qAbiertas = (c) =>
    getDocs(
      query(
        collection(db(c), 'ccLlamadasDia'),
        where('fecha', '==', '2026-12-03'),
        where('endedAt', '==', null)
      )
    )
  await assertSucceeds(qAbiertas(sup))
  await assertSucceeds(qAbiertas(jefe))
  await assertSucceeds(qAbiertas(ag))
  await assertSucceeds(getDoc(ref(sup, 'pa-campana')))
  const anon = testEnv.unauthenticatedContext()
  await assertFails(qAbiertas(anon))
  await assertFails(getDoc(ref(anon, 'pa-campana')))
}


async function testAgenteLeeSusPausasCc() {
  await seedStaff('mp-ag', ['AGENTE_CC'], 'agente08@mtps.gob.sv')
  const ag = ctxStaff('mp-ag', 'agente08@mtps.gob.sv')
  const ahora = '2026-12-03T15:00:00.000Z'
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'mp-bano', {
      fecha: '2026-12-03',
      agenteEmail: 'agente08@mtps.gob.sv',
      telefono: 'PAUSA:BANO',
      startedAt: ahora,
      estadoLlamada: 'CONTESTADA',
      registroTipo: 'PAUSA_CC',
      pausaTipo: 'BANO',
      endedAt: '2026-12-03T15:06:00.000Z',
      duracionSeg: 360,
      actualizadoEn: ahora,
    })
  )
  // Lectura propia (get y list por fecha + agenteEmail), la consulta del modal «Mis pausas».
  await assertSucceeds(getDoc(doc(db(ag), 'ccLlamadasDia/mp-bano')))
  const snap = await assertSucceeds(
    getDocs(
      query(
        collection(db(ag), 'ccLlamadasDia'),
        where('fecha', '==', '2026-12-03'),
        where('agenteEmail', '==', 'agente08@mtps.gob.sv')
      )
    )
  )
  if (!snap.docs.some((d) => d.id === 'mp-bano')) {
    throw new Error('El agente no obtuvo su propia pausa al listar por fecha y correo')
  }
}


// ── Administrador de pausas ──────────────────────────────────────────────

const CFG_PAUSAS_CC = {
  area: 'CC',
  tipos: [{ codigo: 'DESCANSO', label: 'Descanso', activo: true }, { codigo: 'BANO', label: 'Baño', activo: true }],
  // El administrador pide autorización también para Baño y quita a SUPERVISOR_CC de quienes autorizan.
  tiposAutorizacion: ['DESCANSO', 'BANO'],
  autorizanRoles: ['ROOT', 'ADMIN', 'JEFE_CC'],
  alertaExcesoMin: 2,
}

/** Escribe configPausas/{area} como lo hace la app: E4 en lote con auditLog; E2 directo. */
async function escribirConfigPausas(ctx, uid, email, area, data, rev = 1) {
  if (ES_E2) return setDoc(doc(db(ctx), `configPausas/${area}`), data)
  const auditId = `configPausas__${area}__${rev}`
  const cuerpo = { ...data, _rev: rev, _auditId: auditId, updatedBy: email, updatedAt: serverTimestamp() }
  const lote = writeBatch(db(ctx))
  lote.set(doc(db(ctx), `configPausas/${area}`), cuerpo)
  lote.set(doc(db(ctx), `auditLog/${auditId}`), {
    ts: serverTimestamp(),
    actorUid: uid,
    actorEmail: email,
    coleccion: 'configPausas',
    docId: area,
    rev,
    accion: 'crear',
    antes: null,
    despues: cuerpo,
    motivo: 'Administrador de pausas: prueba',
    ticket: 'SIAC-2026-12-0001',
    origen: 'web',
  })
  return lote.commit()
}

async function testAdminPausasConfig() {
  await seedStaff('cp-jefe', ['JEFE_CC'], 'agente11@mtps.gob.sv')
  await seedStaff('cp-sup', ['SUPERVISOR_CC'], 'agente12@mtps.gob.sv')
  await seedStaff('cp-ag', ['AGENTE_CC'], 'agente13@mtps.gob.sv')
  await seedStaff('cp-vent', ['VENTANILLA'], 'agente14@mtps.gob.sv')
  const jefe = ctxStaff('cp-jefe', 'agente11@mtps.gob.sv')
  const sup = ctxStaff('cp-sup', 'agente12@mtps.gob.sv')
  const ag = ctxStaff('cp-ag', 'agente13@mtps.gob.sv')
  const vent = ctxStaff('cp-vent', 'agente14@mtps.gob.sv')

  // Supervisor y agente no editan; JEFE_CC no edita Ventanilla/Toma Turno.
  await assertFails(escribirConfigPausas(sup, 'cp-sup', 'agente12@mtps.gob.sv', 'CC', CFG_PAUSAS_CC))
  await assertFails(escribirConfigPausas(ag, 'cp-ag', 'agente13@mtps.gob.sv', 'CC', CFG_PAUSAS_CC))
  await assertFails(
    escribirConfigPausas(jefe, 'cp-jefe', 'agente11@mtps.gob.sv', 'VENTANILLA', {
      ...CFG_PAUSAS_CC,
      area: 'VENTANILLA',
      autorizanRoles: ['ROOT', 'SUPERVISOR'],
    })
  )
  // Roles fuera del área, sin ROOT o alerta inválida: rechazado.
  await assertFails(
    escribirConfigPausas(jefe, 'cp-jefe', 'agente11@mtps.gob.sv', 'CC', { ...CFG_PAUSAS_CC, autorizanRoles: ['ROOT', 'AGENTE_CC'] })
  )
  await assertFails(
    escribirConfigPausas(jefe, 'cp-jefe', 'agente11@mtps.gob.sv', 'CC', { ...CFG_PAUSAS_CC, autorizanRoles: ['ADMIN'] })
  )
  await assertFails(
    escribirConfigPausas(jefe, 'cp-jefe', 'agente11@mtps.gob.sv', 'CC', { ...CFG_PAUSAS_CC, alertaExcesoMin: 500 })
  )
  if (!ES_E2) {
    // E4: sin la entrada de auditLog en el mismo lote no se guarda.
    await assertFails(setDoc(doc(db(jefe), 'configPausas/CC'), CFG_PAUSAS_CC))
  }

  // Sin documento rige la fábrica: un supervisor CC autoriza Descanso.
  const ahora = '2026-12-04T15:00:00.000Z'
  const base = (id, tipo) => ({
    fecha: '2026-12-04',
    agenteEmail: 'agente13@mtps.gob.sv',
    telefono: `PAUSA:${tipo}`,
    startedAt: ahora,
    estadoLlamada: 'CONTESTADA',
    registroTipo: 'PAUSA_CC',
    pausaTipo: tipo,
    endedAt: null,
    actualizadoEn: ahora,
    id,
  })
  const ref = (c, id) => doc(db(c), `ccLlamadasDia/${id}`)
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'cp-1', { ...base('cp-1', 'DESCANSO'), authEstado: 'PENDIENTE', autorizadoPorEmail: null }))
  await assertSucceeds(
    updateDoc(ref(sup, 'cp-1'), { authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente12@mtps.gob.sv' })
  )
  // Baño sin documento inicia directo.
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'cp-b0', base('cp-b0', 'BANO')))

  // JEFE_CC guarda la config (auditada en E4).
  await assertSucceeds(escribirConfigPausas(jefe, 'cp-jefe', 'agente11@mtps.gob.sv', 'CC', CFG_PAUSAS_CC))
  await assertSucceeds(getDoc(doc(db(ag), 'configPausas/CC')))
  await assertSucceeds(getDoc(doc(db(vent), 'configPausas/CC')))

  // Ahora Baño exige solicitud PENDIENTE.
  await assertFails(setDoc(ref(ag, 'cp-b1'), base('cp-b1', 'BANO')))
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'cp-b2', { ...base('cp-b2', 'BANO'), authEstado: 'PENDIENTE', autorizadoPorEmail: null }))
  // SUPERVISOR_CC ya no autoriza (sí puede cerrar/cancelar); JEFE_CC sí autoriza.
  await assertFails(
    updateDoc(ref(sup, 'cp-b2'), { authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente12@mtps.gob.sv' })
  )
  await assertSucceeds(
    updateDoc(ref(jefe, 'cp-b2'), { authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente11@mtps.gob.sv' })
  )
  await assertSucceeds(
    updateDoc(ref(sup, 'cp-b2'), {
      endedAt: ahora,
      duracionSeg: 60,
      cerradoPorEmail: 'agente12@mtps.gob.sv',
      cierreForzado: true,
      cierreMotivo: 'Cierre de prueba',
    })
  )
  // Un supervisor que ya no autoriza no puede autoautorizarse.
  await assertFails(
    setDoc(ref(sup, 'cp-sup-auto'), {
      ...base('cp-sup-auto', 'DESCANSO'),
      agenteEmail: 'agente12@mtps.gob.sv',
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente12@mtps.gob.sv',
    })
  )
  // Una llamada normal (sin pausaTipo) no se ve afectada.
  await assertSucceeds(
    setDoc(ref(ag, 'cp-llamada'), {
      fecha: '2026-12-04',
      agenteEmail: 'agente13@mtps.gob.sv',
      telefono: '22220000',
      startedAt: ahora,
      estadoLlamada: 'CONTESTADA',
    })
  )
}

/**
 * Mantenimiento → Pausas: tiempo, cantidad (vacía = sin límite), modo (bolsa / por pausa) y qué pasa
 * al superar la cantidad. La config sigue siendo `configPausas/{area}` (mismas reglas, auditada en E4);
 * el registro de la pausa guarda `excedeCantidad` / `numeroDelDia` al crearla.
 */
async function testPausasCantidadExceso() {
  await seedStaff('pc-admin', ['ADMIN'], 'agente41@mtps.gob.sv')
  await seedStaff('pc-sup', ['SUPERVISOR'], 'agente42@mtps.gob.sv')
  await seedStaff('pc-ag', ['AGENTE_CC'], 'agente43@mtps.gob.sv')
  const admin = ctxStaff('pc-admin', 'agente41@mtps.gob.sv')
  const sup = ctxStaff('pc-sup', 'agente42@mtps.gob.sv')
  const ag = ctxStaff('pc-ag', 'agente43@mtps.gob.sv')

  const cfg = {
    area: 'TOMA_TURNO',
    tipos: [
      {
        codigo: 'BANO',
        label: 'Baño',
        duracionMaxMin: 7,
        maxPorDia: null,
        bolsaDiariaMin: null,
        alSuperarCantidad: 'BLOQUEAR',
        activo: true,
      },
      {
        codigo: 'DESCANSO',
        label: 'Descanso',
        duracionMaxMin: null,
        maxPorDia: 4,
        bolsaDiariaMin: 30,
        alSuperarCantidad: 'EXCESO',
        activo: true,
      },
    ],
    tiposAutorizacion: ['DESCANSO'],
    autorizanRoles: ['ROOT', 'ADMIN', 'SUPERVISOR'],
    alertaExcesoMin: 0,
  }
  // ADMIN edita todas las áreas; un supervisor no edita la configuración.
  await assertFails(escribirConfigPausas(sup, 'pc-sup', 'agente42@mtps.gob.sv', 'TOMA_TURNO', cfg))
  await assertSucceeds(escribirConfigPausas(admin, 'pc-admin', 'agente41@mtps.gob.sv', 'TOMA_TURNO', cfg))
  await assertSucceeds(getDoc(doc(db(ag), 'configPausas/TOMA_TURNO')))

  // La pausa se registra junto con su conteo diario. Aquí Clínica (CC) no marca exceso por cantidad,
  // así que la marca `excedeCantidad` no puede venir en true (lo cubre testBlindajeExcedeCantidad).
  const ahora = '2026-12-05T15:00:00.000Z'
  await assertSucceeds(
    crearPausaConConteo(ag, 'ccLlamadasDia', 'pc-exc-1', {
      fecha: '2026-12-05',
      agenteEmail: 'agente43@mtps.gob.sv',
      telefono: 'PAUSA:CLINICA',
      startedAt: ahora,
      estadoLlamada: 'CONTESTADA',
      registroTipo: 'PAUSA_CC',
      pausaTipo: 'CLINICA',
      endedAt: null,
      limiteMin: 7,
      maxPorDia: 3,
      numeroDelDia: 1,
      actualizadoEn: ahora,
    })
  )
  // Y la puede cerrar sin perder la marca.
  await assertSucceeds(
    updateDoc(doc(db(ag), 'ccLlamadasDia/pc-exc-1'), {
      endedAt: '2026-12-05T15:03:00.000Z',
      duracionSeg: 180,
      excedidoSeg: 0,
      actualizadoEn: '2026-12-05T15:03:00.000Z',
    })
  )
}

/**
 * Blindaje de la marca de exceso por cantidad (`excedeCantidad`).
 * Las reglas recalculan la marca con el conteo diario (`pausasConteoCantidad`) y la configuración:
 * el colaborador no puede ponerla si no corresponde, omitirla si corresponde, ni quitarla o alterarla
 * después. Supervisión / jefatura sí pueden corregirla.
 */
async function testBlindajeExcedeCantidad() {
  await seedStaff('bx-admin', ['ADMIN'], 'agente01@mtps.gob.sv')
  await seedStaff('bx-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  await seedStaff('bx-sup', ['SUPERVISOR_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('bx-jefe', ['JEFE_CC'], 'agente09@mtps.gob.sv')
  await seedStaff('bx-vent', ['VENTANILLA'], 'agente10@mtps.gob.sv')
  await seedStaff('bx-vsup', ['SUPERVISOR'], 'agente14@mtps.gob.sv')
  const admin = ctxStaff('bx-admin', 'agente01@mtps.gob.sv')
  const ag = ctxStaff('bx-ag', 'agente02@mtps.gob.sv')
  const sup = ctxStaff('bx-sup', 'agente03@mtps.gob.sv')
  const jefe = ctxStaff('bx-jefe', 'agente09@mtps.gob.sv')
  const vent = ctxStaff('bx-vent', 'agente10@mtps.gob.sv')
  const vsup = ctxStaff('bx-vsup', 'agente14@mtps.gob.sv')
  const ahora = '2026-12-09T15:00:00.000Z'
  const tipo = (codigo, maxPorDia, alSuperarCantidad) => ({
    codigo, label: codigo, duracionMaxMin: 7, maxPorDia, bolsaDiariaMin: null, alSuperarCantidad, activo: true,
  })
  const cfg = (area, autorizanRoles) => ({
    area,
    tipos: [tipo('CLINICA', 2, 'EXCESO'), tipo('BANO', 1, 'BLOQUEAR'), tipo('DESCANSO', null, 'EXCESO')],
    tiposAutorizacion: [],
    autorizanRoles,
    alertaExcesoMin: 0,
  })
  await assertSucceeds(escribirConfigPausas(admin, 'bx-admin', 'agente01@mtps.gob.sv', 'CC', cfg('CC', ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC']), 2))
  await assertSucceeds(escribirConfigPausas(admin, 'bx-admin', 'agente01@mtps.gob.sv', 'VENTANILLA', cfg('VENTANILLA', ['ROOT', 'ADMIN', 'SUPERVISOR']), 1))

  const ccPausa = (n, extra = {}) => ({
    fecha: '2026-12-09',
    agenteEmail: 'agente02@mtps.gob.sv',
    telefono: 'PAUSA:CLINICA',
    startedAt: ahora,
    estadoLlamada: 'CONTESTADA',
    registroTipo: 'PAUSA_CC',
    pausaTipo: 'CLINICA',
    endedAt: null,
    numeroDelDia: n,
    actualizadoEn: ahora,
    ...extra,
  })
  const cc = (id) => doc(db(ag), `ccLlamadasDia/${id}`)

  // La primera no supera la cantidad: no puede llevar la marca.
  await assertFails(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c1m', ccPausa(1, { excedeCantidad: true })))
  // 1 y 2 dentro del límite: sin marca.
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c1', ccPausa(1)))
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c2', ccPausa(2)))
  // Sin el conteo no se crea la pausa.
  await assertFails(setDoc(cc('bx-c3s'), ccPausa(3)))
  // 3 supera la cantidad (2): la marca es obligatoria.
  await assertFails(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c3n', ccPausa(3)))
  await assertFails(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c3f', ccPausa(3, { excedeCantidad: false })))
  await assertSucceeds(crearPausaConConteo(ag, 'ccLlamadasDia', 'bx-c3', ccPausa(3, { excedeCantidad: true })))

  // Después del alta el colaborador no puede quitar ni alterar la marca.
  await assertFails(updateDoc(cc('bx-c3'), { excedeCantidad: false }))
  await assertFails(updateDoc(cc('bx-c3'), { excedeCantidad: deleteField() }))
  await assertFails(updateDoc(doc(db(ag), 'ccLlamadasDia/bx-c3'), { endedAt: ahora, duracionSeg: 60, excedeCantidad: false }))
  // Ni ponerla en una pausa que no la lleva, ni cambiar tipo, fecha o número del día.
  await assertFails(updateDoc(cc('bx-c1'), { excedeCantidad: true }))
  await assertFails(updateDoc(cc('bx-c3'), { pausaTipo: 'BANO' }))
  await assertFails(updateDoc(cc('bx-c3'), { fecha: '2026-12-10' }))
  await assertFails(updateDoc(cc('bx-c3'), { numeroDelDia: 1 }))
  // Cerrar la pausa sin tocar la marca sí.
  await assertSucceeds(updateDoc(cc('bx-c3'), { endedAt: ahora, duracionSeg: 60, excedidoSeg: 0 }))

  // El colaborador no puede manipular el conteo directamente.
  const cid = 'CC_2026-12-09_' + 'agente02@mtps.gob.sv' + '_CLINICA'
  await assertFails(setDoc(doc(db(ag), `pausasConteoCantidad/${cid}`), { area: 'CC', fecha: '2026-12-09', clave: 'agente02@mtps.gob.sv', tipo: 'CLINICA', ids: [], ultimaPausaId: 'bx-c3' }))
  await assertFails(deleteDoc(doc(db(ag), `pausasConteoCantidad/${cid}`)))
  // Ni reiniciarlo agregando una pausa que ya estaba.
  await assertFails(
    writeBatch(db(ag)).set(doc(db(ag), `pausasConteoCantidad/${cid}`), { area: 'CC', fecha: '2026-12-09', clave: 'agente02@mtps.gob.sv', tipo: 'CLINICA', ids: ['bx-c3'], ultimaPausaId: 'bx-c3' }).commit()
  )
  // Otro colaborador no escribe el conteo ajeno.
  await assertFails(
    setDoc(doc(db(vent), `pausasConteoCantidad/${cid}`), { area: 'CC', fecha: '2026-12-09', clave: 'agente02@mtps.gob.sv', tipo: 'CLINICA', ids: [], ultimaPausaId: 'x' })
  )

  // Supervisión / jefatura sí pueden corregir la marca.
  await assertSucceeds(updateDoc(doc(db(sup), 'ccLlamadasDia/bx-c3'), { excedeCantidad: false }))
  await assertSucceeds(updateDoc(doc(db(jefe), 'ccLlamadasDia/bx-c3'), { excedeCantidad: true }))
  await assertSucceeds(updateDoc(doc(db(jefe), 'ccLlamadasDia/bx-c1'), { excedeCantidad: true }))
  // El propio colaborador no puede quitar la marca que puso jefatura.
  await assertFails(updateDoc(cc('bx-c1'), { excedeCantidad: deleteField() }))

  // Ventanilla: mismo blindaje.
  const vPausa = (n, extra = {}) => ({
    fecha: '2026-12-09',
    area: 'VENTANILLA',
    uid: 'bx-vent',
    email: 'agente10@mtps.gob.sv',
    sedeId: 'sede-centro',
    colaId: 'cola-a',
    puestoEtiqueta: 'Ventanilla 1',
    tipo: 'CLINICA',
    label: 'Clínica',
    startedAt: ahora,
    endedAt: null,
    limiteMin: 7,
    maxPorDia: 2,
    impuesta: false,
    actualizadoEn: ahora,
    numeroDelDia: n,
    ...extra,
  })
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'users/bx-vent'), { uid: 'bx-vent', email: 'agente10@mtps.gob.sv', activo: true, roles: ['VENTANILLA'], sedeIds: ['sede-centro'] })
    await setDoc(doc(db(ctx), 'users/bx-vsup'), { uid: 'bx-vsup', email: 'agente14@mtps.gob.sv', activo: true, roles: ['SUPERVISOR'], sedeIds: ['sede-centro'] })
  })
  await assertFails(crearPausaConConteo(vent, 'pausasPresencial', 'bx-v1m', vPausa(1, { excedeCantidad: true })))
  await assertSucceeds(crearPausaConConteo(vent, 'pausasPresencial', 'bx-v1', vPausa(1)))
  await assertSucceeds(crearPausaConConteo(vent, 'pausasPresencial', 'bx-v2', vPausa(2)))
  await assertFails(crearPausaConConteo(vent, 'pausasPresencial', 'bx-v3n', vPausa(3)))
  await assertSucceeds(crearPausaConConteo(vent, 'pausasPresencial', 'bx-v3', vPausa(3, { excedeCantidad: true })))
  const v = (c, id) => doc(db(c), `pausasPresencial/${id}`)
  await assertFails(updateDoc(v(vent, 'bx-v3'), { excedeCantidad: false }))
  await assertFails(updateDoc(v(vent, 'bx-v3'), { excedeCantidad: deleteField() }))
  await assertSucceeds(updateDoc(v(vent, 'bx-v3'), { endedAt: ahora, duracionSeg: 60, excedidoSeg: 0 }))
  await assertSucceeds(updateDoc(v(vsup, 'bx-v3'), { excedeCantidad: false }))
  await assertSucceeds(updateDoc(v(vsup, 'bx-v3'), { excedeCantidad: true }))
}

async function testPatronosCcRowId() {
  await seedStaff('pt-cc', ['AGENTE_CC'], 'agente31@mtps.gob.sv')
  await seedStaff('pt-vent', ['VENTANILLA'], 'agente32@mtps.gob.sv')
  const cc = ctxStaff('pt-cc', 'agente31@mtps.gob.sv')
  const vent = ctxStaff('pt-vent', 'agente32@mtps.gob.sv')
  const rid = '261204083015123482'
  const ref = (c, id) => doc(db(c), `ccPatronos/${id}`)
  // Solo razón social: sin NIT ni DUI.
  await assertSucceeds(
    setDoc(ref(cc, rid), { rowId: rid, nombre: 'TALLER DEMO', patrono: '', creadoEn: 'x' })
  )
  // Solo el nombre del dueño (queda como nombre).
  await assertSucceeds(
    setDoc(ref(cc, '261204083016999111'), {
      rowId: '261204083016999111',
      nombre: 'JUAN DEMO',
      nombreDueno: 'JUAN DEMO',
    })
  )
  // Actualizar el mismo ROWID (completar NIT/dirección después).
  await assertSucceeds(
    updateDoc(ref(cc, rid), { patrono: '0000-000000-000-0', direccion: 'CALLE 1' })
  )
  // El rowid no se puede cambiar ni el nombre quedar vacío.
  await assertFails(updateDoc(ref(cc, rid), { rowId: '261204083015123999' }))
  await assertFails(updateDoc(ref(cc, rid), { nombre: '' }))
  // Doc id inválido, o rowId distinto al id.
  await assertFails(setDoc(ref(cc, 'ABC'), { rowId: 'ABC', nombre: 'X' }))
  await assertFails(setDoc(ref(cc, '261204083017000001'), { rowId: '261204083017000002', nombre: 'X' }))
  // Sin nombre no se crea.
  await assertFails(setDoc(ref(cc, '261204083018000001'), { rowId: '261204083018000001', nombre: '' }))
  // Lectura staff; ventanilla no escribe.
  await assertSucceeds(getDoc(ref(vent, rid)))
  await assertFails(setDoc(ref(vent, '261204083019000001'), { rowId: '261204083019000001', nombre: 'X' }))
  // Nadie borra salvo ROOT.
  await assertFails(deleteDoc(ref(cc, rid)))
}

async function testPausasPresencial() {
  await seedStaff('pp-vent', ['VENTANILLA'], 'agente21@mtps.gob.sv')
  await seedStaff('pp-vent2', ['VENTANILLA'], 'agente22@mtps.gob.sv')
  await seedStaff('pp-sup', ['SUPERVISOR'], 'agente23@mtps.gob.sv')
  await seedStaff('pp-cc', ['AGENTE_CC'], 'agente24@mtps.gob.sv')
  const vent = ctxStaff('pp-vent', 'agente21@mtps.gob.sv')
  const vent2 = ctxStaff('pp-vent2', 'agente22@mtps.gob.sv')
  const sup = ctxStaff('pp-sup', 'agente23@mtps.gob.sv')
  const cc = ctxStaff('pp-cc', 'agente24@mtps.gob.sv')
  const ahora = '2026-12-04T15:00:00.000Z'
  const base = (tipo, extra = {}) => ({
    fecha: '2026-12-04',
    area: 'TOMA_TURNO',
    uid: 'pp-vent',
    email: 'agente21@mtps.gob.sv',
    sedeId: 'sede-centro',
    colaId: 'cola-a',
    puestoEtiqueta: 'Ventanilla 1',
    tipo,
    label: tipo,
    startedAt: ahora,
    endedAt: null,
    limiteMin: 7,
    maxPorDia: null,
    impuesta: false,
    actualizadoEn: ahora,
    ...extra,
  })
  const ref = (c, id) => doc(db(c), `pausasPresencial/${id}`)

  // Baño inicia directo; Descanso (fábrica) exige solicitud PENDIENTE.
  await assertSucceeds(crearPausaConConteo(vent, 'pausasPresencial', 'pp-bano', base('BANO')))
  await assertFails(setDoc(ref(vent, 'pp-desc-directo'), base('DESCANSO')))
  await assertSucceeds(
    crearPausaConConteo(vent, 'pausasPresencial', 'pp-desc', base('DESCANSO', { authEstado: 'PENDIENTE', autorizadoPorEmail: null }))
  )
  // No puede crear a nombre de otro, ni una impuesta, ni un agente CC sin rol de ventanilla.
  await assertFails(setDoc(ref(vent2, 'pp-ajena'), base('BANO')))
  await assertFails(setDoc(ref(vent, 'pp-imp-falsa'), base('IMPUESTA', { impuesta: true, impuestaPorEmail: 'agente21@mtps.gob.sv' })))
  await assertFails(setDoc(ref(cc, 'pp-cc'), base('BANO', { uid: 'pp-cc', email: 'agente24@mtps.gob.sv' })))

  // Lectura: el agente las suyas; otro agente no; Supervisión todas.
  await assertSucceeds(getDoc(ref(vent, 'pp-bano')))
  await assertFails(getDoc(ref(vent2, 'pp-bano')))
  await assertSucceeds(
    getDocs(query(collection(db(vent), 'pausasPresencial'), where('uid', '==', 'pp-vent'), where('fecha', '==', '2026-12-04')))
  )
  await assertSucceeds(
    getDocs(
      query(
        collection(db(sup), 'pausasPresencial'),
        where('fecha', '==', '2026-12-04'),
        where('endedAt', '==', null),
        where('area', '==', 'TOMA_TURNO'),
        where('sedeId', '==', 'sede-centro')
      )
    )
  )
  await assertFails(getDocs(query(collection(db(vent2), 'pausasPresencial'), where('fecha', '==', '2026-12-04'))))

  // El agente no se autoriza; Supervisión sí.
  await assertFails(updateDoc(ref(vent, 'pp-desc'), { authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente21@mtps.gob.sv' }))
  await assertSucceeds(
    updateDoc(ref(sup, 'pp-desc'), {
      authEstado: 'AUTORIZADA',
      autorizadoPorEmail: 'agente23@mtps.gob.sv',
      autorizadoEn: ahora,
      startedAt: ahora,
    })
  )
  // El agente cierra la suya, pero no cambia tipo ni hora de inicio.
  await assertFails(updateDoc(ref(vent, 'pp-bano'), { tipo: 'ALIMENTACION' }))
  await assertFails(updateDoc(ref(vent, 'pp-bano'), { startedAt: '2026-12-04T15:30:00.000Z' }))
  await assertSucceeds(updateDoc(ref(vent, 'pp-bano'), { endedAt: ahora, duracionSeg: 60, excedidoSeg: 0 }))
  // Cierre forzado con motivo por Supervisión.
  await assertSucceeds(
    updateDoc(ref(sup, 'pp-desc'), {
      endedAt: ahora,
      duracionSeg: 900,
      cerradoPorEmail: 'agente23@mtps.gob.sv',
      cierreForzado: true,
      cierreMotivo: 'Cierre de prueba',
    })
  )
  // Pausa impuesta: la crea Supervisión con su correo; el agente no la puede cerrar.
  await assertSucceeds(
    setDoc(ref(sup, 'pp-imp'), base('IMPUESTA', { impuesta: true, impuestaPorEmail: 'agente23@mtps.gob.sv', limiteMin: null }))
  )
  await assertFails(updateDoc(ref(vent, 'pp-imp'), { endedAt: ahora }))
  await assertSucceeds(updateDoc(ref(sup, 'pp-imp'), { endedAt: ahora, cerradoPorEmail: 'agente23@mtps.gob.sv' }))
  await assertFails(deleteDoc(ref(sup, 'pp-imp')))

  // Asignación: el agente solo cambia su disponibilidad y nunca levanta la pausa de Supervisión.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'agentAssignments/pp-vent'), {
      uid: 'pp-vent',
      sedeId: 'sede-centro',
      colaId: 'cola-a',
      puestoEtiqueta: 'Ventanilla 1',
      assignedByUid: 'pp-sup',
      assignedAt: ahora,
      revision: 1,
      disponibilidad: 'ACTIVO',
    })
  })
  const asig = (c) => doc(db(c), 'agentAssignments/pp-vent')
  const disp = (d, porUid) => ({
    disponibilidad: d,
    disponibilidadAt: ahora,
    disponibilidadPorUid: porUid,
    disponibilidadPorEmail: 'agente21@mtps.gob.sv',
    pausaPresencialId: d === 'PAUSADO' ? 'pp-bano' : '',
  })
  await assertSucceeds(updateDoc(asig(vent), disp('PAUSADO', 'pp-vent')))
  await assertSucceeds(updateDoc(asig(vent), disp('ACTIVO', 'pp-vent')))
  await assertFails(updateDoc(asig(vent), { puestoEtiqueta: 'Ventanilla 9' }))
  await assertFails(updateDoc(asig(vent2), disp('PAUSADO', 'pp-vent2')))
  await assertFails(updateDoc(asig(vent), disp('PAUSADO', 'pp-sup')))
  await assertSucceeds(
    updateDoc(asig(sup), {
      disponibilidad: 'PAUSADO',
      disponibilidadAt: ahora,
      disponibilidadPorUid: 'pp-sup',
      assignedByUid: 'pp-sup',
    })
  )
  await assertFails(updateDoc(asig(vent), disp('ACTIVO', 'pp-vent')))
  await assertFails(updateDoc(asig(vent), disp('PAUSADO', 'pp-vent')))
}

async function testPausasAuditoria() {
  await seedStaff('pa2-sup', ['SUPERVISOR_CC'], 'agente31@mtps.gob.sv')
  await seedStaff('pa2-ag', ['AGENTE_CC'], 'agente32@mtps.gob.sv')
  await seedStaff('pa2-psup', ['SUPERVISOR'], 'agente33@mtps.gob.sv')
  const sup = ctxStaff('pa2-sup', 'agente31@mtps.gob.sv')
  const ag = ctxStaff('pa2-ag', 'agente32@mtps.gob.sv')
  const psup = ctxStaff('pa2-psup', 'agente33@mtps.gob.sv')
  const ev = (uid, email, extra = {}) => ({
    area: 'CC',
    accion: 'CIERRE_FORZADO',
    actorUid: uid,
    actorEmail: email,
    ts: serverTimestamp(),
    tsIso: '2026-12-04T15:00:00.000Z',
    motivo: 'Se quedó abierta',
    agenteEmail: 'agente32@mtps.gob.sv',
    ...extra,
  })
  const ref = (c, id) => doc(db(c), `pausasAuditoria/${id}`)
  await assertSucceeds(setDoc(ref(sup, 'CC_1733324400000_abc123'), ev('pa2-sup', 'agente31@mtps.gob.sv')))
  await assertSucceeds(
    setDoc(ref(psup, 'TOMA_TURNO_1733324400001_abc124'), ev('pa2-psup', 'agente33@mtps.gob.sv', { area: 'TOMA_TURNO', accion: 'IMPUESTA_INICIO', sedeId: 'sede-centro' }))
  )
  // Agente no escribe ni lee; nadie edita ni borra; no se firma con otra identidad.
  await assertFails(setDoc(ref(ag, 'CC_1733324400002_abc125'), ev('pa2-ag', 'agente32@mtps.gob.sv')))
  await assertFails(setDoc(ref(sup, 'CC_1733324400003_abc126'), ev('pa2-ag', 'agente32@mtps.gob.sv')))
  await assertFails(setDoc(ref(sup, 'CC_1733324400004_abc127'), ev('pa2-sup', 'agente31@mtps.gob.sv', { accion: 'OTRA' })))
  await assertFails(setDoc(ref(sup, 'otro-id'), ev('pa2-sup', 'agente31@mtps.gob.sv')))
  await assertFails(updateDoc(ref(sup, 'CC_1733324400000_abc123'), { motivo: 'x' }))
  await assertFails(deleteDoc(ref(sup, 'CC_1733324400000_abc123')))
  await assertSucceeds(
    getDocs(query(collection(db(sup), 'pausasAuditoria'), where('area', '==', 'CC'), orderBy('ts', 'desc')))
  )
  await assertFails(getDocs(query(collection(db(ag), 'pausasAuditoria'), where('area', '==', 'CC'))))
}

async function testPausasSeparacionOficinas() {
  await seedStaff('sp-sup1', ['SUPERVISOR'], 'agente41@mtps.gob.sv', { sedeIds: ['sede-centro'] })
  await seedStaff('sp-sup2', ['SUPERVISOR'], 'agente42@mtps.gob.sv', { sedeIds: ['sede-norte'] })
  await seedStaff('sp-admin', ['ADMIN'], 'agente43@mtps.gob.sv', { sedeIds: [] })
  await seedStaff('sp-ccsup', ['SUPERVISOR_CC'], 'agente44@mtps.gob.sv')
  await seedStaff('sp-asede', ['ADMIN_SEDE'], 'agente45@mtps.gob.sv', { sedeIds: ['sede-norte'] })
  const sup1 = ctxStaff('sp-sup1', 'agente41@mtps.gob.sv')
  const sup2 = ctxStaff('sp-sup2', 'agente42@mtps.gob.sv')
  const admin = ctxStaff('sp-admin', 'agente43@mtps.gob.sv')
  const ccsup = ctxStaff('sp-ccsup', 'agente44@mtps.gob.sv')
  const asede = ctxStaff('sp-asede', 'agente45@mtps.gob.sv')
  const ahora = '2026-12-04T15:00:00.000Z'
  const pausa = (area, sedeId, extra = {}) => ({
    fecha: '2026-12-04',
    area,
    uid: 'x-agente',
    email: 'agente50@mtps.gob.sv',
    sedeId,
    colaId: 'cola-a',
    puestoEtiqueta: 'V1',
    tipo: 'BANO',
    label: 'Baño',
    startedAt: ahora,
    endedAt: null,
    limiteMin: 7,
    maxPorDia: null,
    impuesta: false,
    actualizadoEn: ahora,
    ...extra,
  })
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'pausasPresencial/sp-v-centro'), pausa('VENTANILLA', 'sede-centro'))
    await setDoc(doc(db(ctx), 'pausasPresencial/sp-t-centro'), pausa('TOMA_TURNO', 'sede-centro'))
    await setDoc(doc(db(ctx), 'pausasPresencial/sp-v-norte'), pausa('VENTANILLA', 'sede-norte'))
  })
  const q = (c, area, sede) =>
    getDocs(
      query(
        collection(db(c), 'pausasPresencial'),
        where('fecha', '==', '2026-12-04'),
        where('endedAt', '==', null),
        where('area', '==', area),
        ...(sede ? [where('sedeId', '==', sede)] : [])
      )
    )
  // Cada supervisor solo lee su oficina; sin filtro de sede, o con otra sede, se rechaza.
  const s1 = await assertSucceeds(q(sup1, 'VENTANILLA', 'sede-centro'))
  if (s1.docs.map((d) => d.id).join() !== 'sp-v-centro') throw new Error('sup1 debe ver solo Ventanilla de su sede')
  await assertFails(q(sup1, 'VENTANILLA', 'sede-norte'))
  await assertFails(q(sup1, 'VENTANILLA', null))
  await assertSucceeds(q(sup2, 'VENTANILLA', 'sede-norte'))
  await assertFails(q(sup2, 'TOMA_TURNO', 'sede-centro'))
  await assertSucceeds(q(asede, 'VENTANILLA', 'sede-norte'))
  await assertFails(q(asede, 'VENTANILLA', 'sede-centro'))
  await assertFails(getDoc(doc(db(sup1), 'pausasPresencial/sp-v-norte')))
  // ROOT/ADMIN: todas las sedes.
  const todas = await assertSucceeds(q(admin, 'VENTANILLA', null))
  if (todas.size !== 2) throw new Error('ADMIN debe ver Ventanilla de todas las sedes')
  await assertSucceeds(q(admin, 'TOMA_TURNO', 'sede-centro'))
  // Un supervisor CC no lee pausas presenciales.
  await assertFails(q(ccsup, 'VENTANILLA', 'sede-centro'))
  // Cierre forzado / impuesta solo en su oficina.
  await assertSucceeds(
    updateDoc(doc(db(sup1), 'pausasPresencial/sp-v-centro'), {
      endedAt: ahora, duracionSeg: 60, cerradoPorEmail: 'agente41@mtps.gob.sv', cierreForzado: true, cierreMotivo: 'Prueba de cierre',
    })
  )
  await assertFails(updateDoc(doc(db(sup1), 'pausasPresencial/sp-v-norte'), { endedAt: ahora, duracionSeg: 60 }))
  await assertFails(
    setDoc(doc(db(sup1), 'pausasPresencial/sp-imp-ajena'), pausa('VENTANILLA', 'sede-norte', { tipo: 'IMPUESTA', impuesta: true, impuestaPorEmail: 'agente41@mtps.gob.sv' }))
  )
  await assertSucceeds(
    setDoc(doc(db(sup1), 'pausasPresencial/sp-imp-propia'), pausa('VENTANILLA', 'sede-centro', { tipo: 'IMPUESTA', impuesta: true, impuestaPorEmail: 'agente41@mtps.gob.sv' }))
  )

  // Auditoría: por área y por sede.
  const ev = (uid, email, area, sedeId, extra = {}) => ({
    area,
    accion: 'CIERRE_FORZADO',
    actorUid: uid,
    actorEmail: email,
    ts: serverTimestamp(),
    tsIso: ahora,
    motivo: 'Prueba de auditoría',
    ...(sedeId ? { sedeId } : {}),
    ...extra,
  })
  const aref = (c, id) => doc(db(c), `pausasAuditoria/${id}`)
  await assertSucceeds(setDoc(aref(sup1, 'VENTANILLA_1733324400100_aaa111'), ev('sp-sup1', 'agente41@mtps.gob.sv', 'VENTANILLA', 'sede-centro')))
  await assertSucceeds(setDoc(aref(sup2, 'VENTANILLA_1733324400101_aaa112'), ev('sp-sup2', 'agente42@mtps.gob.sv', 'VENTANILLA', 'sede-norte')))
  // Sin sede o con la sede de otra oficina: rechazado. Y un supervisor presencial no escribe en CC.
  await assertFails(setDoc(aref(sup1, 'VENTANILLA_1733324400102_aaa113'), ev('sp-sup1', 'agente41@mtps.gob.sv', 'VENTANILLA', null)))
  await assertFails(setDoc(aref(sup1, 'VENTANILLA_1733324400103_aaa114'), ev('sp-sup1', 'agente41@mtps.gob.sv', 'VENTANILLA', 'sede-norte')))
  await assertFails(setDoc(aref(sup1, 'CC_1733324400104_aaa115'), ev('sp-sup1', 'agente41@mtps.gob.sv', 'CC', null)))
  await assertSucceeds(setDoc(aref(ccsup, 'CC_1733324400105_aaa116'), ev('sp-ccsup', 'agente44@mtps.gob.sv', 'CC', null)))
  await assertFails(setDoc(aref(ccsup, 'VENTANILLA_1733324400106_aaa117'), ev('sp-ccsup', 'agente44@mtps.gob.sv', 'VENTANILLA', 'sede-centro')))
  // Evento global de configuración (solo editores ROOT/ADMIN) legible por todas las oficinas.
  await assertSucceeds(
    setDoc(aref(admin, 'TOMA_TURNO_1733324400107_aaa118'), ev('sp-admin', 'agente43@mtps.gob.sv', 'TOMA_TURNO', '*', { accion: 'CONFIG' }))
  )
  await assertFails(
    setDoc(aref(sup1, 'TOMA_TURNO_1733324400108_aaa119'), ev('sp-sup1', 'agente41@mtps.gob.sv', 'TOMA_TURNO', '*', { accion: 'CONFIG' }))
  )
  const qa = (c, area, sede) =>
    getDocs(
      query(
        collection(db(c), 'pausasAuditoria'),
        where('area', '==', area),
        ...(sede ? [where('sedeId', '==', sede)] : []),
        orderBy('ts', 'desc')
      )
    )
  const a1 = await assertSucceeds(qa(sup1, 'VENTANILLA', 'sede-centro'))
  if (a1.docs.map((d) => d.id).join() !== 'VENTANILLA_1733324400100_aaa111') throw new Error('sup1 debe ver solo su sede en Auditoría')
  await assertFails(qa(sup1, 'VENTANILLA', 'sede-norte'))
  await assertFails(qa(sup1, 'VENTANILLA', null))
  await assertSucceeds(qa(sup1, 'TOMA_TURNO', '*'))
  await assertSucceeds(qa(admin, 'VENTANILLA', null))
  await assertFails(qa(sup1, 'CC', null))
  await assertSucceeds(qa(ccsup, 'CC', null))
  await assertFails(qa(ccsup, 'VENTANILLA', 'sede-centro'))
}


async function testCapturasPlantaEscritorUnico() {
  await seedStaff('cap-pl-sup', ['SUPERVISOR_CC'], 'agente41@mtps.gob.sv')
  await seedStaff('cap-pl-jefe', ['JEFE_CC'], 'agente42@mtps.gob.sv')
  await seedStaff('cap-pl-ag', ['AGENTE_CC'], 'agente43@mtps.gob.sv')
  const sup = db(ctxStaff('cap-pl-sup', 'agente41@mtps.gob.sv'))
  const jefe = db(ctxStaff('cap-pl-jefe', 'agente42@mtps.gob.sv'))
  const ag = db(ctxStaff('cap-pl-ag', 'agente43@mtps.gob.sv'))
  const id = '2026-12-08_0745'
  const reserva = (email) => ({
    fecha: '2026-12-08',
    bucket: '0745',
    hora: '07:45',
    estado: 'reservado',
    capturadoPor: email,
    sesionId: 's-1',
    reservadoEn: serverTimestamp(),
  })
  // Colaborador nunca captura planta
  await assertFails(setDoc(doc(ag, 'ccDesempenoCapturas', id), reserva('agente43@mtps.gob.sv')))
  await assertFails(
    setDoc(doc(ag, 'ccDesempenoDia', '2026-12-08'), {
      fecha: '2026-12-08', bucket: '0745', hora: '07:45', metricas: { totalLlamadas: 9 },
      capturadoPor: 'agente43@mtps.gob.sv', actualizadoEn: 'x',
    })
  )
  // Supervisor reserva el bucket
  await assertSucceeds(setDoc(doc(sup, 'ccDesempenoCapturas', id), reserva('agente41@mtps.gob.sv')))
  // id debe coincidir con fecha_bucket
  await assertFails(setDoc(doc(sup, 'ccDesempenoCapturas', '2026-12-08_0800'), reserva('agente41@mtps.gob.sv')))
  // Otra sesión no puede tomar una reserva vigente
  await assertFails(setDoc(doc(jefe, 'ccDesempenoCapturas', id), reserva('agente42@mtps.gob.sv')))
  // Quien reservó completa
  await assertSucceeds(
    updateDoc(doc(sup, 'ccDesempenoCapturas', id), {
      estado: 'ok', capturadoPor: 'agente41@mtps.gob.sv', capturadoEn: 'x', fuente: 'bridge',
      urlFuente: 'u', metricas: { totalLlamadas: 9, contestadas: 6, noContestadas: 3 },
    })
  )
  // Completada: nadie la pisa
  await assertFails(setDoc(doc(jefe, 'ccDesempenoCapturas', id), reserva('agente42@mtps.gob.sv')))
  await assertFails(updateDoc(doc(sup, 'ccDesempenoCapturas', id), { estado: 'ok', metricas: {} }))
  // Resumen del día: supervisión escribe, colaborador lee
  await assertSucceeds(
    setDoc(doc(sup, 'ccDesempenoDia', '2026-12-08'), {
      fecha: '2026-12-08', bucket: '0745', hora: '07:45', metricas: { totalLlamadas: 9 },
      capturadoPor: 'agente41@mtps.gob.sv', actualizadoEn: 'x',
    })
  )
  await assertSucceeds(getDoc(doc(ag, 'ccDesempenoDia', '2026-12-08')))
}

/** QA diario: la evaluación y el candado ccQaDiaColaborador se crean juntos; un segundo QA del mismo colaborador ese día se rechaza. */
async function testQaDiarioCandadoColaborador() {
  await seedStaff('qa-sup-1', ['SUPERVISOR_CC'], 'agente31@mtps.gob.sv')
  await seedStaff('qa-sup-2', ['SUPERVISOR_CC'], 'agente32@mtps.gob.sv')
  await seedStaff('qa-agente', ['AGENTE_CC'], 'agente33@mtps.gob.sv')
  const s1 = db(ctxStaff('qa-sup-1', 'agente31@mtps.gob.sv'))
  const s2 = db(ctxStaff('qa-sup-2', 'agente32@mtps.gob.sv'))
  const agente = db(ctxStaff('qa-agente', 'agente33@mtps.gob.sv'))
  const lockId = '2026-12-08_agente01_mtps_gob_sv'
  const qa = (evaluador) => ({
    fecha: '2026-12-08',
    agenteEmail: 'agente01@mtps.gob.sv',
    evaluadorEmail: evaluador,
    score: 90,
    items: { saludo: 5 },
    creadoEn: '2026-12-08T15:00:00Z',
    escuchoLlamadaCompleta: true,
  })
  const lock = (evaluador, monitoreoId = lockId) => ({
    fecha: '2026-12-08',
    agenteEmail: 'agente01@mtps.gob.sv',
    evaluadorEmail: evaluador,
    folio: 'MQ-2026-00001',
    monitoreoId,
    creadoEn: '2026-12-08T15:00:00Z',
  })
  // Sin candado: se rechaza.
  await assertFails(setDoc(doc(s1, `ccMonitoreoCalidad/${lockId}`), qa('agente31@mtps.gob.sv')))
  // Candado sin evaluación: se rechaza.
  await assertFails(setDoc(doc(s1, `ccQaDiaColaborador/${lockId}`), lock('agente31@mtps.gob.sv')))
  // Juntos en un lote: permitido.
  const lote = writeBatch(s1)
  lote.set(doc(s1, `ccMonitoreoCalidad/${lockId}`), qa('agente31@mtps.gob.sv'))
  lote.set(doc(s1, `ccQaDiaColaborador/${lockId}`), lock('agente31@mtps.gob.sv'))
  await assertSucceeds(lote.commit())
  // Otro supervisor intenta el mismo colaborador el mismo día: el candado ya existe (update prohibido).
  const lote2 = writeBatch(s2)
  lote2.set(doc(s2, `ccMonitoreoCalidad/${lockId}`), qa('agente32@mtps.gob.sv'))
  lote2.set(doc(s2, `ccQaDiaColaborador/${lockId}`), lock('agente32@mtps.gob.sv'))
  await assertFails(lote2.commit())
  // Id antiguo con timestamp (sin candado): rechazado.
  await assertFails(setDoc(doc(s1, 'ccMonitoreoCalidad/2026-12-08_agente01_mtps_gob_sv_123'), qa('agente31@mtps.gob.sv')))
  // Colaborador no puede leer el candado; supervisor sí.
  await assertFails(getDoc(doc(agente, `ccQaDiaColaborador/${lockId}`)))
  await assertSucceeds(getDoc(doc(s2, `ccQaDiaColaborador/${lockId}`)))
}

/** QA vinculada a una gestión: id G_{gestionId}, una por gestión, sin candado diario (convive con el muestreo del día). */
async function testQaVinculadaGestion() {
  await seedStaff('qv-sup-1', ['SUPERVISOR_CC'], 'agente34@mtps.gob.sv')
  await seedStaff('qv-sup-2', ['SUPERVISOR_CC'], 'agente35@mtps.gob.sv')
  await seedStaff('qv-agente', ['AGENTE_CC'], 'agente36@mtps.gob.sv')
  const s1 = db(ctxStaff('qv-sup-1', 'agente34@mtps.gob.sv'))
  const s2 = db(ctxStaff('qv-sup-2', 'agente35@mtps.gob.sv'))
  const agente = db(ctxStaff('qv-agente', 'agente36@mtps.gob.sv'))
  const qa = (evaluador, extra = {}) => ({
    fecha: '2026-12-08',
    agenteEmail: 'agente06@mtps.gob.sv',
    evaluadorEmail: evaluador,
    score: 85,
    items: { saludo: 4 },
    creadoEn: '2026-12-08T16:00:00Z',
    escuchoLlamadaCompleta: true,
    gestionId: 'GX1',
    origenEvaluacion: 'GESTION',
    ...extra,
  })
  // El muestreo del día del colaborador (con su candado).
  const lockId = '2026-12-08_agente06_mtps_gob_sv'
  const lote = writeBatch(s1)
  const { gestionId: _sinGestion, ...muestreo } = qa('agente34@mtps.gob.sv', { origenEvaluacion: 'MUESTREO' })
  lote.set(doc(s1, `ccMonitoreoCalidad/${lockId}`), muestreo)
  lote.set(doc(s1, `ccQaDiaColaborador/${lockId}`), {
    fecha: '2026-12-08', agenteEmail: 'agente06@mtps.gob.sv', evaluadorEmail: 'agente34@mtps.gob.sv',
    folio: 'MQ-2026-00010', monitoreoId: lockId, creadoEn: '2026-12-08T15:00:00Z',
  })
  await assertSucceeds(lote.commit())
  // Ese mismo día, otras gestiones del mismo colaborador se evalúan vinculadas (sin candado).
  await assertSucceeds(setDoc(doc(s1, 'ccMonitoreoCalidad/G_GX1'), qa('agente34@mtps.gob.sv')))
  await assertSucceeds(setDoc(doc(s2, 'ccMonitoreoCalidad/G_GX2'), qa('agente35@mtps.gob.sv', { gestionId: 'GX2', origenEvaluacion: 'QUEJA' })))
  // Una sola evaluación por gestión (no se sobrescribe).
  await assertFails(setDoc(doc(s2, 'ccMonitoreoCalidad/G_GX1'), qa('agente35@mtps.gob.sv')))
  // El id debe ser G_{gestionId}; el origen GESTION o QUEJA; nadie evalúa su propia gestión ni firma por otro.
  await assertFails(setDoc(doc(s1, 'ccMonitoreoCalidad/G_OTRA'), qa('agente34@mtps.gob.sv', { gestionId: 'GX3' })))
  await assertFails(setDoc(doc(s1, 'ccMonitoreoCalidad/G_GX4'), qa('agente34@mtps.gob.sv', { gestionId: 'GX4', origenEvaluacion: 'MUESTREO' })))
  await assertFails(setDoc(doc(s1, 'ccMonitoreoCalidad/G_GX5'), qa('agente34@mtps.gob.sv', { gestionId: 'GX5', agenteEmail: 'agente34@mtps.gob.sv' })))
  await assertFails(setDoc(doc(s1, 'ccMonitoreoCalidad/G_GX6'), qa('agente35@mtps.gob.sv', { gestionId: 'GX6' })))
  // Un colaborador no crea ni lee evaluaciones.
  await assertFails(setDoc(doc(agente, 'ccMonitoreoCalidad/G_GX7'), qa('agente36@mtps.gob.sv', { gestionId: 'GX7' })))
  await assertFails(getDoc(doc(agente, 'ccMonitoreoCalidad/G_GX1')))
  await assertSucceeds(getDoc(doc(s2, 'ccMonitoreoCalidad/G_GX1')))
  // Inmutable.
  await assertFails(updateDoc(doc(s1, 'ccMonitoreoCalidad/G_GX1'), { score: 100 }))
}

/** Edición de evaluaciones de calidad por jefatura, ADMIN o ROOT, con historial inmutable en el mismo lote. */
async function testEdicionRegistrosMonitoreo() {
  await seedStaff('ed-jefe', ['JEFE_CC'], 'agente51@mtps.gob.sv')
  await seedStaff('ed-admin', ['ADMIN'], 'agente52@mtps.gob.sv')
  await seedStaff('ed-root', ['ROOT'], 'agente53@mtps.gob.sv')
  await seedStaff('ed-sup', ['SUPERVISOR_CC'], 'agente54@mtps.gob.sv')
  await seedStaff('ed-ag', ['AGENTE_CC'], 'agente55@mtps.gob.sv')
  const jefe = db(ctxStaff('ed-jefe', 'agente51@mtps.gob.sv'))
  const admin = db(ctxStaff('ed-admin', 'agente52@mtps.gob.sv'))
  const root = db(ctxStaff('ed-root', 'agente53@mtps.gob.sv'))
  const sup = db(ctxStaff('ed-sup', 'agente54@mtps.gob.sv'))
  const ag = db(ctxStaff('ed-ag', 'agente55@mtps.gob.sv'))
  const base = {
    folio: 'MQ-2026-00051', fecha: '2026-12-11', agenteEmail: 'agente55@mtps.gob.sv',
    evaluadorEmail: 'agente54@mtps.gob.sv', score: 70, items: { saludo: 3 }, creadoEn: '2026-12-11T15:00:00Z',
    comentario: 'original',
  }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), 'ccMonitoreoCalidad/ED1'), base)
    await setDoc(doc(db(ctx), 'ccMonitoreoCalidad/G_ED2'), { ...base, gestionId: 'ED2', origenEvaluacion: 'QUEJA' })
    await setDoc(doc(db(ctx), 'ccMonitoreoCalidad/ED3'), { ...base, agenteEmail: 'agente51@mtps.gob.sv' })
  })
  const cambio = (version, editor, extra = {}) => ({
    score: 85, items: { saludo: 4 }, comentario: 'corregido', versionEdicion: version,
    editadoPor: editor, editadoEn: `2026-12-14T20:00:0${version}Z`, ...extra,
  })
  const hist = (version, editor, extra = {}) => ({
    version, motivo: 'Error de captura del puntaje', editadoPor: editor, editadoPorNombre: 'Jefatura',
    editadoEn: `2026-12-14T20:00:0${version}Z`, antes: { score: 70 }, despues: { score: 85 }, ...extra,
  })
  const editar = (d, id, version, editor, { c = {}, h = {}, conHist = true, histId = String(version) } = {}) => {
    const lote = writeBatch(d)
    lote.update(doc(d, `ccMonitoreoCalidad/${id}`), cambio(version, editor, c))
    if (conHist) lote.set(doc(d, `ccMonitoreoCalidad/${id}/historial/${histId}`), hist(version, editor, h))
    return lote.commit()
  }
  // Sin historial no se puede editar; un supervisor, un colaborador, tampoco.
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { conHist: false }))
  await assertFails(updateDoc(doc(jefe, 'ccMonitoreoCalidad/ED1'), { score: 85 }))
  await assertFails(editar(sup, 'ED1', 1, 'agente54@mtps.gob.sv'))
  await assertFails(editar(ag, 'ED1', 1, 'agente55@mtps.gob.sv'))
  // El historial solo no se puede crear (sin la edición en el mismo lote).
  await assertFails(setDoc(doc(jefe, 'ccMonitoreoCalidad/ED1/historial/1'), hist(1, 'agente51@mtps.gob.sv')))
  // Motivo corto o largo, versión que no avanza, id de historial distinto, firma de otro.
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { h: { motivo: 'corto' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { h: { motivo: 'x'.repeat(501) } }))
  await assertFails(editar(jefe, 'ED1', 2, 'agente51@mtps.gob.sv'))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { histId: '9' }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente52@mtps.gob.sv'))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { h: { editadoEn: '2026-12-14T21:00:00Z' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { h: { extra: 1 } }))
  // Campos que no se pueden cambiar.
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { agenteEmail: 'agente52@mtps.gob.sv' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { evaluadorEmail: 'agente52@mtps.gob.sv' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { fecha: '2026-12-12' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { creadoEn: '2026-12-12T15:00:00Z' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { folio: 'MQ-2026-00099' } }))
  await assertFails(editar(jefe, 'G_ED2', 1, 'agente51@mtps.gob.sv', { c: { gestionId: 'OTRA' } }))
  await assertFails(editar(jefe, 'G_ED2', 1, 'agente51@mtps.gob.sv', { c: { origenEvaluacion: 'GESTION' } }))
  await assertFails(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv', { c: { score: 120 } }))
  // Nadie edita la evaluación de su propia gestión.
  await assertFails(editar(jefe, 'ED3', 1, 'agente51@mtps.gob.sv'))
  // Jefatura, ADMIN y ROOT editan con historial.
  await assertSucceeds(editar(jefe, 'ED1', 1, 'agente51@mtps.gob.sv'))
  await assertSucceeds(editar(admin, 'ED1', 2, 'agente52@mtps.gob.sv'))
  await assertSucceeds(editar(root, 'G_ED2', 1, 'agente53@mtps.gob.sv'))
  // No se reutiliza una versión anterior.
  await assertFails(editar(jefe, 'ED1', 2, 'agente51@mtps.gob.sv'))
  // El historial se lee (supervisores en adelante) y es inmutable.
  await assertSucceeds(getDoc(doc(sup, 'ccMonitoreoCalidad/ED1/historial/1')))
  await assertSucceeds(getDoc(doc(jefe, 'ccMonitoreoCalidad/ED1/historial/2')))
  await assertFails(getDoc(doc(ag, 'ccMonitoreoCalidad/ED1/historial/1')))
  await assertFails(updateDoc(doc(root, 'ccMonitoreoCalidad/ED1/historial/1'), { motivo: 'otro motivo cualquiera' }))
  await assertFails(deleteDoc(doc(root, 'ccMonitoreoCalidad/ED1/historial/1')))
  await assertFails(setDoc(doc(jefe, 'ccMonitoreoCalidad/ED1/historial/1'), hist(1, 'agente51@mtps.gob.sv')))
}


/** Correcciones de calidad sobre gestiones que no son quejas: pedir, registrar, marcar, cancelar y reabrir, con historial. */
async function testCorreccionesCalidad() {
  await seedStaff('cc-jefe', ['JEFE_CC'], 'agente41@mtps.gob.sv')
  await seedStaff('cc-sup', ['SUPERVISOR_CC'], 'agente42@mtps.gob.sv')
  await seedStaff('cc-sup2', ['SUPERVISOR_CC'], 'agente43@mtps.gob.sv')
  await seedStaff('cc-ag', ['AGENTE_CC'], 'agente44@mtps.gob.sv')
  await seedStaff('cc-ag2', ['AGENTE_CC'], 'agente45@mtps.gob.sv')
  const jefe = ctxStaff('cc-jefe', 'agente41@mtps.gob.sv')
  const sup = ctxStaff('cc-sup', 'agente42@mtps.gob.sv')
  const sup2 = ctxStaff('cc-sup2', 'agente43@mtps.gob.sv')
  const ag = ctxStaff('cc-ag', 'agente44@mtps.gob.sv')
  const ag2 = ctxStaff('cc-ag2', 'agente45@mtps.gob.sv')
  // Evaluaciones QA vinculadas ya hechas (G_CQ1..CQ6 de gestión; G_CQ7 de queja).
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    for (const n of ['CQ1', 'CQ2', 'CQ3', 'CQ4', 'CQ5', 'CQ6', 'CQ7']) {
      await setDoc(doc(db(ctx), 'ccMonitoreoCalidad/G_' + n), {
        fecha: '2026-12-10', agenteEmail: 'Agente44@mtps.gob.sv', evaluadorEmail: 'agente42@mtps.gob.sv', score: 60,
        items: { saludo: 2 }, creadoEn: '2026-12-10T15:00:00Z', gestionId: n, origenEvaluacion: n === 'CQ7' ? 'QUEJA' : 'GESTION',
      })
    }
  })
  const base = (id, actor, extra = {}) => ({
    gestionId: id,
    monitoreoId: 'G_' + id,
    ticket: 'CC_' + id,
    fechaSv: '2026-12-10',
    agenteEmail: 'agente44@mtps.gob.sv',
    estado: 'SOLICITADA',
    campos: ['DATOS_USUARIO'],
    detalle: 'El teléfono del usuario está mal escrito',
    resolucion: '',
    comentario: '',
    solicitadoFechaSv: '2026-12-11',
    fechaLimite: '2026-12-14',
    solicitadoPorEmail: actor,
    solicitadoPorNombre: 'SUPERVISOR DE PRUEBA',
    solicitadoEn: '2026-12-11T15:00:00.000Z',
    corregidoPorEmail: '',
    corregidoPorNombre: '',
    corregidoEn: '',
    corregidoPorRol: '',
    actorEmail: actor,
    actorNombre: 'SUPERVISOR DE PRUEBA',
    actualizadoEn: '2026-12-11T15:00:00.000Z',
    version: 1,
    ...extra,
  })
  const hist = (d, accion, estadoAnterior) => ({ ...d, accion, estadoAnterior })
  const escribir = async (ctx, d, accion, estadoAnterior) => {
    const b = writeBatch(db(ctx))
    b.set(doc(db(ctx), 'ccCorreccionesCalidad/G_' + d.gestionId), d)
    b.set(doc(db(ctx), 'ccCorreccionesCalidad/G_' + d.gestionId + '/historial/' + d.version), hist(d, accion, estadoAnterior))
    await b.commit()
  }
  const SUP = 'agente42@mtps.gob.sv'
  const AG = 'agente44@mtps.gob.sv'

  // La supervisión pide la corrección con su historial en el mismo lote.
  const c1 = base('CQ1', SUP)
  await assertSucceeds(escribir(sup, c1, 'SOLICITAR', ''))
  // Sin historial en el lote no se crea.
  await assertFails(setDoc(doc(db(sup), 'ccCorreccionesCalidad/G_CQ2'), base('CQ2', SUP)))
  // Exige la evaluación de gestión: sin evaluación, o de una queja, se rechaza.
  await assertFails(escribir(sup, base('CQX', SUP), 'SOLICITAR', ''))
  await assertFails(escribir(sup, base('CQ7', SUP), 'SOLICITAR', ''))
  // El colaborador no pide; nadie firma por otro; el id debe ser G_{gestionId}; sin plazo ni detalle no sirve.
  await assertFails(escribir(ag, base('CQ2', AG), 'SOLICITAR', ''))
  await assertFails(escribir(sup, base('CQ2', 'agente43@mtps.gob.sv'), 'SOLICITAR', ''))
  await assertFails(setDoc(doc(db(sup), 'ccCorreccionesCalidad/G_OTRA'), base('CQ2', SUP)))
  await assertFails(escribir(sup, base('CQ2', SUP, { detalle: 'corto' }), 'SOLICITAR', ''))
  await assertFails(escribir(sup, base('CQ2', SUP, { fechaLimite: '' }), 'SOLICITAR', ''))
  await assertFails(escribir(sup, base('CQ2', SUP, { campos: [] }), 'SOLICITAR', ''))
  await assertFails(escribir(sup, base('CQ2', SUP, { campos: ['SALARIO'] }), 'SOLICITAR', ''))
  // Quien es el colaborador evaluado no pide la corrección de su propia gestión.
  await seedStaff('cc-sup-es-ag', ['SUPERVISOR_CC'], 'agente44@mtps.gob.sv')
  await assertFails(escribir(ctxStaff('cc-sup-es-ag', 'agente44@mtps.gob.sv'), base('CQ2', AG), 'SOLICITAR', ''))
  // Registrar una corrección hecha por la propia supervisión (sin pasar por el colaborador).
  const c2 = base('CQ2', SUP, { estado: 'CORREGIDA', resolucion: 'Se corrigió el teléfono del usuario en el formulario', corregidoPorEmail: SUP, corregidoPorNombre: 'SUPERVISOR DE PRUEBA', corregidoEn: '2026-12-11T15:00:00.000Z', corregidoPorRol: 'SUPERVISION', fechaLimite: '' })
  await assertSucceeds(escribir(sup, c2, 'REGISTRAR', ''))
  await assertFails(escribir(sup, base('CQ3', SUP, { ...c2, gestionId: 'CQ3', monitoreoId: 'G_CQ3', ticket: 'CC_CQ3', resolucion: 'corto' }), 'REGISTRAR', ''))
  await assertFails(escribir(sup, base('CQ3', SUP, { ...c2, gestionId: 'CQ3', monitoreoId: 'G_CQ3', ticket: 'CC_CQ3', corregidoPorRol: 'COLABORADOR' }), 'REGISTRAR', ''))

  // Lectura: supervisión y jefatura leen todo; el colaborador solo lo suyo.
  await assertSucceeds(getDoc(doc(db(sup2), 'ccCorreccionesCalidad/G_CQ1')))
  await assertSucceeds(getDoc(doc(db(jefe), 'ccCorreccionesCalidad/G_CQ1')))
  await assertSucceeds(getDoc(doc(db(ag), 'ccCorreccionesCalidad/G_CQ1')))
  await assertFails(getDoc(doc(db(ag2), 'ccCorreccionesCalidad/G_CQ1')))
  const mias = await assertSucceeds(getDocs(query(collection(db(ag), 'ccCorreccionesCalidad'), where('agenteEmail', '==', AG), where('estado', '==', 'SOLICITADA'))))
  if (!mias.docs.some((d) => d.id === 'G_CQ1')) throw new Error('El colaborador no obtuvo su corrección pendiente')
  await assertFails(getDocs(query(collection(db(ag2), 'ccCorreccionesCalidad'), where('agenteEmail', '==', AG))))
  await assertFails(getDocs(collection(db(ag), 'ccCorreccionesCalidad')))
  await assertSucceeds(getDocs(query(collection(db(sup), 'ccCorreccionesCalidad'), where('estado', '==', 'SOLICITADA'))))
  await assertSucceeds(getDocs(query(collection(db(sup), 'ccCorreccionesCalidad'), where('solicitadoFechaSv', '>=', '2026-12-10'), where('solicitadoFechaSv', '<=', '2026-12-16'))))
  await assertSucceeds(getDocs(query(collection(db(ag), 'ccCorreccionesCalidad/G_CQ1/historial'), where('agenteEmail', '==', AG))))
  await assertFails(getDocs(query(collection(db(ag2), 'ccCorreccionesCalidad/G_CQ1/historial'), where('agenteEmail', '==', AG))))
  await assertFails(getDocs(collection(db(ag), 'ccCorreccionesCalidad/G_CQ1/historial')))

  // El colaborador marca como corregida la suya: con historial, con texto y sin tocar lo demás.
  const hecha = { ...c1, version: 2, estado: 'CORREGIDA', resolucion: 'Corregí el teléfono en el formulario', corregidoPorEmail: AG, corregidoPorNombre: 'COLABORADOR DE PRUEBA', corregidoEn: '2026-12-12T15:00:00.000Z', corregidoPorRol: 'COLABORADOR', actorEmail: AG, actorNombre: 'COLABORADOR DE PRUEBA', actualizadoEn: '2026-12-12T15:00:00.000Z' }
  await assertFails(escribir(ag2, hecha, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  await assertFails(escribir(ag, { ...hecha, resolucion: 'corto' }, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  await assertFails(escribir(ag, { ...hecha, detalle: 'Otro detalle distinto que no debe cambiar' }, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  await assertFails(escribir(ag, { ...hecha, corregidoPorRol: 'SUPERVISION' }, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  await assertFails(escribir(ag, { ...hecha, agenteEmail: 'agente45@mtps.gob.sv' }, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  await assertFails(setDoc(doc(db(ag), 'ccCorreccionesCalidad/G_CQ1'), hecha))
  await assertFails(escribir(ag, hecha, 'CANCELAR', 'SOLICITADA'))
  await assertSucceeds(escribir(ag, hecha, 'MARCAR_CORREGIDA', 'SOLICITADA'))
  // Ya corregida: no se vuelve a marcar, y el colaborador no cancela ni reabre.
  await assertFails(escribir(ag, { ...hecha, version: 3 }, 'MARCAR_CORREGIDA', 'CORREGIDA'))
  const reabre = { ...hecha, version: 3, estado: 'SOLICITADA', comentario: 'Falta corregir también el correo', resolucion: '', corregidoPorEmail: '', corregidoPorNombre: '', corregidoEn: '', corregidoPorRol: '', actorEmail: SUP, actorNombre: 'SUPERVISOR DE PRUEBA', actualizadoEn: '2026-12-13T15:00:00.000Z', fechaLimite: '2026-12-16' }
  await assertFails(escribir(ag, reabre, 'REABRIR', 'CORREGIDA'))
  await assertFails(escribir(sup, { ...reabre, comentario: 'corto' }, 'REABRIR', 'CORREGIDA'))
  await assertFails(escribir(sup, { ...reabre, version: 5 }, 'REABRIR', 'CORREGIDA'))
  await assertSucceeds(escribir(sup, reabre, 'REABRIR', 'CORREGIDA'))
  // La supervisión cancela con motivo; después puede volver a pedirla.
  const cancela = { ...reabre, version: 4, estado: 'CANCELADA', comentario: 'Ya no aplica, el usuario confirmó los datos', actorEmail: 'agente43@mtps.gob.sv', actualizadoEn: '2026-12-13T16:00:00.000Z' }
  await assertFails(escribir(sup2, { ...cancela, comentario: 'corto' }, 'CANCELAR', 'SOLICITADA'))
  await assertSucceeds(escribir(sup2, cancela, 'CANCELAR', 'SOLICITADA'))
  const denuevo = { ...cancela, version: 5, estado: 'SOLICITADA', comentario: '', actorEmail: 'agente43@mtps.gob.sv', solicitadoPorEmail: 'agente43@mtps.gob.sv', fechaLimite: '2026-12-17', actualizadoEn: '2026-12-14T15:00:00.000Z' }
  await assertSucceeds(escribir(sup2, denuevo, 'SOLICITAR', 'CANCELADA'))
  // La jefatura también registra la corrección; con el historial en el lote.
  const jefeReg = { ...denuevo, version: 6, estado: 'CORREGIDA', resolucion: 'La jefatura corrigió el teléfono del usuario', corregidoPorEmail: 'agente41@mtps.gob.sv', corregidoPorNombre: 'JEFE DE PRUEBA', corregidoEn: '2026-12-14T16:00:00.000Z', corregidoPorRol: 'SUPERVISION', actorEmail: 'agente41@mtps.gob.sv', actualizadoEn: '2026-12-14T16:00:00.000Z' }
  await assertFails(setDoc(doc(db(jefe), 'ccCorreccionesCalidad/G_CQ1'), jefeReg))
  await assertSucceeds(escribir(jefe, jefeReg, 'REGISTRAR', 'SOLICITADA'))

  // El historial no se edita ni se borra; la corrección tampoco se borra.
  await assertFails(setDoc(doc(db(jefe), 'ccCorreccionesCalidad/G_CQ1/historial/1'), hist(c1, 'SOLICITAR', '')))
  await assertFails(deleteDoc(doc(db(jefe), 'ccCorreccionesCalidad/G_CQ1/historial/1')))
  await assertFails(deleteDoc(doc(db(jefe), 'ccCorreccionesCalidad/G_CQ1')))
  const h = await assertSucceeds(getDocs(collection(db(jefe), 'ccCorreccionesCalidad/G_CQ1/historial')))
  if (h.size !== 6) throw new Error('El historial debía tener 6 entradas y tiene ' + h.size)
}


/** Meta KPI diaria registrada al cierre: se lee por usuarios activos; solo se crea (días pasados, supervisión+); nadie modifica ni borra. */
async function testRespaldoSheetsEstadoConfig() {
  await seedStaff('rs-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('rs-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  await seedStaff('rs-root', ['ROOT'], 'agente04@mtps.gob.sv')
  const jefe = ctxStaff('rs-jefe', 'agente03@mtps.gob.sv')
  const ag = ctxStaff('rs-ag', 'agente02@mtps.gob.sv')
  const root = ctxStaff('rs-root', 'agente04@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'ccRespaldoSheetsEstado/GESTIONES_CC'), { dominio: 'GESTIONES_CC', pctUsado: 12 })
  })
  await assertSucceeds(getDoc(doc(db(jefe), 'ccRespaldoSheetsEstado/GESTIONES_CC')))
  await assertSucceeds(getDoc(doc(db(root), 'ccRespaldoSheetsEstado/GESTIONES_CC')))
  await assertFails(getDoc(doc(db(ag), 'ccRespaldoSheetsEstado/GESTIONES_CC')))
  await assertFails(setDoc(doc(db(root), 'ccRespaldoSheetsEstado/GESTIONES_CC'), { pctUsado: 0 }))
  const cfg = (uid, por, u, extra = {}) => ({
    umbrales: u,
    actualizadoPor: por,
    actualizadoPorUid: uid,
    actualizadoEn: serverTimestamp(),
    ...extra,
  })
  await assertFails(setDoc(doc(db(ag), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-ag', 'agente02@mtps.gob.sv', { TURNOS: 80 })))
  await assertFails(setDoc(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 95 })))
  await assertFails(setDoc(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 40 })))
  await assertFails(setDoc(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-jefe', 'agente02@mtps.gob.sv', { TURNOS: 80 })))
  await assertFails(
    setDoc(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 80 }, { actualizadoEn: new Date(2020, 0, 1) })),
  )
  const b = writeBatch(db(jefe))
  b.set(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales'), cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 80, GESTIONES_CC: 85 }))
  b.set(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales/historial/h1'), {
    ...cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 80, GESTIONES_CC: 85 }),
    anteriores: {},
  })
  await assertSucceeds(b.commit())
  // Historial suelto (sin cambio de config en el mismo lote) o con otros valores: rechazado
  await assertFails(
    setDoc(doc(db(jefe), 'ccRespaldoSheetsConfig/umbrales/historial/h2'), {
      ...cfg('rs-jefe', 'agente03@mtps.gob.sv', { TURNOS: 80, GESTIONES_CC: 85 }),
      anteriores: {},
    }),
  )
  await assertSucceeds(getDocs(query(collection(db(root), 'ccRespaldoSheetsConfig/umbrales/historial'), orderBy('actualizadoEn', 'desc'))))
  await assertFails(getDocs(collection(db(ag), 'ccRespaldoSheetsConfig/umbrales/historial')))
  await assertFails(updateDoc(doc(db(root), 'ccRespaldoSheetsConfig/umbrales/historial/h1'), { actualizadoPor: 'x' }))
  await assertFails(deleteDoc(doc(db(root), 'ccRespaldoSheetsConfig/umbrales')))
  console.log('OK testRespaldoSheetsEstadoConfig')
}

async function testKpiMetaDiariaCierre() {
  await seedStaff('km-jefe', ['JEFE_CC'], 'agente03@mtps.gob.sv')
  await seedStaff('km-sup', ['SUPERVISOR_CC'], 'agente01@mtps.gob.sv')
  await seedStaff('km-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  await seedStaff('km-root', ['ROOT'], 'agente04@mtps.gob.sv')
  const jefe = ctxStaff('km-jefe', 'agente03@mtps.gob.sv')
  const sup = ctxStaff('km-sup', 'agente01@mtps.gob.sv')
  const ag = ctxStaff('km-ag', 'agente02@mtps.gob.sv')
  const root = ctxStaff('km-root', 'agente04@mtps.gob.sv')
  const hoySv = new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10)
  const base = (fecha, por, extra = {}) => ({
    version: 1,
    fechaSv: fecha,
    origen: 'respaldo_acceso',
    cerradoTarde: true,
    cerradoEn: new Date().toISOString(),
    cerradoPor: por,
    ...extra,
  })
  const dia = (fecha, por, extra = {}) => ({
    ...base(fecha, por),
    tipo: 'dia',
    metaDia: 35,
    metaCorreosDia: 4,
    insumos: { modo: 'AUTO_HIBRIDO_MES' },
    agentes: [],
    ...extra,
  })
  const agente = (fecha, por) => ({
    ...base(fecha, por),
    tipo: 'agente',
    email: 'agente02@example.com',
    nombre: 'AGENTE PRUEBA',
    gestiones: 30,
    minutosNoLinea: 0,
    metaDia: 35,
    metaAjustadaDia: 35,
  })
  // Agente no puede crear
  await assertFails(setDoc(doc(db(ag), 'ccKpiMetaDiaria/dia_2026-12-01'), dia('2026-12-01', 'agente02@mtps.gob.sv')))
  // No se puede cerrar hoy ni un día futuro
  await assertFails(setDoc(doc(db(jefe), `ccKpiMetaDiaria/dia_${hoySv}`), dia(hoySv, 'agente03@mtps.gob.sv')))
  // Origen distinto al respaldo no se acepta desde el cliente
  await assertFails(setDoc(doc(db(jefe), 'ccKpiMetaDiaria/dia_2026-12-01'), dia('2026-12-01', 'agente03@mtps.gob.sv', { origen: 'trigger_gas' })))
  // Firmado por otro correo
  await assertFails(setDoc(doc(db(jefe), 'ccKpiMetaDiaria/dia_2026-12-01'), dia('2026-12-01', 'agente01@mtps.gob.sv')))
  // Fila de colaborador sin crear el día en el mismo lote
  await assertFails(setDoc(doc(db(sup), 'ccKpiMetaDiaria/2026-12-01_agente02_example_com'), agente('2026-12-01', 'agente01@mtps.gob.sv')))
  // Cierre correcto en lote: día + colaborador
  const b1 = writeBatch(db(sup))
  b1.set(doc(db(sup), 'ccKpiMetaDiaria/dia_2026-12-01'), dia('2026-12-01', 'agente01@mtps.gob.sv'))
  b1.set(doc(db(sup), 'ccKpiMetaDiaria/2026-12-01_agente02_example_com'), agente('2026-12-01', 'agente01@mtps.gob.sv'))
  await assertSucceeds(b1.commit())
  await assertSucceeds(getDoc(doc(db(ag), 'ccKpiMetaDiaria/dia_2026-12-01')))
  await assertSucceeds(getDocs(query(collection(db(jefe), 'ccKpiMetaDiaria'), where('fechaSv', '>=', '2026-12-01'), where('fechaSv', '<=', '2026-12-02'))))
  // Inmutable: ni sobrescribir (set), ni actualizar, ni borrar, para ningún rol
  await assertFails(setDoc(doc(db(jefe), 'ccKpiMetaDiaria/dia_2026-12-01'), dia('2026-12-01', 'agente03@mtps.gob.sv', { metaDia: 10 })))
  await assertFails(updateDoc(doc(db(jefe), 'ccKpiMetaDiaria/dia_2026-12-01'), { metaDia: 10 }))
  await assertFails(updateDoc(doc(db(root), 'ccKpiMetaDiaria/dia_2026-12-01'), { metaDia: 10 }))
  await assertFails(deleteDoc(doc(db(root), 'ccKpiMetaDiaria/dia_2026-12-01')))
  await assertFails(deleteDoc(doc(db(jefe), 'ccKpiMetaDiaria/2026-12-01_agente02_example_com')))
  await assertFails(updateDoc(doc(db(ag), 'ccKpiMetaDiaria/2026-12-01_agente02_example_com'), { metaAjustadaDia: 1 }))
  // Después del cierre no se agregan filas de colaboradores
  await assertFails(setDoc(doc(db(jefe), 'ccKpiMetaDiaria/2026-12-01_agente05_example_com'), agente('2026-12-01', 'agente03@mtps.gob.sv')))
  // Jefatura puede cerrar otro día
  await assertSucceeds(setDoc(doc(db(jefe), 'ccKpiMetaDiaria/dia_2026-12-02'), dia('2026-12-02', 'agente03@mtps.gob.sv')))
}

async function testSecretosSiacSinAccesoCliente() {
  await seedStaff('sec-root', ['ROOT'], 'agente04@mtps.gob.sv')
  await seedStaff('sec-admin', ['ADMIN'], 'agente03@mtps.gob.sv')
  await seedStaff('sec-ag', ['AGENTE_CC'], 'agente02@mtps.gob.sv')
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'ccSecretosSiac/SIAC_API_TOKEN'), { v: 1, iv: 'aXY=', ct: 'Y3Q=', tag: 'dGFn', huella: '00000000' })
    await setDoc(doc(c.firestore(), 'ccSecretosSiacAuditoria/a1'), { nombre: 'SIAC_API_TOKEN', accion: 'guardar', huella: '00000000' })
  })
  const ctxs = [
    ctxStaff('sec-root', 'agente04@mtps.gob.sv'),
    ctxStaff('sec-admin', 'agente03@mtps.gob.sv'),
    ctxStaff('sec-ag', 'agente02@mtps.gob.sv'),
    testEnv.unauthenticatedContext(),
  ]
  for (const ctx of ctxs) {
    for (const col of ['ccSecretosSiac', 'ccSecretosSiacAuditoria']) {
      const id = col === 'ccSecretosSiac' ? 'SIAC_API_TOKEN' : 'a1'
      await assertFails(getDoc(doc(db(ctx), col + '/' + id)))
      await assertFails(getDocs(collection(db(ctx), col)))
      await assertFails(setDoc(doc(db(ctx), col + '/' + id), { v: 1 }))
      await assertFails(setDoc(doc(db(ctx), col + '/nuevo'), { v: 1 }))
      await assertFails(deleteDoc(doc(db(ctx), col + '/' + id)))
    }
  }
  console.log('OK testSecretosSiacSinAccesoCliente')
}

const PRUEBAS = {
  testConsultaGestionesUsuarioSoloJefaturaSupervision,
  testRankingCcLecturaPorRol,
  testAtusEspejoGetAllowed,
  testAtusEspejoListDenied,
  testAtusTelIndexStaffGet,
  testTurnoEmisionAnonima,
  testTurnoGrupoColectivoPermitido,
  testTurnoUpdateRequiereStaff,
  testTurnoUpdateStaffReencolado,
  testReencolarSinDestinoPermitido,
  testNivelPuestoTrasFichaDenegado,
  testBorrarFichaCompletadaAtDenegado,
  testBorrarAlertaRequireAckDirectorDenegado,
  testSubirAlertaARequireAckDenegado,
  testRequireAckDebeSerBool,
  testColaStateEmisionDiaNuevo,
  testTurnoPublicoGetAnonimo,
  testTurnoPublicoListDenegado,
  testTurnoPublicoRechazaPii,
  testFinalizarVentanillaPermitidoEnTresColecciones,
  testAuditorNoPuedeOperarTurnos,
  testVentanillaNoPuedeFiltrarPiiEnTurnoPublico,
  testTodosLosRolesOperativosPuedenActualizar,
  testMetricsDailyOperadorPuedeEscribir,
  testPresenceSoloPropioUid,
  testAssignmentSoloSupervisor,
  testPresenceListSoloSupervision,
  testAssignmentListSoloSupervision,
  testPendientesSupMarcas,
  testEvaluacionesJefeSup,
  testAlertasQuitadasSup,
  testKpiRecalculoAplicado,
  testKpiRecalculoCorreosAplicado,
  testKpiMetaDiariaCierre,
  testRespaldoSheetsEstadoConfig,
  testSecretosSiacSinAccesoCliente,
  testQuejasRevision,
  testCiudadanosSoloOperadores,
  testFichaAtusIdentidadYEspejo,
  testCapturaCcAuditadaTodosLosRoles,
  testClaveFichaAtadaATipoDoc,
  testAuditLogFichaIdCanonico,
  testCambioIdentidadFichaSinTicketFalla,
  testFichasHeredadasInvalidasAceptanTelefono,
  testImportRunsSoloLecturaStaff,
  testGestionesAtadasAlAgente,
  testAgenteCcEsStaffSinOperar,
  testGestionCcTiempoCaptura,
  testCcBuzonDiaAperturaCongelada,
  testMetricsDailyNiegaLectores,
  testAuditLogAppendOnly,
  testF0SegAlcanceYAuditoria,
  testF7ReporteAtencionUsuario,
  testRevisionPr16,
  testGestionAdminSedePuroTransaccion,
  testF0SegGestionHistorial,
  testKbFichasAlcanceDireccion,
  testManualesTecnicosSoloRoot,
  testManualesTecnicosRootSinCorreoVerificado,
  testManualesTecnicosEnReglasE2,
  testPausaDescansoAutorizacion,
  testAgenteLeeSusPausasCc,
  testAdminPausasConfig,
  testPausasCantidadExceso,
  testBlindajeExcedeCantidad,
  testPausasPresencial,
  testPatronosCcRowId,
  testPausasAuditoria,
  testPausasSeparacionOficinas,
  testCapturasPlantaEscritorUnico,
  testQaDiarioCandadoColaborador,
  testQaVinculadaGestion,
  testCorreccionesCalidad,
  testEdicionRegistrosMonitoreo,
}

async function correrContra(archivo) {
  RULES_FILE = archivo
  RULES = readFileSync(resolve(process.cwd(), archivo), 'utf8')
  ES_E2 = archivo.endsWith('.e2')
  const solo = String(process.env.SOLO || '').trim()
  await before()
  try {
    for (const [nombre, fn] of Object.entries(PRUEBAS)) {
      if (solo && nombre !== solo) continue
      if (ES_E2 && E4_SOLO.has(nombre)) continue
      try {
        await fn()
      } catch (err) {
        console.error(`FALLA ${nombre} (${archivo})`)
        throw err
      }
    }
    console.log(`firestore rules (${archivo}): OK`)
  } finally {
    await after()
  }
  }

async function run() {
  for (const archivo of ARCHIVOS_REGLAS) await correrContra(archivo)
}

run().catch((err) => {

  console.error(err)

  process.exit(1)

})


