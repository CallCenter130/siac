import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const raices = ['gas', 'src']
const alcances = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/script.scriptapp',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/script.external_request',
  'https://www.googleapis.com/auth/script.send_mail',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive.readonly',
]

function archivos(dir, out) {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre === '.git') continue
    const ruta = join(dir, nombre)
    const st = statSync(ruta)
    if (st.isDirectory()) archivos(ruta, out)
    else out.push(ruta)
  }
  return out
}

test('no hay URL /exec ni token en gas ni src', () => {
  const prohibido = [
    /script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{8,}\/exec/,
    /AIza[0-9A-Za-z\-_]{20,}/,
    /setProperty\(\s*'SIAC_ROLES_PUSH_TOKEN'\s*,\s*'[^']{8,}'/,
    /setProperty\(\s*'SICAP_ROLES_PUSH_URL'\s*,\s*'https:/,
    /Bearer\s+[A-Za-z0-9_\-]{20,}/,
    /clave-de-prueba-NO-USAR/,
    /104cad46930b4e8e79ce4401ca8d2c567a945bff896f01f6d159af37f243e10c/,
    /GAS_DEPLOYMENT_ID',\s*'[A-Za-z0-9_-]{8,}'/,
    /scriptId["']?\s*[:=]\s*["'][A-Za-z0-9_-]{20,}["']/,
  ]
  const hallados = []
  for (const raiz of raices) {
    for (const ruta of archivos(raiz, [])) {
      const texto = readFileSync(ruta, 'utf8')
      const norm = ruta.replace(/\\/g, '/')
      for (const re of prohibido) {
        if (norm === 'gas/docs/API-ROLES-PUSH-SICAP.md' && re.source.indexOf('clave-de-prueba') >= 0) continue
        if (re.test(texto)) hallados.push(ruta + ' ' + re.source)
      }
    }
  }
  assert.deepEqual(hallados, [])
})

test('appsscript.json tiene exactamente los alcances del push', () => {
  const manifiesto = JSON.parse(readFileSync(join('gas', 'appsscript.json'), 'utf8'))
  assert.deepEqual(manifiesto.oauthScopes, alcances)
  assert.equal(manifiesto.webapp.access, 'ANYONE_ANONYMOUS')
  assert.equal(manifiesto.webapp.executeAs, 'USER_DEPLOYING')
  assert.equal(manifiesto.executionApi.access, 'MYSELF')
})

test('la plantilla clasp no trae scriptId', () => {
  const plantilla = JSON.parse(readFileSync('.clasp.json.example', 'utf8'))
  assert.equal(plantilla.scriptId, '')
  assert.equal(plantilla.rootDir, 'gas')
})

test('sicapOutbox queda cerrado en las reglas', () => {
  const reglas = readFileSync('firestore.rules', 'utf8')
  assert.match(reglas, /match \/sicapOutbox\/\{eventId\} \{\s*allow read, write: if false;/)
  assert.ok(reglas.includes("t.matches('^SIAC-[0-9]{4}-[0-9]{2}-[0-9]{4}$')"))
})
