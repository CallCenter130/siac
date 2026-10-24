/**
 * F2 — nombre corto, homologación y contrato del espejo.
 * Datos sintéticos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { mapCaracteristicaLegacy } from '../src/modules/atus/lib/homologacionAtus.ts'
import { nombreCortoAtus } from '../src/modules/atus/lib/nombreCortoAtus.ts'
import { mapSexoLegacy } from '../src/modules/atus/lib/fichaVisitante.ts'
import { canModificarFichaAtus } from '../src/core/auth/roles.ts'

describe('F2 nombre corto del espejo', () => {
  it('usa el primer nombre y la inicial del apellido', () => {
    assert.equal(nombreCortoAtus('ANA', 'LOPEZ GARCIA'), 'ANA L.')
    assert.equal(nombreCortoAtus('ANA', ''), 'ANA')
    assert.equal(nombreCortoAtus('  ana  ', 'lopez'), 'ANA L.')
  })
})

describe('F2 homologación', () => {
  it('no toma la primera letra del sexo y mapea característica por código', () => {
    assert.equal(mapSexoLegacy('MASCULINO'), 'H')
    assert.equal(mapSexoLegacy('FEMENINO'), 'M')
    assert.equal(mapCaracteristicaLegacy('EMBARAZO'), 'MEMB')
    assert.equal(mapCaracteristicaLegacy('enfermedad cronica'), 'ECRON')
    assert.equal(mapCaracteristicaLegacy('LGBTQ'), 'LGBTQI')
    assert.equal(mapCaracteristicaLegacy('OTRO'), undefined)
  })

  it('el sync diario escribe registrado y nombre corto', () => {
    const gas = readFileSync('gas/atus/SyncEspejoAtus.js', 'utf8')
    assert.match(gas, /function sincronizarEspejoAtus/)
    assert.match(gas, /registrado: true/)
    assert.match(gas, /nombreCorto:/)
    assert.match(gas, /function _nombreCortoAtus_/)
    assert.match(gas, /corto\|/)
    assert.doesNotMatch(gas, /nombre: nombreCompleto/)
  })
})

describe('F2 permiso de corrección', () => {
  it('ventanilla no modifica la ficha y supervisor sí', () => {
    assert.equal(canModificarFichaAtus(['VENTANILLA']), false)
    assert.equal(canModificarFichaAtus(['SUPERVISOR']), true)
    assert.equal(canModificarFichaAtus(['ADMIN_SEDE']), true)
    assert.equal(canModificarFichaAtus(['AGENTE_CC']), false)
  })
})
