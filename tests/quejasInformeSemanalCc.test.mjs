import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  esQuejaSemanalCc,
  ocultarDatosPersonalesQueja,
  resumirQuejasInformeSemanalCc,
} from '../src/modules/callcenter/lib/quejasInformeSemanalCc.ts'

const fila = (extra = {}) => ({
  gestionId: 'g1',
  fechaSv: '2026-12-03',
  horaSv: 9,
  registradoEn: '2026-12-03T15:30:00.000Z',
  canal: 'LLAMADA ENTRANTE',
  tipoServicio: 'BUZON DE QUEJAS',
  motivos: [],
  sexo: '',
  departamento: '',
  agenteEmail: 'agente01@mtps.gob.sv',
  agenteNombre: 'AGENTE UNO',
  ...extra,
})

describe('quejas del informe semanal', () => {
  it('reconoce el tipo de servicio de quejas', () => {
    assert.ok(esQuejaSemanalCc('BUZON DE QUEJAS'))
    assert.ok(esQuejaSemanalCc('Queja'))
    assert.ok(!esQuejaSemanalCc('ASESORIA'))
  })

  it('cuenta total, por dirección y por motivo (varios motivos cuentan en cada uno)', () => {
    const r = resumirQuejasInformeSemanalCc([
      fila({ quejaDireccion: 'DIRECCIÓN GENERAL DE TRABAJO', motivos: ['Mal trato', 'Demora'] }),
      fila({ gestionId: 'g2', quejaDireccion: 'dirección general de trabajo', motivos: ['Demora'] }),
      fila({ gestionId: 'g3', quejaDireccion: '', motivos: [] }),
      fila({ gestionId: 'g4', tipoServicio: 'ASESORIA', motivos: ['Otro'] }),
    ])
    assert.equal(r.total, 3)
    assert.deepEqual(
      r.porDireccion.map((x) => [x.label, x.count]),
      [['DIRECCIÓN GENERAL DE TRABAJO', 2], ['Sin dirección', 1]]
    )
    assert.equal(r.porDireccion[0].pct, 66.7)
    assert.deepEqual(
      r.porMotivo.map((x) => [x.label, x.count]),
      [['Demora', 2], ['Mal trato', 1], ['Sin motivo', 1]]
    )
    assert.equal(r.detalle.length, 3)
  })

  it('detalle: hora SV, ticket, colaborador y resumen recortado sin datos personales', () => {
    const largo = 'x'.repeat(300)
    const r = resumirQuejasInformeSemanalCc([
      fila({
        casoId: 'CC_ABCDEFGH1',
        comentarioUsuario: 'Llamar al 2222-3333 o escribir a usuario@example.com. DUI 00000000-0 ' + largo,
      }),
    ])
    const d = r.detalle[0]
    assert.equal(d.hora, '09:30')
    assert.equal(d.ticket, 'CC_ABCDEFGH1')
    assert.equal(d.colaborador, 'AGENTE UNO')
    assert.ok(!d.resumen.includes('2222'))
    assert.ok(!d.resumen.includes('example.com'))
    assert.ok(!d.resumen.includes("00000000"))
    assert.ok(d.resumen.length <= 220)
  })

  it('oculta datos personales y usa el id de gestión si no hay ticket', () => {
    assert.equal(ocultarDatosPersonalesQueja('tel 77778888'), 'tel [teléfono]')
    const r = resumirQuejasInformeSemanalCc([fila()])
    assert.equal(r.detalle[0].ticket, 'g1')
  })
})
