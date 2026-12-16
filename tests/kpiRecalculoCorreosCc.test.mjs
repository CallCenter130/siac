import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'
import { calcularMetaDiariaCorreosCc } from '../src/modules/callcenter/lib/kpiSemanalCc.ts'
import {
  mismosValoresKpiRecalculoCorreosCc,
  validarValoresKpiRecalculoCorreosCc,
} from '../src/modules/callcenter/lib/kpiRecalculoAplicadoCc.ts'
import { recalculoCorreosVigenteAlCierreCc } from '../src/modules/callcenter/lib/kpiMetaDiariaCc.ts'

describe('meta de correos con divisor y piso del recálculo', () => {
  const base = { modo: 'AUTO_HIBRIDO_MES', totalCorreosBuzon: 100, totalGestionesCorreo: 0, dias: 5, agentesActivos: 4 }
  it('vacío = comportamiento automático (agentes activos, sin piso)', () => {
    const a = calcularMetaDiariaCorreosCc(base)
    const b = calcularMetaDiariaCorreosCc({ ...base, colaboradoresEvaluados: null, pisoCorreosDia: null })
    assert.equal(a.metaPorAgenteDia, 5)
    assert.equal(b.metaPorAgenteDia, 5)
    assert.equal(b.divisorConfigurado, false)
    assert.equal(b.agentesDetectados, 4)
  })
  it('usa el divisor aplicado', () => {
    const r = calcularMetaDiariaCorreosCc({ ...base, colaboradoresEvaluados: 5 })
    assert.equal(r.metaPorAgenteDia, 4)
    assert.equal(r.agentesActivos, 5)
    assert.equal(r.agentesDetectados, 4)
  })
  it('aplica el piso mínimo cuando la demanda es menor', () => {
    const r = calcularMetaDiariaCorreosCc({ ...base, pisoCorreosDia: 6 })
    assert.equal(r.metaPorAgenteDia, 6)
    assert.equal(r.pisoAplicado, true)
    const s = calcularMetaDiariaCorreosCc({ ...base, pisoCorreosDia: 3 })
    assert.equal(s.metaPorAgenteDia, 5)
    assert.equal(s.pisoAplicado, false)
  })
  it('sin datos la meta sigue en 0 salvo piso aplicado', () => {
    const sin = calcularMetaDiariaCorreosCc({ ...base, totalCorreosBuzon: 0 })
    assert.equal(sin.metaPorAgenteDia, 0)
    assert.equal(sin.fuente, 'Sin datos')
    const con = calcularMetaDiariaCorreosCc({ ...base, totalCorreosBuzon: 0, pisoCorreosDia: 2.5 })
    assert.equal(con.metaPorAgenteDia, 2.5)
  })
})

describe('valores del recálculo de correos', () => {
  it('valida divisor (vacío permitido) y piso', () => {
    assert.equal(validarValoresKpiRecalculoCorreosCc({ colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 0 }), null)
    assert.equal(validarValoresKpiRecalculoCorreosCc({ colaboradoresEvaluadosCorreos: 6, pisoCorreosDia: 2 }), null)
    assert.ok(validarValoresKpiRecalculoCorreosCc({ colaboradoresEvaluadosCorreos: 0, pisoCorreosDia: 0 }))
    assert.ok(validarValoresKpiRecalculoCorreosCc({ colaboradoresEvaluadosCorreos: 2.5, pisoCorreosDia: 0 }))
    assert.ok(validarValoresKpiRecalculoCorreosCc({ colaboradoresEvaluadosCorreos: null, pisoCorreosDia: -1 }))
  })
  it('detecta valores iguales', () => {
    const v = { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 3, cicloDesde: '2026-12-10', cicloHasta: '2026-12-16' }
    assert.equal(mismosValoresKpiRecalculoCorreosCc({ ...v }, v), true)
    assert.equal(mismosValoresKpiRecalculoCorreosCc({ ...v, pisoCorreosDia: 4 }, v), false)
    assert.equal(mismosValoresKpiRecalculoCorreosCc(null, v), false)
  })
})

describe('recálculo de correos vigente al cierre (historial inmutable)', () => {
  const h = (piso, aplicadoEn, anterior = null, colab = null) => ({
    id: aplicadoEn, colaboradoresEvaluadosCorreos: colab, pisoCorreosDia: piso,
    cicloDesde: '2026-12-10', cicloHasta: '2026-12-16', aplicadoPorEmail: '', aplicadoEn, anterior,
  })
  it('un recálculo posterior al día no cambia el valor vigente al cierre', () => {
    const hist = [
      h(2, '2026-12-14T16:00:00.000Z'),
      h(9, '2026-12-16T15:00:00.000Z', { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 2, cicloDesde: '2026-12-10', cicloHasta: '2026-12-16' }),
    ]
    assert.equal(recalculoCorreosVigenteAlCierreCc(hist, null, '2026-12-15').pisoCorreosDia, 2)
    assert.equal(recalculoCorreosVigenteAlCierreCc(hist, null, '2026-12-16').pisoCorreosDia, 9)
    assert.equal(recalculoCorreosVigenteAlCierreCc(hist, null, '2026-12-13'), null)
  })
  it('sin historial usa el doc actual solo si se aplicó antes del fin del día', () => {
    const actual = { colaboradoresEvaluadosCorreos: 5, pisoCorreosDia: 1, cicloDesde: '2026-12-10', cicloHasta: '2026-12-16', aplicadoPorEmail: '', aplicadoEn: '2026-12-15T15:00:00.000Z' }
    assert.equal(recalculoCorreosVigenteAlCierreCc([], actual, '2026-12-15').colaboradoresEvaluadosCorreos, 5)
    assert.equal(recalculoCorreosVigenteAlCierreCc([], actual, '2026-12-14'), null)
  })
})

describe('buzones: tope 50 y total real de pendientes', () => {
  const src = readFileSync(new URL('../gas/siac/BuzonesSiac.js', import.meta.url), 'utf8')
  it('el tope es 50', () => {
    assert.match(src, /var SIAC_BUZONES_MAX_HILOS_ = 50;/)
    assert.doesNotMatch(src, /tope 30/)
  })
  it('calcula totalReal con contadores baratos', () => {
    const ctx = {
      Logger: { log() {} },
      GmailApp: {
        getInboxUnreadCount: () => 120,
        getUserLabelByName: (n) => (n === 'Asesoria' ? { getUnreadCount: () => 7 } : null),
      },
    }
    vm.createContext(ctx)
    vm.runInContext(src + '\n;this.__defs = function(){ return [{ badge: "asesoria", labels: ["Asesoria"] }] }; siacResolverDefs_ = __defs;', ctx)
    assert.equal(ctx.siacTotalRealPendientes_('general'), 120)
    assert.equal(ctx.siacTotalRealPendientes_('asesoria'), 7)
    assert.equal(ctx.siacTotalRealPendientes_('sugerencias'), null)
  })
})
