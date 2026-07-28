/**
 * Seed F0.5b — org / servicios / colas / disposición piloto SS-CENTRAL
 *
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\ruta\sa.json"
 *   npm run seed:f05b
 *
 * O Action: Seed Firestore F0.5b (workflow_dispatch)
 */

import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function loadJson(rel) {
  return JSON.parse(readFileSync(join(root, rel), 'utf8'))
}

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credPath) {
    console.error('Falta variable GOOGLE_APPLICATION_CREDENTIALS.')
    console.error(
      'PowerShell:\n  $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\carpeta\\tu-archivo-real.json"\n  npm run seed:f05b'
    )
    process.exit(1)
  }
  if (!existsSync(credPath)) {
    console.error('No existe el archivo de credenciales:')
    console.error('  ' + credPath)
    console.error(
      'Usa la ruta REAL del JSON (el que pegaste en FIREBASE_SA_JSON / descargaste de Firebase).\n' +
        'Comprueba con:  Test-Path "tu\\ruta.json"'
    )
    process.exit(1)
  }
  const sa = JSON.parse(readFileSync(credPath, 'utf8'))
  initializeApp({
    credential: cert(sa),
    projectId: sa.project_id || PROJECT,
  })
}

async function main() {
  initAdmin()
  const db = getFirestore(undefined, DB_ID)
  const data = loadJson('infra/firestore-seed/org-piloto-central.json')
  const now = new Date().toISOString()
  const batch = db.batch()
  let n = 0

  for (const u of data.orgUnidades) {
    batch.set(db.collection('orgUnidades').doc(u.unidadId), { ...u, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }
  for (const s of data.servicios) {
    batch.set(db.collection('servicios').doc(s.servicioId), { ...s, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }
  for (const c of data.colas) {
    batch.set(db.collection('colas').doc(c.colaId), { ...c, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }
  for (const su of data.sedeUnidades) {
    batch.set(db.collection('sedeUnidades').doc(su.id), { ...su, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }
  for (const ss of data.sedeServicios) {
    batch.set(db.collection('sedeServicios').doc(ss.id), { ...ss, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }
  for (const p of data.puestos) {
    batch.set(db.collection('puestos').doc(p.puestoId), { ...p, seededAt: now, seedVersion: 'F0.5b' }, { merge: true })
    n++
  }

  // Legacy F0.5b: "Depto DSHO" se sembraba como JEFATURA (JEF-DSHO). Migrar a DEPARTAMENTO.
  const legacy = await db.collection('orgUnidades').doc('JEF-DSHO').get()
  if (legacy.exists) {
    batch.set(
      db.collection('orgUnidades').doc('JEF-DSHO'),
      { activo: false, migratedTo: 'DEP-DSHO', updatedAt: now, seedVersion: 'F0.5e-depto' },
      { merge: true }
    )
    n++
    batch.set(
      db.collection('sedeUnidades').doc('SS-CENTRAL_JEF-DSHO'),
      { activo: false, migratedTo: 'SS-CENTRAL_DEP-DSHO', updatedAt: now },
      { merge: true }
    )
    n++
  }

  await batch.commit()
  console.log(`OK — seed F0.5b DB "${DB_ID}" (${n} docs, piloto SS-CENTRAL / DGPS).`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
