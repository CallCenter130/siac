import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  esTramiteCubiertoPorListTram,
  tramitesDesdeKbPublicado,
  tramitesDesdeKbFichasBorrador,
  dedupPorNombre,
} from '../src/modules/callcenter/lib/tramitesCatalogoCc.ts'

describe('tramitesCatalogoCc', () => {
  it('esTramiteCubiertoPorListTram: renuncia voluntaria (no sindical)', () => {
    assert.equal(esTramiteCubiertoPorListTram('Cálculo de prestación por renuncia voluntaria (D.L. 592)'), true)
    assert.equal(esTramiteCubiertoPorListTram('Preaviso de renuncia voluntaria (D.L. 592)'), true)
    assert.equal(esTramiteCubiertoPorListTram('Pagos diferidos por renuncia voluntaria'), true)
    assert.equal(esTramiteCubiertoPorListTram('Notificación de renuncia voluntaria'), true)
    assert.equal(esTramiteCubiertoPorListTram('Hoja de renuncia voluntaria (D.L. 593)'), true)
  })

  it('esTramiteCubiertoPorListTram: renuncia sindical se cubre por ORG_SOCIALES (no REN_VOL)', () => {
    assert.equal(esTramiteCubiertoPorListTram('Renuncia sindical'), true)
    assert.equal(esTramiteCubiertoPorListTram('Renuncia y descuento sindical'), true)
  })

  it('esTramiteCubiertoPorListTram: RNCAM', () => {
    assert.equal(esTramiteCubiertoPorListTram('Asesoría RNCAM'), true)
    assert.equal(esTramiteCubiertoPorListTram('Capacitación RNCAM'), true)
    assert.equal(esTramiteCubiertoPorListTram('Registro RNCAM'), true)
  })

  it('esTramiteCubiertoPorListTram: organizaciones sociales', () => {
    assert.equal(esTramiteCubiertoPorListTram('Personalidad jurídica (sindicatos)'), true)
    assert.equal(esTramiteCubiertoPorListTram('Junta directiva (inscripción)'), true)
    assert.equal(esTramiteCubiertoPorListTram('Registro de contrato colectivo'), true)
    assert.equal(esTramiteCubiertoPorListTram('Certificaciones de diligencias (organizaciones sociales)'), true)
  })

  it('esTramiteCubiertoPorListTram: NO cubiertos pasan false', () => {
    assert.equal(esTramiteCubiertoPorListTram('Inscripción de empresa'), false)
    assert.equal(esTramiteCubiertoPorListTram('Aguinaldo'), false)
    assert.equal(esTramiteCubiertoPorListTram('Salario mínimo'), false)
  })

  it('tramitesDesdeKbPublicado filtra los cubiertos por LIST_TRAM', () => {
    const publicados = [
      { servicioId: 'S1', nombre: 'Cálculo de prestación por renuncia voluntaria (D.L. 592)', direccionId: 'DGIT', direccionNombre: 'DGIT', resumen: '', version: 1, publicadoAt: '' },
      { servicioId: 'S2', nombre: 'Inscripción de empresa', direccionId: 'DGIT', direccionNombre: 'DGIT', resumen: '', version: 1, publicadoAt: '' },
      { servicioId: 'S3', nombre: 'Asesoría RNCAM', direccionId: 'RNCAM', direccionNombre: 'RNCAM', resumen: '', version: 1, publicadoAt: '' },
    ]
    const out = tramitesDesdeKbPublicado(publicados)
    assert.equal(out.length, 1)
    assert.equal(out[0].lista, 'Inscripción de empresa')
    assert.equal(out[0].codCategoria, 'KB_VIGENTE')
  })

  it('tramitesDesdeKbFichasBorrador filtra BORRADOR + cubiertos', () => {
    const fichas = [
      { servicioId: 'S1', nombre: 'Hoja de renuncia voluntaria (D.L. 592)', direccionId: 'DGIT', estado: 'BORRADOR' },
      { servicioId: 'S2', nombre: 'Aguinaldo', direccionId: 'DGIT', estado: 'BORRADOR' },
      { servicioId: 'S3', nombre: 'Vigente no borrador', direccionId: 'DGIT', estado: 'VIGENTE' },
    ]
    const out = tramitesDesdeKbFichasBorrador(fichas)
    assert.equal(out.length, 1)
    assert.equal(out[0].lista, 'Aguinaldo')
    assert.equal(out[0].codCategoria, 'KB_BORRADOR')
  })

  it('dedupPorNombre colapsa duplicados por nombre', () => {
    const out = dedupPorNombre([
      { codCategoria: 'LIST_TRAM', categoria: 'T', codLista: 'A', lista: 'Aguinaldo', orden: 1, activo: true },
      { codCategoria: 'KB_VIGENTE', categoria: 'T', codLista: 'X', lista: 'AGUINALDO', orden: 0, activo: true },
    ])
    assert.equal(out.length, 1)
  })
})
