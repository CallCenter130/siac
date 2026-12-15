/**
 * Sustituye __SIAC_PBX_FRAME_SRC__ en firebase.json.
 *
 * Origen, en este orden:
 * 1. SIAC_PBX_FRAME_ORIGINS (en GitHub Actions es la variable del repo
 *    vars.SIAC_PBX_FRAME_ORIGINS). Orígenes separados por espacio.
 * 2. Respaldo LAN de abajo, solo si esa variable viene vacía. Es el
 *    comportamiento actual del CSP: el iframe de la planta no queda sin
 *    frame-src en PROD.
 *
 * El log no imprime orígenes. Solo `origenes=<n> sha=<8 hex>`.
 * Si el valor viene de la variable (o de un secreto con el mismo nombre),
 * se registra con ::add-mask:: antes de validar y de escribir el archivo.
 *
 * Ejemplo futuro (IT publica DNS + HTTPS):
 *   SIAC_PBX_FRAME_ORIGINS="https://pbx.example.com https://pbx.example.com:*"
 */
import crypto from 'node:crypto'
import fs from 'node:fs'

const file = new URL('../firebase.json', import.meta.url)
const RESPALDO_LAN = 'http://172.16.0.1 http://172.16.0.1:* http://172.16.8.1 http://172.16.8.1:*'
const desdeVariable = String(process.env.SIAC_PBX_FRAME_ORIGINS || '').trim()

/** Registra el texto en el log de Actions. No se usa para el respaldo fijo. */
function enmascarar(valor) {
  const texto = String(valor ?? '').trim()
  if (!texto || /[\r\n]/.test(texto)) return
  process.stdout.write(`::add-mask::${texto}\n`)
}

function hostDeOrigen(origin) {
  return origin.replace(/^https?:\/\//, '').replace(/:\*$/, '').replace(/:\d+$/, '')
}

if (desdeVariable) {
  enmascarar(desdeVariable)
}

const raw = desdeVariable || RESPALDO_LAN
const origins = raw.split(/\s+/).filter(Boolean)

if (desdeVariable) {
  const unido = origins.join(' ')
  if (unido !== desdeVariable) enmascarar(unido)
  for (const origin of origins) {
    enmascarar(origin)
    const host = hostDeOrigen(origin)
    if (host && host !== origin) enmascarar(host)
  }
}

const ok = /^https?:\/\/[A-Za-z0-9._-]+(?::[0-9]+|:\*)?$/

for (const origin of origins) {
  if (!ok.test(origin)) {
    console.error('Origen CSP rechazado.')
    process.exit(1)
  }
}

let text = fs.readFileSync(file, 'utf8')
if (!text.includes('__SIAC_PBX_FRAME_SRC__')) {
  console.log('firebase.json no tiene el marcador PBX; no se reescribió.')
  process.exit(0)
}
text = text.replaceAll('__SIAC_PBX_FRAME_SRC__', origins.join(' '))
fs.writeFileSync(file, text)
const sha = crypto.createHash('sha256').update(origins.join(' '), 'utf8').digest('hex').slice(0, 8)
console.log(`origenes=${origins.length} sha=${sha}`)
