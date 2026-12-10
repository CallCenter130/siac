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

  it('detalle: hora SV, ticket, colaborador y resumen completo sin datos personales', () => {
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
    assert.ok(d.resumen.length > 300, 'el resumen no se recorta')
    assert.ok(!d.resumen.includes('…'))
  })

  it('incluye el comentario completo del colaborador y el estado de revisión', () => {
    const r = resumirQuejasInformeSemanalCc(
      [fila({ respuestaColaborador: 'Se orientó al usuario. ' + 'y'.repeat(400) })],
      { g1: { gestionId: 'g1', fechaSv: '2026-12-03', ticket: 't', agenteEmail: 'agente01@mtps.gob.sv', estado: 'APROBADA', comentario: '', resultado: '', observacionMonitoreo: '', revisadoPorEmail: 'agente02@mtps.gob.sv', revisadoPorNombre: 'SUP', revisadoEn: '2026-12-04T12:00:00.000Z', version: 1 } }
    )
    assert.ok(r.detalle[0].comentarioColaborador.length > 400)
    assert.equal(r.detalle[0].estadoRevision, 'APROBADA')
    assert.equal(r.revisionConteo.APROBADA, 1)
    assert.deepEqual(r.detalle[0].datosFaltantes, ['dirección', 'sede', 'motivo'])
    assert.equal(resumirQuejasInformeSemanalCc([fila()]).detalle[0].estadoRevision, '')
  })

  it('teléfonos: oculta 8 dígitos 2/6/7 y deja las extensiones internas', () => {
    assert.equal(ocultarDatosPersonalesQueja('llamar al 2222-3333, 7777 8888 y +503 6111-2222'), 'llamar al [teléfono]')
    assert.equal(ocultarDatosPersonalesQueja('transferimos 3897,3898,3832'), 'transferimos 3897,3898,3832')
    assert.equal(ocultarDatosPersonalesQueja('el 2026-12-09 audiencia'), 'el 2026-12-09 audiencia')
  })

  it('oculta datos personales y usa el id de gestión si no hay ticket', () => {
    assert.equal(ocultarDatosPersonalesQueja('tel 77778888'), 'tel [teléfono]')
    const r = resumirQuejasInformeSemanalCc([fila()])
    assert.equal(r.detalle[0].ticket, 'g1')
  })
})
