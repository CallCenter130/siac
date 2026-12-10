import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  accionesPermitidasRevisionQueja,
  armarDecisionRevisionQueja,
  validarDecisionQueja,
  modificadaTrasRevisionQueja,
} from '../src/modules/callcenter/lib/quejasRevisionCc.ts'
import { validarQuejaCaptura } from '../src/modules/callcenter/lib/validacionCapturaCc.ts'

const queja = { gestionId: 'g1', fechaSv: '2026-12-08', ticket: 'CC_X', agenteEmail: 'agente02@mtps.gob.sv' }
const ahora = '2026-12-10T15:00:00.000Z'

describe('revisión de calidad de quejas', () => {
  it('permisos por rol y estado; nadie revisa su propia queja', () => {
    const sup = { jefatura: false, supervisor: true }
    const jefe = { jefatura: true, supervisor: false }
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', sup), ['APROBAR', 'ENVIAR_MONITOREO'])
    assert.deepEqual(accionesPermitidasRevisionQueja('EN_MONITOREO', sup), [])
    assert.deepEqual(accionesPermitidasRevisionQueja('EN_MONITOREO', jefe), ['REGISTRAR_RESULTADO', 'REABRIR'])
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', sup, { esPropia: true }), [])
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', { jefatura: false, supervisor: false }), [])
  })

  it('valida comentarios obligatorios', () => {
    assert.ok(validarDecisionQueja({ accion: 'ENVIAR_MONITOREO', comentario: 'corto' }))
    assert.equal(validarDecisionQueja({ accion: 'ENVIAR_MONITOREO', comentario: 'Trato indebido al usuario' }), null)
    assert.equal(validarDecisionQueja({ accion: 'APROBAR', comentario: '' }), null)
    assert.ok(validarDecisionQueja({ accion: 'APROBAR', comentario: '', datosIncompletos: true }))
    assert.ok(validarDecisionQueja({ accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: '', observacionMonitoreo: 'suficiente texto' }))
    assert.equal(validarDecisionQueja({ accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el hecho' }), null)
  })

  it('arma versión y historial; el resultado conserva el motivo del envío', () => {
    const a = armarDecisionRevisionQueja({ queja, previa: null, entrada: { accion: 'ENVIAR_MONITOREO', comentario: 'Revisar audio de la llamada' }, actorEmail: 'agente01@mtps.gob.sv', actorNombre: 'SUP', ahoraIso: ahora })
    assert.equal(a.actual.estado, 'EN_MONITOREO')
    assert.equal(a.actual.version, 1)
    assert.equal(a.historial.estadoAnterior, 'PENDIENTE_REVISION')
    const b = armarDecisionRevisionQueja({ queja, previa: a.actual, entrada: { accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el hecho' }, actorEmail: 'agente03@mtps.gob.sv', actorNombre: 'JEFE', ahoraIso: ahora })
    assert.equal(b.actual.estado, 'MONITOREADA')
    assert.equal(b.actual.version, 2)
    assert.equal(b.actual.comentario, 'Revisar audio de la llamada')
    const c = armarDecisionRevisionQueja({ queja, previa: b.actual, entrada: { accion: 'REABRIR', comentario: 'Falta evidencia' }, actorEmail: 'agente03@mtps.gob.sv', actorNombre: 'JEFE', ahoraIso: ahora })
    assert.equal(c.actual.estado, 'PENDIENTE_REVISION')
    assert.equal(c.actual.resultado, '')
  })

  it('detecta edición posterior a la revisión', () => {
    const a = armarDecisionRevisionQueja({ queja, previa: null, entrada: { accion: 'APROBAR', comentario: '' }, actorEmail: 'agente01@mtps.gob.sv', actorNombre: 'S', ahoraIso: ahora }).actual
    assert.equal(modificadaTrasRevisionQueja(a, '2026-12-10T16:00:00.000Z'), true)
    assert.equal(modificadaTrasRevisionQueja(a, '2026-12-10T14:00:00.000Z'), false)
    assert.equal(modificadaTrasRevisionQueja(null, '2026-12-10T16:00:00.000Z'), false)
  })

  it('captura de queja: sede, dirección, motivo y comentarios mínimos', () => {
    const ok = { tipoServicio: 'BUZON DE QUEJAS', sede: 'S', direccion: 'D', motivos: ['M'], comentarioUsuario: 'El usuario reclama la demora del trámite', respuestaColaborador: 'Se registró la queja' }
    assert.equal(validarQuejaCaptura(ok), null)
    assert.ok(validarQuejaCaptura({ ...ok, sede: '' }))
    assert.ok(validarQuejaCaptura({ ...ok, direccion: '' }))
    assert.ok(validarQuejaCaptura({ ...ok, motivos: [] }))
    assert.ok(validarQuejaCaptura({ ...ok, comentarioUsuario: 'queja' }))
    assert.ok(validarQuejaCaptura({ ...ok, respuestaColaborador: 'ok' }))
    assert.equal(validarQuejaCaptura({ ...ok, tipoServicio: 'ASESORIA', sede: '' }), null)
  })
})
