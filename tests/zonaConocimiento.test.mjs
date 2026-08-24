import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  direccionIdDeUnidad,
  sugerirColaDisposicion,
  sugerirZonaServicio,
} from '../src/modules/mantenimiento/lib/zonaConocimiento.ts'

const unidades = [
  { unidadId: 'DIR-IT', tipo: 'DIRECCION', parentId: null, nombre: 'Inspección', activo: true },
  { unidadId: 'DEPT-CAL', tipo: 'DEPARTAMENTO', parentId: 'DIR-IT', nombre: 'CAL', activo: true },
  { unidadId: 'DIR-DA', tipo: 'DIRECCION', parentId: null, nombre: 'Dir. Admin', activo: true },
]

const servicios = [
  { servicioId: 'SRV-CAL', unidadId: 'DEPT-CAL', nombre: 'CAL', activo: true },
  { servicioId: 'SRV-NUEVO', unidadId: 'DEPT-CAL', nombre: 'Nuevo trámite', activo: true },
  { servicioId: 'SRV-RU', unidadId: 'DIR-DA', nombre: 'RU', activo: true },
]

const colas = [
  {
    colaId: 'COLA-CAL',
    sedeId: 'SS-CENTRAL',
    codigo: 'CAL',
    nombre: 'CAL',
    prefijoTicket: 'CAL',
    activo: true,
    edificio: '2',
    nivel: '1',
  },
  {
    colaId: 'COLA-RU',
    sedeId: 'SS-CENTRAL',
    codigo: 'RU',
    nombre: 'RU',
    prefijoTicket: 'RU',
    activo: true,
    edificio: '3',
    nivel: '1',
  },
]

const disposicion = [
  { sedeId: 'SS-CENTRAL', servicioId: 'SRV-CAL', colaId: 'COLA-CAL', activo: true },
]

describe('zonaConocimiento', () => {
  it('direccionIdDeUnidad sube hasta DIRECCION', () => {
    assert.equal(direccionIdDeUnidad('DEPT-CAL', unidades), 'DIR-IT')
    assert.equal(direccionIdDeUnidad('DIR-IT', unidades), 'DIR-IT')
  })

  it('sugerirZonaServicio usa cola de la misma dirección', () => {
    const zona = sugerirZonaServicio({
      servicioId: 'SRV-NUEVO',
      sedeId: 'SS-CENTRAL',
      servicios,
      colas,
      disposicion,
      unidades,
    })
    assert.equal(zona.origen, 'cola_direccion')
    assert.equal(zona.edificio, '2')
    assert.equal(zona.nivel, '1')
    assert.equal(zona.colaId, 'COLA-CAL')
  })

  it('sugerirColaDisposicion propone cola de la misma dirección', () => {
    const sug = sugerirColaDisposicion({
      servicioId: 'SRV-NUEVO',
      sedeId: 'SS-CENTRAL',
      servicios,
      colas,
      disposicion,
      unidades,
    })
    assert.ok(sug)
    assert.equal(sug.colaId, 'COLA-CAL')
  })
})
