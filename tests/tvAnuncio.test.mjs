import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  claveZona,
  colaIdsParaTv,
  colaTieneTvAnuncio,
  destinoLlamado,
  destinoLocucion,
  esTvRecepcion,
  sameZona,
  sedeUsaZonas,
  zonaLabelOf,
} from '../src/modules/mantenimiento/lib/tvAnuncio.ts'

const cola = (id, edificio, nivel, extras = {}) => ({
  colaId: id,
  sedeId: 'SS-CENTRAL',
  codigo: id,
  nombre: id,
  prefijoTicket: id,
  activo: true,
  edificio,
  nivel,
  ...extras,
})

const tv = (code, alcance, edificio = '', nivel = '') => ({
  deviceId: code,
  deviceCode: code,
  tipo: 'TV',
  sedeId: 'SS-CENTRAL',
  activo: true,
  alcanceTv: alcance,
  edificio,
  nivel,
})

describe('tvAnuncio', () => {
  it('claveZona y zonaLabelOf', () => {
    assert.equal(claveZona('2', '1'), '2|1')
    assert.equal(zonaLabelOf('2', '1'), 'Edificio 2 · Nivel 1')
    assert.equal(zonaLabelOf('2', '1', 'Inspección'), 'Inspección')
  })

  it('esTvRecepcion distingue lobby vs sala', () => {
    assert.equal(esTvRecepcion(tv('TV-L', 'RECEPCION')), true)
    assert.equal(esTvRecepcion(tv('TV-Z', 'ZONA', '2', '1')), false)
    assert.equal(esTvRecepcion(tv('TV-LEG', undefined)), true)
  })

  it('colaIdsParaTv recepción oye todas las colas activas', () => {
    const colas = [cola('A', '2', '1'), cola('B', '3', '1', { activo: false })]
    const ids = colaIdsParaTv(colas, tv('TV-L', 'RECEPCION'), null, { recepcion: true })
    assert.deepEqual(ids, ['A'])
  })

  it('colaIdsParaTv zona filtra por edificio/nivel', () => {
    const colas = [cola('CAL', '2', '1'), cola('RU', '3', '1')]
    const device = tv('TV-21', 'ZONA', '2', '1')
    const ids = colaIdsParaTv(colas, device, '2|1')
    assert.deepEqual(ids, ['CAL'])
  })

  it('colaIdsParaTv incluye cola con tvAnuncioDeviceId', () => {
    const colas = [cola('X', '4', '2', { tvAnuncioDeviceId: 'TV-BACK' })]
    const device = tv('TV-BACK', 'ZONA', '2', '1')
    const ids = colaIdsParaTv(colas, device, '2|1')
    assert.deepEqual(ids, ['X'])
  })

  it('destinoLlamado prioriza snapshot del llamado', () => {
    const llamado = { edificio: '2', nivel: '1', zonaLabel: 'Inspección' }
    const colaCat = { edificio: '3', nivel: '1', nombre: 'Otra' }
    assert.equal(destinoLlamado(llamado, colaCat), 'Inspección')
    assert.equal(destinoLlamado({}, colaCat), destinoLocucion(colaCat))
    assert.equal(destinoLlamado({}, null), '')
  })

  it('colaTieneTvAnuncio cuenta recepción', () => {
    const c = cola('CAL', '2', '1')
    const devices = [tv('TV-L', 'RECEPCION')]
    assert.equal(colaTieneTvAnuncio(c, devices), true)
  })

  it('sedeUsaZonas campus o colas con zona', () => {
    assert.equal(sedeUsaZonas({ tipo: 'CENTRAL' }, []), true)
    assert.equal(sedeUsaZonas({ tipo: 'REGIONAL' }, [cola('A', '2', '1')]), true)
    assert.equal(sedeUsaZonas({ tipo: 'REGIONAL' }, []), false)
  })

  it('sameZona exige los cuatro campos', () => {
    assert.equal(sameZona({ edificio: '2', nivel: '1' }, { edificio: '2', nivel: '1' }), true)
    assert.equal(sameZona({ edificio: '2', nivel: '' }, { edificio: '2', nivel: '1' }), false)
  })
})
