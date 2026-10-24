/**
 * F0-SEG2 — escáner de DUI, correos, citas e IP privadas.
 * La IP se busca en todo el árbol versionado. Solo se omite la lista
 * `ips-permitidas.json` (puente de planta). Informa ruta y línea.
 * Nunca imprime el valor encontrado.
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(AQUI, '..', '..')
const PERMITIDOS_PATH = join(AQUI, 'correos-permitidos.json')
const IPS_PERMITIDAS_PATH = join(AQUI, 'ips-permitidas.json')

const BINARIOS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2',
  '.pdf', '.xlsx', '.xls', '.zip', '.wasm', '.woff2',
])

const DUI = /\b\d{8}-\d\b/g
const CORREO = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
/** Identificador externo de cita (letra, dígito, sigla y correlativo). El ejemplo CITA-EJEMPLO-0001 no entra. */
const CITA_EXTERNA = /\b[A-Z]\d-[A-Z]{2,}-C\d{5,}\b/g
const IP_INTERNA = /\b(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})\b/g
const MARCA_LICENCIA = /copyright|@author|@license|all rights reserved/i
const DOMINIOS_LIBRES = new Set(['dominio.test', 'example.com'])
const DUI_PERMITIDO = '00000000-0'

function normalizarRutaLista(ruta) {
  return String(ruta).replace(/\\/g, '/').replace(/^\.\//, '')
}

/** Rutas versionadas donde una IP privada es el ancla del puente de planta. El resto del árbol es hallazgo. */
export function cargarIpsPermitidas(ruta = IPS_PERMITIDAS_PATH) {
  const data = JSON.parse(readFileSync(ruta, 'utf8'))
  const lista = Array.isArray(data.rutas) ? data.rutas : []
  return new Set(lista.map(normalizarRutaLista))
}

/**
 * Excepción por línea, no por archivo. `contieneTodas` son fragmentos que
 * tienen que estar juntos en esa línea (la cabecera CSP).
 */
export function cargarCabecerasIp(ruta = IPS_PERMITIDAS_PATH) {
  const data = JSON.parse(readFileSync(ruta, 'utf8'))
  const lista = Array.isArray(data.cabeceras) ? data.cabeceras : []
  return lista.map((item) => ({
    ruta: normalizarRutaLista(item.ruta || ''),
    contieneTodas: (Array.isArray(item.contieneTodas) ? item.contieneTodas : []).map((t) => String(t)),
  }))
}

function rutaIpPermitida(ruta, permitidas) {
  const norm = String(ruta).replace(/\\/g, '/')
  return permitidas.has(norm)
}

function lineaPermiteIp(ruta, linea, permitidas, cabeceras) {
  if (rutaIpPermitida(ruta, permitidas)) return true
  const norm = String(ruta).replace(/\\/g, '/')
  for (const cab of cabeceras) {
    if (cab.ruta !== norm || cab.contieneTodas.length === 0) continue
    if (cab.contieneTodas.every((frag) => linea.includes(frag))) return true
  }
  return false
}

/** Cabecera corta de licencia. Una línea minificada no cuenta, aunque diga copyright. */
function lineaEsAvisoLicencia(linea) {
  const t = linea.trim()
  if (!t || t.length > 300) return false
  if (!MARCA_LICENCIA.test(t)) return false
  if (/[{};]|=>|\b(function|const|let|var|import|export|return)\b/.test(t)) return false
  return true
}

/** Quita el comentario de licencia y deja el resto de la línea para seguir buscando correos. */
function enmascararAvisosLicencia(linea) {
  let out = linea.replace(/\/\*[\s\S]*?\*\//g, (bloque) =>
    MARCA_LICENCIA.test(bloque) ? ' '.repeat(bloque.length) : bloque,
  )
  out = out.replace(/(^|[^:])(\/\/[^\n]*)/g, (todo, pre, comentario) =>
    MARCA_LICENCIA.test(comentario) ? pre + ' '.repeat(comentario.length) : todo,
  )
  return out
}

export function cargarPermitidos(ruta = PERMITIDOS_PATH) {
  const data = JSON.parse(readFileSync(ruta, 'utf8'))
  const lista = Array.isArray(data.correos) ? data.correos : []
  return new Set(lista.map((c) => String(c).toLowerCase()))
}

export function revisarTexto(texto, ruta, permitidos, opciones = {}) {
  const hallazgos = []
  const ipsPermitidas = opciones.ipsPermitidas || cargarIpsPermitidas()
  const cabecerasIp = opciones.cabecerasIp !== undefined
    ? opciones.cabecerasIp
    : (opciones.ipsPermitidas ? [] : cargarCabecerasIp())
  const lineas = String(texto).split(/\n/)
  lineas.forEach((linea, i) => {
    const n = i + 1
    for (const m of linea.matchAll(DUI)) {
      if (m[0] !== DUI_PERMITIDO) hallazgos.push({ ruta, linea: n, tipo: 'dui' })
    }
    for (const coincidencia of linea.matchAll(CITA_EXTERNA)) {
      if (coincidencia[0]) hallazgos.push({ ruta, linea: n, tipo: 'cita' })
    }
    if (!lineaPermiteIp(ruta, linea, ipsPermitidas, cabecerasIp)) {
      for (const coincidencia of linea.matchAll(IP_INTERNA)) {
        if (coincidencia[0]) hallazgos.push({ ruta, linea: n, tipo: 'ip' })
      }
    }
    const paraCorreo = opciones.ignorarLicencia && lineaEsAvisoLicencia(linea)
      ? ''
      : (opciones.ignorarLicencia ? enmascararAvisosLicencia(linea) : linea)
    for (const m of paraCorreo.matchAll(CORREO)) {
      const correo = m[0].toLowerCase()
      const dominio = correo.split('@')[1] || ''
      if (DOMINIOS_LIBRES.has(dominio)) continue
      if (permitidos.has(correo)) continue
      hallazgos.push({ ruta, linea: n, tipo: 'correo' })
    }
  })
  return hallazgos
}

function esBinario(rel) {
  const norm = rel.replace(/\\/g, '/')
  if (norm === 'package-lock.json' || norm.endsWith('/package-lock.json')) return true
  return BINARIOS.has(extname(norm).toLowerCase())
}

export function archivosVersionados(cwd = RAIZ) {
  return execSync('git ls-files -z', { cwd, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
}

export function revisarVersionados(cwd = RAIZ, permitidos = cargarPermitidos()) {
  const hallazgos = []
  const opcionesIp = {
    ipsPermitidas: cargarIpsPermitidas(),
    cabecerasIp: cargarCabecerasIp(),
  }
  for (const rel of archivosVersionados(cwd)) {
    if (esBinario(rel)) continue
    const abs = join(cwd, rel)
    if (!existsSync(abs)) continue
    const buf = readFileSync(abs)
    if (buf.includes(0)) continue
    const ruta = rel.replace(/\\/g, '/')
    hallazgos.push(...revisarTexto(buf.toString('utf8'), ruta, permitidos, opcionesIp))
  }
  return hallazgos
}

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) walk(abs, acc)
    else acc.push(abs)
  }
  return acc
}

/**
 * Revisa un directorio de build.
 * `ausente` y `vacio` no son un resultado limpio: no hubo texto que revisar.
 */
export function revisarDirectorio(dir, permitidos = cargarPermitidos(), raiz = dir) {
  if (!existsSync(dir)) return { estado: 'ausente', hallazgos: [] }
  const hallazgos = []
  let revisados = 0
  const opcionesIp = {
    ipsPermitidas: cargarIpsPermitidas(),
    cabecerasIp: cargarCabecerasIp(),
    ignorarLicencia: true,
  }
  for (const abs of walk(dir)) {
    const rel = relative(raiz, abs).replace(/\\/g, '/')
    if (esBinario(rel)) continue
    const st = statSync(abs)
    if (!st.isFile() || st.size > 20_000_000) continue
    const buf = readFileSync(abs)
    if (buf.includes(0)) continue
    revisados += 1
    hallazgos.push(...revisarTexto(buf.toString('utf8'), rel, permitidos, opcionesIp))
  }
  if (revisados === 0) return { estado: 'vacio', hallazgos }
  return { estado: 'ok', hallazgos }
}

export function informar(hallazgos) {
  for (const h of hallazgos) {
    console.error(`${h.ruta}:${h.linea} ${h.tipo}`)
  }
}

function esCli() {
  const argv = process.argv[1] || ''
  return argv.replace(/\\/g, '/').endsWith('scripts/checks/anti-datos-personales.mjs')
}

if (esCli()) {
  const idx = process.argv.indexOf('--dir')
  const permitidos = cargarPermitidos()
  if (idx >= 0) {
    const relDir = process.argv[idx + 1] || 'dist'
    const destino = isAbsolute(relDir) ? relDir : join(RAIZ, relDir)
    const resultado = revisarDirectorio(destino, permitidos, RAIZ)
    if (resultado.estado === 'ausente') {
      console.error(`directorio ausente: ${relDir}`)
      process.exit(1)
    }
    if (resultado.estado === 'vacio') {
      console.error(`directorio vacío: ${relDir}`)
      process.exit(1)
    }
    informar(resultado.hallazgos)
    if (resultado.hallazgos.length) process.exit(1)
  } else {
    const hallazgos = revisarVersionados(RAIZ, permitidos)
    informar(hallazgos)
    if (hallazgos.length) process.exit(1)
  }
}
