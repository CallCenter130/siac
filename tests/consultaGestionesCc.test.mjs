import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  mapGestionConsultaCc,
  planConsultaGestionesCc,
  unirFilasConsultaCc,
  variantesTelefonoCc,
} from '../src/modules/callcenter/lib/consultaGestionesCc.ts'

describe('plan de consulta de gestiones', () => {
  it('vacío o inválido no consulta (cero lecturas)', () => {
    for (const [m, t] of [['telefono', ''], ['telefono', '123'], ['correo', 'abc'], ['usuario', ''], ['usuario', 'Juan Pérez']]) {
      assert.equal(planConsultaGestionesCc(m, t).ok, false, `${m}:${t}`)
    }
  })

  it('teléfono: llave TEL + variantes de telefonoLlamada', () => {
    const p = planConsultaGestionesCc('telefono', '7000-1234')
    assert.ok(p.ok)
    assert.deepEqual(p.consultas[0], { campo: 'keyAtus', valor: 'TEL-70001234' })
    assert.equal(p.consultas[1].campo, 'telefonoLlamada')
    assert.ok(p.consultas[1].valores.includes('70001234'))
    assert.ok(p.consultas[1].valores.includes('50370001234'))
    assert.ok(p.consultas[1].valores.length <= 8)
    assert.ok(variantesTelefonoCc('+503 7000 1234').includes('70001234'))
  })

  it('correo: llave MAIL + correoRemitenteNotify en minúsculas', () => {
    const p = planConsultaGestionesCc('correo', '  Usuario@Example.COM ')
    assert.ok(p.ok)
    assert.deepEqual(p.consultas[0], { campo: 'keyAtus', valor: 'MAIL-USUARIO@EXAMPLE.COM' })
    assert.deepEqual(p.consultas[1], { campo: 'correoRemitenteNotify', valor: 'usuario@example.com' })
  })

  it('usuario: DUI, documento con tipo o ticket', () => {
    assert.deepEqual(planConsultaGestionesCc('usuario', '00000000-0').consultas, [{ campo: 'keyAtus', valor: 'DUI-000000000' }])
    assert.deepEqual(planConsultaGestionesCc('usuario', 'pas-ab12345').consultas, [{ campo: 'keyAtus', valor: 'PAS-AB12345' }])
    assert.deepEqual(planConsultaGestionesCc('usuario', 'CC_AbCdEf123456789012').consultas, [{ campo: 'casoId', valor: 'CC_AbCdEf123456789012' }])
    assert.equal(planConsultaGestionesCc('usuario', 'DUI-123').ok, false)
  })
})

describe('mapeo de gestiones', () => {
  it('doc completo → fila y detalle', () => {
    const f = mapGestionConsultaCc('G1', {
      origen: 'CALLCENTER',
      casoId: 'CC_X1',
      fechaSv: '2026-12-01',
      registradoEn: '2026-12-01T15:30:00.000Z',
      telefonoLlamada: '70001234',
      tipoServicio: 'inspeccion',
      agenteNombre: 'perez, ana',
      canal: 'LLAMADA ENTRANTE',
      comentarioUsuario: 'c',
      respuestaColaborador: 'r',
      datosEmpresa: { nombre: 'Empresa SA', sector: 'COMERCIO' },
      datosExtra: { contactoNombre: 'Juan', tipoContacto: 'trabajador', telefonoTipo: 'LOCAL_SV', departamento: 'San Salvador' },
    })
    assert.equal(f.ticket, 'CC_X1')
    assert.equal(f.hora, '09:30')
    assert.equal(f.tipoServicio, 'INSPECCION')
    assert.equal(f.empresa, 'EMPRESA SA')
    assert.equal(f.colaborador, 'PEREZ, ANA')
    assert.deepEqual(f.detalle.usuario.find(([k]) => k === 'País'), ['País', 'EL SALVADOR'])
    assert.equal(f.detalle.comentarioUsuario, 'c')
  })

  it('doc antiguo sin campos no revienta; ATUS se descarta', () => {
    const f = mapGestionConsultaCc('OLD', { registradoEn: 'x', tramiteCod: 'CONSULTA', datosExtra: null, datosEmpresa: null })
    assert.equal(f.ticket, 'OLD')
    assert.equal(f.dia, '')
    assert.equal(f.nombreUsuario, '')
    assert.equal(mapGestionConsultaCc('A', { origen: 'ATUS' }), null)
  })

  it('une sin duplicar y ordena por fecha desc', () => {
    const a = mapGestionConsultaCc('A', { registradoEn: '2026-12-01T10:00:00Z' })
    const b = mapGestionConsultaCc('B', { registradoEn: '2026-12-02T10:00:00Z' })
    const r = unirFilasConsultaCc([[a, b], [a]])
    assert.deepEqual(r.map((x) => x.id), ['B', 'A'])
  })
})
