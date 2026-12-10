import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  METAS_SUPERVISION_DEFAULTS as M,
  calcularGestionSupervisionCc,
  calcularIndiceSupervision,
  calidadPorColaborador,
  csvGestionSupervisionCc,
  detectarAlertasPlanta,
  diasHabilesTranscurridos,
  esPausaAtendidaPor,
  normalizeMetasSupervisionCc,
  resumirIncidentesSup,
  resumirPausasSup,
  resumirPipSup,
  resumirPisoSup,
  resumirQaSup,
  cuadriculaCoberturaColaboradorDia,
  retroDeQa,
  semaforoIndiceSup,
} from '../src/modules/supervision/lib/gestionSupervisionCc.ts'

const SUP = 'sup1@dominio.test'
const A1 = 'agente1@dominio.test'
const A2 = 'agente2@dominio.test'
const NOW = Date.parse('2026-12-08T22:00:00Z')

function pausa(extra) {
  return {
    fecha: '2026-12-08',
    agenteEmail: A1,
    tipo: 'DESCANSO',
    startedAt: '2026-12-08T15:00:00Z',
    endedAt: '2026-12-08T15:05:00Z',
    duracionSeg: 300,
    limiteMin: 5,
    authEstado: 'AUTORIZADA',
    solicitadoEn: '2026-12-08T14:58:00Z',
    autorizadoEn: '2026-12-08T15:00:00Z',
    autorizadoPorEmail: SUP,
    ...extra,
  }
}

const vacio = () => ({
  pausas: [], qa: [], coaching: [], pip: [], checklists: [], huddles: [],
  flashes: [], incidentes: [], cumplimientos: [], capturas: [],
})

describe('metas de supervisión', () => {
  it('normaliza valores fuera de rango y el orden de umbrales', () => {
    const m = normalizeMetasSupervisionCc({ respuestaPausaMaxMin: -3, indiceVerdeMin: 60, indiceAmarilloMin: 90 })
    assert.equal(m.respuestaPausaMaxMin, 1)
    assert.equal(m.indiceVerdeMin, 60)
    assert.equal(m.indiceAmarilloMin, 60)
    assert.equal(normalizeMetasSupervisionCc(null).qaMananaPorDia, 3)
    assert.equal(normalizeMetasSupervisionCc({ horaCorteManana: '9:30' }).horaCorteManana, '09:30')
    assert.equal(normalizeMetasSupervisionCc({ horaCorteManana: '25:00' }).horaCorteManana, '12:00')
  })
})

describe('pausas atendidas', () => {
  it('excluye la autoautorización y mide el tiempo de respuesta', () => {
    const propia = pausa({ agenteEmail: SUP })
    assert.equal(esPausaAtendidaPor(propia, SUP), false)
    const lenta = pausa({ solicitadoEn: '2026-12-08T15:00:00Z', autorizadoEn: '2026-12-08T15:08:00Z', authEstado: 'RECHAZADA', duracionSeg: 0 })
    const r = resumirPausasSup([pausa(), lenta, propia], SUP, M, NOW)
    assert.equal(r.atendidas, 2)
    assert.equal(r.autorizadas, 1)
    assert.equal(r.rechazadas, 1)
    assert.equal(r.respuestaMaxSeg, 480)
    assert.equal(r.respuestaPromSeg, 300)
    assert.equal(r.score, 50)
  })

  it('cuenta excedidas sin gestionar salvo cierre forzado o cierre del supervisor', () => {
    const exc = pausa({ duracionSeg: 600, endedAt: '2026-12-08T15:10:00Z' })
    const forz = pausa({ duracionSeg: 600, endedAt: '2026-12-08T15:10:00Z', cierreForzado: true })
    const porSup = pausa({ duracionSeg: 600, endedAt: '2026-12-08T15:10:00Z', cerradoPorEmail: SUP })
    const r = resumirPausasSup([exc, forz, porSup], SUP, M, NOW)
    assert.equal(r.excedidas, 3)
    assert.equal(r.excedidasSinGestionar, 1)
  })

  it('sin solicitudes atendidas queda sin datos', () => {
    assert.equal(resumirPausasSup([], SUP, M, NOW).score, null)
  })
})

describe('QA y retroalimentación', () => {
  const qa1 = { id: 'q1', folio: 'QA-1', fecha: '2026-12-04', agenteEmail: A1, evaluadorEmail: SUP, score: 72, aprobado: false }
  const qa2 = { id: 'q2', folio: 'QA-2', fecha: '2026-12-05', agenteEmail: A2, evaluadorEmail: SUP, score: 92, aprobado: true }

  const AGENTES = [
    { email: A1, nombre: 'Ana' },
    { email: A2, nombre: 'Beto' },
    { email: 'agente3@dominio.test', nombre: 'Carla' },
  ]
  // SV = UTC-6: 15:00Z = 09:00 SV (mañana); 20:00Z = 14:00 SV (tarde)
  const q = (id, fecha, agente, hora, ev = SUP) => ({
    id, folio: id, fecha, agenteEmail: agente, evaluadorEmail: ev, score: 90, aprobado: true,
    creadoEn: `${fecha}T${hora}:00Z`,
  })
  const ctx = (extra = {}) => ({
    desde: '2026-12-07', hasta: '2026-12-08', hoy: '2026-12-08',
    nowMs: Date.parse('2026-12-08T16:00:00Z'), // 10:00 SV: mañana de hoy en curso
    actividad: [], agentes: AGENTES, ...extra,
  })

  it('mañana / tarde por hora de registro y mitades en curso hoy', () => {
    const qa = [
      q('a', '2026-12-07', A1, '15:00'),
      q('b', '2026-12-07', A2, '16:00'),
      q('c', '2026-12-07', 'agente3@dominio.test', '20:00'),
      q('d', '2026-12-08', A1, '15:30'),
    ]
    const r = resumirQaSup(qa, SUP, M, ctx())
    const d7 = r.dias.find((d) => d.fecha === '2026-12-07')
    const d8 = r.dias.find((d) => d.fecha === '2026-12-08')
    assert.equal(d7.manana, 2)
    assert.equal(d7.tarde, 1)
    assert.equal(d7.estadoManana, 'parcial')
    assert.equal(d8.estadoManana, 'en_curso')
    assert.equal(d8.estadoTarde, 'en_curso')
    // Mitades evaluadas: 07 mañana 2/3, 07 tarde 1/3 → 50 %
    assert.equal(r.cumplimientoMitadesPct, 50)
    // Sin actividad: activos = padrón (3). Cobertura evaluada: 07 (3/3). Hoy en curso y no completo → no cuenta.
    assert.equal(d7.coberturaSupervisorPct, 100)
    assert.equal(r.score, 75)
  })

  it('meta diaria = max(3+3, activos × 1) y ausentes excluidos', () => {
    const act = [
      { fecha: '2026-12-07', agenteEmail: A1 },
      { fecha: '2026-12-07', agenteEmail: A2 },
    ]
    const r = resumirQaSup([q('a', '2026-12-07', A1, '15:00')], SUP, M, ctx({ actividad: act, hoy: '2026-12-07', nowMs: Date.parse('2026-12-08T02:00:00Z') }))
    const d7 = r.dias.find((d) => d.fecha === '2026-12-07')
    assert.equal(d7.activos, 2)
    assert.equal(d7.metaDia, 6)
    assert.equal(d7.coberturaSupervisorPct, 50)
  })

  it('cobertura del equipo cuenta QA de cualquier supervisor; por supervisor solo los suyos', () => {
    const act = [{ fecha: '2026-12-07', agenteEmail: A1 }, { fecha: '2026-12-07', agenteEmail: A2 }]
    const qa = [q('a', '2026-12-07', A1, '15:00'), q('b', '2026-12-07', A2, '15:00', 'sup2@dominio.test')]
    const r = resumirQaSup(qa, SUP, M, ctx({ actividad: act, hoy: '2026-12-07', nowMs: Date.parse('2026-12-08T02:00:00Z') }))
    const d7 = r.dias[0]
    assert.equal(d7.cubiertosSupervisor, 1)
    assert.equal(d7.cubiertosEquipo, 2)
  })

  it('cuadrícula colaborador × día y pendientes de hoy', () => {
    const act = [
      { fecha: '2026-12-07', agenteEmail: A1 },
      { fecha: '2026-12-08', agenteEmail: A1 },
      { fecha: '2026-12-08', agenteEmail: A2 },
    ]
    const r = cuadriculaCoberturaColaboradorDia({
      qa: [q('a', '2026-12-07', A1, '15:00')],
      actividad: act,
      agentes: AGENTES,
      desde: '2026-12-07', hasta: '2026-12-08', hoy: '2026-12-08',
      nowMs: Date.parse('2026-12-08T16:00:00Z'), metas: M,
    })
    const ana = r.filas.find((f) => f.colaborador === 'Ana')
    const carla = r.filas.find((f) => f.colaborador === 'Carla')
    assert.equal(ana.celdas[0].estado, 'ok')
    assert.equal(ana.celdas[1].estado, 'en_curso')
    assert.equal(carla.celdas[0].estado, 'no_activo')
    assert.deepEqual(r.pendientesHoy.map((p) => p.nombre).sort(), ['Ana', 'Beto'])
  })

  it('retro hecha por vínculo o por coaching posterior; pendiente si no aprobó', () => {
    assert.equal(retroDeQa(qa1, []).estado, 'pendiente')
    assert.equal(retroDeQa(qa2, []).estado, 'no_requerida')
    const c = { id: 'c1', folio: 'CO-1', fechaSesion: '2026-12-06', agenteEmail: A1, coachEmail: SUP, compromisoAgente: 'Confirmar nombre' }
    const r = retroDeQa(qa1, [c])
    assert.equal(r.estado, 'hecha')
    assert.equal(r.compromiso, 'Confirmar nombre')
    const previo = { ...c, fechaSesion: '2026-12-01' }
    assert.equal(retroDeQa(qa1, [previo]).estado, 'pendiente')
    assert.equal(retroDeQa(qa1, [{ ...previo, monitoreoIds: ['q1'] }]).estado, 'hecha')
  })

  it('calidad por colaborador lista evaluados y pendientes', () => {
    const r = calidadPorColaborador({
      qa: [qa1],
      coachingHastaHoy: [],
      agentes: [{ email: A1, nombre: 'Ana' }, { email: A2, nombre: 'Beto' }],
      supervisores: [{ email: SUP, nombre: 'Sara' }],
    })
    assert.equal(r.filas.length, 1)
    assert.equal(r.filas[0].colaborador, 'Ana')
    assert.equal(r.filas[0].evaluador, 'Sara')
    assert.equal(r.resumen[0].retroPendientes, 1)
    assert.deepEqual(r.sinEvaluar.map((p) => p.nombre), ['Beto'])
    const otro = calidadPorColaborador({ qa: [qa1], coachingHastaHoy: [], agentes: [{ email: A1, nombre: 'Ana' }], supervisores: [], evaluador: 'otro@dominio.test' })
    assert.equal(otro.filas.length, 0)
    assert.equal(otro.sinEvaluar.length, 1)
  })
})

describe('piso, PIP e incidentes', () => {
  it('checklist completo vale 1 y solo apertura 0.5', () => {
    const r = resumirPisoSup(
      [
        { fecha: '2026-12-07', supervisorEmail: SUP, fase: 'completo' },
        { fecha: '2026-12-08', supervisorEmail: SUP, fase: 'apertura' },
      ],
      [],
      [],
      SUP,
      2
    )
    assert.equal(r.score, 75)
  })

  it('PIP activo vencido baja el puntaje; sin PIP = sin datos', () => {
    const p = [
      { folio: 'P1', agenteEmail: A1, supervisorEmail: SUP, fechaInicio: '2026-11-01', fechaFin: '2026-12-01', estado: 'activo' },
      { folio: 'P2', agenteEmail: A2, supervisorEmail: SUP, fechaInicio: '2026-12-01', fechaFin: '2026-12-31', estado: 'activo' },
    ]
    const r = resumirPipSup(p, SUP, '2026-12-03', '2026-12-09', '2026-12-08')
    assert.equal(r.vencidos, 1)
    assert.equal(r.score, 50)
    assert.equal(resumirPipSup([], SUP, '2026-12-03', '2026-12-09', '2026-12-08').score, null)
  })

  it('incidentes: cerrado en plazo vs abierto vencido', () => {
    const inc = [
      { folio: 'I1', fecha: '2026-12-01', registradoPor: SUP, estado: 'cerrado', creadoEn: '2026-12-01T15:00:00Z', timeline: [{ ts: '2026-12-02T15:00:00Z', evento: 'cerrado', por: SUP }] },
      { folio: 'I2', fecha: '2026-12-01', registradoPor: SUP, estado: 'registrado', creadoEn: '2026-12-01T15:00:00Z' },
      { folio: 'I3', fecha: '2026-12-08', registradoPor: SUP, estado: 'registrado', creadoEn: '2026-12-08T20:00:00Z' },
    ]
    const r = resumirIncidentesSup(inc, SUP, M, NOW)
    assert.equal(r.registrados, 3)
    assert.equal(r.cerrados, 1)
    assert.equal(r.cierrePromHoras, 24)
    assert.equal(r.score, 50)
  })
})

describe('alertas de planta e índice', () => {
  it('detecta franjas con no contestadas ≥ umbral; la primera captura es base', () => {
    const a = detectarAlertasPlanta(
      [
        { fecha: '2026-12-08', bucket: '0900', noContestadas: 10 },
        { fecha: '2026-12-08', bucket: '0915', noContestadas: 11 },
        { fecha: '2026-12-08', bucket: '0930', noContestadas: 15 },
      ],
      3
    )
    assert.equal(a.length, 1)
    assert.equal(a[0].bucket, '0930')
    assert.equal(a[0].perdidas, 4)
  })

  it('índice ponderado ignora componentes sin datos', () => {
    const r = calcularIndiceSupervision({ pausas: 100, qa: 50, coaching: null, piso: null, pip: null, incidentes: null, alertas: null })
    // (25×100 + 30×50) / 55
    assert.equal(r.indice, 72.7)
    assert.equal(r.sinDatos.length, 5)
    assert.equal(calcularIndiceSupervision({}).indice, null)
    assert.equal(semaforoIndiceSup(90, M), 'verde')
    assert.equal(semaforoIndiceSup(72.7, M), 'amarillo')
    assert.equal(semaforoIndiceSup(10, M), 'rojo')
    assert.equal(semaforoIndiceSup(null, M), 'sin_datos')
  })

  it('cálculo completo: reacción con flash dentro de 30 min', () => {
    const datos = vacio()
    datos.pausas = [pausa()]
    datos.capturas = [
      { fecha: '2026-12-08', bucket: '0900', noContestadas: 0, capturadoPor: SUP },
      { fecha: '2026-12-08', bucket: '0915', noContestadas: 5, capturadoPor: SUP },
    ]
    datos.flashes = [{ fecha: '2026-12-08', supervisorEmail: SUP, creadoEn: '2026-12-08T15:30:00Z' }] // 09:30 SV
    datos.checklists = [{ fecha: '2026-12-08', supervisorEmail: SUP, fase: 'completo' }]
    const r = calcularGestionSupervisionCc({
      desde: '2026-12-03', hasta: '2026-12-09', hoy: '2026-12-08', nowMs: NOW, metas: M,
      supervisores: [{ email: SUP, nombre: 'Sara' }], datos,
    })
    const f = r.filas[0]
    assert.equal(f.alertas.alertas, 1)
    assert.equal(f.alertas.reaccionadas, 1)
    assert.equal(f.capturasPlanta, 2)
    assert.equal(f.diasConActividad, 1)
    assert.equal(f.scores.piso, 100)
    assert.equal(f.scores.qa, 0)
    assert.ok(f.indice != null)
    assert.equal(r.equipo.alertasConReaccion, 1)
    const csv = csvGestionSupervisionCc({ desde: '2026-12-03', hasta: '2026-12-09', generadoPor: SUP, generadoEn: 'hoy', filas: r.filas, calidad: [], sinEvaluar: [] })
    assert.match(csv, /Gestión de supervisión/)
    assert.match(csv, /Sara/)
  })

  it('días hábiles transcurridos no cuentan el futuro ni fines de semana', () => {
    // 2026-12-03 jueves … 2026-12-09 miércoles; hoy martes 08
    assert.deepEqual(diasHabilesTranscurridos('2026-12-03', '2026-12-09', '2026-12-08'), [
      '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08',
    ])
  })
})

describe('anti-duplicado QA diario', () => {
  it('mensaje indica folio, evaluador y hora SV', async () => {
    const { mensajeDuplicadoQa, idQaDiaColaboradorCc } = await import('../src/modules/callcenter/lib/qaDiarioCc.ts')
    const m = mensajeDuplicadoQa({ folio: 'MQ-2026-00012', evaluadorEmail: SUP, creadoEn: '2026-12-08T15:05:00Z' })
    assert.equal(
      m,
      `Este colaborador ya fue monitoreado hoy (folio MQ-2026-00012, por ${SUP} a las 09:05). Elija otro colaborador para completar la cobertura del día.`
    )
    assert.equal(idQaDiaColaboradorCc('2026-12-08', 'Ana.Lopez@Dominio.Test'), '2026-12-08_ana_lopez_dominio_test')
  })
})

import { esPausaExcedidaSup } from '../src/modules/supervision/lib/gestionSupervisionCc'
it('esPausaExcedidaSup: por tiempo o por cantidad', () => {
  const base = { fecha: '2026-12-01', agenteEmail: 'agente01@mtps.gob.sv', startedAt: '2026-12-01T14:00:00.000Z', endedAt: '2026-12-01T14:05:00.000Z', duracionSeg: 300 }
  assert.equal(esPausaExcedidaSup({ ...base, limiteMin: 7 }, 0), false)
  assert.equal(esPausaExcedidaSup({ ...base, limiteMin: 3 }, 0), true)
  assert.equal(esPausaExcedidaSup({ ...base, limiteMin: 7, excedeCantidad: true }, 0), true)
})
