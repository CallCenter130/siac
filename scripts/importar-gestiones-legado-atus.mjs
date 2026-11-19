/**
 * SIAC — Importador de gestiones del ATUS legado a Firestore (`gestiones`).
 * Permite cargar las filas exportadas de la hoja Gestion hacia Firestore.
 *
 * Uso:
 *   node scripts/importar-gestiones-legado-atus.mjs [--dry-run] [--file=ruta/export_gestiones.json] [--ticket=SIAC-AAAA-MM-NNNN]
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (credPath && existsSync(credPath)) {
    const cred = JSON.parse(readFileSync(credPath, 'utf8'))
    initializeApp({ credential: cert(cred), projectId: cred.project_id || PROJECT })
    return
  }
  initializeApp({ credential: applicationDefault(), projectId: PROJECT })
}

export function padronClaveValida(key) {
  return /^(DUI-\d{9}|(?:RES|DCA|PAS)-[A-Z0-9]{5,20})$/.test(String(key || ''))
}

export function normalizarTramiteCod(nombre) {
  const s = String(nombre || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return s || 'GESTION_GENERAL'
}

export function parseFilaGestion(raw, index = 0) {
  const keyAtus = String(raw.KEY_ATUS || raw.keyAtus || '').trim().toUpperCase()
  if (!keyAtus || !padronClaveValida(keyAtus)) {
    return { invalida: true, fila: index + 1 }
  }

  const rawRowId = String(raw.ROWID || raw.rowid || raw.legacyRowId || '').trim() || `ROW_${index + 1}`
  const docId = `ATUS_${rawRowId}`

  const fechaRaw = raw.FECHA_REG || raw.fechaReg || raw.fecha_reg || raw.registradoEn
  let fechaIso = new Date().toISOString()
  if (fechaRaw) {
    const d = new Date(fechaRaw)
    if (!isNaN(d.getTime())) fechaIso = d.toISOString()
  }

  const agenteEmail = String(raw.AGENTE_REG || raw.agenteReg || raw.agenteEmail || '').trim().toLowerCase() || 'callcenter@mtps.gob.sv'
  const tramiteNombre = String(raw.TIPO_TRAMITE || raw.tipoTramite || raw.tramiteNombre || '').trim().toUpperCase() || 'GESTION GENERAL'
  const tramiteCod = normalizarTramiteCod(tramiteNombre)

  const proviene = String(raw.INSTITUCION || raw.institucion || raw.proviene || '').trim() || undefined
  const oficinaNombre = String(raw.DIRECCION || raw.direccion || raw.oficinaNombre || '').trim() || undefined
  const tipoAudiencia = String(raw.TIPO_AUDIENCIA || raw.tipoAudiencia || '').trim() || undefined
  const comentario = String(raw.COMENTARIO || raw.comentario || '').trim() || undefined

  const data = {
    keyAtus,
    tramiteCod,
    tramiteNombre,
    agenteEmail,
    registradoEn: fechaIso,
    legacyRowId: rawRowId,
    origen: 'ATUS',
    fuente: 'ATUS_LEGACY',
    canal: 'ATUS',
  }

  if (proviene) data.proviene = proviene
  if (oficinaNombre) data.oficinaNombre = oficinaNombre
  if (tipoAudiencia) {
    data.tipoAudienciaNombre = tipoAudiencia
    data.tipoAudienciaCod = normalizarTramiteCod(tipoAudiencia)
  }
  if (raw.FECHA_DOC || raw.fechaDocumento) data.fechaDocumento = String(raw.FECHA_DOC || raw.fechaDocumento).trim()
  if (raw.REF_DOC || raw.referenciaDocumento) data.referenciaDocumento = String(raw.REF_DOC || raw.referenciaDocumento).trim()
  if (raw.REMITENTE_DOC || raw.remitente) data.remitente = String(raw.REMITENTE_DOC || raw.remitente).trim()
  if (raw.DESTINATARIO_DOC || raw.destinatario) data.destinatario = String(raw.DESTINATARIO_DOC || raw.destinatario).trim()
  if (raw.ASUNTO_DOC || raw.asunto) data.asunto = String(raw.ASUNTO_DOC || raw.asunto).trim()
  if (raw.TIPO_DOC || raw.tipoCorrespondenciaNombre) data.tipoCorrespondenciaNombre = String(raw.TIPO_DOC || raw.tipoCorrespondenciaNombre).trim()
  if (comentario) data.comentario = comentario

  return { keyAtus, docId, fila: index + 1, data }
}

async function main() {
  const args = process.argv.slice(2)
  const isDryRun = args.includes('--dry-run')
  const fileArg = args.find((a) => a.startsWith('--file='))
  const filePath = fileArg ? fileArg.split('=')[1] : null

  if (!filePath || !existsSync(filePath)) {
    console.log('Modo de uso:')
    console.log('  node scripts/importar-gestiones-legado-atus.mjs --file=ruta/gestiones.json [--dry-run]')
    return
  }

  const filasRaw = JSON.parse(readFileSync(filePath, 'utf8'))
  if (!Array.isArray(filasRaw)) {
    console.error('El archivo debe contener un arreglo de objetos')
    process.exit(1)
  }

  console.log(`Leídas ${filasRaw.length} filas del archivo.`)
  initAdmin()
  const db = getFirestore(getApps()[0], DB_ID)

  let creados = 0
  let omitidos = 0
  let conflictos = 0

  for (let i = 0; i < filasRaw.length; i++) {
    const item = parseFilaGestion(filasRaw[i], i)
    if (item.invalida) {
      omitidos++
      continue
    }

    const ref = db.collection('gestiones').doc(item.docId)
    const snap = await ref.get()
    if (snap.exists) {
      conflictos++
      continue
    }

    if (!isDryRun) {
      await ref.set(item.data)
    }
    creados++
  }

  console.log({
    total: filasRaw.length,
    creados,
    conflictos,
    omitidos,
    modo: isDryRun ? 'DRY-RUN (sin escrituras)' : 'APLICADO',
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void main()
}
