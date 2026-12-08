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
    assert.equal(normalizeMetasSupervisionCc(null).monitoreosPorColaboradorSemana, 2)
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

  it('meta prorrateada por semanas y cobertura', () => {
    const r = resumirQaSup([qa1, qa2], SUP, M, 1)
    assert.equal(r.meta, 12)
    assert.equal(r.colaboradoresCubiertos, 2)
    // 0.6 × 2/12 + 0.4 × 2/6 = 0.1 + 0.1333
    assert.equal(r.score, 23.3)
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
