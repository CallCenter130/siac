/**
 * F0 — red de seguridad de Ventanilla / ATUS antes de tocar la pantalla.
 * Solo funciones puras. `registrarGestion` vive en un módulo que arranca
 * Firebase al importarse; aquí se fija el contrato leyendo el fuente
 * (no hay mock de Firestore de cliente en el repo).
 * Datos sintéticos: DUI 00000000-0, nombres PRUEBA.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  construirKeyAtus,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
} from '../src/modules/presencial/lib/documentoIdentidad.ts'
import { esColaRegistro, resolverColaRegistro } from '../src/modules/presencial/lib/colaRegistro.ts'
import {
  assertSexo,
  mapSexoLegacy,
  partirNombreCompleto,
} from '../src/modules/atus/lib/fichaVisitante.ts'
import { comentarioObligatorio } from '../src/modules/atus/lib/validacionGestion.ts'

describe('F0 KEY_ATUS — los cuatro tipos', () => {
  it('DUI 00000000-0 queda en 9 dígitos y arma DUI-000000000', () => {
    const n = normalizarNumeroDocumento('DUI-', '00000000-0')
    assert.equal(n, '000000000')
    assert.equal(construirKeyAtus('DUI-', n), 'DUI-000000000')
    assert.equal(numeroDocumentoValido('DUI-', n), true)
    assert.equal(numeroDocumentoValido('DUI-', '12345678'), false)
    assert.equal(numeroDocumentoValido('DUI-', 'ABCDEFGHI'), false)
  })

  it('RES, DCA y PAS exigen 5 a 20 alfanuméricos', () => {
    for (const tipo of ['RES-', 'DCA-', 'PAS-']) {
      const n = normalizarNumeroDocumento(tipo, ' ab1 ')
      assert.equal(n, 'AB1')
      assert.equal(numeroDocumentoValido(tipo, n), false)
      assert.equal(numeroDocumentoValido(tipo, 'AB123'), true)
      assert.equal(construirKeyAtus(tipo, 'AB123'), `${tipo}AB123`)
      assert.equal(numeroDocumentoValido(tipo, 'A'.repeat(21)), false)
    }
  })
})

describe('F0 cola de registro', () => {
  it('esColaRegistro reconoce nombre, código y sufijos, y rechaza una cola de servicio', () => {
    assert.equal(esColaRegistro(null), false)
    assert.equal(
      esColaRegistro({ colaId: 'COLA-X', nombre: 'Registro de Usuario', codigo: 'Z' }),
      true,
    )
    assert.equal(
      esColaRegistro({ colaId: 'COLA-Y', nombre: 'Otra', codigo: 'Atención al Usuario' }),
      true,
    )
    assert.equal(esColaRegistro({ colaId: 'COLA-ADM-REG', nombre: 'Fila', codigo: 'F' }), true)
    assert.equal(esColaRegistro({ colaId: 'COLA-ADM-RU', nombre: 'Fila', codigo: 'F' }), true)
    assert.equal(esColaRegistro({ colaId: 'COLA-INS', nombre: 'Inspección', codigo: 'I' }), false)
  })

  it('resolverColaRegistro ignora inactivas y prefiere el nombre de registro', () => {
    const inactiva = {
      colaId: 'COLA-REG',
      nombre: 'Registro de Usuario',
      codigo: 'REG',
      activo: false,
    }
    const activa = {
      colaId: 'COLA-RU',
      nombre: 'Atención al Usuario',
      codigo: 'RU',
      activo: true,
    }
    const r = resolverColaRegistro([inactiva, activa], [
      { servicioId: 'SRV-REG-USUARIO', nombre: 'Registro de Usuario' },
    ])
    assert.equal(r && r.cola.colaId, 'COLA-RU')
    assert.equal(r && r.servicioId, 'SRV-REG-USUARIO')
    assert.equal(resolverColaRegistro([inactiva]), null)
  })
})

describe('F0 ficha de visitante', () => {
  it('partirNombreCompleto usa la heurística de 1, 2, 3 y 4+ tokens', () => {
    assert.deepEqual(partirNombreCompleto('  '), { nombres: '', apellidos: '' })
    assert.deepEqual(partirNombreCompleto('prueba'), { nombres: 'PRUEBA', apellidos: '' })
    assert.deepEqual(partirNombreCompleto('PRUEBA UNO'), {
      nombres: 'PRUEBA',
      apellidos: 'UNO',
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

  it('mapSexoLegacy no toma la primera letra de MASCULINO', () => {
    assert.equal(mapSexoLegacy('MASCULINO'), 'H')
    assert.equal(mapSexoLegacy('masculino'), 'H')
    assert.equal(mapSexoLegacy('HOMBRE'), 'H')
    assert.equal(mapSexoLegacy('H'), 'H')
    assert.equal(mapSexoLegacy('FEMENINO'), 'M')
    assert.equal(mapSexoLegacy('MUJER'), 'M')
    assert.equal(mapSexoLegacy('M'), undefined)
    assert.equal(mapSexoLegacy(''), undefined)
    assert.equal(assertSexo('M'), 'M')
    assert.equal(assertSexo('mujer'), 'M')
    assert.throws(() => assertSexo(''), /obligatorio/)
    assert.throws(() => assertSexo('X'), /inválido/)
  })
})

describe('F0 bitácora — comentario obligatorio', () => {
  it('marca los trámites de bitácora pura y respeta mayúsculas', () => {
    for (const cod of ['CORRESPONDENCIA', 'V_PERS', 'V_COLAB', 'PROVEEDORES', 'CFL']) {
      assert.equal(comentarioObligatorio(cod), true)
      assert.equal(comentarioObligatorio(cod.toLowerCase()), true)
    }
    assert.equal(comentarioObligatorio('VISITA'), false)
    assert.equal(comentarioObligatorio(''), false)
  })
})

describe('F0 contrato de registrarGestion (fuente, sin Firestore)', () => {
  const src = readFileSync('src/modules/atus/api/gestiones.ts', 'utf8')

  it('rechaza KEY, trámite, agente, comentario, audiencia, correspondencia y oficina', () => {
    assert.match(src, /Falta KEY_ATUS/)
    assert.match(src, /Falta trámite/)
    assert.match(src, /Falta agente/)
    assert.match(src, /El comentario es obligatorio para este trámite/)
    assert.match(src, /Seleccione tipo de audiencia/)
    assert.match(src, /Complete remitente, destinatario y asunto de correspondencia/)
    assert.match(src, /Seleccione tipo de correspondencia/)
    assert.match(src, /Seleccione oficina \/ dirección/)
    assert.match(src, /comentarioObligatorio\(tramiteCod\)/)
  })
})
