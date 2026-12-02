import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calcularMetaDiariaLlamadasCc,
  contarDiasHabilesSv,
  diasEfectivosPeriodoCc,
  rangoMesActualSv,
  rangoMesAnteriorSv,
  resolverVentanaMetaKpiCc,
  semanasJueMieEnRangoSv,
  ultimaSemanaJueMieMesAnteriorSv,
} from '../src/modules/callcenter/lib/kpiSemanalCc.ts'

describe('kpiSemanalCc', () => {
  it('calcula rangos de mes actual y mes anterior correctamente (incluyendo enero)', () => {
    assert.deepEqual(rangoMesActualSv('2026-12-02'), {
      desde: '2026-12-01',
      hasta: '2026-12-02',
    })
    assert.deepEqual(rangoMesAnteriorSv('2026-12-02'), {
      desde: '2026-11-01',
      hasta: '2026-11-30',
    })
    assert.deepEqual(rangoMesAnteriorSv('2026-03-15'), {
      desde: '2026-02-01',
      hasta: '2026-02-28',
    })
    assert.deepEqual(rangoMesAnteriorSv('2026-01-10'), {
      desde: '2025-12-01',
      hasta: '2025-12-31',
    })
  })

  it('obtiene la última semana Jueves→Miércoles cerrada dentro del mes anterior', () => {
    // Nov 2026 termina lun 30 -> último mié 25 -> Jue 19 a Mié 25 nov
    assert.deepEqual(ultimaSemanaJueMieMesAnteriorSv('2026-12-02'), {
      desde: '2026-11-19',
      hasta: '2026-11-25',
    })
    // Sep 2026 termina mié 30 -> incluye hasta el propio mié 30 (Jue 24 a Mié 30 sep)
    assert.deepEqual(ultimaSemanaJueMieMesAnteriorSv('2026-10-05'), {
      desde: '2026-09-24',
      hasta: '2026-09-30',
    })
    // Dic 2025 termina mié 31 -> Jue 25 a Mié 31 dic 2025
    assert.deepEqual(ultimaSemanaJueMieMesAnteriorSv('2026-01-02'), {
      desde: '2025-12-25',
      hasta: '2025-12-31',
    })
  })

  it('aplica regla híbrida AUTO_HIBRIDO_MES: primeros 5 días hábiles vs 2.ª semana en tiempo real', () => {
    // 2026-12-02 = 2 días hábiles (mar 1, mié 2) <= 5 -> última semana Jue-Mié mes anterior
    const dia2 = resolverVentanaMetaKpiCc('2026-12-02', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(dia2.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(dia2.diasHabilesMesTranscurridos, 2)
    assert.equal(dia2.desde, '2026-11-19')
    assert.equal(dia2.hasta, '2026-11-25')

    // 2026-12-07 = lun (mar 1, mié 2, jue 3, vie 4, lun 7 = 5 días hábiles) -> sigue en semana ant.
    const dia5 = resolverVentanaMetaKpiCc('2026-12-07', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(dia5.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(dia5.diasHabilesMesTranscurridos, 5)

    // 2026-12-08 = mar (6 días hábiles > 5) -> cambia a tiempo real desde el 1.º del mes
    const dia6 = resolverVentanaMetaKpiCc('2026-12-08', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(dia6.fase, 'MES_ACTUAL_TIEMPO_REAL')
    assert.equal(dia6.diasHabilesMesTranscurridos, 6)
    assert.equal(dia6.desde, '2026-12-01')
    assert.equal(dia6.hasta, '2026-12-08')

    // Mes que inicia fin de semana (ago 2026: sáb 1, dom 2 -> vie 7 es 5.º hábil, lun 10 es 6.º)
    const ago7 = resolverVentanaMetaKpiCc('2026-08-07', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(ago7.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(ago7.diasHabilesMesTranscurridos, 5)
    const ago10 = resolverVentanaMetaKpiCc('2026-08-10', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(ago10.fase, 'MES_ACTUAL_TIEMPO_REAL')
    assert.equal(ago10.diasHabilesMesTranscurridos, 6)
    assert.equal(ago10.desde, '2026-08-01')
    assert.equal(ago10.hasta, '2026-08-10')
  })

  it('divide un rango mensual en ciclos semanales Jueves→Miércoles', () => {
    const ciclos = semanasJueMieEnRangoSv('2026-12-01', '2026-12-10')
    assert.equal(ciclos.length, 3)
    assert.deepEqual(
      {
        cicloDesde: ciclos[0].cicloDesde,
        cicloHasta: ciclos[0].cicloHasta,
        visibleDesde: ciclos[0].visibleDesde,
        visibleHasta: ciclos[0].visibleHasta,
      },
      {
        cicloDesde: '2026-11-26',
        cicloHasta: '2026-12-02',
        visibleDesde: '2026-12-01',
        visibleHasta: '2026-12-02',
      }
    )
    assert.deepEqual(
      {
        cicloDesde: ciclos[1].cicloDesde,
        cicloHasta: ciclos[1].cicloHasta,
        visibleDesde: ciclos[1].visibleDesde,
        visibleHasta: ciclos[1].visibleHasta,
      },
      {
        cicloDesde: '2026-12-03',
        cicloHasta: '2026-12-09',
        visibleDesde: '2026-12-03',
        visibleHasta: '2026-12-09',
      }
    )
    assert.deepEqual(
      {
        cicloDesde: ciclos[2].cicloDesde,
        cicloHasta: ciclos[2].cicloHasta,
        visibleDesde: ciclos[2].visibleDesde,
        visibleHasta: ciclos[2].visibleHasta,
      },
      {
        cicloDesde: '2026-12-10',
        cicloHasta: '2026-12-16',
        visibleDesde: '2026-12-10',
        visibleHasta: '2026-12-10',
      }
    )
  })

  it('descuenta sábado y domingo en días hábiles (26/11/2026 → 02/12/2026 = 5 días hábiles)', () => {
    const semana = [
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]
    assert.equal(contarDiasHabilesSv(semana), 5)
    assert.deepEqual(diasEfectivosPeriodoCc(semana, true), {
      diasEfectivos: 5,
      diasCalendario: 7,
      diasHabiles: 5,
    })

    const res8 = calcularMetaDiariaLlamadasCc({
      modo: 'AUTO_RANGO',
      manualUmbral: 30,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 0,
      totalGestiones: 1218,
      dias: 5,
      agentesActivos: 8,
    })
    assert.equal(res8.promedioEquipoDia, 243.6)
    assert.equal(res8.metaPorAgenteDia, 30.45)

    const res7 = calcularMetaDiariaLlamadasCc({
      modo: 'AUTO_RANGO',
      manualUmbral: 30,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 0,
      totalGestiones: 1217,
      dias: 5,
      agentesActivos: 7,
    })
    assert.equal(res7.promedioEquipoDia, 243.4)
    assert.equal(res7.metaPorAgenteDia, 34.77)
  })

  it('prioriza Planta Telefónica, luego Llamadas SIAC, luego Gestiones equipo para calcular promedio diario', () => {
    const conPlanta = calcularMetaDiariaLlamadasCc({
      modo: 'AUTO_RANGO',
      manualUmbral: 30,
      totalLlamadasPlanta: 1000,
      totalLlamadasSiac: 800,
      totalGestiones: 600,
      dias: 5,
      agentesActivos: 4,
    })
    assert.equal(conPlanta.fuente, 'Planta Telefónica')
    assert.equal(conPlanta.totalRecibidas, 1000)
    assert.equal(conPlanta.promedioEquipoDia, 200)
    assert.equal(conPlanta.metaPorAgenteDia, 50)

    const conSiac = calcularMetaDiariaLlamadasCc({
      modo: 'AUTO_MES_ACTUAL',
      manualUmbral: 30,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 450,
      totalGestiones: 300,
      dias: 3,
      agentesActivos: 5,
    })
    assert.equal(conSiac.fuente, 'Llamadas SIAC')
    assert.equal(conSiac.promedioEquipoDia, 150)
    assert.equal(conSiac.metaPorAgenteDia, 30)

    const conGestiones = calcularMetaDiariaLlamadasCc({
      modo: 'AUTO_MES_ANTERIOR',
      manualUmbral: 30,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 0,
      totalGestiones: 210,
      dias: 7,
      agentesActivos: 3,
    })
    assert.equal(conGestiones.fuente, 'Gestiones equipo')
    assert.equal(conGestiones.promedioEquipoDia, 30)
    assert.equal(conGestiones.metaPorAgenteDia, 10)
  })

  it('respeta modo MANUAL usando el umbral configurado sin división automática', () => {
    const manual = calcularMetaDiariaLlamadasCc({
      modo: 'MANUAL',
      manualUmbral: 35,
      totalLlamadasPlanta: 1000,
      totalLlamadasSiac: 800,
      totalGestiones: 600,
      dias: 5,
      agentesActivos: 4,
    })
    assert.equal(manual.fuente, 'Manual')
    assert.equal(manual.metaPorAgenteDia, 35)
    assert.equal(manual.promedioEquipoDia, 140)
    assert.equal(manual.totalRecibidas, 700)
  })
})
