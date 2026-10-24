/**
 * E2 es la etapa que rige en PROD: debe llevar los mismos bloques de Ventanilla + ATUS que E4.
 * Esta prueba compara el texto de los bloques compartidos para que no se desalineen.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const e4 = readFileSync('firestore.rules', 'utf8')
const e2 = readFileSync('firestore.rules.e2', 'utf8')

function bloque(src, desde, hasta) {
  const a = src.indexOf(desde)
  assert.ok(a >= 0, `no se encontró el inicio: ${desde}`)
  const b = src.indexOf(hasta, a)
  assert.ok(b >= 0, `no se encontró el final: ${hasta}`)
  return src.slice(a, b + hasta.length)
}

describe('E2 lleva los bloques de Ventanilla + ATUS', () => {
  it('ciudadanos: validadores, auditoría y reglas son idénticos a E4', () => {
    const d = '    // Cada grupo de campos se valida por separado'
    const h = "      match /versiones/{versionId} {"
    assert.equal(bloque(e2, d, h), bloque(e4, d, h))
  })

  it('importRuns es idéntico', () => {
    const d = '    // Corridas de importación: solo conteos.'
    const h = '      allow write: if false;\n    }\n'
    assert.equal(bloque(e2, d, h), bloque(e4, d, h))
  })

  it('atusEspejo es idéntico y no admite el nombre completo', () => {
    const d = '    // Espejo KEY_ATUS: el kiosco solo ve'
    const h = '      allow delete: if isMtps() && isRoot();\n    }\n'
    const b2 = bloque(e2, d, h)
    assert.equal(b2, bloque(e4, d, h))
    assert.match(b2, /'keyAtus', 'registrado', 'nombreCorto', 'actualizadoEn', 'fuente'/)
  })

  it('E2 define el ticket que usa la corrección de identidad', () => {
    assert.match(e2, /function ticketSiacOk\(t\)/)
  })

  it('E2 no trae el alcance por sede ni el auditLog estricto de E4', () => {
    assert.doesNotMatch(e2, /function esAdminSedePuro/)
    assert.doesNotMatch(e2, /function entradaAuditOk/)
  })

  it('la prueba de reglas corre contra los dos archivos', () => {
    const t = readFileSync('tests/firestore.rules.test.mjs', 'utf8')
    assert.match(t, /\['firestore\.rules', 'firestore\.rules\.e2'\]/)
  })

  it('CI corre las pruebas de reglas con el emulador (Java incluido)', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
    assert.match(ci, /\n  rules:/)
    assert.match(ci, /actions\/setup-java/)
    assert.match(ci, /npm run test:rules/)
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
    assert.match(pkg.scripts['test:rules'], /emulators:exec --only firestore/)
  })
})
