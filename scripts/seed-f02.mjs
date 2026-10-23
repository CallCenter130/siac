/**
 * Seed F0.2 — sedes (14) + listasMeta + identity en Firestore DB `siac`
 *
 * Uso:
 *   set GOOGLE_APPLICATION_CREDENTIALS=C:\path\sa.json
 *   npm run seed:f02
 *
 * @see infra/firestore-seed/README.md
 * @see docs/23-modelo-sedes-colas-servicios.md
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
    console.error(
      'Falta GOOGLE_APPLICATION_CREDENTIALS (ruta al JSON de la cuenta de servicio).'
    )
    console.error(
      'Ejemplo (PowerShell):\n  $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\secrets\\mtpssv-sa.json"\n  npm run seed:f02'
    )
    process.exit(1)
  }
  if (
    /ruta\\seguro|ruta\/seguro|sa-mtpssv\.json$/i.test(credPath) &&
    !existsSync(credPath)
  ) {
    console.error(
      'La ruta apunta al ejemplo de la documentación, no a un archivo real:\n  ' +
        credPath
    )
    console.error(
      'Usa la ruta absoluta del JSON que descargaste de Firebase/GCP\n' +
        '(el mismo de FIREBASE_SERVICE_ACCOUNT_SIAC), por ejemplo:\n' +
        '  $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\MisSecrets\\mtpssv-firebase-adminsdk.json"'
    )
    process.exit(1)
  }
  if (!existsSync(credPath)) {
    console.error('No existe el archivo de credenciales:\n  ' + credPath)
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
  const sedes = loadJson('infra/firestore-seed/sedes.json')
  const meta = loadJson('infra/firestore-seed/meta.json')
  const now = new Date().toISOString()

  let n = 0

  for (const sede of sedes) {
    await escribirAuditado(db, 'sedes', sede.sedeId, {
      ...sede,
      seededAt: now,
      seedVersion: 'F0.2',
    }, { motivo: 'semilla sede', ticket: 'SIAC-2026-10-0001' })
    n++
  }

  await escribirAuditado(db, 'listasMeta', 'config', { ...meta.listasMeta.config, seededAt: now }, {
    motivo: 'semilla listasMeta',
    ticket: 'SIAC-2026-10-0001',
  })
  n++

  await escribirAuditado(db, 'identity', 'current', { ...meta.identity.current, updatedAt: now, seededAt: now }, {
    motivo: 'semilla identidad',
    ticket: 'SIAC-2026-10-0001',
  })
  n++
  console.log(`OK — seed F0.2 en DB "${DB_ID}" (${n} docs: ${sedes.length} sedes + meta).`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
