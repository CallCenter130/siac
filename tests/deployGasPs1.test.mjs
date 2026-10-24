import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'

const RUTA_SCRIPT = new URL('../scripts/deploy-gas.ps1', import.meta.url)

/** Quita el BOM UTF-8 si el archivo lo tiene (normal en scripts PowerShell con acentos). */
function leerSinBom(ruta) {
  let texto = fs.readFileSync(ruta, 'utf8')
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1)
  return texto
}

describe('scripts/deploy-gas.ps1 nunca crea una implementación /exec nueva', () => {
  const contenido = leerSinBom(RUTA_SCRIPT)
  const lineas = contenido.split(/\r?\n/)

  it('toda invocación real de "clasp deploy" incluye --deploymentId', () => {
    const invocaciones = lineas.filter((linea) => /&\s*clasp(\.cmd)?\s+deploy\b/.test(linea))
    assert.ok(invocaciones.length > 0, 'el script debe invocar clasp deploy al menos una vez')
    for (const linea of invocaciones) {
      assert.match(
        linea,
        /--deploymentId/,
        `invocación de "clasp deploy" sin --deploymentId (crearía una implementación nueva): ${linea.trim()}`,
      )
    }
  })

  it('no hay invocaciones de "clasp create" (crearía un proyecto/implementación nueva)', () => {
    assert.doesNotMatch(contenido, /&\s*clasp(\.cmd)?\s+create\b/)
  })

  it('clasp push y clasp deploy corren en el worktree hermano, no en la copia principal', () => {
    assert.match(contenido, /TomaTurno-main/)
    assert.match(contenido, /git worktree add/)
  })

  it('no toca .clasprc.json, cookies ni credenciales de clasp', () => {
    assert.doesNotMatch(contenido, /Remove-Item[^\n]*\.clasprc/)
    assert.doesNotMatch(contenido, /Set-Content[^\n]*\.clasprc/)
    assert.doesNotMatch(contenido, /Out-File[^\n]*\.clasprc/)
  })

  it('el deploymentId se exige: no hay un valor por defecto hardcodeado', () => {
    assert.doesNotMatch(contenido, /\$DeploymentId\s*=\s*['"]AKfycb/)
    assert.match(contenido, /Falta el deploymentId/)
  })

  it('tiene los switches -Si y -SoloVerificar y el parámetro -Ref', () => {
    assert.match(contenido, /\[switch\]\$Si\b/)
    assert.match(contenido, /\[switch\]\$SoloVerificar\b/)
    assert.match(contenido, /\[string\]\$Ref\b/)
  })

  it('regenera .clasp.json si falta y rechaza un scriptId vacío', () => {
    assert.match(contenido, /\[string\]\$ScriptId\b/)
    assert.match(contenido, /Asegurar-ClaspJson/)
    assert.match(contenido, /Falta el scriptId/)
    assert.match(contenido, /El scriptId no puede estar vacio/)
    assert.match(contenido, /"rootDir": "gas"/)
    assert.doesNotMatch(contenido, /"scriptId":\s*"[A-Za-z0-9_-]{10,}"/)
  })
})
