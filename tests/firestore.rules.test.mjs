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



async function run() {

  await before()

  try {

    await testAtusEspejoGetAllowed()

    await testAtusEspejoListDenied()

    await testTurnoEmisionAnonima()

    await testTurnoUpdateRequiereStaff()

    await testTurnoUpdateStaffReencolado()

    await testColaStateEmisionDiaNuevo()

    console.log('firestore rules: OK (6 tests)')

  } finally {

    await after()

  }

}



run().catch((err) => {

  console.error(err)

  process.exit(1)

})


