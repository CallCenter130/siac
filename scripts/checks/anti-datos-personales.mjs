/**
 * F0-SEG2 — escáner de DUI y correos.
 * Informa ruta y línea. Nunca imprime el valor encontrado.
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(AQUI, '..', '..')
const PERMITIDOS_PATH = join(AQUI, 'correos-permitidos.json')

const BINARIOS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2',
  '.pdf', '.xlsx', '.xls', '.zip', '.wasm', '.woff2',
])

const DUI = /\b\d{8}-\d\b/g
const CORREO = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const DOMINIOS_LIBRES = new Set(['dominio.test', 'example.com'])
const DUI_PERMITIDO = '00000000-0'

export function cargarPermitidos(ruta = PERMITIDOS_PATH) {
  const data = JSON.parse(readFileSync(ruta, 'utf8'))
  const lista = Array.isArray(data.correos) ? data.correos : []
  return new Set(lista.map((c) => String(c).toLowerCase()))
}

export function revisarTexto(texto, ruta, permitidos, opciones = {}) {
  const hallazgos = []
  const lineas = String(texto).split(/\n/)
  lineas.forEach((linea, i) => {
    const licencia = opciones.ignorarLicencia && /copyright|@author|@license|all rights reserved/i.test(linea)
    for (const m of linea.matchAll(DUI)) {
      if (m[0] !== DUI_PERMITIDO) hallazgos.push({ ruta, linea: i + 1, tipo: 'dui' })
    }
    if (licencia) return
    for (const m of linea.matchAll(CORREO)) {
      const correo = m[0].toLowerCase()
      const dominio = correo.split('@')[1] || ''
      if (DOMINIOS_LIBRES.has(dominio)) continue
      if (permitidos.has(correo)) continue
      hallazgos.push({ ruta, linea: i + 1, tipo: 'correo' })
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
  for (const rel of archivosVersionados(cwd)) {
    if (esBinario(rel)) continue
    const abs = join(cwd, rel)
    if (!existsSync(abs)) continue
    const buf = readFileSync(abs)
    if (buf.includes(0)) continue
    const ruta = rel.replace(/\\/g, '/')
    hallazgos.push(...revisarTexto(buf.toString('utf8'), ruta, permitidos))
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

export function revisarDirectorio(dir, permitidos = cargarPermitidos(), raiz = dir) {
  const hallazgos = []
  for (const abs of walk(dir)) {
    const rel = relative(raiz, abs).replace(/\\/g, '/')
    if (esBinario(rel)) continue
    const st = statSync(abs)
    if (!st.isFile() || st.size > 20_000_000) continue
    const buf = readFileSync(abs)
    if (buf.includes(0)) continue
    hallazgos.push(...revisarTexto(buf.toString('utf8'), rel, permitidos, { ignorarLicencia: true }))
  }
  return hallazgos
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
  const hallazgos = idx >= 0
    ? revisarDirectorio(join(RAIZ, process.argv[idx + 1] || 'dist'), permitidos, RAIZ)
    : revisarVersionados(RAIZ, permitidos)
  informar(hallazgos)
  if (hallazgos.length) process.exit(1)
}
