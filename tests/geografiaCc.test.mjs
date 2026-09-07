import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  agruparDistritosCc,
  distritosCcDesdeListas,
  filtrarDistritosCc,
  geoIdDistrito,
} from '../src/modules/callcenter/lib/geografiaCc.ts'

function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

describe('geografiaCc', () => {
  it('geoIdDistrito prefija DIS-', () => {
    assert.equal(geoIdDistrito('APOPA'), 'DIS-APOPA')
    assert.equal(geoIdDistrito('DIS-APOPA'), 'DIS-APOPA')
  })

  it('distritosCcDesdeListas usa semilla SV completa', () => {
    const rows = distritosCcDesdeListas(undefined)
    assert.ok(rows.length > 200)
    assert.ok(rows.every((r) => r.catalogoSv))
    const apopa = rows.find((r) => r.codLista === 'APOPA')
    assert.ok(apopa)
    assert.equal(apopa.geoId, 'DIS-APOPA')
    assert.equal(apopa.distrito, 'APOPA')
    assert.ok(apopa.municipio.length > 0)
    assert.ok(apopa.departamento.length > 0)
  })

  it('agruparDistritosCc anida departamento → municipio → distrito', () => {
    const rows = distritosCcDesdeListas(undefined)
    const apopa = rows.find((r) => r.codLista === 'APOPA')
    assert.ok(apopa)
    const grupos = agruparDistritosCc([apopa])
    assert.equal(grupos.length, 1)
    assert.equal(grupos[0].departamento, apopa.departamento)
    assert.equal(grupos[0].municipios.length, 1)
    assert.equal(grupos[0].municipios[0].municipio, apopa.municipio)
    assert.equal(grupos[0].municipios[0].distritos[0].distrito, 'APOPA')
  })

  it('filtrarDistritosCc busca por municipio y departamento', () => {
    const rows = distritosCcDesdeListas(undefined)
    const porMuni = filtrarDistritosCc(rows, 'APOPA', 50)
    assert.ok(porMuni.some((r) => r.distrito === 'APOPA'))
    const porDept = filtrarDistritosCc(rows, 'SAN SALVADOR', 50)
    assert.ok(porDept.length > 0)
  })

  it('distrito San Salvador es la primera opción al abrir / filtrar vacío', () => {
    const rows = distritosCcDesdeListas(undefined)
    assert.equal(fold(rows[0].distrito), 'san salvador')
    const abiertos = filtrarDistritosCc(rows, '', 20)
    assert.equal(fold(abiertos[0].distrito), 'san salvador')
    const grupos = agruparDistritosCc(abiertos)
    assert.equal(fold(grupos[0].departamento), 'san salvador')
    assert.equal(fold(grupos[0].municipios[0].distritos[0].distrito), 'san salvador')
  })

  it('persistencia compacta: geoId + nombre corto vs label largo', () => {
    const rows = distritosCcDesdeListas(undefined)
    const apopa = rows.find((r) => r.codLista === 'APOPA')
    assert.ok(apopa)
    const compacto = { geoId: apopa.geoId, distrito: apopa.distrito }
    const legacy = {
      lugarContacto: apopa.labelLista,
      distrito: apopa.distrito,
      municipio: apopa.municipio,
      departamento: apopa.departamento,
    }
    const charsCompacto = JSON.stringify(compacto).length
    const charsLegacy = JSON.stringify(legacy).length
    assert.ok(charsCompacto < charsLegacy)
    assert.ok(apopa.geoId.length < (apopa.labelLista || '').length)
  })
})
