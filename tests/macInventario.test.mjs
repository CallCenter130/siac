import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  macInventarioValida,
  normalizarMacInventario,
} from '../src/modules/mantenimiento/lib/macInventario.ts'

describe('macInventario', () => {
  it('normaliza formatos comunes', () => {
    assert.equal(normalizarMacInventario('aa:bb:cc:dd:ee:ff'), 'AA:BB:CC:DD:EE:FF')
    assert.equal(normalizarMacInventario('AA-BB-CC-DD-EE-FF'), 'AA:BB:CC:DD:EE:FF')
    assert.equal(normalizarMacInventario('aabbccddeeff'), 'AA:BB:CC:DD:EE:FF')
  })

  it('rechaza MAC inválida', () => {
    assert.equal(normalizarMacInventario(''), '')
    assert.equal(normalizarMacInventario('1234'), '')
    assert.equal(macInventarioValida('not-a-mac'), false)
  })
})
