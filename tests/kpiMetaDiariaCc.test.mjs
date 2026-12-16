import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  cerradoTardeCc,
  claveCorreoMetaCc,
  estadoDiaMetaCc,
  etiquetaOrigenCierreCc,
  finDiaSvIsoCc,
  idAgenteMetaCc,
  idDiaMetaCc,
  listarFechasYmdCc,
  recalculoVigenteAlCierreCc,
  resumirAgentePeriodoMetaCc,
  resumirPeriodoMetaCc,
  sumarDiasYmdCc,
} from '../src/modules/callcenter/lib/kpiMetaDiariaCc.ts'

const hist = (aplicadoEn, col, piso, cicloDesde, cicloHasta, anterior = null) => ({
  id: aplicadoEn,
  colaboradoresEvaluados: col,
  pisoGestionesDia: piso,
  cicloDesde,
  cicloHasta,
  aplicadoPorEmail: 'agente03@example.com',
  aplicadoEn,
  anterior,
})

describe('meta KPI diaria registrada — lógica pura', () => {
  it('arma ids estables de día y colaborador', () => {
    assert.equal(idDiaMetaCc('2026-12-10'), 'dia_2026-12-10')
    assert.equal(claveCorreoMetaCc(' Agente01@Example.COM '), 'agente01_example_com')
    assert.equal(idAgenteMetaCc('2026-12-10', 'agente01@example.com'), '2026-12-10_agente01_example_com')
  })

  it('suma días y lista rangos cruzando meses', () => {
    assert.equal(sumarDiasYmdCc('2026-11-30', 1), '2026-12-01')
    assert.equal(sumarDiasYmdCc('2026-12-01', -1), '2026-11-30')
    assert.deepEqual(listarFechasYmdCc('2026-12-09', '2026-12-11'), ['2026-12-09', '2026-12-10', '2026-12-11'])
    assert.equal(finDiaSvIsoCc('2026-12-10'), '2026-12-11T06:00:00.000Z')
  })

  it('usa el recálculo aplicado vigente al terminar ese día, no el actual', () => {
    const h = [
      hist('2026-12-08T15:00:00.000Z', 6, 35, '2026-11-26', '2026-12-02'),
      hist('2026-12-11T15:00:00.000Z', 5, 30, '2026-12-03', '2026-12-09'),
    ]
    const actual = { ...h[1] }
    // El 10 terminó antes de la aplicación del 11: rige la del 8.
    assert.equal(recalculoVigenteAlCierreCc(h, actual, '2026-12-10').colaboradoresEvaluados, 6)
    // El 11 ya incluye la aplicación del 11.
    assert.equal(recalculoVigenteAlCierreCc(h, actual, '2026-12-11').colaboradoresEvaluados, 5)
    // Antes de cualquier aplicación: nada aplicado.
    assert.equal(recalculoVigenteAlCierreCc(h, actual, '2026-12-01'), null)
    // Aplicación a las 23:30 SV del 10 (05:30Z del 11) cuenta para el 10; a las 00:30 SV del 11 ya no.
    const tarde = [hist('2026-12-11T05:30:00.000Z', 7, 20, '2026-12-03', '2026-12-09')]
    assert.equal(recalculoVigenteAlCierreCc(tarde, null, '2026-12-10').colaboradoresEvaluados, 7)
    const madrugada = [hist('2026-12-11T06:30:00.000Z', 7, 20, '2026-12-03', '2026-12-09')]
    assert.equal(recalculoVigenteAlCierreCc(madrugada, null, '2026-12-10'), null)
  })

  it('sin historial usa el doc actual solo si se aplicó antes del fin del día', () => {
    const actual = hist('2026-12-09T15:00:00.000Z', 4, 25, '2026-12-03', '2026-12-09')
    assert.equal(recalculoVigenteAlCierreCc([], actual, '2026-12-10').pisoGestionesDia, 25)
    assert.equal(recalculoVigenteAlCierreCc([], actual, '2026-12-08'), null)
  })

  it('marca cerrado tarde solo si se cerró después del día siguiente (hora SV)', () => {
    assert.equal(cerradoTardeCc('2026-12-10', '2026-12-11T06:15:00.000Z'), false) // 00:15 SV del 11
    assert.equal(cerradoTardeCc('2026-12-10', '2026-12-12T15:00:00.000Z'), true)
    assert.match(etiquetaOrigenCierreCc('respaldo_acceso', true), /cerrado tarde/)
    assert.doesNotMatch(etiquetaOrigenCierreCc('trigger_gas', false), /tarde/)
  })

  it('estado de cada día: hoy en vivo, registrado o sin registro', () => {
    const cerr = new Set(['2026-12-09'])
    assert.equal(estadoDiaMetaCc('2026-12-11', '2026-12-11', cerr), 'hoy_en_vivo')
    assert.equal(estadoDiaMetaCc('2026-12-09', '2026-12-11', cerr), 'registrada')
    assert.equal(estadoDiaMetaCc('2026-12-10', '2026-12-11', cerr), 'sin_registro')
    assert.equal(estadoDiaMetaCc('2026-12-12', '2026-12-11', cerr), 'futuro')
  })

  it('meta del período: días pasados con su registro, faltantes con la vigente, hoy en vivo', () => {
    const dias = new Map([
      ['2026-12-07', { metaDia: 40 }],
      ['2026-12-08', { metaDia: 30 }],
    ])
    const r = resumirPeriodoMetaCc({
      fechas: listarFechasYmdCc('2026-12-07', '2026-12-11'),
      hoy: '2026-12-11',
      diasCerrados: dias,
      metaVigenteDia: 50,
      cuentaDia: () => true,
    })
    // 40 + 30 + 50 (09 sin registro) + 50 (10 sin registro) + 50 (hoy)
    assert.equal(r.metaPeriodo, 220)
    assert.equal(r.diasRegistrados, 2)
    assert.equal(r.diasSinRegistro, 2)
    assert.equal(r.incluyeHoy, true)
    assert.equal(r.completo, false)
    assert.equal(r.metaPromedioDia, 44)
  })

  it('meta del período de un colaborador usa su meta ajustada registrada', () => {
    const dias = new Map([['2026-12-09', { metaDia: 40 }]])
    const agentes = new Map([
      ['2026-12-09_agente01_example_com', { metaAjustadaDia: 30, minutosNoLinea: 120 }],
    ])
    const r = resumirAgentePeriodoMetaCc({
      email: 'agente01@example.com',
      fechas: ['2026-12-09', '2026-12-10'],
      hoy: '2026-12-11',
      diasCerrados: dias,
      agentesCerrados: agentes,
      metaVigenteDia: 50,
      minutosNoLineaDia: () => 0,
      cuentaDia: () => true,
      jornadaMin: 480,
    })
    assert.equal(r.metaBasePeriodo, 90)
    assert.equal(r.metaAjustadaPeriodo, 80)
    assert.equal(r.diasSinRegistro, 1)
  })

  it('el «Recalcular» de sesión no escribe en ccKpiMetaDiaria', () => {
    const src = readFileSync(new URL('../src/modules/supervision/components/PanelKpiSemanalCc.tsx', import.meta.url), 'utf8')
    const ini = src.indexOf('const recalcularKpi = () => {')
    assert.ok(ini > 0)
    const cuerpo = src.slice(ini, src.indexOf('\n  }\n', ini))
    assert.doesNotMatch(cuerpo, /ccKpiMetaDiaria|cerrarDia|KpiMetaDiariaCc\(|setDoc|writeBatch/)
    assert.match(cuerpo, /setAjusteSesion/)
    // El cierre de respaldo calcula con la configuración guardada, no con el ajuste de sesión.
    const api = readFileSync(new URL('../src/modules/callcenter/api/kpiMetaDiariaCc.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(api, /ajusteSesion/)
  })
})
