/**
 * Seed ATUS — orgUnidades (14 direcciones) + listas ATUS-SIAC
 *
 * Uso (elige uno):
 *   A) Actions → "Seed Firestore ATUS — listas + orgUnidades"  (sin JSON local)
 *   B) $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\secrets\mtpssv-sa.json"; npm run seed:atus-listas
 *   C) gcloud auth application-default login; npm run seed:atus-listas
 *
 * Idempotente: merge por doc id. No borra filas existentes de otras categorías.
 */

import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { escribirAuditado } from './lib/auditado.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function loadJson(rel) {
  return JSON.parse(readFileSync(join(root, rel), 'utf8'))
}

function listaDocId(codCategoria, codLista) {
  return `${String(codCategoria).trim().toUpperCase()}_${String(codLista).trim().toUpperCase()}`
}

function adcPath() {
  const base = process.env.APPDATA || join(process.env.HOME || '', '.config')
  return join(base, 'gcloud', 'application_default_credentials.json')
}

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS

  if (credPath && existsSync(credPath)) {
    const sa = JSON.parse(readFileSync(credPath, 'utf8'))
    initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
    return
  }

  // Fallback: Application Default Credentials (gcloud auth application-default login)
  if (existsSync(adcPath())) {
    initializeApp({ credential: applicationDefault(), projectId: PROJECT })
    return
  }

  if (credPath) {
    console.error(`GOOGLE_APPLICATION_CREDENTIALS apunta a una ruta que no existe:\n  ${credPath}`)
    if (/^ruta[\\/]|ruta\\sa\.json|D:\\ruta\\real/i.test(credPath)) {
      console.error('\nEse es el texto de ejemplo de la documentación, no un archivo real.')
    }
  } else {
    console.error('Falta GOOGLE_APPLICATION_CREDENTIALS.')
  }

  console.error(
    [
      '',
      'Este comando (Admin SDK) es solo para TI / CI. No es el flujo operativo.',
      '',
      'Operación diaria (sin Google Cloud CLI):',
      '  • SIAC → Mantenimiento → Listas → «Cargar listas Call Center»',
      '  • o Sheet SIAC_LISTAS_MAESTRAS → GAS → Publicar listas',
      '',
      'Si sí necesita este seed masivo (org + ATUS + CC):',
      '',
      '  A) GitHub Actions (recomendado — no requiere JSON local):',
      '     Repo → Actions → "Seed Firestore ATUS — listas + orgUnidades" → Run workflow',
      '',
      '  B) Local con Service Account:',
      '     $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\MisSecrets\\mtpssv-firebase-adminsdk.json"',
      '     npm run seed:atus-listas',
      '',
      '  C) Local con gcloud ADC:',
      '     gcloud auth application-default login',
      '     npm run seed:atus-listas',
    ].join('\n')
  )
  process.exit(1)
}

async function commitInChunks(db, writes) {
  for (const w of writes) {
    const parts = w.ref.path.split('/')
    const docId = parts.pop()
    const coleccion = parts[0]
    await escribirAuditado(db, coleccion, docId, w.data, {
      motivo: 'semilla atus',
      ticket: 'SIAC-SEG-2026-001',
    })
  }
}

async function main() {
  initAdmin()
  const db = getFirestore(undefined, DB_ID)
  const seed = loadJson('infra/firestore-seed/atus-listas-org.json')
  const now = new Date().toISOString()
  const writes = []

  for (const u of seed.orgUnidades || []) {
    writes.push({
      ref: db.collection('orgUnidades').doc(u.unidadId),
      data: {
        ...u,
        updatedAt: now,
      },
    })
  }

  for (const row of seed.listasMaestras || []) {
    const id = listaDocId(row.codCategoria, row.codLista)
    writes.push({
      ref: db.collection('listasMaestras').doc(id),
      data: {
        codCategoria: String(row.codCategoria).toUpperCase(),
        categoria: row.categoria || row.codCategoria,
        codLista: String(row.codLista).toUpperCase(),
        lista: row.lista,
        descripcion: row.descripcion || '',
        valorExtra: row.valorExtra ? String(row.valorExtra).toUpperCase() : '',
        direccionVinculada: row.direccionVinculada
          ? String(row.direccionVinculada).toUpperCase()
          : '',
        unidadId: row.unidadId || '',
        orden: Number(row.orden || 0),
        activo: row.activo !== false,
        sedeId: row.sedeId || '',
        updatedAt: now,
      },
    })
  }

  await commitInChunks(db, writes)

  const metaRef = db.collection('listasMeta').doc('config')
  const metaSnap = await metaRef.get()
  const prev = metaSnap.exists ? Number(metaSnap.data()?.version || 0) : 0
  await escribirAuditado(db, 'listasMeta', 'config', {
      version: prev + 1,
      publishedAt: now,
      publishedBy: 'seed:atus-listas',
    },
    { motivo: 'semilla listasMeta', ticket: 'SIAC-SEG-2026-001' }
  )

  console.log(
    `OK · orgUnidades=${seed.orgUnidades?.length || 0} · listas=${seed.listasMaestras?.length || 0} · listasMeta v${prev + 1}`
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
