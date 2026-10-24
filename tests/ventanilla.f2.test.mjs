/**
 * F2 — nombre corto, homologación y contrato del espejo.
 * Datos sintéticos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { mapCaracteristicaLegacy } from '../src/modules/atus/lib/homologacionAtus.ts'
import { nombreCortoAtus } from '../src/modules/atus/lib/nombreCortoAtus.ts'
import {
  clasificarCambioFicha,
  esApellidoIncompleto,
  mapSexoLegacy,
  partirNombreParaFormulario,
  planificarEscrituraFicha,
} from '../src/modules/atus/lib/fichaVisitante.ts'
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

const FICHA = {
  nombres: 'ANA',
  apellidos: 'LOPEZ',
  tipoDoc: 'DUI-',
  docNorm: '000000000',
  sexo: 'M',
}

describe('F2 apellido incompleto (nombre corto del espejo)', () => {
  it('detecta una inicial sola y no la toma como apellido', () => {
    assert.equal(esApellidoIncompleto('L.'), true)
    assert.equal(esApellidoIncompleto('l'), true)
    assert.equal(esApellidoIncompleto('LOPEZ'), false)
    assert.equal(esApellidoIncompleto(''), false)
    assert.deepEqual(partirNombreParaFormulario('ANA L.'), { nombres: 'ANA', apellidos: '' })
    assert.deepEqual(partirNombreParaFormulario('ANA'), { nombres: 'ANA', apellidos: '' })
    assert.deepEqual(partirNombreParaFormulario('ANA MARIA L.'), { nombres: 'ANA MARIA', apellidos: '' })
    assert.deepEqual(partirNombreParaFormulario('ANA LOPEZ'), { nombres: 'ANA', apellidos: 'LOPEZ' })
  })
})

describe('F2 V36: asignar servicio no reescribe la ficha', () => {
  it('alta nueva se crea sin ticket', () => {
    const plan = planificarEscrituraFicha(null, FICHA, false)
    assert.equal(plan.accion, 'crear')
  })

  it('alta y luego asignar servicio con los mismos datos no escribe nada', () => {
    const plan = planificarEscrituraFicha({ ...FICHA }, { ...FICHA }, false)
    assert.deepEqual(plan, { accion: 'ninguna' })
  })

  it('ficha existente sin cambios no pide ticket', () => {
    assert.doesNotThrow(() => planificarEscrituraFicha({ ...FICHA, telefono: '70000000' }, { ...FICHA, telefono: '70000000' }, false))
  })

  it('completar campos vacíos o contacto va sin ticket', () => {
    const plan = planificarEscrituraFicha(FICHA, { ...FICHA, telefono: '70000000', paisId: 'SV' }, false)
    assert.equal(plan.accion, 'actualizar')
    assert.equal(plan.identidadCambia, false)
    const cambioContacto = planificarEscrituraFicha(
      { ...FICHA, telefono: '70000000' },
      { ...FICHA, telefono: '71111111' },
      false
    )
    assert.equal(cambioContacto.identidadCambia, false)
  })

  it('completar un nombre o apellido vacío no es cambio de identidad', () => {
    const c = clasificarCambioFicha({ ...FICHA, apellidos: '' }, FICHA)
    assert.equal(c.cambia, true)
    assert.equal(c.identidadCambia, false)
  })

  it('cambiar el apellido de una ficha existente exige ticket válido', () => {
    assert.throws(
      () => planificarEscrituraFicha(FICHA, { ...FICHA, apellidos: 'PEREZ' }, false),
      /ticket/i
    )
    const plan = planificarEscrituraFicha(FICHA, { ...FICHA, apellidos: 'PEREZ' }, true)
    assert.equal(plan.accion, 'actualizar')
    assert.equal(plan.identidadCambia, true)
  })
})

describe('F2 código del cliente', () => {
  const ciudadanos = readFileSync('src/modules/atus/api/ciudadanos.ts', 'utf8')
  const form = readFileSync('src/modules/atus/components/FormularioAtusSiac.tsx', 'utf8')

  it('upsertCiudadano usa el plan y rechaza la inicial como apellido', () => {
    assert.match(ciudadanos, /planificarEscrituraFicha\(/)
    assert.match(ciudadanos, /esApellidoIncompleto\(apellidos\)/)
    assert.match(ciudadanos, /partirNombreParaFormulario\(/)
  })

  it('el formulario no inventa un apellido desde el nombre corto', () => {
    assert.match(form, /partirNombreParaFormulario/)
  })
})
