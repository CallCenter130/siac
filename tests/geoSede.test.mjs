import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  distanciaMetros,
  radioMetrosSede,
  verificarCoordenadasSede,
} from '../src/modules/presencial/lib/geoSede.ts'

describe('geoSede', () => {
  it('distanciaMetros mismo punto ≈ 0', () => {
    assert.ok(distanciaMetros(13.7942, -89.189, 13.7942, -89.189) < 1)
  })

  it('verificarCoordenadasSede dentro del radio', () => {
    const sede = {
      sedeId: 'SS-CENTRAL',
      tipo: 'CENTRAL',
      nombre: 'Central',
      activo: true,
      latitud: 13.7942,
      longitud: -89.189,
      radioMetros: 1500,
    }
    const r = verificarCoordenadasSede(sede, 13.7945, -89.1888)
    assert.equal(r.ok, true)
  })

  it('verificarCoordenadasSede fuera del radio', () => {
    const sede = {
      sedeId: 'SS-CENTRAL',
      tipo: 'CENTRAL',
      nombre: 'Central',
      activo: true,
      latitud: 13.7942,
      longitud: -89.189,
    }
    const r = verificarCoordenadasSede(sede, 13.5, -89.0)
    assert.equal(r.ok, false)
    if (!r.ok) assert.equal(r.motivo, 'lejos')
  })

  it('radioMetrosSede usa default por tipo', () => {
    assert.equal(radioMetrosSede({ tipo: 'CENTRAL' }), 1500)
    assert.equal(radioMetrosSede({ tipo: 'REGIONAL', radioMetros: 3000 }), 3000)
  })
})
