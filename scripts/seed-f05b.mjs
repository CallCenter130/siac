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
import { escribirAuditado } from './lib/auditado.mjs'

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
  let n = 0

  for (const u of data.orgUnidades) {
    await escribirAuditado(db, 'orgUnidades', u.unidadId, { ...u, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla org', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  for (const s of data.servicios) {
    await escribirAuditado(db, 'servicios', s.servicioId, { ...s, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla servicio', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  for (const c of data.colas) {
    await escribirAuditado(db, 'colas', c.colaId, { ...c, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla cola', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  for (const su of data.sedeUnidades) {
    await escribirAuditado(db, 'sedeUnidades', su.id, { ...su, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla sedeUnidad', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  for (const ss of data.sedeServicios) {
    await escribirAuditado(db, 'sedeServicios', ss.id, { ...ss, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla sedeServicio', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  for (const p of data.puestos) {
    await escribirAuditado(db, 'puestos', p.puestoId, { ...p, seededAt: now, seedVersion: 'F0.5b' }, { motivo: 'semilla puesto', ticket: 'SIAC-SEG-2026-001' })
    n++
  }

  const legacy = await db.collection('orgUnidades').doc('JEF-DSHO').get()
  if (legacy.exists) {
    await escribirAuditado(db, 'orgUnidades', 'JEF-DSHO', { activo: false, migratedTo: 'DEP-DSHO', updatedAt: now, seedVersion: 'F0.5e-depto' }, { motivo: 'migrar jefatura', ticket: 'SIAC-SEG-2026-001' })
    n++
    await escribirAuditado(db, 'sedeUnidades', 'SS-CENTRAL_JEF-DSHO', { activo: false, migratedTo: 'SS-CENTRAL_DEP-DSHO', updatedAt: now }, { motivo: 'migrar sedeUnidad', ticket: 'SIAC-SEG-2026-001' })
    n++
  }
  console.log(`OK — seed F0.5b DB "${DB_ID}" (${n} docs, piloto SS-CENTRAL / DGPS).`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
