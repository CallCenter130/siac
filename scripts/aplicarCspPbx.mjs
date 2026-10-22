/**
 * Sustituye __SIAC_PBX_FRAME_SRC__ en firebase.json.
 * SIAC_PBX_FRAME_ORIGINS: orígenes separados por espacio.
 * Si no viene, se mantienen los hosts LAN (iframe de agente.php y :3600).
 *
 * Ejemplo futuro (IT publica DNS + HTTPS):
 *   SIAC_PBX_FRAME_ORIGINS="https://pbx.mtps.gob.sv https://pbx.mtps.gob.sv:*"
 */
import fs from 'node:fs'

const file = new URL('../firebase.json', import.meta.url)
const fallback = 'http://172.16.0.1 http://172.16.0.1:* http://172.16.8.1 http://172.16.8.1:*'
const raw = String(process.env.SIAC_PBX_FRAME_ORIGINS || fallback).trim()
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
