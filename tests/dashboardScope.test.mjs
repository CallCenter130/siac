import test from 'node:test'
import assert from 'node:assert/strict'
import {
  construirResumenColasDashboard,
  resolverAmbitoDashboard,
  resolverColasVisiblesDashboard,
} from '../src/app/lib/dashboardScope'

const colasSede = [
  {
    colaId: 'SEDE-REG',
    sedeId: 'SS',
    nombre: 'Registro de Usuario (ATUS)',
    codigo: 'RU',
    modoAtencion: 'VENTANILLA',
    activo: true,
  },
  {
    colaId: 'SEDE-INSP',
    sedeId: 'SS',
    nombre: 'Inspección de Trabajo',
    codigo: 'INSP',
    modoAtencion: 'VENTANILLA',
    activo: true,
  },
  {
    colaId: 'SEDE-ASES',
    sedeId: 'SS',
    nombre: 'Asesoría Laboral',
    codigo: 'ASES',
    modoAtencion: 'COLAB_INTEGRAL',
    activo: true,
  },
  {
    colaId: 'SEDE-CALC',
    sedeId: 'SS',
    nombre: 'Cálculo de Liquidación',
    codigo: 'CALC',
    modoAtencion: 'MIXTO',
    activo: true,
  },
]

const direccionesSede = [
  {
    unidadId: 'DIR-ADM',
    nombre: 'Dirección Administrativa',
    colaIds: ['SEDE-REG'],
    colas: [colasSede[0]],
  },
  {
    unidadId: 'DIR-INSP',
    nombre: 'Dirección de Inspección',
    colaIds: ['SEDE-INSP', 'SEDE-CALC'],
    colas: [colasSede[1], colasSede[3]],
  },
  {
    unidadId: 'DIR-ASES',
    nombre: 'Asistencia y Orientación',
    colaIds: ['SEDE-ASES'],
    colas: [colasSede[2]],
  },
]

test('SUPERVISOR o ADMIN_SEDE presencial NO ve Call Center ni buzones', () => {
  const amb = resolverAmbitoDashboard({ roles: ['SUPERVISOR'], unidadIds: [], colaIds: [] })
  assert.equal(amb.verCallCenter, false)
  assert.equal(amb.verEquipoCcCompleto, false)
  assert.equal(amb.verBuzonesCc, false)
  assert.equal(amb.verVentanilla, true)
  assert.equal(amb.verAtus, true)
})

test('SUPERVISOR_CC / JEFE_CC NO ven Ventanilla ni ATUS', () => {
  const amb = resolverAmbitoDashboard({ roles: ['SUPERVISOR_CC'], unidadIds: [], colaIds: [] })
  assert.equal(amb.verCallCenter, true)
  assert.equal(amb.verEquipoCcCompleto, true)
  assert.equal(amb.verBuzonesCc, true)
  assert.equal(amb.verVentanilla, false)
  assert.equal(amb.verAtus, false)
})

test('Ventanilla por Cola solo ve su(s) cola(s) asignada(s) y nunca otras colas de la sede', () => {
  const profile = { roles: ['VENTANILLA'], unidadIds: [], colaIds: ['SEDE-INSP'] }
  const visibles = resolverColasVisiblesDashboard({
    colasSede,
    direccionesSede,
    profile,
  })
  assert.deepEqual(
    visibles.map((c) => c.colaId),
    ['SEDE-INSP']
  )

  const resumen = construirResumenColasDashboard({
    colasVisibles: visibles,
    metricsSede: {
      sedeId: 'SS',
      fecha: '2026-12-01',
      porCola: {
        'SEDE-INSP': { emitidos: 10, iniciados: 8, finalizados: 7, reencolados: 0, noPresentados: 1, esperaMsSuma: 0, esperaMsN: 0, atencionMsSuma: 0, atencionMsN: 0 },
        'SEDE-ASES': { emitidos: 50, iniciados: 40, finalizados: 30, reencolados: 0, noPresentados: 0, esperaMsSuma: 0, esperaMsN: 0, atencionMsSuma: 0, atencionMsN: 0 },
        'SEDE-REG': { emitidos: 90, iniciados: 80, finalizados: 70, reencolados: 0, noPresentados: 0, esperaMsSuma: 0, esperaMsN: 0, atencionMsSuma: 0, atencionMsN: 0 },
      },
      porAgente: {},
      reencoladosA: {},
    },
    estadosCola: [],
    permitirAtus: true,
  })

  assert.equal(resumen.filasAtus.length, 0)
  assert.equal(resumen.totales.emitidos, 10)
  assert.equal(resumen.totales.finalizados, 7)
})

test('Ventanilla Integral excluye colas dedicadas VENTANILLA (incluida ATUS si no está asignada)', () => {
  const profile = { roles: ['VENTANILLA'], unidadIds: [], colaIds: [] }
  const visibles = resolverColasVisiblesDashboard({
    colasSede,
    direccionesSede,
    profile,
  })
  assert.deepEqual(
    visibles.map((c) => c.colaId),
    ['SEDE-ASES', 'SEDE-CALC']
  )
})

test('Ventanilla ATUS asignada explícitamente a cola REG separa Ventanilla ATUS de otras colas', () => {
  const profile = { roles: ['VENTANILLA'], unidadIds: [], colaIds: ['SEDE-REG'] }
  const visibles = resolverColasVisiblesDashboard({
    colasSede,
    direccionesSede,
    profile,
  })
  const resumen = construirResumenColasDashboard({
    colasVisibles: visibles,
    metricsSede: null,
    estadosCola: [
      {
        sedeId: 'SS',
        colaId: 'SEDE-REG',
        fecha: '2026-12-01',
        totalEmitidos: 12,
        espera: [{ turnoId: 't1', codigo: 'RU-01', ts: '' }],
        ultimosLlamados: [],
      },
    ],
    permitirAtus: true,
  })
  assert.equal(resumen.filasAtus.length, 1)
  assert.equal(resumen.filasAtus[0].enEspera, 1)
  assert.equal(resumen.filasVentanilla.length, 0)
})
