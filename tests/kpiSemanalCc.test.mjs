import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calcularMetaDiariaCorreosCc,
  calcularMetaDiariaLlamadasCc,
  contarDiasHabilesSv,
  formatearRangoCortoSv,
  describirFormulaMetaKpiCc,
  diasEfectivosPeriodoCc,
  rangoMesActualSv,
  rangoMesAnteriorSv,
  primerCorteJueMieCalificadoMesSv,
  rangoSemanaJueMieCerrada,
  resolverVentanaMetaKpiCc,
  resumirAvanceKpiCanalCc,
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

  it('resuelve el último corte Jue–Mié cerrado (el miércoles vigente aún no cierra)', () => {
    // Jueves: la semana que acaba de cerrar el miércoles anterior
    assert.deepEqual(rangoSemanaJueMieCerrada('2026-12-03'), {
      desde: '2026-11-26',
      hasta: '2026-12-02',
    })
    // Miércoles: ese corte cierra a las 23:59, así que aún se toma el anterior
    assert.deepEqual(rangoSemanaJueMieCerrada('2026-12-02'), {
      desde: '2026-11-19',
      hasta: '2026-11-25',
    })
    assert.deepEqual(rangoSemanaJueMieCerrada('2026-11-26'), {
      desde: '2026-11-19',
      hasta: '2026-11-25',
    })
  })

  it('elige el primer corte del mes con ≥ 5 días calendario dentro del mes', () => {
    // Dic 2026 (mar 1): mié 2 tiene 2 días; califica mié 9 (9 días)
    assert.deepEqual(primerCorteJueMieCalificadoMesSv('2026-12-03'), {
      desde: '2026-12-03',
      hasta: '2026-12-09',
    })
    // Oct 2026 (jue 1): mié 7 ya tiene 7 días
    assert.deepEqual(primerCorteJueMieCalificadoMesSv('2026-10-01'), {
      desde: '2026-10-01',
      hasta: '2026-10-07',
    })
    // Ago 2026 (sáb 1): mié 5 tiene exactamente 5 días
    assert.deepEqual(primerCorteJueMieCalificadoMesSv('2026-08-03'), {
      desde: '2026-07-30',
      hasta: '2026-08-05',
    })
  })

  it('aplica regla híbrida AUTO_HIBRIDO_MES en diciembre 2026 (el 1.º es martes)', () => {
    // Primer corte calificado: mié 9 (9 días del mes). Cambio el jue 10.
    // Dic 1–2: último corte cerrado = 19–25 nov
    for (const dia of ['2026-12-01', '2026-12-02']) {
      const r = resolverVentanaMetaKpiCc(dia, { modo: 'AUTO_HIBRIDO_MES' })
      assert.equal(r.fase, 'ULTIMA_SEMANA_MES_ANTERIOR', dia)
      assert.equal(r.desde, '2026-11-19', dia)
      assert.equal(r.hasta, '2026-11-25', dia)
    }
    // Dic 3–9: último corte cerrado = 26 nov–2 dic (incluye días del mes nuevo)
    for (const dia of ['2026-12-03', '2026-12-08', '2026-12-09']) {
      const r = resolverVentanaMetaKpiCc(dia, { modo: 'AUTO_HIBRIDO_MES' })
      assert.equal(r.fase, 'ULTIMA_SEMANA_MES_ANTERIOR', dia)
      assert.equal(r.desde, '2026-11-26', dia)
      assert.equal(r.hasta, '2026-12-02', dia)
    }
    // Regla vigente: ciclo Jue–Mié siempre. Desde el jueves 10: último ciclo cerrado 3–9 dic (ya no el mes).
    const dia10 = resolverVentanaMetaKpiCc('2026-12-10', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(dia10.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(dia10.desde, '2026-12-03')
    assert.equal(dia10.hasta, '2026-12-09')
  })

  it('cubre meses que inician en miércoles, jueves, viernes y domingo', () => {
    // Jul 2026 (mié 1): mié 1 tiene 1 día; califica mié 8. Cambio jue 9.
    const jul1 = resolverVentanaMetaKpiCc('2026-07-01', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(jul1.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: jul1.desde, hasta: jul1.hasta }, { desde: '2026-06-18', hasta: '2026-06-24' })
    const jul8 = resolverVentanaMetaKpiCc('2026-07-08', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(jul8.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: jul8.desde, hasta: jul8.hasta }, { desde: '2026-06-25', hasta: '2026-07-01' })
    const jul9 = resolverVentanaMetaKpiCc('2026-07-09', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(jul9.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: jul9.desde, hasta: jul9.hasta }, { desde: '2026-07-02', hasta: '2026-07-08' })

    // Oct 2026 (jue 1): el corte previo cierra mié 30 sep (no cruza a octubre). Califica mié 7. Cambio jue 8.
    const oct1 = resolverVentanaMetaKpiCc('2026-10-01', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(oct1.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: oct1.desde, hasta: oct1.hasta }, { desde: '2026-09-24', hasta: '2026-09-30' })
    const oct7 = resolverVentanaMetaKpiCc('2026-10-07', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(oct7.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: oct7.desde, hasta: oct7.hasta }, { desde: '2026-09-24', hasta: '2026-09-30' })
    const oct8 = resolverVentanaMetaKpiCc('2026-10-08', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(oct8.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: oct8.desde, hasta: oct8.hasta }, { desde: '2026-10-01', hasta: '2026-10-07' })

    // May 2026 (vie 1): califica mié 6 (6 días). Cambio jue 7. El último corte no cruza a mayo.
    const may1 = resolverVentanaMetaKpiCc('2026-05-01', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(may1.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: may1.desde, hasta: may1.hasta }, { desde: '2026-04-23', hasta: '2026-04-29' })
    const may6 = resolverVentanaMetaKpiCc('2026-05-06', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(may6.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: may6.desde, hasta: may6.hasta }, { desde: '2026-04-23', hasta: '2026-04-29' })
    const may7 = resolverVentanaMetaKpiCc('2026-05-07', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(may7.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: may7.desde, hasta: may7.hasta }, { desde: '2026-04-30', hasta: '2026-05-06' })

    // Nov 2026 (dom 1): mié 4 tiene 4 días (<5); califica mié 11. Cambio jue 12.
    const nov4 = resolverVentanaMetaKpiCc('2026-11-04', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(nov4.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: nov4.desde, hasta: nov4.hasta }, { desde: '2026-10-22', hasta: '2026-10-28' })
    const nov5 = resolverVentanaMetaKpiCc('2026-11-05', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(nov5.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: nov5.desde, hasta: nov5.hasta }, { desde: '2026-10-29', hasta: '2026-11-04' })
    const nov11 = resolverVentanaMetaKpiCc('2026-11-11', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(nov11.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: nov11.desde, hasta: nov11.hasta }, { desde: '2026-10-29', hasta: '2026-11-04' })
    const nov12 = resolverVentanaMetaKpiCc('2026-11-12', { modo: 'AUTO_HIBRIDO_MES' })
    assert.equal(nov12.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.deepEqual({ desde: nov12.desde, hasta: nov12.hasta }, { desde: '2026-11-05', hasta: '2026-11-11' })
  })

  it('respeta diasCalendarioUmbral y el alias legado diasHabilesUmbral', () => {
    // Con umbral 2, el miércoles 2 de dic 2026 ya califica (2 días del mes). Cambio el jue 3.
    const dia2 = resolverVentanaMetaKpiCc('2026-12-02', {
      modo: 'AUTO_HIBRIDO_MES',
      diasCalendarioUmbral: 2,
    })
    assert.equal(dia2.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(dia2.desde, '2026-11-19')
    assert.equal(dia2.hasta, '2026-11-25')
    const dia3 = resolverVentanaMetaKpiCc('2026-12-03', {
      modo: 'AUTO_HIBRIDO_MES',
      diasHabilesUmbral: 2,
    })
    // El umbral ya no cambia la ventana: siempre el último ciclo Jue–Mié cerrado.
    assert.equal(dia3.fase, 'ULTIMA_SEMANA_MES_ANTERIOR')
    assert.equal(dia3.desde, '2026-11-26')
    assert.equal(dia3.hasta, '2026-12-02')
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

  it('calcula la meta diaria de correos priorizando buzón institucional sobre gestiones', () => {
    const conBuzon = calcularMetaDiariaCorreosCc({
      modo: 'AUTO_HIBRIDO_MES',
      totalCorreosBuzon: 400,
      totalGestionesCorreo: 200,
      dias: 5,
      agentesActivos: 8,
    })
    assert.equal(conBuzon.fuente, 'Buzón institucional')
    assert.equal(conBuzon.totalRecibidas, 400)
    assert.equal(conBuzon.promedioEquipoDia, 80)
    assert.equal(conBuzon.metaPorAgenteDia, 10)

    const conGest = calcularMetaDiariaCorreosCc({
      modo: 'AUTO_MES_ACTUAL',
      totalCorreosBuzon: 0,
      totalGestionesCorreo: 210,
      dias: 7,
      agentesActivos: 3,
    })
    assert.equal(conGest.fuente, 'Gestiones correo')
    assert.equal(conGest.promedioEquipoDia, 30)
    assert.equal(conGest.metaPorAgenteDia, 10)

    const vacio = calcularMetaDiariaCorreosCc({
      modo: 'MANUAL',
      totalCorreosBuzon: 0,
      totalGestionesCorreo: 0,
      dias: 5,
      agentesActivos: 4,
    })
    assert.equal(vacio.fuente, 'Sin datos')
    assert.equal(vacio.metaPorAgenteDia, 0)
    assert.equal(vacio.totalRecibidas, 0)
  })

  it('resume el avance del colaborador frente a la meta del canal', () => {
    const a = resumirAvanceKpiCanalCc({ avanzado: 12, meta: 18 })
    assert.equal(a.etiqueta, '12 de 18')
    assert.equal(a.pct, 67)
    assert.equal(a.cumple, false)
    assert.equal(a.faltan, 6)

    const b = resumirAvanceKpiCanalCc({ avanzado: 20, meta: 18.4 })
    assert.equal(b.cumple, true)
    assert.equal(b.pct, 100)
    assert.equal(b.faltan, 0)
    assert.equal(b.etiqueta, '20 de 18.4')

    const c = resumirAvanceKpiCanalCc({ avanzado: 3, meta: 0 })
    assert.equal(c.etiqueta, '3 de —')
    assert.equal(c.pct, 0)
    assert.equal(c.cumple, false)
  })

  it('formatea el rango de la ventana en etiqueta corta', () => {
    assert.equal(formatearRangoCortoSv('2026-11-26', '2026-12-02'), '26 nov–2 dic 2026')
    assert.equal(formatearRangoCortoSv('2026-12-03', '2026-12-03'), '3 dic 2026')
    assert.equal(formatearRangoCortoSv('2025-12-25', '2026-01-07'), '25 dic 2025–7 ene 2026')
  })


  it('usa «Colaboradores evaluados» (6) como divisor y aplica el piso mínimo (35)', () => {
    const base = {
      modo: 'AUTO_HIBRIDO_MES',
      manualUmbral: 8,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 1359,
      totalGestiones: 0,
      dias: 5,
      agentesActivos: 10,
    }
    const sinAjuste = calcularMetaDiariaLlamadasCc(base)
    assert.equal(sinAjuste.metaPorAgenteDia, 27.18)

    const conDivisor = calcularMetaDiariaLlamadasCc({
      ...base,
      colaboradoresEvaluados: 6,
      pisoGestionesDia: 35,
    })
    assert.equal(conDivisor.agentesActivos, 6)
    assert.equal(conDivisor.metaPorDemanda, 45.3)
    assert.equal(conDivisor.pisoAplicado, false)
    assert.equal(conDivisor.metaPorAgenteDia, 45.3)
    assert.equal(
      describirFormulaMetaKpiCc(conDivisor, { etiquetaDias: 'días hábiles' }),
      '1,359 ÷ 5 días hábiles ÷ 6 colaboradores = 45.3; piso 35 → KPI 45.3'
    )

    const pisoGana = calcularMetaDiariaLlamadasCc({
      ...base,
      totalLlamadasSiac: 900,
      colaboradoresEvaluados: 6,
      pisoGestionesDia: 35,
    })
    assert.equal(pisoGana.metaPorDemanda, 30)
    assert.equal(pisoGana.pisoAplicado, true)
    assert.equal(pisoGana.metaPorAgenteDia, 35)
    assert.match(describirFormulaMetaKpiCc(pisoGana), /piso 35 \(aplica piso\) → KPI 35$/)

    const masColab = calcularMetaDiariaLlamadasCc({
      ...base,
      colaboradoresEvaluados: 8,
      pisoGestionesDia: 35,
    })
    assert.equal(masColab.metaPorDemanda, 33.98)
    assert.equal(masColab.metaPorAgenteDia, 35)

    const manual = calcularMetaDiariaLlamadasCc({
      ...base,
      modo: 'MANUAL',
      manualUmbral: 20,
      colaboradoresEvaluados: 6,
      pisoGestionesDia: 35,
    })
    assert.equal(manual.metaPorAgenteDia, 20)
  })
})
