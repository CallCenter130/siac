/**
 * Inventario de solo lectura para F0-SEG. No escribe.
 * Salida: conteos y uids enmascarados. // SIAC-2026-10-0001
 *
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "sa.json"
 *   node scripts/inventario-f0-seg.mjs
 */
import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { readFileSync, existsSync } from 'node:fs'

const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function init() {
  if (getApps().length) return
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (path && existsSync(path)) {
    const sa = JSON.parse(readFileSync(path, 'utf8'))
    initializeApp({ credential: cert(sa), projectId: sa.project_id || PROJECT })
    return
  }
  initializeApp({ credential: applicationDefault(), projectId: PROJECT })
}

function mascara(uid) {
  const s = String(uid || '')
  if (s.length < 6) return '***'
  return s.slice(0, 2) + '…' + s.slice(-2)
}

function bytes(data) {
  return Buffer.byteLength(JSON.stringify(data || {}), 'utf8')
}

async function maxBytes(db, coleccion, tope = 400) {
  const snap = await db.collection(coleccion).limit(tope).get()
  let max = 0
  snap.forEach((d) => {
    const n = bytes(d.data())
    if (n > max) max = n
  })
  return { coleccion, revisados: snap.size, maxBytes: max }
}

async function main() {
  init()
  const db = getFirestore(undefined, DB_ID)
  const users = await db.collection('users').get()
  const nacionales = new Set([
    'ROOT', 'ADMIN', 'AUDITOR', 'ADMIN_COMUNICACION', 'AGENTE_CC', 'SUPERVISOR_CC',
    'JEFE_CC', 'CORREO_CC', 'NORMATIVA', 'EDITOR_DG', 'REVISOR_DG',
  ])
  const sinSede = []
  const conNacional = []
  users.forEach((d) => {
    const data = d.data() || {}
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : []
    if (!roles.includes('ADMIN_SEDE')) return
    const sedes = Array.isArray(data.sedeIds) ? data.sedeIds.filter(Boolean) : []
    if (!sedes.length) sinSede.push(mascara(d.id))
    if (roles.some((r) => nacionales.has(r))) conNacional.push(mascara(d.id))
  })
  const tamanos = []
  for (const col of ['identity', 'listasMaestras', 'uiCopy', 'configOperativo', 'gestiones']) {
    tamanos.push(await maxBytes(db, col))
  }
  const turnos = await db.collection('turnos').limit(500).get()
  const porDia = {}
  let transiciones = 0
  let conHistorial = 0
  turnos.forEach((d) => {
    const data = d.data() || {}
    const dia = String(data.fecha || 'sin-fecha')
    porDia[dia] = (porDia[dia] || 0) + 1
    const h = data.historial
    if (h && typeof h === 'object') {
      conHistorial += 1
      transiciones += Object.keys(h).length
    }
  })
  const dias = Object.keys(porDia).length || 1
  const salida = {
    adminSedeSinSede: { n: sinSede.length, uids: sinSede },
    adminSedeConRolNacional: { n: conNacional.length, uids: conNacional },
    tamanos,
    turnos: {
      revisados: turnos.size,
      diasDistintos: Object.keys(porDia).length,
      promedioPorDia: Math.round(turnos.size / dias),
      conHistorial,
      transiciones,
    },
  }
  console.log(JSON.stringify(salida, null, 2))
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'inventario falló')
  process.exit(1)
})
