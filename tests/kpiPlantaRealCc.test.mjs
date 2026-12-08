import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  agentesEnPausaEnInstanteCc,
  bucketCapturaPlantaCc,
  demandaMixtaPorDiaCc,
  esMuestraBajaPlantaCc,
  esPausaNoLineaCc,
  franjasPlantaCc,
  instanteBucketSvMs,
  metaAjustadaPorPausasCc,
  minutosNoLineaPorAgenteCc,
  slotFijoDeBucketCc,
  ultimaPlantaDelDiaCc,
} from '../src/modules/callcenter/lib/kpiPlantaRealCc.ts'

const M = (total, cont, no, extra = {}) => ({
  totalLlamadas: total,
  contestadas: cont,
  noContestadas: no,
  agentesConectados: 5,
  tmoSeg: 300,
  llamadasEspera: 0,
  accesibilidadPct: 80,
  ocupacionPct: 20,
  nivelServicioPct: 80,
  ...extra,
})

describe('buckets de captura cada 15 min', () => {
  it('redondea hacia abajo y respeta la ventana 06:00–19:00', () => {
    assert.deepEqual(bucketCapturaPlantaCc(7, 52), { id: '0745', label: '07:45', hour: 7, minute: 45 })
    assert.equal(bucketCapturaPlantaCc(6, 0).id, '0600')
    assert.equal(bucketCapturaPlantaCc(19, 0).id, '1900')
    assert.equal(bucketCapturaPlantaCc(19, 15), null)
    assert.equal(bucketCapturaPlantaCc(5, 59), null)
  })
  it('reconoce los cortes fijos', () => {
    assert.equal(slotFijoDeBucketCc('0900'), '09')
    assert.equal(slotFijoDeBucketCc('1800'), '18')
    assert.equal(slotFijoDeBucketCc('1000'), null)
    assert.equal(slotFijoDeBucketCc('0915'), null)
  })
  it('instante en hora SV (UTC-6)', () => {
    assert.equal(new Date(instanteBucketSvMs('2026-12-08', '0745')).toISOString(), '2026-12-08T13:45:00.000Z')
  })
})

describe('muestra baja y último corte', () => {
  it('menos de 20 llamadas es muestra baja', () => {
    assert.equal(esMuestraBajaPlantaCc(M(9, 6, 3)), true)
    assert.equal(esMuestraBajaPlantaCc(M(20, 15, 5)), false)
  })
  it('gana el mayor acumulado', () => {
    const u = ultimaPlantaDelDiaCc('2026-12-03', [
      { hora: '15:00', metricas: M(200, 150, 50) },
      { hora: '17:45', metricas: M(260, 190, 70) },
      null,
      { hora: '13:00', metricas: M(150, 110, 40) },
    ])
    assert.equal(u.hora, '17:45')
    assert.equal(u.metricas.totalLlamadas, 260)
    assert.equal(ultimaPlantaDelDiaCc('x', []), null)
  })
})

describe('demanda mixta por día', () => {
  it('usa planta cuando hay y SIAC como respaldo, con faltantes', () => {
    const r = demandaMixtaPorDiaCc(
      ['2026-12-03', '2026-12-04', '2026-12-05'],
      {
        '2026-12-03': { fecha: '2026-12-03', hora: '18:00', metricas: M(300, 220, 80) },
        '2026-12-04': { fecha: '2026-12-04', hora: '15:00', metricas: M(0, 0, 0) },
      },
      { '2026-12-03': 190, '2026-12-04': 250 },
      { '2026-12-03': 200, '2026-12-04': 240 }
    )
    assert.equal(r.total, 550)
    assert.equal(r.diasPlanta, 1)
    assert.equal(r.diasSiac, 1)
    assert.equal(r.fuente, 'Planta + SIAC')
    assert.deepEqual(r.filas.map((f) => f.fuente), ['Planta', 'SIAC', 'Sin datos'])
    assert.equal(r.filas[0].faltantes, 20)
    assert.equal(r.filas[0].horaCorte, '18:00')
    assert.equal(r.filas[1].faltantes, null)
    assert.equal(r.totalFaltantes, 20)
    assert.equal(r.totalNoContestadasPlanta, 80)
  })
  it('faltantes nunca negativos; fuente pura', () => {
    const r = demandaMixtaPorDiaCc(
      ['d1'],
      { d1: { fecha: 'd1', hora: '18:00', metricas: M(100, 50, 50) } },
      {},
      { d1: 70 }
    )
    assert.equal(r.filas[0].faltantes, 0)
    assert.equal(r.filas[0].diferencia, -20)
    assert.equal(r.fuente, 'Planta Telefónica')
    assert.equal(demandaMixtaPorDiaCc(['d1'], {}, { d1: 5 }).fuente, 'Llamadas SIAC')
    assert.equal(demandaMixtaPorDiaCc(['d1'], {}, {}).fuente, null)
  })
})

describe('franjas: demanda perdida y disponibilidad', () => {
  it('calcula deltas entre capturas y asigna a la franja que cierra', () => {
    const caps = [
      { fecha: 'd1', bucket: '0800', metricas: M(10, 8, 2, { agentesConectados: 4 }) },
      { fecha: 'd1', bucket: '0815', metricas: M(20, 15, 5, { agentesConectados: 4 }) },
      { fecha: 'd1', bucket: '0900', metricas: M(40, 28, 12, { agentesConectados: 2 }) },
      { fecha: 'd1', bucket: '0915', metricas: M(41, 29, 12, { agentesConectados: 5 }) },
    ]
    const { franjas, picos, noContestadasPorDia } = franjasPlantaCc(caps, {
      agentesEnPausaEn: (_f, b) => (b === '0900' ? 2 : 1),
    })
    const byKey = Object.fromEntries(franjas.map((f) => [f.franja, f]))
    // 08:00 → franja 07; 08:15 y 09:00 → franja 08; 09:15 → franja 09
    assert.equal(byKey['07'].noContestadas, 2)
    assert.equal(byKey['08'].entrantes, 30)
    assert.equal(byKey['08'].noContestadas, 10)
    assert.equal(byKey['08'].capturas, 2)
    assert.equal(byKey['08'].promAgentesConectados, 3)
    assert.equal(byKey['08'].promAgentesEnPausa, 1.5)
    assert.equal(byKey['08'].promDisponibles, 1.5)
    assert.equal(byKey['09'].noContestadas, 0)
    assert.equal(picos[0].franja, '08')
    assert.equal(noContestadasPorDia.d1, 12)
    assert.equal(byKey['08'].label, '08:00–09:00')
  })
  it('marca brecha si se pierden llamadas sin disponibles', () => {
    const { franjas } = franjasPlantaCc(
      [
        { fecha: 'd1', bucket: '1000', metricas: M(5, 2, 3, { agentesConectados: 2 }) },
      ],
      { agentesEnPausaEn: () => 2 }
    )
    assert.equal(franjas[0].brechaDisponibilidad, true)
  })
  it('primera captura de las 06:00 va a «Antes de 06:00» y no cuenta como pico', () => {
    const { franjas, picos } = franjasPlantaCc([
      { fecha: 'd1', bucket: '0600', metricas: M(3, 1, 2) },
    ])
    assert.equal(franjas[0].franja, '<06')
    assert.equal(picos.length, 0)
  })
})

describe('pausas: en pausa por instante y meta ajustada', () => {
  const base = Date.parse('2026-12-08T14:00:00Z')
  const pausas = [
    { agenteEmail: 'a@x', tipo: 'DESCANSO', startedAt: new Date(base - 5 * 60e3).toISOString(), endedAt: new Date(base + 5 * 60e3).toISOString() },
    { agenteEmail: 'a@x', tipo: 'BANO', startedAt: new Date(base - 60e3).toISOString(), endedAt: new Date(base + 60e3).toISOString() },
    { agenteEmail: 'b@x', tipo: 'DESCANSO', startedAt: new Date(base - 60e3).toISOString(), authEstado: 'PENDIENTE' },
    { agenteEmail: 'c@x', tipo: 'CAPACITACION', startedAt: new Date(base - 60e3).toISOString() },
  ]
  it('cuenta colaboradores distintos con pausa efectiva', () => {
    assert.equal(agentesEnPausaEnInstanteCc(pausas, base, base + 10 * 60e3), 2)
    assert.equal(agentesEnPausaEnInstanteCc(pausas, base + 6 * 60e3, base + 10 * 60e3), 1)
  })
  it('solo capacitación, misión oficial y clínica reducen la meta', () => {
    assert.equal(esPausaNoLineaCc('CAPACITACION'), true)
    assert.equal(esPausaNoLineaCc('mision_oficial'), true)
    assert.equal(esPausaNoLineaCc('CLINICA'), true)
    assert.equal(esPausaNoLineaCc('DESCANSO'), false)
    assert.equal(esPausaNoLineaCc('ALIMENTACION'), false)
    assert.equal(esPausaNoLineaCc('BANO'), false)
    assert.equal(esPausaNoLineaCc('CALIFICACION_CORREO'), false)
    const min = minutosNoLineaPorAgenteCc(
      [
        { agenteEmail: 'A@x', tipo: 'CAPACITACION', fecha: 'd1', startedAt: '2026-12-08T14:00:00Z', endedAt: '2026-12-08T16:00:00Z', duracionSeg: 7200 },
        { agenteEmail: 'a@x', tipo: 'DESCANSO', fecha: 'd1', startedAt: '2026-12-08T17:00:00Z', endedAt: '2026-12-08T17:30:00Z', duracionSeg: 1800 },
        { agenteEmail: 'b@x', tipo: 'CLINICA', fecha: 'd2', startedAt: '2026-12-09T14:00:00Z', endedAt: '2026-12-09T15:00:00Z', duracionSeg: 3600 },
        { agenteEmail: 'c@x', tipo: 'MISION_OFICIAL', fecha: 'd1', startedAt: '2026-12-08T14:00:00Z', endedAt: '2026-12-08T15:00:00Z', duracionSeg: 3600, authEstado: 'RECHAZADA' },
      ],
      { fechasValidas: new Set(['d1']) }
    )
    assert.deepEqual(min, { 'a@x': 120 })
  })
  it('meta ajustada proporcional a la jornada', () => {
    const r = metaAjustadaPorPausasCc({ metaDiaria: 45.3, dias: 5, minutosNoLinea: 240 })
    assert.equal(r.metaBasePeriodo, 226.5)
    assert.equal(r.diasDescontados, 0.5)
    assert.equal(r.metaAjustadaPeriodo, 203.85)
    assert.equal(r.metaAjustadaDia, 40.77)
    assert.equal(r.ajustada, true)
    const sin = metaAjustadaPorPausasCc({ metaDiaria: 35, dias: 5, minutosNoLinea: 0 })
    assert.equal(sin.metaAjustadaPeriodo, 175)
    assert.equal(sin.ajustada, false)
    const tope = metaAjustadaPorPausasCc({ metaDiaria: 35, dias: 1, minutosNoLinea: 10000 })
    assert.equal(tope.metaAjustadaPeriodo, 0)
  })
})
