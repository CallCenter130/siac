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
 * Ejemplo futuro (IT publica DNS + HTTPS):
 *   SIAC_PBX_FRAME_ORIGINS="https://pbx.example.com https://pbx.example.com:*"
 */
import fs from 'node:fs'

const file = new URL('../firebase.json', import.meta.url)
const RESPALDO_LAN = 'http://172.16.0.1 http://172.16.0.1:* http://172.16.8.1 http://172.16.8.1:*'
const desdeVariable = String(process.env.SIAC_PBX_FRAME_ORIGINS || '').trim()
const raw = desdeVariable || RESPALDO_LAN
const origins = raw.split(/\s+/).filter(Boolean)
const ok = /^https?:\/\/[A-Za-z0-9._-]+(?::[0-9]+|:\*)?$/

for (const origin of origins) {
  if (!ok.test(origin)) {
    console.error('Origen CSP rechazado:', origin)
    process.exit(1)
  }
}

let text = fs.readFileSync(file, 'utf8')
if (!text.includes('__SIAC_PBX_FRAME_SRC__')) {
  console.log('firebase.json no tiene el marcador PBX; no se reescribió.')
  process.exit(0)
}
text = text.replace('__SIAC_PBX_FRAME_SRC__', origins.join(' '))
fs.writeFileSync(file, text)
console.log('frame-src PBX:', origins.join(' '))
