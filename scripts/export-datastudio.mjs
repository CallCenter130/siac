/**
 * export-datastudio.mjs
 * Exporta datos de Firestore (gestiones CC + buzones) a CSV listos para
 * importar en Excel y luego alimentar Google Data Studio / Looker Studio.
 *
 * Genera 3 archivos:
 *   export/ds_gestiones_cc.csv         — 1 fila por gestión Call Center
 *   export/ds_informe_cc_mensual.csv   — misma base + dims Looker (informe PDF)
 *   export/ds_buzones_dia.csv          — 1 fila por día de buzón
 *   export/ds_productividad.csv        — 1 fila por agente/día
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

const REGION_ISO_BY_DEPT = {
  ahuachapan: 'SV-AH',
  cabanas: 'SV-CA',
  chalatenango: 'SV-CH',
  cuscatlan: 'SV-CU',
  'la libertad': 'SV-LI',
  'la paz': 'SV-PA',
  'la union': 'SV-UN',
  morazan: 'SV-MO',
  'san miguel': 'SV-SM',
  'san salvador': 'SV-SS',
  'san vicente': 'SV-SV',
  'santa ana': 'SV-SA',
  sonsonate: 'SV-SO',
  usulutan: 'SV-US',
}

function foldDept(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function regionIsoDeDepartamento(departamento) {
  return REGION_ISO_BY_DEPT[foldDept(departamento)] || ''
}

function buildGeoMetaById() {
  const map = {}
  try {
    const seed = JSON.parse(
      readFileSync(join(root, 'src/modules/mantenimiento/lib/seedGeografiaSv.json'), 'utf8')
    )
    for (const row of seed) {
      if (row.codCategoria !== 'DISTRITO' && row.tipo !== 'DISTRITO') continue
      const geoId = String(row.geoId || '').toUpperCase()
      if (!geoId) continue
      map[geoId] = {
        geoId,
        distrito: row.distrito || row.descripcion || row.lista || '',
        municipio: row.municipio || '',
        departamento: row.departamento || '',
        regionIso: row.regionIso || regionIsoDeDepartamento(row.departamento),
      }
    }
  } catch {
    /* seed opcional */
  }
  return map
}

function parseLabelGeo(raw) {
  const s = String(raw || '').trim()
  if (!s || !s.includes(',')) return null
  const parts = s.split(',').map((p) => p.trim())
  if (parts.length < 3) return null
  return {
    distrito: parts[0],
    municipio: parts[1],
    departamento: parts.slice(2).join(', ').trim(),
  }
}

function resolverGeo(extra, geoMetaById) {
  const geoId = String(extra?.geoId || '')
    .trim()
    .toUpperCase()
  const meta = geoId ? geoMetaById[geoId] : null
  let distrito = String(extra?.distrito || '').trim()
  let municipio = String(extra?.municipio || '').trim()
  let departamento = String(extra?.departamento || '').trim()
  const lugar = String(extra?.lugarContacto || '').trim()
  const parsed = parseLabelGeo(distrito) || parseLabelGeo(lugar)
  if (parsed) {
    if (!distrito || distrito.includes(',')) distrito = parsed.distrito
    if (!municipio) municipio = parsed.municipio
    if (!departamento) departamento = parsed.departamento
  }
  if (meta) {
    if (!distrito || distrito.includes(',')) distrito = meta.distrito || distrito
    if (!municipio) municipio = meta.municipio || ''
    if (!departamento) departamento = meta.departamento || ''
  }
  let lugarCorto = distrito
  if (lugarCorto.includes(',')) {
    lugarCorto = (parsed && parsed.distrito) || lugarCorto.split(',')[0].trim()
  }
  let regionIso = String(extra?.regionIso || '')
    .trim()
    .toUpperCase()
  if (!/^SV-[A-Z]{2}$/.test(regionIso)) {
    regionIso = (meta && meta.regionIso) || regionIsoDeDepartamento(departamento) || ''
  }
  return {
    lugarContacto: lugarCorto,
    distrito: lugarCorto,
    municipio,
    departamento,
    geoId: geoId || '',
    regionIso,
  }
}

function registradoEnFmt(val) {
  const hm = horaLocal(val)
  const f = fechaSv(val)
  if (!f) return ''
  return hm ? `${f} ${hm}` : f
}

function buildGeoIdToRegionIso() {
  const map = {}
  const meta = buildGeoMetaById()
  for (const [id, m] of Object.entries(meta)) {
    if (m.regionIso) map[id] = m.regionIso
  }
  return map
}

function regionIsoDesdeExtra(extra, geoIdToIso) {
  const geo = resolverGeo(extra, {})
  if (geo.regionIso) return geo.regionIso
  const geoId = String(extra?.geoId || '')
    .trim()
    .toUpperCase()
  if (geoId && geoIdToIso?.[geoId]) return geoIdToIso[geoId]
  return ''
}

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
    'motivos',
    'prioridad',
    'tipoContacto',
    'contactoNombre',
    'sexo',
    'telefonoContacto',
    'paisCodigo',
    'lugarContacto',
    'distritoLlamada',
    'municipioLlamada',
    'departamentoLlamada',
    'region_iso_code',
    'tipoLlamada',
    'extensionDestino',
    'personeria',
    'sectorEmpresa',
    'clasificacionEmpresa',
    'empresaNombre',
    'empresaPatrono',
    'empresaDireccion',
    'empresaDistrito',
    'empresaMunicipio',
    'empresaDepartamento',
    'empresaTelefono',
    'empresaEmail',
    'denuncianteNombre',
    'denuncianteDui',
    'denuncianteTelefono',
    'denuncianteCorreo',
    'denuncianteDistrito',
    'cierreMotivo',
    // Dimensiones Looker — informe mensual PDF
    'periodo',
    'anio',
    'mes',
    'mesNombre',
    'sexoLabel',
    'canalGrupo',
    'motivoPrincipal',
    'categoriaAsesoria',
    'categoriaInspeccion',
    'esConmutador',
    'esAsesoria',
    'esInspeccion',
    'esQuejas',
    'esGestionCanal',
    'ticket',
  ]

  const geoMeta = buildGeoMetaById()

  const rows = snap.docs.map((d) => {
    const g = d.data()
    const extra = g.datosExtra || {}
    const sec = extra.seccionServicio || g.seccionServicio || {}
    const empresa = g.datosEmpresa || {}
    const du = sec.datosUsuario || extra.datosUsuario || {}
    const geo = resolverGeo(extra, geoMeta)

    const fechaStr = fechaSv(g.registradoEn)
    const fecha = new Date(fechaStr + 'T12:00:00Z')
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
    const diaSemana = diasSemana[fecha.getUTCDay()] || ''

    const motivosArr = sec.motivos || extra.motivos || []
    const tipoServicio = String(g.tipoServicio || g.tramiteCod || '')
      .trim()
      .toUpperCase()
    const tipoLlamada = String(sec.tipoLlamada || '').trim()
    /** Conmutador: trámite fijo → tipo de llamada como motivo. */
    const motivos =
      tipoServicio === 'CONMUTADOR' && tipoLlamada
        ? tipoLlamada
        : (Array.isArray(motivosArr) ? motivosArr : []).join(' | ')

    const sexoRaw =
      sexoDesdeGestion(g) ||
      sexoPorKey.get(String(g.keyAtus || '').trim().toUpperCase()) ||
      ''
    const sexoU = String(sexoRaw).trim().toUpperCase()
    const sexoLabel =
      sexoU === 'H' || sexoU === 'HOMBRE' || sexoU.startsWith('HOMBRE')
        ? 'HOMBRE'
        : sexoU === 'M' || sexoU === 'MUJER' || sexoU.startsWith('MUJER')
          ? 'MUJER'
          : 'SIN DATO'

    const canalU = String(g.canal || '')
      .trim()
      .toUpperCase()
    let canalGrupo = 'Otros canales'
    if (
      canalU.includes('LLAMADA') ||
      canalU.includes('CORREO DE VOZ') ||
      canalU.includes('TELEFON')
    ) {
      canalGrupo = 'Llamadas atendidas'
    } else if (
      canalU.includes('CORREO') ||
      canalU === 'EMAIL' ||
      canalU.includes('BUZON') ||
      canalU.includes('REDES')
    ) {
      canalGrupo = 'Correos atendidos'
    }

    const motivoPrincipal =
      tipoServicio === 'CONMUTADOR' && tipoLlamada
        ? tipoLlamada
        : motivos
          ? String(motivos).split('|')[0].trim()
          : ''
    const esConmutador = tipoServicio === 'CONMUTADOR' ? 'S' : 'N'
    const esAsesoria =
      tipoServicio === 'ASESORIA' || tipoServicio === 'SOLICITUD DE TRAMITE' ? 'S' : 'N'
    const esInspeccion =
      tipoServicio.includes('INSPECCION') || tipoServicio.includes('INSPECCIÓN') ? 'S' : 'N'
    const esQuejas = tipoServicio.includes('QUEJA') ? 'S' : 'N'
    const esGestionCanal =
      canalGrupo === 'Llamadas atendidas' || canalGrupo === 'Correos atendidos' ? 'S' : 'N'
    const periodo = fechaStr.slice(0, 7)
    const anio = fechaStr.slice(0, 4)
    const mes = fechaStr.slice(5, 7)
    const mesNombres = [
      '',
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ]
    const mesNombre = mesNombres[Number(mes)] || ''

    const anonimo =
      extra.anonimo === true ||
      String(extra.contactoNombres || '').toUpperCase() === 'ANÓNIMO' ||
      String(extra.contactoNombres || '').toUpperCase() === 'ANONIMO'
    let contactoNombre = String(
      extra.contactoNombre ||
        [extra.contactoNombres, extra.contactoApellidos].filter(Boolean).join(' ') ||
        ''
    ).trim()
    if (anonimo) contactoNombre = 'ANÓNIMO'

    const denunciaAnon =
      extra.denunciaAnonima === true || sec.denunciaAnonima === true || anonimo
    let denuncianteNombre = String(du.nombre || '').trim()
    if (!denuncianteNombre && denunciaAnon) denuncianteNombre = 'ANÓNIMO'

    return [
      d.id,
      fechaStr,
      horaLocal(g.registradoEn),
      horaEntero(g.registradoEn),
      diaSemana,
      registradoEnFmt(g.registradoEn),
      g.agenteEmail || '',
      g.agenteNombre || '',
      g.canal || '',
      g.subcanal || '',
      g.tipoServicio || g.tramiteCod || '',
      sec.tramites?.[0] || g.tramiteNombre || '',
      motivos,
      g.prioridad || '',
      extra.tipoContacto || '',
      contactoNombre,
      sexoRaw,
      g.telefonoLlamada || extra.telefonoContacto || '',
      extra.paisCodigo || '',
      geo.lugarContacto || '',
      geo.distrito || '',
      geo.municipio || '',
      geo.departamento || '',
      geo.regionIso || '',
      sec.tipoLlamada || '',
      sec.extensionDestino || '',
      empresa.personeria || '',
      empresa.sector || '',
      empresa.clasificacion || '',
      empresa.nombre || '',
      empresa.patrono || '',
      empresa.direccion || '',
      empresa.distritoDenuncia || '',
      empresa.municipioDenuncia || '',
      empresa.departamentoDenuncia || '',
      empresa.telefonoEmpresa || '',
      empresa.emailEmpresa || '',
      denuncianteNombre,
      du.dui || '',
      du.celular || du.fijo || '',
      du.correo || extra.correoUsuario || '',
      du.distritoResidencia || '',
      g.cierreMotivo || '',
      periodo,
      anio,
      mes,
      mesNombre,
      sexoLabel,
      canalGrupo,
      motivoPrincipal,
      esAsesoria === 'S' ? motivoPrincipal || 'Otras asesorías' : '',
      esInspeccion === 'S' ? motivoPrincipal || 'Otras causas' : '',
      esConmutador,
      esAsesoria,
      esInspeccion,
      esQuejas,
      esGestionCanal,
      1,
    ]
  })

  writeCsv('ds_gestiones_cc.csv', headers, rows)
  writeCsv('ds_informe_cc_mensual.csv', headers, rows)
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
  console.log(`  ds_gestiones_cc.csv         : ${g} filas`)
  console.log(`  ds_informe_cc_mensual.csv   : ${g} filas`)
  console.log(`  ds_buzones_dia.csv          : ${b} filas`)
  console.log(`  ds_productividad.csv        : ${p} filas`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
})()
