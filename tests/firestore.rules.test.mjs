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

  doc,

  getDoc,

  getDocs,

  collection,

  setDoc,

  updateDoc,

  getFirestore,

} from 'firebase/firestore'



const PROJECT_ID = 'siac-rules-test'

const DB_ID = 'siac'

const RULES = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8')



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

  return getFirestore(ctx, DB_ID)

}



async function before() {

  testEnv = await initializeTestEnvironment({

    projectId: PROJECT_ID,

    firestore: { rules: RULES },

  })

}



async function after() {

  await testEnv?.cleanup()

}



async function seedStaff(uid, roles) {

  await testEnv.withSecurityRulesDisabled(async (ctx) => {

    await setDoc(doc(db(ctx), `users/${uid}`), {

      uid,

      email: 'agente@mtps.gob.sv',

      activo: true,

      roles,

      sedeIds: ['sede-centro'],

    })

  })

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



async function testTurnoEmisionAnonima() {

  const anon = testEnv.unauthenticatedContext()

  await assertSucceeds(setDoc(doc(db(anon), 'turnos/T-001'), TURNO_BASE))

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

    email: 'agente@mtps.gob.sv',

    email_verified: true,

  })

  await assertSucceeds(

    updateDoc(doc(db(staff), 'turnos/T-001'), { estado: 'ESPERA', reencolados: 1 })

  )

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
    email: 'agente@mtps.gob.sv',
    email_verified: true,
  })

  await assertSucceeds(
    updateDoc(doc(db(staff), 'turnos/T-FIN'), {
      estado: 'ATENDIDO',
      finAtencionAt: '2026-07-29T10:15:00.000Z',
    })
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
    email: 'agente@mtps.gob.sv',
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
    email: 'agente@mtps.gob.sv',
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
      email: 'agente@mtps.gob.sv',
      email_verified: true,
    })

    await assertSucceeds(
      updateDoc(doc(db(staff), `turnos/${turnoId}`), {
        estado: 'LLAMADO',
        llamadoAt: '2026-07-29T11:00:00.000Z',
      })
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



async function run() {

  await before()

  try {

    await testAtusEspejoGetAllowed()

    await testAtusEspejoListDenied()

    await testTurnoEmisionAnonima()

    await testTurnoUpdateRequiereStaff()

    await testTurnoUpdateStaffReencolado()

    await testColaStateEmisionDiaNuevo()

    await testTurnoPublicoGetAnonimo()

    await testTurnoPublicoListDenegado()

    await testTurnoPublicoRechazaPii()

    await testFinalizarVentanillaPermitidoEnTresColecciones()

    await testAuditorNoPuedeOperarTurnos()

    await testVentanillaNoPuedeFiltrarPiiEnTurnoPublico()

    await testTodosLosRolesOperativosPuedenActualizar()

    console.log('firestore rules: OK (9 tests)')

  } finally {

    await after()

  }

}



run().catch((err) => {

  console.error(err)

  process.exit(1)

})


