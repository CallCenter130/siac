/**
 * F0.12 — Exporta `identity/current` (DB siac) a `public/identity.json`.
 *
 * Uso local:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\secrets\mtpssv-sa.json"
 *   npm run export:identity
 *
 * En CI (Deploy Hosting / Sync identity): se ejecuta antes del build para que
 * `dist/identity.json` viaje en Hosting y las pantallas lean 0 lecturas Firestore.
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const OUT = join(root, 'public', 'identity.json')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_SIAC || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
  if (inline && inline.trim().startsWith('{')) {
    const sa = JSON.parse(inline)
    initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
    return
  }
  if (!credPath) {
    console.error('Falta GOOGLE_APPLICATION_CREDENTIALS o JSON inline de la SA.')
    process.exit(1)
  }
  if (!existsSync(credPath)) {
    console.error('No existe el archivo de credenciales:\n  ' + credPath)
    process.exit(1)
  }
  const sa = JSON.parse(readFileSync(credPath, 'utf8'))
  initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
}

async function main() {
  initAdmin()
  const db = getFirestore(undefined, DB_ID)
  const snap = await db.doc('identity/current').get()
  if (!snap.exists) {
    console.error('No existe identity/current en DB siac — publica Identidad antes de exportar.')
    process.exit(1)
  }
  const data = snap.data()
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log(
    `OK → ${OUT} (v${data?.version ?? '?'} · publishedAt=${data?.publishedAt ?? 'n/a'})`
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
