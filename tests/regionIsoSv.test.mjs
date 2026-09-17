import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  parseLabelGeoLegacy,
  regionIsoDeDepartamento,
  regionIsoDesdeValorExtraDepartamento,
} from '../src/modules/callcenter/lib/regionIsoSv.ts'
import { parseRegionIsoValorExtra, SEED_GEOGRAFIA_SV } from '../src/modules/mantenimiento/lib/seedGeografiaSv.ts'
import { distritosCcDesdeListas } from '../src/modules/callcenter/lib/geografiaCc.ts'

describe('regionIsoSv', () => {
  it('separa label legacy distrito, municipio, departamento', () => {
    const p = parseLabelGeoLegacy('SANTA TECLA, LA LIBERTAD SUR, LA LIBERTAD')
    assert.ok(p)
    assert.equal(p.distrito, 'SANTA TECLA')
    assert.equal(p.municipio, 'LA LIBERTAD SUR')
    assert.equal(p.departamento, 'LA LIBERTAD')
    assert.equal(regionIsoDeDepartamento(p.departamento), 'SV-LI')
  })

  it('mapea los 14 departamentos ISO 3166-2:SV', () => {
    assert.equal(regionIsoDeDepartamento('AHUACHAPAN'), 'SV-AH')
    assert.equal(regionIsoDeDepartamento('AHUACHAPÁN'), 'SV-AH')
    assert.equal(regionIsoDeDepartamento('CABAÑAS'), 'SV-CA')
    assert.equal(regionIsoDeDepartamento('SAN SALVADOR'), 'SV-SS')
    assert.equal(regionIsoDeDepartamento('USULUTÁN'), 'SV-US')
    assert.equal(regionIsoDeDepartamento('LA UNIÓN'), 'SV-UN')
  })

  it('lee ISO desde valorExtra DEPARTAMENTO lat|lng|SV-XX', () => {
    assert.equal(regionIsoDesdeValorExtraDepartamento('13.69|-89.21|SV-SS'), 'SV-SS')
    assert.equal(parseRegionIsoValorExtra('13.9214|-89.845|SV-AH', 'AHUACHAPÁN'), 'SV-AH')
  })

  it('seed DEPARTAMENTO incluye regionIso en valorExtra', () => {
    const deps = SEED_GEOGRAFIA_SV.filter((r) => r.codCategoria === 'DEPARTAMENTO')
    assert.equal(deps.length, 14)
    for (const d of deps) {
      assert.ok(String(d.valorExtra || '').includes('|SV-'), d.departamento)
      assert.equal(d.regionIso, regionIsoDeDepartamento(d.departamento))
    }
  })

  it('distritosCcDesdeListas adjunta regionIso', () => {
    const rows = distritosCcDesdeListas(undefined)
    const apopa = rows.find((r) => r.codLista === 'APOPA')
    assert.ok(apopa)
    assert.equal(apopa.regionIso, 'SV-SS')
  })
})
