import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PLAZO_CORRECCION_DIAS_DEFAULT,
  armarAccionCorreccion,
  contarCorreccionesPorPersona,
  correccionVencida,
  evaluacionPermiteCorreccion,
  fechaLimiteCorreccion,
  idCorreccionCalidadCc,
  textoCamposCorreccion,
  validarEntradaCorreccion,
} from '../src/modules/callcenter/lib/correccionesCalidadCc.ts'
import { resumirCalidadPorPersonaCc } from '../src/modules/callcenter/lib/resumenCalidadCc.ts'
import { calcularPendientesSup } from '../src/modules/supervision/lib/pendientesSupervisorCc.ts'
import { METAS_SUPERVISION_DEFAULTS as M } from '../src/modules/supervision/lib/gestionSupervisionCc.ts'

const SUP = 'sup@dominio.test'
const AG = 'agente@dominio.test'
const CTX = { gestionId: 'g1', ticket: 'CC_1', fechaSv: '2026-12-10', agenteEmail: 'Agente@dominio.test' }
const items = (over = {}) => ({ saludo: 4, necesidad: 4, escucha: 4, exactitud: 4, comunicacion: 4, resolucion: 4, registro: 4, cierre: 4, ...over })
const HOY = '2026-12-11'
const AHORA = '2026-12-11T15:00:00.000Z'

const accion = (previa, entrada, actor = SUP, hoy = HOY) =>
  armarAccionCorreccion({ ctx: CTX, previa, entrada, actorEmail: actor, actorNombre: 'ACTOR', ahoraIso: AHORA, hoy })

const SOLICITAR = { accion: 'SOLICITAR', campos: ['DATOS_USUARIO', 'EMPRESA'], detalle: 'El teléfono del usuario está mal escrito' }

describe('correcciones de calidad: reglas básicas', () => {
  it('id igual al de la evaluación y plazo por defecto de 3 días', () => {
    assert.equal(idCorreccionCalidadCc('abc'), 'G_abc')
    assert.throws(() => idCorreccionCalidadCc('a/b'))
    assert.equal(PLAZO_CORRECCION_DIAS_DEFAULT, 3)
    assert.equal(fechaLimiteCorreccion('2026-12-11'), '2026-12-14')
    assert.equal(fechaLimiteCorreccion('2026-12-30', 5), '2027-01-04')
    assert.equal(fechaLimiteCorreccion('2026-12-11', 99), '2026-12-26')
    assert.equal(fechaLimiteCorreccion('2026-12-11', 0), '2026-12-12')
  })

  it('solo las evaluaciones de gestión con errores permiten corregir', () => {
    assert.deepEqual(evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, gestionId: 'g1', origenEvaluacion: 'GESTION', aprobado: false, items: items() }), { ok: true })
    assert.deepEqual(evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, gestionId: 'g1', origenEvaluacion: 'GESTION', aprobado: true, items: items({ registro: 2 }) }), { ok: true })
    assert.deepEqual(evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, gestionId: 'g1', origenEvaluacion: 'GESTION', aprobado: true, incumplimientoCritico: true, items: items() }), { ok: true })
    const sinErrores = evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, gestionId: 'g1', origenEvaluacion: 'GESTION', aprobado: true, items: items() })
    assert.equal(sinErrores.ok, false)
    const queja = evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, gestionId: 'g1', origenEvaluacion: 'QUEJA', aprobado: false, items: items() })
    assert.equal(queja.ok, false)
    assert.match(queja.motivo, /Quejas/)
    assert.equal(evaluacionPermiteCorreccion({ id: 'x', fecha: '2026-12-10', agenteEmail: AG, aprobado: false, items: items() }).ok, false)
  })

  it('valida la entrada según la acción y el estado', () => {
    assert.match(validarEntradaCorreccion({ accion: 'SOLICITAR', campos: [], detalle: 'Detalle suficiente aquí' }, ''), /campo/)
    assert.match(validarEntradaCorreccion({ accion: 'SOLICITAR', campos: ['OTRO'], detalle: 'corto' }, ''), /corregir/)
    assert.equal(validarEntradaCorreccion(SOLICITAR, ''), '')
    assert.match(validarEntradaCorreccion({ accion: 'MARCAR_CORREGIDA', resolucion: 'corto' }, 'SOLICITADA'), /corrigió/)
    assert.match(validarEntradaCorreccion({ accion: 'MARCAR_CORREGIDA', resolucion: 'Ya corregí el dato' }, ''), /Todavía no/)
    assert.match(validarEntradaCorreccion({ accion: 'MARCAR_CORREGIDA', resolucion: 'Ya corregí el dato' }, 'CORREGIDA'), /No se puede/)
    assert.match(validarEntradaCorreccion({ accion: 'CANCELAR', comentario: 'corto' }, 'SOLICITADA'), /motivo/)
    assert.match(validarEntradaCorreccion({ accion: 'CANCELAR', comentario: 'Ya no aplica porque sí' }, 'CORREGIDA'), /No se puede/)
    assert.match(validarEntradaCorreccion({ accion: 'REABRIR', comentario: 'Falta el correo del usuario' }, 'SOLICITADA'), /No se puede/)
    assert.match(validarEntradaCorreccion({ accion: 'SOLICITAR', campos: ['OTRO'], detalle: 'Detalle suficiente aquí' }, 'SOLICITADA'), /No se puede/)
    assert.match(validarEntradaCorreccion({ accion: 'SOLICITAR', campos: ['OTRO'], detalle: 'x'.repeat(1001) }, ''), /corregir/)
  })
})

describe('correcciones de calidad: flujo con historial', () => {
  it('la supervisión pide, el colaborador corrige y queda quién y cuándo', () => {
    const pedida = accion(null, SOLICITAR)
    assert.equal(pedida.actual.estado, 'SOLICITADA')
    assert.equal(pedida.actual.version, 1)
    assert.equal(pedida.actual.id, 'G_g1')
    assert.equal(pedida.actual.monitoreoId, 'G_g1')
    assert.equal(pedida.actual.agenteEmail, 'agente@dominio.test')
    assert.equal(pedida.actual.fechaLimite, '2026-12-14')
    assert.equal(pedida.actual.solicitadoPorEmail, SUP)
    assert.equal(pedida.actual.solicitadoFechaSv, HOY)
    assert.equal(pedida.historial.accion, 'SOLICITAR')
    assert.equal(pedida.historial.estadoAnterior, '')
    assert.equal(textoCamposCorreccion(pedida.actual.campos), 'Datos del usuario · Empresa o lugar denunciado')

    const hecha = accion(pedida.actual, { accion: 'MARCAR_CORREGIDA', resolucion: 'Corregí el teléfono en el formulario' }, AG)
    assert.equal(hecha.actual.estado, 'CORREGIDA')
    assert.equal(hecha.actual.version, 2)
    assert.equal(hecha.actual.corregidoPorRol, 'COLABORADOR')
    assert.equal(hecha.actual.corregidoPorEmail, AG)
    assert.equal(hecha.actual.corregidoEn, AHORA)
    assert.equal(hecha.actual.resolucion, 'Corregí el teléfono en el formulario')
    assert.equal(hecha.actual.detalle, pedida.actual.detalle)
    assert.equal(hecha.actual.solicitadoPorEmail, SUP)
    assert.equal(hecha.historial.estadoAnterior, 'SOLICITADA')

    const reabierta = accion(hecha.actual, { accion: 'REABRIR', comentario: 'Falta corregir también el correo', plazoDias: 5 })
    assert.equal(reabierta.actual.estado, 'SOLICITADA')
    assert.equal(reabierta.actual.resolucion, '')
    assert.equal(reabierta.actual.corregidoPorRol, '')
    assert.equal(reabierta.actual.corregidoPorEmail, '')
    assert.equal(reabierta.actual.fechaLimite, '2026-12-16')
    assert.equal(reabierta.actual.version, 3)
    assert.equal(reabierta.historial.estadoAnterior, 'CORREGIDA')
  })

  it('la supervisión registra una corrección propia o cancela y vuelve a pedir', () => {
    const reg = accion(null, { accion: 'REGISTRAR', campos: ['MOTIVO_SERVICIO'], resolucion: 'Se cambió el motivo a «Despido»' })
    assert.equal(reg.actual.estado, 'CORREGIDA')
    assert.equal(reg.actual.corregidoPorRol, 'SUPERVISION')
    assert.equal(reg.actual.corregidoPorEmail, SUP)
    assert.equal(reg.actual.solicitadoPorEmail, SUP)
    assert.equal(reg.actual.fechaLimite, '')
    assert.equal(reg.historial.accion, 'REGISTRAR')
    // Reabrir una corrección registrada sin «qué corregir» usa el motivo como detalle (las reglas lo exigen).
    const re = accion(reg.actual, { accion: 'REABRIR', comentario: 'Falta corregir el nombre del usuario' })
    assert.equal(re.actual.detalle, 'Falta corregir el nombre del usuario')
    assert.equal(re.actual.estado, 'SOLICITADA')

    const p = accion(null, SOLICITAR)
    const c = accion(p.actual, { accion: 'CANCELAR', comentario: 'El usuario confirmó que los datos eran correctos' }, 'otro@dominio.test')
    assert.equal(c.actual.estado, 'CANCELADA')
    assert.equal(c.actual.comentario, 'El usuario confirmó que los datos eran correctos')
    assert.equal(c.actual.actorEmail, 'otro@dominio.test')
    const de = accion(c.actual, { accion: 'SOLICITAR', campos: ['OBSERVACIONES'], detalle: 'Complete el resumen de la gestión' }, 'otro@dominio.test')
    assert.equal(de.actual.estado, 'SOLICITADA')
    assert.equal(de.actual.comentario, '')
    assert.equal(de.actual.solicitadoPorEmail, 'otro@dominio.test')
    assert.equal(de.actual.version, 3)
    const reg2 = accion(c.actual, { accion: 'REGISTRAR', campos: ['OBSERVACIONES'], resolucion: 'Se completó el resumen de la gestión' })
    assert.equal(reg2.actual.solicitadoPorEmail, SUP)
  })

  it('rechaza acciones que no corresponden al estado', () => {
    const p = accion(null, SOLICITAR)
    assert.throws(() => accion(p.actual, SOLICITAR), /No se puede/)
    assert.throws(() => accion(p.actual, { accion: 'REABRIR', comentario: 'Falta corregir algo más aquí' }), /No se puede/)
    assert.throws(() => accion(null, { accion: 'CANCELAR', comentario: 'Motivo suficientemente largo' }), /Todavía no/)
  })
})

describe('correcciones de calidad: vencimiento, conteos y resumen', () => {
  const corr = (extra = {}) => ({ estado: 'SOLICITADA', fechaLimite: '2026-12-14', agenteEmail: AG, solicitadoPorEmail: SUP, corregidoPorEmail: '', corregidoPorRol: '', ...extra })

  it('vence cuando hoy pasa de la fecha límite y solo si sigue pendiente', () => {
    assert.equal(correccionVencida(corr(), '2026-12-14'), false)
    assert.equal(correccionVencida(corr(), '2026-12-15'), true)
    assert.equal(correccionVencida(corr({ estado: 'CORREGIDA' }), '2026-12-20'), false)
    assert.equal(correccionVencida(corr({ fechaLimite: '' }), '2026-12-20'), false)
  })

  it('cuenta por colaborador y por quien pidió o registró', () => {
    const filas = [
      corr(),
      corr({ fechaLimite: '2026-12-10' }),
      corr({ estado: 'CORREGIDA', corregidoPorEmail: AG, corregidoPorRol: 'COLABORADOR' }),
      corr({ estado: 'CANCELADA' }),
      corr({ agenteEmail: 'otro@dominio.test', estado: 'CORREGIDA', corregidoPorEmail: 'jefe@dominio.test', corregidoPorRol: 'SUPERVISION' }),
    ]
    const porAgente = contarCorreccionesPorPersona(filas, '2026-12-15', 'agente')
    assert.deepEqual(porAgente.find((x) => x.email === AG), { email: AG, pendientes: 2, vencidas: 2, corregidas: 1, canceladas: 1 })
    const porSup = contarCorreccionesPorPersona(filas, '2026-12-15', 'supervision')
    assert.equal(porSup.find((x) => x.email === 'jefe@dominio.test').corregidas, 1)
    assert.equal(porSup.find((x) => x.email === SUP).pendientes, 2)
  })

  it('Calidad (resumen) suma las correcciones por colaborador y por supervisor', () => {
    const evals = [{ agenteEmail: AG, evaluadorEmail: SUP, score: 60, aprobado: false, gestionId: 'g1', origenEvaluacion: 'GESTION' }]
    const filas = [
      corr(),
      corr({ fechaLimite: '2026-12-10' }),
      corr({ estado: 'CORREGIDA', corregidoPorEmail: SUP, corregidoPorRol: 'SUPERVISION' }),
      corr({ estado: 'CANCELADA' }),
    ]
    const r = resumirCalidadPorPersonaCc(evals, [], [], filas, '2026-12-15')
    const c = r.colaboradores.find((x) => x.email === AG)
    assert.equal(c.correccionesPendientes, 2)
    assert.equal(c.correccionesVencidas, 2)
    assert.equal(c.correccionesCorregidas, 1)
    const s = r.supervisores.find((x) => x.email === SUP)
    assert.equal(s.correccionesPedidas, 4)
    assert.equal(s.correccionesRegistradas, 1)
    // Sin correcciones el resumen sigue igual (compatible con la primera etapa).
    const sin = resumirCalidadPorPersonaCc(evals, [], [])
    assert.equal(sin.colaboradores[0].correccionesPendientes, 0)
  })

  it('Pendientes del supervisor avisa de las correcciones sin hacer y de las vencidas', () => {
    const datos = (correccionesAbiertas) => ({
      hoy: '2026-12-15', ahoraMs: Date.parse('2026-12-15T08:00:00-06:00'), email: SUP, esSupervisorOperativo: true, metas: M,
      checklists: [], huddles: [], cortesHechos: [], qa: [], coachings: [], agentes: [{ email: AG, nombre: 'AGENTE UNO' }], capturas: [],
      flashes: [], incidentes: [], pausasPendientes: [], gestionesLargas: [], marcas: {}, correccionesAbiertas,
    })
    const ninguna = calcularPendientesSup(datos([]))
    assert.equal(ninguna.some((t) => t.id === 'correcciones-calidad'), false)
    const t1 = calcularPendientesSup(datos([{ gestionId: 'g1', ticket: 'CC_1', agenteEmail: AG, fechaLimite: '2026-12-16' }])).find((t) => t.id === 'correcciones-calidad')
    assert.equal(t1.estado, 'pendiente')
    assert.match(t1.detalle, /CC_1/)
    assert.equal(t1.pestana, 'consulta-gestiones')
    const t2 = calcularPendientesSup(datos([{ gestionId: 'g1', ticket: 'CC_1', agenteEmail: AG, fechaLimite: '2026-12-14' }])).find((t) => t.id === 'correcciones-calidad')
    assert.equal(t2.estado, 'vencida')
    assert.match(t2.detalle, /vencido/)
  })
})
