/**
 * Inyecta turnos Firestore (DB siac) → SIAC_HIST_TURNOS sin purgar FS.
 * Homologa columnas de gas/siac/FinDeDia.js (incl. append Productividad).
 *
 * Uso (PowerShell):
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\MisSecrets\\mtpssv-firebase-adminsdk.json"
 *   node scripts/inyectar-hist-turnos.mjs
 *   node scripts/inyectar-hist-turnos.mjs 2026-08-20 2026-08-26
 *
 * La SA debe tener edición en el Sheet HIST (compartir el JSON client_email).
 */

import { readFileSync, existsSync } from 'node:fs'
import { GoogleAuth } from 'google-auth-library'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const PROJECT = process.env.GCLOUD_PROJECT || 'mtpssv'
const DB_ID = 'siac'
const HIST_ID =
  process.env.ID_FILE_HIST_TURNOS ||
  '1q9y6d4Lsu85z7uTUmlBkiz_WOklFbQo9bRCXw9x5Zcs'
const TZ = 'America/El_Salvador'
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets'

const HEADERS = [
  'fechaArchivo',
  'turno_id',
  'fecha',
  'sede_id',
  'cola_id',
  'servicio_id',
  'codigo',
  'estado',
  'prioridad',
  'requiere_registro',
  'dui_verificado',
  'ciudadano_key_atus',
  'ciudadano_tipo_doc',
  'ciudadano_doc_norm',
  'ciudadano_dui',
  'ciudadano_nombre',
  'cola_destino_id',
  'servicio_destino_id',
  'origen_llegada',
  'tomado_at',
  'llamado_at',
  'inicio_atencion_at',
  'fin_atencion_at',
  'veces_llamado',
  'reencolados',
  'origen_device_code',
  'caso_id',
  'atendido_por_uid',
  'atendido_por_email',
  'puesto_etiqueta',
  'espera_tras_llamado_ms',
  'atencion_ms',
  'estados_eventos',
  'archivado_en',
  'sede_nombre',
  'cola_nombre',
  'documento',
  'awt_ms',
  'ast_ms',
  'estados_legibles',
]

function ymdInSv(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

function addDaysYmd(ymd, delta) {
  const d = new Date(ymd + 'T12:00:00-06:00')
  d.setDate(d.getDate() + delta)
  return ymdInSv(d)
}

function eachYmd(desde, hasta) {
  const out = []
  let cur = desde
  while (cur <= hasta) {
    out.push(cur)
    cur = addDaysYmd(cur, 1)
  }
  return out
}

function loadSa() {
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credPath || !existsSync(credPath)) {
    console.error(
      'Falta GOOGLE_APPLICATION_CREDENTIALS (JSON SA con Firestore siac + Sheet HIST).'
    )
    process.exit(1)
  }
  return JSON.parse(readFileSync(credPath, 'utf8'))
}

function initAdmin(sa) {
  if (getApps().length) return
  initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
}

function documentoOf(t) {
  const key = String(t.ciudadanoKeyAtus || '').trim()
  if (key) return key
  const tipo = String(t.ciudadanoTipoDoc || '').trim()
  const norm = String(t.ciudadanoDocNorm || t.ciudadanoDui || '').trim()
  if (tipo && norm) return tipo + norm
  return norm
}

function estadosEventos(eventos) {
  if (!Array.isArray(eventos) || !eventos.length) return ''
  return eventos.map((e) => `${e?.tipo || ''}|${e?.ts || ''}`).join(';')
}

function estadosLegibles(eventos) {
  if (!Array.isArray(eventos) || !eventos.length) return ''
  return eventos
    .map((e) => {
      const tipo = String(e?.tipo || '')
      const ts = String(e?.ts || '')
      if (!ts) return tipo
      try {
        const hora = new Intl.DateTimeFormat('en-GB', {
          timeZone: TZ,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(ts))
        return `${tipo}@${hora}`
      } catch {
        return tipo
      }
    })
    .join(' → ')
}

function rowOf(fecha, t, nombres, archivadoEn) {
  const awt = t.esperaTrasLlamadoMs != null ? String(t.esperaTrasLlamadoMs) : ''
  const ast = t.atencionMs != null ? String(t.atencionMs) : ''
  const sedeId = t.sedeId || ''
  const colaId = t.colaId || ''
  return [
    fecha,
    t.turnoId || '',
    t.fecha || fecha,
    sedeId,
    colaId,
    t.servicioId || '',
    t.codigo || '',
    t.estado || '',
    t.prioridad === true ? 'true' : 'false',
    t.requiereRegistro === true ? 'true' : 'false',
    t.duiVerificado === true ? 'true' : t.duiVerificado === false ? 'false' : '',
    t.ciudadanoKeyAtus || '',
    t.ciudadanoTipoDoc || '',
    t.ciudadanoDocNorm || '',
    t.ciudadanoDui || '',
    t.ciudadanoNombre || '',
    t.colaDestinoId || '',
    t.servicioDestinoId || '',
    t.origenLlegada || '',
    t.tomadoAt || '',
    t.llamadoAt || '',
    t.inicioAtencionAt || '',
    t.finAtencionAt || '',
    t.vecesLlamado != null ? String(t.vecesLlamado) : '0',
    t.reencolados != null ? String(t.reencolados) : '0',
    t.origenDeviceCode || '',
    t.casoId || '',
    t.atendidoPorUid || '',
    t.atendidoPorEmail || '',
    t.puestoEtiqueta || '',
    awt,
    ast,
    estadosEventos(t.eventos),
    archivadoEn,
    nombres.sedes.get(sedeId) || '',
    nombres.colas.get(colaId) || '',
    documentoOf(t),
    awt,
    ast,
    estadosLegibles(t.eventos),
  ]
}

async function loadNombres(db, docs) {
  const sedes = new Map()
  const colas = new Map()
  for (const t of docs) {
    const sid = String(t.sedeId || '').trim()
    const cid = String(t.colaId || '').trim()
    if (sid && !sedes.has(sid)) {
      const snap = await db.collection('sedes').doc(sid).get()
      sedes.set(sid, snap.exists ? String(snap.data()?.nombre || '') : '')
    }
    if (cid && !colas.has(cid)) {
      const snap = await db.collection('colas').doc(cid).get()
      colas.set(cid, snap.exists ? String(snap.data()?.nombre || '') : '')
    }
  }
  return { sedes, colas }
}

async function queryTurnosFecha(db, fecha) {
  const snap = await db
    .collection('turnos')
    .where('fecha', '==', fecha)
    .orderBy('secuencia', 'asc')
    .get()
  return snap.docs.map((d) => {
    const data = d.data() || {}
    if (!data.turnoId) data.turnoId = d.id
    return data
  })
}

async function sheetsFetch(client, path, init = {}) {
  const url = `${SHEETS}/${HIST_ID}${path}`
  const res = await client.request({
    url,
    method: init.method || 'GET',
    data: init.body,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  })
  return res.data
}

async function ensureHeader(client) {
  const meta = await sheetsFetch(client, '')
  const sheet =
    meta.sheets?.find((s) => s.properties?.title === 'DATOS') || meta.sheets?.[0]
  const title = sheet?.properties?.title || 'DATOS'
  const enc = encodeURIComponent(`'${title}'!1:1`)
  const head = await sheetsFetch(client, `/values/${enc}`)
  const first = head.values?.[0] || []
  if (first[0] !== 'fechaArchivo' || first.length < HEADERS.length) {
    const range = encodeURIComponent(`'${title}'!A1`)
    await sheetsFetch(client, `/values/${range}?valueInputOption=RAW`, {
      method: 'PUT',
      body: { values: [HEADERS] },
    })
  }
  return title
}

async function appendRows(client, title, rows) {
  if (!rows.length) return
  const range = encodeURIComponent(`'${title}'!A:A`)
  await sheetsFetch(
    client,
    `/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: 'POST', body: { values: rows } }
  )
}

async function main() {
  const sa = loadSa()
  initAdmin(sa)
  const db = getFirestore(undefined, DB_ID)

  const hasta = process.argv[3] || process.argv[2] || ymdInSv()
  const desde =
    process.argv[3] && process.argv[2] ? process.argv[2] : addDaysYmd(hasta, -6)

  const auth = new GoogleAuth({
    credentials: sa,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  })
  const client = await auth.getClient()
  const title = await ensureHeader(client)

  const archivadoEn = new Date().toISOString()
  let total = 0
  for (const fecha of eachYmd(desde, hasta)) {
    const docs = await queryTurnosFecha(db, fecha)
    const nombres = await loadNombres(db, docs)
    const rows = docs.map((t) => rowOf(fecha, t, nombres, archivadoEn))
    await appendRows(client, title, rows)
    total += rows.length
    console.log(`${fecha}: ${rows.length} filas`)
  }
  console.log(
    `OK: ${total} filas → https://docs.google.com/spreadsheets/d/${HIST_ID}/edit (${desde}…${hasta}, sin purge)`
  )
}

main().catch((err) => {
  console.error(err?.message || err)
  process.exit(1)
})
