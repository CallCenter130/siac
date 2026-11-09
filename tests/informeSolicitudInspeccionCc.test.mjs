import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  construirDashboardSolicitudInspeccion,
  esTipoServicioInspeccion,
  numerarFilasSolicitudInspeccion,
} from '../src/modules/callcenter/lib/informeSolicitudInspeccionCc.ts'

describe('informeSolicitudInspeccionCc', () => {
  it('solo acepta tipoServicio con INSPECCION', () => {
    assert.equal(esTipoServicioInspeccion('SOLICITUD DE INSPECCION'), true)
    assert.equal(esTipoServicioInspeccion('INSPECCION ESPECIAL'), true)
    assert.equal(esTipoServicioInspeccion('ASESORIA'), false)
    assert.equal(esTipoServicioInspeccion('SOLICITUD DE TRAMITE'), false)
  })

  it('dashboard: H+M=Total y anónimo+proporcionó=total', () => {
    const base = {
      FECHA_GESTION: '2026-nov-09',
      TICKET: 'CC_1',
      'TIPO CONTACTO': 'PARTICULAR',
      VULNERABLE: '',
      'NOMBRE COMPLETO': 'A',
      TELEFONO_USUARIO: '',
      'CORREO ELECTRONICO O USUARIO': '',
      'EMPRESA DENUNCIADA': 'EMP A',
      'DIRECCION EMPRESA': '',
      'DISTRITO EMPRESA': 'X',
      'MUNICIPIO EMPRESA': 'Y',
      'DEPARTAMENTO EMPRESA': 'SAN SALVADOR',
      'SECTOR ECONOMICO': 'SERVICIOS',
      'CLASIFICACION EMPRESA': '',
      SERVICIOS: 'AFILIACION ISSS',
      'TIPO SERVICIO': 'SOLICITUD DE INSPECCION',
      SNIT: '',
      gestionId: 'g1',
    }
    const filas = numerarFilasSolicitudInspeccion([
      { ...base, SEXO: 'HOMBRE', ANONIMO: 'PROPORCIONO DATOS', gestionId: 'g1' },
      { ...base, SEXO: 'MUJER', ANONIMO: 'ANONIMO', 'EMPRESA DENUNCIADA': 'EMP B', gestionId: 'g2' },
      {
        ...base,
        SEXO: '',
        ANONIMO: 'PROPORCIONO DATOS',
        SERVICIOS: 'Solicitud de inspección especial | Aguinaldo',
        gestionId: 'g3',
      },
    ])
    const d = construirDashboardSolicitudInspeccion(filas)
    assert.equal(d.totalFilas, 3)
    assert.equal(d.totales.hombres + d.totales.mujeres, d.totales.total)
    assert.equal(d.totales.total, 3)
    assert.equal(d.anonimo.anonimo.total + d.anonimo.proporciono.total, 3)
    assert.equal(d.anonimas, 1)
    assert.ok(d.especiales >= 1)
    assert.equal(d.porDepartamento[0].departamento, 'SAN SALVADOR')
    assert.equal(
      d.porDepartamento[0].hombres + d.porDepartamento[0].mujeres,
      d.porDepartamento[0].total
    )
  })
})
