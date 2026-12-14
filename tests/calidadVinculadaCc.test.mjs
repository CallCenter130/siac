import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  idQaGestionCc,
  origenEvaluacionQa,
  qaParaMetricasDiariasCc,
  vinculoDesdeFilaConsultaCc,
  observacionMonitoreoDesdeQa,
  resultadoQuejaSugeridoDesdeQa,
} from '../src/modules/callcenter/lib/calidadVinculadaCc.ts'
import {
  cicloJueMieDeFechaCc,
  mesCalendarioDeFechaCc,
  detectarHallazgosRepetidosCc,
  hallazgosDeEvaluacionCc,
  periodosHallazgosEnCursoCc,
} from '../src/modules/callcenter/lib/hallazgosCalidadCc.ts'
import { resumirCalidadPorPersonaCc } from '../src/modules/callcenter/lib/resumenCalidadCc.ts'

const items = (over = {}) => ({ saludo: 4, necesidad: 4, escucha: 4, exactitud: 4, comunicacion: 4, resolucion: 4, registro: 4, cierre: 4, ...over })

describe('evaluación de calidad vinculada a una gestión', () => {
  it('id determinístico G_{gestionId} y origen', () => {
    assert.equal(idQaGestionCc('abc123'), 'G_abc123')
    assert.throws(() => idQaGestionCc('a/b'))
    assert.throws(() => idQaGestionCc(''))
    assert.equal(origenEvaluacionQa({}), 'MUESTREO')
    assert.equal(origenEvaluacionQa({ gestionId: 'x' }), 'GESTION')
    assert.equal(origenEvaluacionQa({ origenEvaluacion: 'QUEJA', gestionId: 'x' }), 'QUEJA')
  })

  it('vínculo desde una fila de Consulta de gestiones', () => {
    const v = vinculoDesdeFilaConsultaCc(
      { id: 'g1', ticket: 'CC_1', dia: '2026-12-10', canal: 'LLAMADA', telefono: '0000-0000', colaborador: 'AGENTE', colaboradorEmail: 'Agente02@mtps.gob.sv', tipoServicio: 'ASESORIA' },
      'QUEJA'
    )
    assert.equal(v.agenteEmail, 'agente02@mtps.gob.sv')
    assert.equal(v.canalContacto, 'telefono')
    assert.equal(v.origen, 'QUEJA')
    const c = vinculoDesdeFilaConsultaCc({ id: 'g2', ticket: 'CC_2', dia: '2026-12-10', canal: 'CORREO', telefono: '0000-0000', colaborador: '', tipoServicio: '' })
    assert.equal(c.canalContacto, 'correo')
    assert.equal(c.telefono, '')
  })

  it('métricas diarias: máximo una evaluación por colaborador y día, prefiere el muestreo', () => {
    const rows = [
      { id: 'G_a', fecha: '2026-12-10', agenteEmail: 'agente01@mtps.gob.sv', creadoEn: '1', gestionId: 'a', origenEvaluacion: 'GESTION' },
      { id: 'm1', fecha: '2026-12-10', agenteEmail: 'agente01@mtps.gob.sv', creadoEn: '2' },
      { id: 'G_b', fecha: '2026-12-10', agenteEmail: 'agente02@mtps.gob.sv', creadoEn: '3', gestionId: 'b' },
      { id: 'G_c', fecha: '2026-12-10', agenteEmail: 'agente02@mtps.gob.sv', creadoEn: '1', gestionId: 'c' },
      { id: 'm2', fecha: '2026-12-11', agenteEmail: 'agente01@mtps.gob.sv', creadoEn: '1' },
    ]
    assert.deepEqual(qaParaMetricasDiariasCc(rows).map((r) => r.id), ['m1', 'G_c', 'm2'])
  })

  it('observación y resultado sugerido desde la evaluación', () => {
    assert.match(observacionMonitoreoDesdeQa({ folio: 'MQ-1', score: 72, clasificacion: 'Requiere mejora', comentario: 'Faltó confirmar datos' }), /^QA MQ-1: 72\/100 · Requiere mejora\. Faltó/)
    assert.equal(resultadoQuejaSugeridoDesdeQa({ aprobado: false }), 'SEGUIMIENTO')
    assert.equal(resultadoQuejaSugeridoDesdeQa({ aprobado: true, incumplimientoCritico: true }), 'SEGUIMIENTO')
    assert.equal(resultadoQuejaSugeridoDesdeQa({ aprobado: true }), '')
  })
})

describe('hallazgos repetidos de calidad', () => {
  it('ciclo jueves–miércoles y mes calendario', () => {
    assert.deepEqual(cicloJueMieDeFechaCc('2026-12-14'), { desde: '2026-12-10', hasta: '2026-12-16' })
    assert.deepEqual(cicloJueMieDeFechaCc('2026-12-10'), { desde: '2026-12-10', hasta: '2026-12-16' })
    assert.deepEqual(cicloJueMieDeFechaCc('2026-12-14', 1), { desde: '2026-12-03', hasta: '2026-12-09' })
    assert.deepEqual(mesCalendarioDeFechaCc('2026-02-10'), { desde: '2026-02-01', hasta: '2026-02-28' })
    assert.equal(periodosHallazgosEnCursoCc('2026-12-14', { umbralCiclo: 3, umbralMes: 0 }).length, 1)
  })

  it('hallazgos de una evaluación: criterios 1–2, críticos y alertas', () => {
    const h = hallazgosDeEvaluacionCc({ id: 'x', fecha: '2026-12-10', agenteEmail: 'a', items: items({ exactitud: 2, cierre: 3 }), erroresCriticos: ['info_incorrecta'], banderasRojas: ['proteccion_datos'] })
    assert.deepEqual(h.map((x) => x.clave), ['CRITERIO:exactitud', 'CRITICO:info_incorrecta', 'ALERTA:proteccion_datos'])
  })

  it('3 veces en el ciclo suma para el coaching; un coaching posterior lo atiende', () => {
    const ev = (id, fecha, agente = 'agente01@mtps.gob.sv') => ({ id, folio: id, fecha, agenteEmail: agente, items: items({ exactitud: 1 }) })
    const evals = [ev('q1', '2026-12-10'), ev('q2', '2026-12-11'), ev('q3', '2026-12-14'), ev('q4', '2026-12-11', 'agente02@mtps.gob.sv')]
    const periodos = periodosHallazgosEnCursoCc('2026-12-14', { umbralCiclo: 3, umbralMes: 5 })
    const r = detectarHallazgosRepetidosCc(evals, [], periodos)
    assert.equal(r.length, 1)
    assert.equal(r[0].periodo, 'CICLO')
    assert.equal(r[0].veces, 3)
    assert.equal(r[0].atendido, false)
    const conCoaching = detectarHallazgosRepetidosCc(evals, [{ agenteEmail: 'agente01@mtps.gob.sv', fechaSesion: '2026-12-14' }], periodos)
    assert.equal(conCoaching[0].atendido, true)
    // Un coaching anterior a la última evaluación no la atiende.
    const viejo = detectarHallazgosRepetidosCc(evals, [{ agenteEmail: 'agente01@mtps.gob.sv', fechaSesion: '2026-12-11' }], periodos)
    assert.equal(viejo[0].atendido, false)
  })

  it('el mes cuenta aparte con su propio umbral y no duplica lo del ciclo', () => {
    const ev = (id, fecha) => ({ id, fecha, agenteEmail: 'agente01@mtps.gob.sv', erroresCriticos: ['registro_incorrecto'] })
    const evals = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08'].map((f, i) => ev(`e${i}`, f))
    const r = detectarHallazgosRepetidosCc(evals, [], periodosHallazgosEnCursoCc('2026-12-14', { umbralCiclo: 3, umbralMes: 5 }))
    assert.equal(r.length, 1)
    assert.equal(r[0].periodo, 'MES')
    assert.equal(r[0].veces, 5)
  })
})

describe('resumen de calidad por persona', () => {
  it('cuenta evaluaciones, puntajes y quejas por supervisor y colaborador', () => {
    const r = resumirCalidadPorPersonaCc(
      [
        { agenteEmail: 'agente01@mtps.gob.sv', evaluadorEmail: 'agente09@mtps.gob.sv', score: 90, aprobado: true },
        { agenteEmail: 'agente01@mtps.gob.sv', evaluadorEmail: 'agente09@mtps.gob.sv', score: 70, aprobado: false, gestionId: 'g' },
      ],
      [
        { estado: 'APROBADA', revisadoPorEmail: 'agente09@mtps.gob.sv', enviadoMonitoreoPorEmail: '' },
        { estado: 'MONITOREADA', revisadoPorEmail: 'agente08@mtps.gob.sv', enviadoMonitoreoPorEmail: 'agente09@mtps.gob.sv' },
      ],
      []
    )
    const s9 = r.supervisores.find((s) => s.email === 'agente09@mtps.gob.sv')
    assert.equal(s9.evaluaciones, 2)
    assert.equal(s9.muestreo, 1)
    assert.equal(s9.vinculadas, 1)
    assert.equal(s9.puntajePromedio, 80)
    assert.equal(s9.quejasAprobadas, 1)
    assert.equal(s9.quejasEnviadasMonitoreo, 1)
    assert.equal(r.supervisores.find((s) => s.email === 'agente08@mtps.gob.sv').quejasMonitoreadas, 1)
    assert.equal(r.colaboradores[0].noAprobadas, 1)
  })
})
