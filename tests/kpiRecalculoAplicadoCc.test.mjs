import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cicloKpiRecalculoCc,
  esCicloJueMieCc,
  mismosValoresKpiRecalculoCc,
  validarValoresKpiRecalculoCc,
} from '../src/modules/callcenter/lib/kpiRecalculoAplicadoCc.ts'
import { resolverVentanaMetaKpiCc } from '../src/modules/callcenter/lib/kpiSemanalCc.ts'

describe('ciclo Jue–Mié del recálculo de KPI', () => {
  it('reconoce un ciclo jueves → miércoles exacto', () => {
    assert.ok(esCicloJueMieCc('2026-12-03', '2026-12-09'))
    assert.ok(!esCicloJueMieCc('2026-12-01', '2026-12-10')) // mes
    assert.ok(!esCicloJueMieCc('2026-12-04', '2026-12-10')) // vie → jue
    assert.ok(!esCicloJueMieCc('2026-12-03', '2026-12-16')) // dos semanas
  })

  it('usa el ciclo seleccionado si el rango consultado es un ciclo; si no, el último cerrado', () => {
    assert.deepEqual(cicloKpiRecalculoCc('2026-12-10', { desde: '2026-11-26', hasta: '2026-12-02' }), {
      desde: '2026-11-26',
      hasta: '2026-12-02',
      origen: 'seleccionado',
    })
    assert.deepEqual(cicloKpiRecalculoCc('2026-12-10', { desde: '2026-12-01', hasta: '2026-12-10' }), {
      desde: '2026-12-03',
      hasta: '2026-12-09',
      origen: 'ultimo_cerrado',
    })
  })

  it('límites: jueves empieza ciclo nuevo; miércoles aún pertenece al ciclo que cierra ese día', () => {
    // Jueves 10 dic 2026 → último cerrado 3–9 dic
    assert.deepEqual(cicloKpiRecalculoCc('2026-12-10').desde, '2026-12-03')
    // Miércoles 9 dic 2026 → último cerrado 26 nov–2 dic
    assert.deepEqual(cicloKpiRecalculoCc('2026-12-09').desde, '2026-11-26')
    // Cambio de mes y de año
    assert.deepEqual(
      { desde: cicloKpiRecalculoCc('2027-01-01').desde, hasta: cicloKpiRecalculoCc('2027-01-01').hasta },
      { desde: '2026-12-24', hasta: '2026-12-30' }
    )
  })

  it('la ventana AUTO_HIBRIDO_MES ya no usa el mes después del primer corte', () => {
    const r = resolverVentanaMetaKpiCc('2026-12-10', { modo: 'AUTO_HIBRIDO_MES' })
    assert.deepEqual({ desde: r.desde, hasta: r.hasta }, { desde: '2026-12-03', hasta: '2026-12-09' })
  })

  it('idempotencia y validación', () => {
    const v = { colaboradoresEvaluados: 5, pisoGestionesDia: 35, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09' }
    assert.ok(mismosValoresKpiRecalculoCc({ ...v }, v))
    assert.ok(!mismosValoresKpiRecalculoCc({ ...v, colaboradoresEvaluados: 6 }, v))
    assert.equal(validarValoresKpiRecalculoCc({ colaboradoresEvaluados: 5, pisoGestionesDia: 35 }), null)
    assert.ok(validarValoresKpiRecalculoCc({ colaboradoresEvaluados: 0, pisoGestionesDia: 35 }))
  })
})
