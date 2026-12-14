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
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', sup), ['APROBAR', 'ENVIAR_MONITOREO', 'CORREGIR_DATOS'])
    assert.deepEqual(accionesPermitidasRevisionQueja('EN_MONITOREO', sup), ['REGISTRAR_RESULTADO', 'CORREGIR_DATOS'])
    assert.deepEqual(accionesPermitidasRevisionQueja('EN_MONITOREO', jefe), ['REGISTRAR_RESULTADO', 'REABRIR', 'CORREGIR_DATOS'])
    // Quien pasó la queja a Monitoreo no registra el resultado.
    assert.deepEqual(
      accionesPermitidasRevisionQueja('EN_MONITOREO', sup, { enviadoMonitoreoPorEmail: 'agente01@mtps.gob.sv', actorEmail: 'AGENTE01@mtps.gob.sv' }),
      ['CORREGIR_DATOS']
    )
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', sup, { esPropia: true }), [])
    assert.deepEqual(accionesPermitidasRevisionQueja('PENDIENTE_REVISION', { jefatura: false, supervisor: false }), [])
  })

  it('valida comentarios obligatorios', () => {
    assert.ok(validarDecisionQueja({ accion: 'ENVIAR_MONITOREO', comentario: 'corto' }))
    assert.equal(validarDecisionQueja({ accion: 'ENVIAR_MONITOREO', comentario: 'Trato indebido al usuario' }), null)
    assert.equal(validarDecisionQueja({ accion: 'APROBAR', comentario: '' }), null)
    assert.ok(validarDecisionQueja({ accion: 'APROBAR', comentario: '', datosIncompletos: true }))
    assert.ok(validarDecisionQueja({ accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: '', observacionMonitoreo: 'suficiente texto' }))
    // Sin evaluación QA vinculada no se registra el resultado.
    assert.ok(validarDecisionQueja({ accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el hecho' }))
    assert.equal(validarDecisionQueja({ accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el hecho', evaluacion: { id: 'G_g1', folio: 'MQ-1', score: 72, clasificacion: 'Requiere mejora' } }), null)
  })

  it('arma versión y historial; el resultado conserva el motivo del envío', () => {
    const a = armarDecisionRevisionQueja({ queja, previa: null, entrada: { accion: 'ENVIAR_MONITOREO', comentario: 'Revisar audio de la llamada' }, actorEmail: 'agente01@mtps.gob.sv', actorNombre: 'SUP', ahoraIso: ahora })
    assert.equal(a.actual.estado, 'EN_MONITOREO')
    assert.equal(a.actual.version, 1)
    assert.equal(a.historial.estadoAnterior, 'PENDIENTE_REVISION')
    const b = armarDecisionRevisionQueja({ queja, previa: a.actual, entrada: { accion: 'REGISTRAR_RESULTADO', comentario: '', resultado: 'PROCEDE', observacionMonitoreo: 'Se confirma el hecho', evaluacion: { id: 'G_g1', folio: 'MQ-1', score: 72, clasificacion: 'Requiere mejora' } }, actorEmail: 'agente03@mtps.gob.sv', actorNombre: 'JEFE', ahoraIso: ahora })
    assert.equal(b.actual.estado, 'MONITOREADA')
    assert.equal(b.actual.version, 2)
    assert.equal(b.actual.comentario, 'Revisar audio de la llamada')
    assert.equal(b.actual.monitoreoId, 'G_g1')
    assert.equal(b.actual.monitoreoScore, 72)
    const c = armarDecisionRevisionQueja({ queja, previa: b.actual, entrada: { accion: 'REABRIR', comentario: 'Falta evidencia' }, actorEmail: 'agente03@mtps.gob.sv', actorNombre: 'JEFE', ahoraIso: ahora })
    assert.equal(c.actual.estado, 'PENDIENTE_REVISION')
    assert.equal(c.actual.resultado, '')
    // Al reabrir se conserva la evaluación vinculada.
    assert.equal(c.actual.monitoreoId, 'G_g1')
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

import { quejasRevisadasParaInformeCc, notaExcluidasQuejasCc, comentarioAgenteDeFila } from '../src/modules/callcenter/lib/quejasInformeSemanalCc.ts'
import { resumirQuejasInformeSemanalCc } from '../src/modules/callcenter/lib/quejasInformeSemanalCc.ts'

describe('correcciones y filtro del informe de quejas', () => {
  const q = { gestionId: 'g1', fechaSv: '2026-12-08', ticket: 'CC_X', agenteEmail: 'agente02@mtps.gob.sv' }
  const ahora = '2026-12-10T15:00:00.000Z'
  it('guarda quién envió a Monitoreo y registra la corrección con antes → después', () => {
    const a = armarDecisionRevisionQueja({ queja: q, previa: null, entrada: { accion: 'ENVIAR_MONITOREO', comentario: 'Revisar audio de la llamada' }, actorEmail: 'agente01@mtps.gob.sv', actorNombre: 'SUP', ahoraIso: ahora })
    assert.equal(a.actual.enviadoMonitoreoPorEmail, 'agente01@mtps.gob.sv')
    const c = armarDecisionRevisionQueja({
      queja: q, previa: a.actual,
      entrada: { accion: 'CORREGIR_DATOS', comentario: '', datosCapturados: { direccion: '', sede: '', motivos: [] }, correccion: { direccion: 'DIRECCIÓN GENERAL DE TRABAJO', motivos: ['DEMORA'] } },
      actorEmail: 'agente05@mtps.gob.sv', actorNombre: 'SUP2', ahoraIso: ahora,
    })
    assert.equal(c.actual.estado, 'EN_MONITOREO')
    assert.equal(c.actual.enviadoMonitoreoPorEmail, 'agente01@mtps.gob.sv')
    assert.equal(c.actual.correccionDireccion, 'DIRECCIÓN GENERAL DE TRABAJO')
    assert.deepEqual(c.historial.cambiosDatos.map((x) => x.campo), ['direccion', 'motivos'])
    const r = armarDecisionRevisionQueja({ queja: q, previa: c.actual, entrada: { accion: 'REABRIR', comentario: 'Falta evidencia' }, actorEmail: 'agente03@mtps.gob.sv', actorNombre: 'J', ahoraIso: ahora })
    assert.equal(r.actual.enviadoMonitoreoPorEmail, '')
  })

  const fila = (id, extra = {}) => ({
    gestionId: id, fechaSv: '2026-12-03', horaSv: 9, registradoEn: '2026-12-03T15:30:00.000Z', canal: 'LLAMADA ENTRANTE',
    tipoServicio: 'BUZON DE QUEJAS', motivos: [], sexo: '', departamento: '', agenteEmail: 'agente01@mtps.gob.sv', agenteNombre: 'A', ...extra,
  })
  const rev = (id, estado) => ({ gestionId: id, fechaSv: '2026-12-03', ticket: 't', agenteEmail: 'agente01@mtps.gob.sv', estado, comentario: '', resultado: '', observacionMonitoreo: '', revisadoPorEmail: 'x', revisadoPorNombre: 'X', revisadoEn: ahora, version: 1, enviadoMonitoreoPorEmail: '', enviadoMonitoreoPorNombre: '', correccionDireccion: null, correccionSede: null, correccionMotivos: null })

  it('el informe solo incluye aprobadas y monitoreadas, y recalcula los conteos', () => {
    const base = resumirQuejasInformeSemanalCc(
      [fila('a', { quejaDireccion: 'D1' }), fila('b', { quejaDireccion: 'D2' }), fila('c', { quejaDireccion: 'D3' }), fila('d', { quejaDireccion: 'D4' })],
      { a: rev('a', 'APROBADA'), b: rev('b', 'MONITOREADA'), c: rev('c', 'EN_MONITOREO') }
    )
    assert.equal(base.total, 4)
    const inf = quejasRevisadasParaInformeCc(base)
    assert.equal(inf.total, 2)
    assert.equal(inf.totalRegistradas, 4)
    assert.deepEqual(inf.excluidas, { pendientes: 1, enMonitoreo: 1, total: 2 })
    assert.deepEqual(inf.porDireccion.map((x) => x.label).sort(), ['D1', 'D2'])
    assert.match(notaExcluidasQuejasCc(inf.excluidas), /2 quejas no incluidas \(1 pendiente de revisión y 1 en monitoreo\)/)
    // sin revisiones disponibles no se filtra
    const sin = quejasRevisadasParaInformeCc(resumirQuejasInformeSemanalCc([fila('a')]))
    assert.equal(sin.total, 1)
  })

  it('el informe usa la corrección del revisor para dirección, sede y motivos', () => {
    const r = resumirQuejasInformeSemanalCc([fila('a')], { a: { ...rev('a', 'APROBADA'), correccionDireccion: 'DIR X', correccionSede: 'SEDE Y', correccionMotivos: ['MOT Z'] } })
    assert.equal(r.detalle[0].direccion, 'DIR X')
    assert.equal(r.detalle[0].sede, 'SEDE Y')
    assert.deepEqual(r.detalle[0].motivos, ['MOT Z'])
    assert.deepEqual(r.detalle[0].datosFaltantes, [])
  })

  it('comentario del agente: campo respuestaColaborador y nombres anteriores', () => {
    assert.equal(comentarioAgenteDeFila(fila('a', { respuestaColaborador: 'Se orientó' })), 'Se orientó')
    assert.equal(comentarioAgenteDeFila(fila('a', { comentarioAgente: 'Antiguo' })), 'Antiguo')
    const r = resumirQuejasInformeSemanalCc([fila('a', { respuestaColaborador: 'Texto completo del agente' })])
    assert.equal(r.detalle[0].comentarioColaborador, 'Texto completo del agente')
  })
})
