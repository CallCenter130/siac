import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  distritosPorMunicipioAlcaldia,
  municipiosAlcaldia,
} from '../src/modules/callcenter/lib/geografiaAlcaldiaCc.ts'

describe('geografiaAlcaldiaCc', () => {
  it('municipiosAlcaldia usa semilla cuando no hay listas', () => {
    const m = municipiosAlcaldia(undefined)
    assert.ok(m.length >= 40)
    assert.ok(m.some((o) => o.label.toUpperCase().includes('SAN SALVADOR')))
  })

  it('distritosPorMunicipioAlcaldia filtra por municipio (semilla)', () => {
    const m = municipiosAlcaldia(undefined)
    let dist = []
    for (const o of m) {
      dist = distritosPorMunicipioAlcaldia(undefined, o.value)
      if (dist.length > 0) break
    }
    assert.ok(dist.length > 0)
    assert.ok(dist.every((d) => d.label.length > 0))
  })

  it('distritosPorMunicipioAlcaldia vacío sin municipio', () => {
    assert.deepEqual(distritosPorMunicipioAlcaldia(undefined, ''), [])
  })

  it('distritosPorMunicipioAlcaldia respeta valorExtra en listas', () => {
    const listas = [
      {
        codCategoria: 'MUNICIPIO',
        categoria: 'MUNICIPIO',
        codLista: 'M1',
        lista: 'Test Municipio',
        descripcion: '',
        valorExtra: '',
        orden: 1,
        activo: true,
      },
      {
        codCategoria: 'DISTRITO',
        categoria: 'DISTRITO',
        codLista: 'D1',
        lista: 'Distrito Uno',
        descripcion: '',
        valorExtra: 'Test Municipio|Test Dept|0|0',
        orden: 1,
        activo: true,
      },
      {
        codCategoria: 'DISTRITO',
        categoria: 'DISTRITO',
        codLista: 'D2',
        lista: 'Distrito Otro',
        descripcion: '',
        valorExtra: 'Otro Municipio|Test Dept|0|0',
        orden: 2,
        activo: true,
      },
    ]
    const dist = distritosPorMunicipioAlcaldia(listas, 'Test Municipio')
    assert.deepEqual(
      dist.map((d) => d.value),
      ['Distrito Uno']
    )
  })
})
