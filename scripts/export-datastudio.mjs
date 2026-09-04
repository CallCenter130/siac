/**
 * export-datastudio.mjs
 * Exporta datos de Firestore (gestiones CC + buzones) a CSV listos para
 * importar en Excel y luego alimentar Google Data Studio / Looker Studio.
 *
 * Genera 3 archivos:
 *   export/ds_gestiones_cc.csv   — 1 fila por gestión Call Center
 *   export/ds_buzones_dia.csv    — 1 fila por día de buzón
 *   export/ds_productividad.csv  — 1 fila por agente/día
 *
 * Uso (PowerShell):
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\secrets\mtpssv-sa.json"
 *   node scripts/export-datastudio.mjs
 *
 * Filtros opcionales (variables de entorno):
 *   DESDE=2026-08-01   fecha inicio (inclusive, zona SV)
 *   HASTA=2026-09-03   fecha fin    (inclusive, zona SV)
 *   LIMIT=5000         máximo de gestiones a exportar (default 10000)
 */

import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

const DESDE = process.env.DESDE || '2026-01-01'
const HASTA = process.env.HASTA || new Date().toISOString().slice(0, 10)
const LIMIT = Number(process.env.LIMIT) || 10000

// ── Admin SDK ───────────────────────────────────────────────────────────────

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credPath) {
    console.error(
      'Falta GOOGLE_APPLICATION_CREDENTIALS.\n' +
        'PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\secrets\\mtpssv-sa.json"'
    )
    process.exit(1)
  }
  if (!existsSync(credPath)) {
    console.error('Archivo de credenciales no encontrado: ' + credPath)
    process.exit(1)
  }
  const sa = JSON.parse(readFileSync(credPath, 'utf8'))
  initializeApp({ credential: cert(sa), projectId: PROJECT })
}

function db() {
  return getFirestore(DB_ID)
}

// ── Helpers CSV ─────────────────────────────────────────────────────────────

function esc(v) {
  if (v === null || v === undefined) return ''
  const s = String(v).replace(/"/g, '""')
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s
}

function row(values) {
  return values.map(esc).join(',')
}

function writeCsv(filename, headers, rows) {
  const outDir = join(root, 'export')
  mkdirSync(outDir, { recursive: true })
  const path = join(outDir, filename)
  const lines = [headers.join(','), ...rows.map(row)]
  writeFileSync(path, '\uFEFF' + lines.join('\r\n'), 'utf8')
  console.log(`  ✓ ${filename}  (${rows.length} filas)  →  ${path}`)
}

/** Convierte Timestamp de Firestore o string ISO a fecha SV (yyyy-mm-dd). */
function fechaSv(val) {
  if (!val) return ''
  let iso
  if (typeof val === 'object' && val._seconds !== undefined) {
    iso = new Date(val._seconds * 1000).toISOString()
  } else if (val instanceof Timestamp) {
    iso = val.toDate().toISOString()
  } else {
    iso = String(val)
  }
  // Restar 6 horas (UTC-6 El Salvador)
  const d = new Date(iso)
  d.setUTCHours(d.getUTCHours() - 6)
  return d.toISOString().slice(0, 10)
}

function horaLocal(val) {
  if (!val) return ''
  let iso
  if (typeof val === 'object' && val._seconds !== undefined) {
    iso = new Date(val._seconds * 1000).toISOString()
  } else {
    iso = String(val)
  }
  const d = new Date(iso)
  d.setUTCHours(d.getUTCHours() - 6)
  return d.toISOString().slice(11, 16) // HH:MM
}

function horaEntero(val) {
  const hm = horaLocal(val)
  if (!hm) return ''
  return String(Number(hm.slice(0, 2)))
}

/** H/M/F → HOMBRE | MUJER (mismo criterio del tablero 130). */
function etiquetaSexo(raw) {
  const v = String(raw || '')
    .trim()
    .toUpperCase()
  if (!v) return ''
  if (v === 'H' || v === 'MASCULINO' || v === 'HOMBRE' || v === 'MALE') return 'HOMBRE'
  if (v === 'M' || v === 'F' || v === 'FEMENINO' || v === 'MUJER' || v === 'FEMALE') return 'MUJER'
  return v
}

function sexoDesdeGestion(g) {
  const extra = g.datosExtra || {}
  const sec = extra.seccionServicio || g.seccionServicio || {}
  const du = sec.datosUsuario || extra.datosUsuario || {}
  return etiquetaSexo(g.sexo || extra.sexo || sec.sexo || du.sexo)
}

/** Carga sexo desde ciudadanos/{keyAtus} (el campo no se guarda en gestiones). */
async function mapaSexoPorKey(keys) {
  const unicos = [...new Set(keys.map((k) => String(k || '').trim().toUpperCase()).filter(Boolean))]
  const map = new Map()
  const firestore = db()
  const CHUNK = 100
  for (let i = 0; i < unicos.length; i += CHUNK) {
    const slice = unicos.slice(i, i + CHUNK)
    const refs = slice.map((k) => firestore.collection('ciudadanos').doc(k))
    const snaps = await firestore.getAll(...refs)
    for (const s of snaps) {
      if (!s.exists) continue
      const d = s.data() || {}
      const sexo = etiquetaSexo(d.sexo)
      if (sexo) map.set(s.id.toUpperCase(), sexo)
    }
  }
  return map
}

// ── 1. GESTIONES CC ─────────────────────────────────────────────────────────

async function exportarGestiones() {
  console.log('\n[1/3] Descargando gestiones Call Center...')

  const desdeIso = DESDE + 'T06:00:00.000Z' // 00:00 SV = 06:00 UTC
  const hastaIso = HASTA + 'T30:00:00.000Z' // 23:59:59 SV = 05:59:59 UTC día siguiente
  const hastaFin = new Date(HASTA)
  hastaFin.setUTCDate(hastaFin.getUTCDate() + 1)
  const hastaIsoReal = hastaFin.toISOString().slice(0, 10) + 'T06:00:00.000Z'

  const snap = await db()
    .collection('gestiones')
    .where('origen', '==', 'CALLCENTER')
    .where('registradoEn', '>=', desdeIso)
    .where('registradoEn', '<=', hastaIsoReal)
    .orderBy('registradoEn', 'asc')
    .limit(LIMIT)
    .get()

  console.log(`  Encontradas: ${snap.size} gestiones`)

  const keys = snap.docs.map((d) => String(d.data().keyAtus || ''))
  const sexoPorKey = await mapaSexoPorKey(keys)
  console.log(`  Fichas con sexo: ${sexoPorKey.size} de ${new Set(keys.filter(Boolean)).size} ciudadanos`)

  const headers = [
    'gestionId',
    'fecha_sv',
    'hora_sv',
    'hora_entero',
    'dia_semana',
    'registradoEn',
    'agenteEmail',
    'agenteNombre',
    'canal',
    'subcanal',
    'tipoServicio',
    'tramiteNombre',
    'tramitesCod',
    'motivos',
    'motivosCod',
    'estado',
    'prioridad',
    'keyAtus',
    'casoId',
    'tipoContacto',
    'lugarContacto',
    'distrito',
    'geoId',
    'sedeId',
    'oficinaCod',
    'oficinaNombre',
    'tipoLlamada',
    'extensionDestino',
    'personeria',
    'sectorEmpresa',
    'tieneEmailThread',
    'emailThreadId',
    'callId',
    'cierreMotivo',
    'sexo',
  ]

  const rows = snap.docs.map((d) => {
    const g = d.data()
    const extra = g.datosExtra || {}
    const sec = extra.seccionServicio || g.seccionServicio || {}
    const empresa = g.datosEmpresa || {}

    const fechaStr = fechaSv(g.registradoEn)
    const fecha = new Date(fechaStr + 'T12:00:00Z')
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
    const diaSemana = diasSemana[fecha.getUTCDay()] || ''

    const tramitesCod = (
      sec.tramitesCod || extra.tramitesCod || (g.tramiteCod ? [g.tramiteCod] : [])
    ).join(' | ')
    const motivos = (sec.motivos || []).join(' | ')
    const motivosCod = (sec.motivosCod || []).join(' | ')

    return [
      d.id,
      fechaStr,
      horaLocal(g.registradoEn),
      horaEntero(g.registradoEn),
      diaSemana,
      g.registradoEn || '',
      g.agenteEmail || '',
      g.agenteNombre || '',
      g.canal || '',
      g.subcanal || '',
      g.tipoServicio || g.tramiteCod || '',
      sec.tramites?.[0] || g.tramiteNombre || '',
      tramitesCod,
      motivos,
      motivosCod,
      g.estado || '',
      g.prioridad || '',
      g.keyAtus || '',
      g.casoId || '',
      extra.tipoContacto || '',
      extra.lugarContacto || '',
      extra.distrito || '',
      extra.geoId || '',
      g.sedeId || '',
      g.oficinaCod || '',
      g.oficinaNombre || '',
      sec.tipoLlamada || '',
      sec.extensionDestino || '',
      empresa.personeria || '',
      empresa.sector || '',
      g.emailThreadId ? 'SI' : 'NO',
      g.emailThreadId || '',
      g.callId || '',
      g.cierreMotivo || '',
      sexoDesdeGestion(g) || sexoPorKey.get(String(g.keyAtus || '').trim().toUpperCase()) || '',
    ]
  })

  writeCsv('ds_gestiones_cc.csv', headers, rows)
  return rows.length
}

// ── 2. BUZONES POR DÍA ──────────────────────────────────────────────────────

async function exportarBuzonesDia() {
  console.log('\n[2/3] Descargando ccBuzonDia...')

  const snap = await db()
    .collection('ccBuzonDia')
    .where('fecha', '>=', DESDE)
    .where('fecha', '<=', HASTA)
    .orderBy('fecha', 'asc')
    .get()

  console.log(`  Encontrados: ${snap.size} días`)

  const headers = [
    'fecha',
    'dia_semana',
    'abiertoPor',
    'abiertoEn',
    // Carga
    'carga_total',
    'carga_asesoria',
    'carga_buzon',
    // Acarreo (pendientes del día anterior)
    'acarreo_total',
    'acarreo_asesoria',
    'acarreo_buzon',
    // Nuevos del día
    'nuevos_total',
    'nuevos_asesoria',
    'nuevos_buzon',
    // Gestionados
    'gestionados_total',
    'gestionados_asesoria',
    'gestionados_buzon',
    // Pendientes al cierre
    'pendientes_total',
    'pendientes_asesoria',
    'pendientes_buzon',
    // Tasa resolución
    'tasa_resolucion_pct',
  ]

  const rows = snap.docs.map((d) => {
    const b = d.data()
    const fecha = String(b.fecha || d.id)
    const fechaObj = new Date(fecha + 'T12:00:00Z')
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
    const diaSemana = diasSemana[fechaObj.getUTCDay()] || ''

    const carga = b.carga || {}
    const acarreo = b.acarreo || {}
    const nuevos = b.nuevos || {}
    const gestionados = b.gestionados || {}
    const pendientes = b.pendientes || {}

    const tasaPct =
      carga.total > 0
        ? ((gestionados.total / carga.total) * 100).toFixed(1)
        : ''

    return [
      fecha,
      diaSemana,
      b.abiertoPor || '',
      b.abiertoEn || '',
      carga.total || 0,
      carga.asesoria || 0,
      carga.buzon || 0,
      acarreo.total || 0,
      acarreo.asesoria || 0,
      acarreo.buzon || 0,
      nuevos.total || 0,
      nuevos.asesoria || 0,
      nuevos.buzon || 0,
      gestionados.total || 0,
      gestionados.asesoria || 0,
      gestionados.buzon || 0,
      pendientes.total || 0,
      pendientes.asesoria || 0,
      pendientes.buzon || 0,
      tasaPct,
    ]
  })

  writeCsv('ds_buzones_dia.csv', headers, rows)
  return rows.length
}

// ── 3. PRODUCTIVIDAD POR AGENTE/DÍA ─────────────────────────────────────────

async function exportarProductividad() {
  console.log('\n[3/3] Calculando productividad por agente/día...')

  const desdeIso = DESDE + 'T06:00:00.000Z'
  const hastaFin = new Date(HASTA)
  hastaFin.setUTCDate(hastaFin.getUTCDate() + 1)
  const hastaIsoReal = hastaFin.toISOString().slice(0, 10) + 'T06:00:00.000Z'

  const snap = await db()
    .collection('gestiones')
    .where('origen', '==', 'CALLCENTER')
    .where('registradoEn', '>=', desdeIso)
    .where('registradoEn', '<=', hastaIsoReal)
    .orderBy('registradoEn', 'asc')
    .limit(LIMIT)
    .get()

  /** @type {Map<string, { fecha, agente, nombre, canal_counts, estado_counts, total }>} */
  const agDay = new Map()

  for (const d of snap.docs) {
    const g = d.data()
    const fecha = fechaSv(g.registradoEn)
    const agente = (g.agenteEmail || '').toLowerCase()
    const nombre = g.agenteNombre || agente
    const canal = g.canal || 'DESCONOCIDO'
    const estado = g.estado || 'DESCONOCIDO'

    const key = `${fecha}||${agente}`
    if (!agDay.has(key)) {
      agDay.set(key, {
        fecha,
        agente,
        nombre,
        total: 0,
        canal_LLAMADA_ENTRANTE: 0,
        canal_MEDIOS_DIGITALES: 0,
        canal_LLAMADA_SALIENTE: 0,
        canal_OTRO: 0,
        estado_CERRADA: 0,
        estado_ABIERTA: 0,
        estado_EN_PROCESO: 0,
        estado_DERIVADA_PRESENCIAL: 0,
        estado_OTRO: 0,
      })
    }
    const r = agDay.get(key)
    r.total++

    // Canal
    const canalKey = `canal_${canal.replace(/\s+/g, '_')}`
    if (canalKey in r) r[canalKey]++
    else r.canal_OTRO++

    // Estado
    const estadoKey = `estado_${estado}`
    if (estadoKey in r) r[estadoKey]++
    else r.estado_OTRO++
  }

  console.log(`  Pares agente/día: ${agDay.size}`)

  const headers = [
    'fecha',
    'dia_semana',
    'agenteEmail',
    'agenteNombre',
    'total',
    'canal_LLAMADA_ENTRANTE',
    'canal_MEDIOS_DIGITALES',
    'canal_LLAMADA_SALIENTE',
    'canal_OTRO',
    'estado_CERRADA',
    'estado_ABIERTA',
    'estado_EN_PROCESO',
    'estado_DERIVADA_PRESENCIAL',
    'estado_OTRO',
  ]

  const rows = Array.from(agDay.values()).map((r) => {
    const fechaObj = new Date(r.fecha + 'T12:00:00Z')
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
    const diaSemana = diasSemana[fechaObj.getUTCDay()] || ''
    return [
      r.fecha,
      diaSemana,
      r.agente,
      r.nombre,
      r.total,
      r.canal_LLAMADA_ENTRANTE,
      r.canal_MEDIOS_DIGITALES,
      r.canal_LLAMADA_SALIENTE,
      r.canal_OTRO,
      r.estado_CERRADA,
      r.estado_ABIERTA,
      r.estado_EN_PROCESO,
      r.estado_DERIVADA_PRESENCIAL,
      r.estado_OTRO,
    ]
  })

  writeCsv('ds_productividad.csv', headers, rows)
  return rows.length
}

// ── Main ─────────────────────────────────────────────────────────────────────

;(async () => {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('  Export Data Studio — SIAC Call Center')
  console.log(`  Rango: ${DESDE}  →  ${HASTA}`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

  initAdmin()

  const [g, b, p] = await Promise.all([
    exportarGestiones(),
    exportarBuzonesDia(),
    exportarProductividad(),
  ])

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log(`  Listo. Archivos en:  ${join(root, 'export')}`)
  console.log(`  ds_gestiones_cc.csv    : ${g} filas`)
  console.log(`  ds_buzones_dia.csv     : ${b} filas`)
  console.log(`  ds_productividad.csv   : ${p} filas`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
})()
