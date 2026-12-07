import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CATALOGO_PAUSAS_CC,
  calcularExcedidoSeg,
  esPausaBloqueanteCc,
  getDefinicionPausaCc,
  puedeIniciarPausaCc,
  resumirPausasCc,
} from '../src/modules/callcenter/lib/pausasCc'

function mkPausa(overrides) {
  const def = getDefinicionPausaCc(overrides.tipo || 'ALIMENTACION')
  return {
    id: overrides.id || 'p1',
    fecha: overrides.fecha || '2026-12-01',
    agenteEmail: overrides.agenteEmail || 'agente1@dominio.test',
    tipo: def.codigo,
    label: def.label,
    categoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    startedAt: overrides.startedAt || '2026-12-01T14:00:00.000Z',
    endedAt: overrides.endedAt,
    duracionSeg: overrides.duracionSeg,
    limiteMin: def.duracionMaxMin,
    maxPorDia: def.maxPorDia,
    ...overrides,
  }
}

test('Catálogo de pausas CC define los 8 tipos solicitados con sus reglas', () => {
  assert.equal(CATALOGO_PAUSAS_CC.length, 8)

  const alim = getDefinicionPausaCc('ALIMENTACION')
  assert.equal(alim.maxPorDia, 1)
  assert.equal(alim.duracionMaxMin, 40)
  assert.equal(alim.bloqueaFormulario, true)

  const desc = getDefinicionPausaCc('DESCANSO')
  assert.equal(desc.maxPorDia, null)
  assert.equal(desc.duracionMaxMin, null)
  assert.equal(desc.bolsaDiariaMin, 30)
  assert.equal(desc.bloqueaFormulario, true)

  const bano = getDefinicionPausaCc('BANO')
  assert.equal(bano.maxPorDia, null)
  assert.equal(bano.duracionMaxMin, 7)
  assert.equal(bano.bloqueaFormulario, true)

  const cap = getDefinicionPausaCc('CAPACITACION')
  assert.equal(cap.requiereDetalle, true)
  assert.equal(cap.bloqueaFormulario, true)

  const mision = getDefinicionPausaCc('MISION_OFICIAL')
  assert.equal(mision.requiereDetalle, true)
  assert.equal(mision.bloqueaFormulario, true)

  const clinica = getDefinicionPausaCc('CLINICA')
  assert.equal(clinica.bloqueaFormulario, true)

  const correo = getDefinicionPausaCc('CALIFICACION_CORREO')
  assert.equal(correo.bloqueaFormulario, false)
  assert.equal(correo.estadoAgenteActivo, 'En Correo')

  const buzon = getDefinicionPausaCc('CALIFICACION_BUZON_VOZ')
  assert.equal(buzon.bloqueaFormulario, false)
  assert.equal(buzon.estadoAgenteActivo, 'En Buzon')
})

test('Límites diarios de Alimentación (1/día), Descanso (bolsa de 30 min) y Baño (ilimitado)', () => {
  const fin = '2026-12-01T14:05:00.000Z'
  const hoy = [
    mkPausa({ id: '1', tipo: 'ALIMENTACION' }),
    mkPausa({ id: '2', tipo: 'DESCANSO', endedAt: fin, duracionSeg: 300 }),
    mkPausa({ id: '3', tipo: 'BANO' }),
    mkPausa({ id: '4', tipo: 'BANO' }),
  ]

  assert.equal(puedeIniciarPausaCc(hoy, 'ALIMENTACION').ok, false)
  assert.equal(puedeIniciarPausaCc(hoy, 'DESCANSO').ok, true)
  assert.equal(puedeIniciarPausaCc(hoy, 'BANO').ok, true)

  // Un descanso en curso impide pedir otro.
  const enCurso = [...hoy, mkPausa({ id: '5', tipo: 'DESCANSO' })]
  assert.equal(puedeIniciarPausaCc(enCurso, 'DESCANSO').ok, false)
  // Bolsa agotada (30 min en total) bloquea aunque sean varias fracciones.
  const agotada = [
    ...hoy,
    mkPausa({ id: '6', tipo: 'DESCANSO', startedAt: '2026-12-01T15:00:00.000Z', endedAt: '2026-12-01T15:25:00.000Z', duracionSeg: 1500 }),
  ]
  assert.equal(puedeIniciarPausaCc(agotada, 'DESCANSO').ok, false)
})

test('esPausaBloqueanteCc distingue pausas bloqueantes de En Correo / En Buzon', () => {
  assert.equal(esPausaBloqueanteCc(mkPausa({ tipo: 'ALIMENTACION' })), true)
  assert.equal(esPausaBloqueanteCc(mkPausa({ tipo: 'CLINICA' })), true)
  assert.equal(esPausaBloqueanteCc(mkPausa({ tipo: 'CALIFICACION_CORREO' })), false)
  assert.equal(esPausaBloqueanteCc(mkPausa({ tipo: 'CALIFICACION_BUZON_VOZ' })), false)
})

test('calcularExcedidoSeg y resumirPausasCc calculan métricas y excesos correctamente', () => {
  assert.equal(calcularExcedidoSeg(2400, 40), 0)
  assert.equal(calcularExcedidoSeg(2520, 40), 120)
  assert.equal(calcularExcedidoSeg(3600, null), 0)

  const registros = [
    mkPausa({
      id: 'r1',
      agenteEmail: 'ana@dominio.test',
      tipo: 'ALIMENTACION',
      endedAt: '2026-12-01T14:42:00.000Z',
      duracionSeg: 2520,
    }),
    mkPausa({
      id: 'r2',
      agenteEmail: 'ana@dominio.test',
      tipo: 'CALIFICACION_CORREO',
      endedAt: '2026-12-01T15:30:00.000Z',
      duracionSeg: 1800,
    }),
    mkPausa({
      id: 'r3',
      agenteEmail: 'luis@dominio.test',
      tipo: 'CALIFICACION_BUZON_VOZ',
      startedAt: '2026-12-01T16:00:00.000Z',
      endedAt: undefined,
    }),
  ]

  const nowMs = Date.parse('2026-12-01T16:10:00.000Z')
  const resumen = resumirPausasCc(registros, nowMs)

  assert.equal(resumen.total, 3)
  assert.equal(resumen.pausasBloqueantes, 1)
  assert.equal(resumen.calificaciones, 2)
  assert.equal(resumen.enCurso, 1)
  assert.equal(resumen.excedidas, 1)
  assert.equal(resumen.tiempoTotalSeg, 2520 + 1800 + 600)
  assert.equal(resumen.porColaborador.length, 2)
  assert.equal(resumen.porTipo.length, 3)
})
