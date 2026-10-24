/**
 * Sube a Firestore (`manualesTecnicos/{slug}`, DB `siac`) los Markdown de `docs/`
 * que no están en la lista blanca del bundle.
 * Cada archivo pasa antes por el escáner. Si uno falla, no se escribe ninguno.
 * No imprime cuerpos, correos ni identificadores.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { cargarPermitidos, revisarTexto } from './checks/anti-datos-personales.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(__dirname, '..')
const DOCS = join(RAIZ, 'docs')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function listaPublica() {
  const src = readFileSync(
    join(RAIZ, 'src/modules/mantenimiento/lib/manualesCatalog.ts'),
    'utf8',
  )
  const bloque = src.match(/export const MANUALES_PUBLICOS = \[([\s\S]*?)\] as const/)
  if (!bloque) {
    console.error('No se encontró MANUALES_PUBLICOS en manualesCatalog.ts')
    process.exit(1)
  }
  return new Set([...bloque[1].matchAll(/'([^']+)'/g)].map((m) => m[1]))
}

function listarMd(dir, acc = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) listarMd(abs, acc)
    else if (ent.name.endsWith('.md')) acc.push(abs)
  }
  return acc
}

function tituloDe(texto, ruta) {
  const heading = texto.match(/^#\s+(.+)$/m)
  if (heading) return heading[1].trim().slice(0, 180)
  return ruta.split('/').pop() || ruta
}

function slugDe(ruta) {
  return ruta.replace(/\//g, '__')
}

function initAdmin() {
  if (getApps().length) return
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_SIAC || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
  if (inline && inline.trim().startsWith('{')) {
    const sa = JSON.parse(inline)
    initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
    return
  }
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credPath) {
    console.error('Falta la cuenta de servicio (JSON inline o GOOGLE_APPLICATION_CREDENTIALS).')
    process.exit(1)
  }
  const sa = JSON.parse(readFileSync(credPath, 'utf8'))
  initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
}

async function main() {
  const publicos = listaPublica()
  const permitidos = cargarPermitidos()
  const candidatos = listarMd(DOCS)
    .map((abs) => ({ abs, ruta: relative(DOCS, abs).replace(/\\/g, '/') }))
    .filter((d) => !publicos.has(d.ruta))
    .filter((d) => statSync(d.abs).isFile())

  const omitidos = []
  const listos = []
  for (const doc of candidatos) {
    const cuerpo = readFileSync(doc.abs, 'utf8')
    const hallazgos = revisarTexto(cuerpo, doc.ruta, permitidos)
    if (hallazgos.length) {
      for (const h of hallazgos) console.error(`${h.ruta}:${h.linea} ${h.tipo}`)
      console.error(`${doc.ruta} omitido`)
      omitidos.push(doc.ruta)
      continue
    }
    listos.push({ ...doc, cuerpo })
  }

  if (omitidos.length) {
    console.error(`Omitidos: ${omitidos.length}`)
    process.exit(1)
  }

  initAdmin()
  const db = getFirestore(undefined, DB_ID)
  const lote = db.bulkWriter()
  for (const doc of listos) {
    const slug = slugDe(doc.ruta)
    lote.set(db.collection('manualesTecnicos').doc(slug), {
      slug,
      titulo: tituloDe(doc.cuerpo, doc.ruta),
      ruta: doc.ruta,
      cuerpo: doc.cuerpo,
      actualizadoEn: new Date().toISOString(),
    })
    console.log(`${slug} publicado`)
  }
  await lote.close()
  console.log(`Publicados: ${listos.length}`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Error al publicar manuales')
  process.exit(1)
})
