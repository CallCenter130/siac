/**
 * Regresión de las funciones puras que Ventanilla y ATUS-SIAC ya usan.
 * No cubre clics de la pantalla: eso está en el checklist de
 * docs/ventanilla/ANALISIS-ATUS-VENTANILLA.md §2.4.
 * Documentos y correos de prueba son ficticios.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  construirKeyAtus,
  etiquetaTipoDocumento,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  pareceDui,
} from '../src/modules/presencial/lib/documentoIdentidad.ts'
import {
  camposEfectivosServicio,
  etiquetaCamposFaltantes,
  faltantesVisitante,
} from '../src/modules/presencial/lib/camposVisitante.ts'
import { esColaRegistro, resolverColaRegistro } from '../src/modules/presencial/lib/colaRegistro.ts'
import {
  assertSexo,
  mapSexoLegacy,
  partirNombreCompleto,
} from '../src/modules/atus/lib/fichaVisitante.ts'
import { comentarioObligatorio } from '../src/modules/atus/lib/validacionGestion.ts'
import {
  colaStateDocId,
  fechaOperativa,
  formatCodigoTurno,
  turnoDocId,
} from '../src/modules/presencial/lib/codigoTurno.ts'

describe('documento de identidad ATUS (KEY_ATUS)', () => {
  it('arma KEY_ATUS como tipo + número, DUI a 9 dígitos', () => {
    const n = normalizarNumeroDocumento('DUI-', '00000000-0')
    assert.equal(n, '000000000')
    assert.equal(construirKeyAtus('DUI-', n), 'DUI-000000000')
    assert.equal(numeroDocumentoValido('DUI-', n), true)
    assert.equal(numeroDocumentoValido('DUI-', '12345678'), false)
  })

  it('rechaza DUI con letras y acepta pasaporte alfanumérico', () => {
    assert.equal(numeroDocumentoValido('DUI-', 'ABCDEFGHI'), false)
    const pas = normalizarNumeroDocumento('PAS-', ' ab 12345 ')
    assert.equal(pas, 'AB12345')
    assert.equal(numeroDocumentoValido('PAS-', pas), true)
    assert.equal(numeroDocumentoValido('RES-', '1234'), false)
    assert.equal(etiquetaTipoDocumento('DCA-'), 'DCA')
  })

  it('reconoce DUI de 9 dígitos y no un pasaporte con letras', () => {
    assert.equal(pareceDui('000000012'), true)
    assert.equal(pareceDui('AB12345'), false)
  })
})

describe('campos mínimos del visitante en ventanilla', () => {
  it('sexo sigue siendo obligatorio aunque el servicio no lo pida', () => {
    const req = camposEfectivosServicio(['documento', 'nombres'])
    assert.deepEqual(req, ['documento', 'nombres', 'sexo'])
    const faltan = faltantesVisitante(
      { documento: '000000012', nombres: 'ANA', apellidos: 'LOPEZ', sexo: '' },
      ['documento', 'nombres', 'apellidos']
    )
    assert.deepEqual(faltan, ['sexo'])
    assert.equal(etiquetaCamposFaltantes(faltan), 'Faltan: Sexo')
  })

  it('no marca faltantes cuando documento, nombres, apellidos y sexo vienen', () => {
    assert.deepEqual(
      faltantesVisitante({
        documento: '000000012',
        nombres: 'ANA',
        apellidos: 'LOPEZ',
        sexo: 'M',
      }),
      []
    )
  })
})

describe('cola de registro / atención al usuario', () => {
  it('reconoce nombre, código y sufijos -REG / -RU', () => {
    assert.equal(
      esColaRegistro({ colaId: 'COLA-X', nombre: 'Registro de Usuario', codigo: 'RU' }),
      true
    )
    assert.equal(
      esColaRegistro({ colaId: 'COLA-ADM-RU', nombre: 'Otra', codigo: 'Z' }),
      true
    )
    assert.equal(
      esColaRegistro({ colaId: 'COLA-INS', nombre: 'Inspección', codigo: 'I' }),
      false
    )
  })

  it('resuelve la cola de registro entre activas y no toma una inactiva', () => {
    const activa = {
      colaId: 'COLA-RU',
      nombre: 'Atención al Usuario',
      codigo: 'RU',
      activo: true,
    }
    const inactiva = {
      colaId: 'COLA-REG',
      nombre: 'Registro de Usuario',
      codigo: 'REG',
      activo: false,
    }
    const r = resolverColaRegistro([inactiva, activa])
    assert.equal(r && r.cola.colaId, 'COLA-RU')
  })
})

describe('sexo legado ATUS → H/M', () => {
  it('MASCULINO no cae en M por la primera letra', () => {
    assert.equal(mapSexoLegacy('MASCULINO'), 'H')
    assert.equal(mapSexoLegacy('HOMBRE'), 'H')
    assert.equal(mapSexoLegacy('FEMENINO'), 'M')
    assert.equal(mapSexoLegacy('MUJER'), 'M')
    assert.equal(mapSexoLegacy(''), undefined)
    assert.equal(assertSexo('H'), 'H')
    assert.throws(() => assertSexo(''), /obligatorio/)
    assert.throws(() => assertSexo('X'), /inválido/)
  })
})

describe('partir nombre del espejo', () => {
  it('parte 1, 2, 3 y 4+ tokens como la ficha de ventanilla', () => {
    assert.deepEqual(partirNombreCompleto('ANA'), { nombres: 'ANA', apellidos: '' })
    assert.deepEqual(partirNombreCompleto('ANA LOPEZ'), {
      nombres: 'ANA',
      apellidos: 'LOPEZ',
    })
    assert.deepEqual(partirNombreCompleto('ANA MARIA LOPEZ'), {
      nombres: 'ANA',
      apellidos: 'MARIA LOPEZ',
    })
    assert.deepEqual(partirNombreCompleto('ANA MARIA LOPEZ GARCIA'), {
      nombres: 'ANA MARIA',
      apellidos: 'LOPEZ GARCIA',
    })
  })
})

describe('comentario de gestión ATUS', () => {
  it('es obligatorio solo en trámites de bitácora pura', () => {
    assert.equal(comentarioObligatorio('CORRESPONDENCIA'), true)
    assert.equal(comentarioObligatorio('v_pers'), true)
    assert.equal(comentarioObligatorio('ORI_LABORAL'), false)
    assert.equal(comentarioObligatorio(''), false)
  })
})

describe('día operativo y código de turno', () => {
  it('fechaOperativa corta a medianoche de El Salvador, no a UTC', () => {
    // 04:00Z = 22:00 del día anterior en SV. 06:00Z = 00:00 del mismo día.
    assert.equal(fechaOperativa(new Date('2026-10-24T04:00:00.000Z')), '2026-10-23')
    assert.equal(fechaOperativa(new Date('2026-10-24T06:00:00.000Z')), '2026-10-24')
  })

  it('arma código PREFIJO-001 e ids de cola y turno', () => {
    assert.equal(formatCodigoTurno('A', 7), 'A-007')
    assert.equal(colaStateDocId('sede-central', 'cola-ru'), 'sede-central_cola-ru')
    assert.equal(
      turnoDocId('sede-central', 'cola-ru', '2026-10-24', 7),
      'sede-central_cola-ru_20261024_007'
    )
  })
})
