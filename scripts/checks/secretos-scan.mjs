#!/usr/bin/env node
/**
 * Escáner de secretos antes de publicar. Revisa el bundle (dist) y las fuentes GAS (gas/)
 * y falla si encuentra material secreto. Solo informa archivo, línea y TIPO de patrón:
 * nunca imprime el texto encontrado.
 *
 *   node scripts/checks/secretos-scan.mjs                 # gas/ (estricto) y dist/ si existe
 *   node scripts/checks/secretos-scan.mjs --dir dist      # solo un directorio (modo bundle)
 *   node scripts/checks/secretos-scan.mjs --gas gas       # solo fuentes GAS (modo estricto)
 *
 * El bundle web lleva por diseño la apiKey pública de Firebase; por eso en dist no se prohíbe
 * AIza. El bundle ya NO lleva token de la Web API: cualquier token incrustado falla (SOLO_DIST).
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, relative, extname } from 'node:path'

const COMUNES = [
  ['llave privada PEM', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['JSON de cuenta de servicio (private_key)', /"private_key"\s*:\s*"-----/],
  ['webhook de Google Chat con key y token', /chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages\?[^\s"'`]*key=[A-Za-z0-9_-]{20,}[^\s"'`]*token=[A-Za-z0-9_%-]{20,}/],
  ['token OAuth de Google (ya29.)', /\bya29\.[A-Za-z0-9_-]{20,}/],
  ['token de GitHub', /\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ['refresh token de Google (1//)', /\b1\/\/0[A-Za-z0-9_-]{30,}/],
]
// Bundle: tokens incrustados (la Web API usa el ID token de Firebase, nunca un token fijo).
const SOLO_DIST = [
  ['nombre de variable de token en el bundle', /VITE_[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PRIVATE)/],
  ['token fijo en parámetro (token=…)', /[?&](?:token|apiToken|api_key|apikey)=[A-Za-z0-9_.~%-]{16,}/],
  ['token fijo asignado (token: "…")', /\b(?:token|apiToken|serviceToken|buzonesToken)\s*[:=]\s*["'][A-Za-z0-9_.~-]{16,}["']/],
  ['token fijo en searchParams/cuerpo ("token","…")', /["'](?:token|apiToken)["']\s*,\s*["'][A-Za-z0-9_.~-]{16,}["']/],
  ['hex de 64 (posible token)', /(?<![0-9a-fA-F])[0-9a-fA-F]{64}(?![0-9a-fA-F])/],
  // Vite incrusta import.meta.env.VITE_X como literal; el patrón "valor".trim() delata un token de entorno.
  ['literal de entorno con forma de token ("…".trim())', /["'](?!https?:|\/)[^"'\s]{16,200}["']\s*\)?\s*(?:\|\|\s*["']{2}\s*\)?\s*)?\.trim\(\)/],
]

const SOLO_GAS = [
  ['apiKey de Google (AIza)', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['hex de 64 (posible token)', /(?<![0-9a-fA-F])[0-9a-fA-F]{64}(?![0-9a-fA-F])/],
]
// Excepciones revisadas (archivo + tipo), con motivo. No agregar valores reales aquí.
const PERMITIDOS = [
  {
    archivo: 'gas/docs/API-ROLES-PUSH-SICAP.md',
    tipo: 'hex de 64 (posible token)',
    motivo: 'vector de prueba documentado: firma HMAC de una clave ficticia (clave-de-prueba-NO-USAR)',
  },
]
const permitido = (archivo, tipo) => PERMITIDOS.some((x) => x.archivo === archivo.replace(/\\/g, '/') && x.tipo === tipo)

const EXT = new Set(['.js', '.gs', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.html', '.css', '.map', '.txt', '.md', '.webmanifest', ''])

function* archivos(dir) {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre === '.git') continue
    const p = join(dir, nombre)
    const st = statSync(p)
    if (st.isDirectory()) yield* archivos(p)
    else if (EXT.has(extname(nombre)) && st.size < 20 * 1024 * 1024) yield p
  }
}

export function escanearTexto(texto, estricto) {
  const hallazgos = []
  const patrones = estricto ? COMUNES.concat(SOLO_GAS) : COMUNES.concat(SOLO_DIST)
  const lineas = texto.split('\n')
  for (let i = 0; i < lineas.length; i++) {
    for (const [tipo, re] of patrones) {
      if (re.test(lineas[i])) hallazgos.push({ linea: i + 1, tipo })
    }
  }
  return hallazgos
}

export function escanearDir(dir, estricto) {
  const out = []
  for (const f of archivos(dir)) {
    const archivo = relative(process.cwd(), f)
    for (const h of escanearTexto(readFileSync(f, 'utf8'), estricto)) if (!permitido(archivo, h.tipo)) out.push({ archivo, ...h })
  }
  return out
}

function main() {
  const args = process.argv.slice(2)
  const objetivos = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dir') objetivos.push([args[++i], false])
    else if (args[i] === '--gas') objetivos.push([args[++i], true])
  }
  if (!objetivos.length) {
    objetivos.push(['gas', true])
    if (existsSync('dist')) objetivos.push(['dist', false])
  }
  let total = 0
  for (const [dir, estricto] of objetivos) {
    if (!existsSync(dir)) {
      console.error('secretos-scan: no existe ' + dir)
      process.exit(2)
    }
    const h = escanearDir(dir, estricto)
    total += h.length
    for (const x of h) console.error('secretos-scan: ' + x.archivo + ':' + x.linea + ' → ' + x.tipo)
    console.log('secretos-scan: ' + dir + (estricto ? ' (estricto)' : '') + ' → ' + h.length + ' hallazgo(s)')
  }
  process.exit(total ? 1 : 0)
}

if (import.meta.url === 'file://' + process.argv[1]) main()
