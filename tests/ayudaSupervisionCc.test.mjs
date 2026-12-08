import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  AYUDA_PESTANAS_SUP_CC,
  ID_MANUAL_SUPERVISOR_CC,
} from '../src/modules/supervision/lib/ayudaSupervisionCc.ts'

const manual = readFileSync(`docs/${ID_MANUAL_SUPERVISOR_CC}`, 'utf8')
const page = readFileSync('src/modules/supervision/pages/SupervisionPage.tsx', 'utf8')

describe('ayuda contextual de Supervisión CC', () => {
  it('cada pestaña apunta a un título existente del manual del supervisor', () => {
    for (const [tab, a] of Object.entries(AYUDA_PESTANAS_SUP_CC)) {
      assert.ok(manual.includes(`\n## ${a.seccionManual}\n`), `${tab}: falta «## ${a.seccionManual}»`)
      assert.ok(a.pasos.length > 0, `${tab}: sin pasos`)
    }
  })

  it('cubre todas las pestañas de Call Center', () => {
    const bloque = page.match(/const TABS_CALL_CENTER_BASE[\s\S]*?\n\]/)
    assert.ok(bloque)
    const ids = [...bloque[0].matchAll(/id: '([^']+)'/g)].map((m) => m[1])
    assert.ok(ids.includes('gestion-sup'))
    for (const id of ids) assert.ok(AYUDA_PESTANAS_SUP_CC[id], `sin ayuda para ${id}`)
  })

  it('el manual está en la lista de manuales públicos', () => {
    const cat = readFileSync('src/modules/mantenimiento/lib/manualesCatalog.ts', 'utf8')
    assert.ok(cat.includes(`'${ID_MANUAL_SUPERVISOR_CC}'`))
  })
})
