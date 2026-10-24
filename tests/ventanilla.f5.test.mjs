/**
 * F5 — el importador no escribe la hoja y arranca en dryRun.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

describe('F5 ImportPadronAtus', () => {
  const src = readFileSync('gas/atus/ImportPadronAtus.js', 'utf8')

  it('declara dryRun, candado, cursor y no escribe la hoja', () => {
    assert.match(src, /function importarPadronAtus/)
    assert.match(src, /dryRun !== false/)
    assert.match(src, /LockService\.getScriptLock/)
    assert.match(src, /ATUS_IMPORT_CURSOR/)
    assert.match(src, /importRuns/)
    assert.doesNotMatch(src, /appendRow|setValues|setValue/)
    assert.match(src, /MASCULINO/)
    assert.match(src, /EMBARAZO/)
    assert.doesNotMatch(src, /SpreadsheetApp\.openById\([\s\S]*setValues/)
  })
})
