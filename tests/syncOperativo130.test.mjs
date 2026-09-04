import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { tituloOperativoDesdeFicha } from '../src/modules/callcenter/lib/catalogoOperativo130.ts'

describe('tituloOperativoDesdeFicha', () => {
  it('prioriza tituloListTram de operativo130', () => {
    assert.equal(
      tituloOperativoDesdeFicha({
        nombre: 'Nombre ficha',
        tramiteCod: 'REN_VOL',
        operativo130: { tituloListTram: 'Renuncia Voluntaria (130)' },
      }),
      'Renuncia Voluntaria (130)'
    )
  })

  it('cae a nombre de ficha', () => {
    assert.equal(
      tituloOperativoDesdeFicha({ nombre: 'Registro RNCAM', tramiteCod: 'RNCAM' }),
      'Registro RNCAM'
    )
  })
})
