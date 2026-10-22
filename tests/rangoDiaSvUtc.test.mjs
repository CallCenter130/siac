import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

function cargarHistoricoPersistente() {
  const code = fs.readFileSync(new URL('../gas/siac/HistoricoPersistente.js', import.meta.url), 'utf8')
  const context = {
    Utilities: {},
    PropertiesService: {},
    SpreadsheetApp: {},
    DriveApp: {},
    LockService: {},
    ScriptApp: {},
    console,
  }
  vm.createContext(context)
  vm.runInContext(code, context)
  return context
}

/** Lexicográfico == numérico para ISO-con-ms-Z de ancho fijo (mismo orden que Firestore). */
function dentroDeRango(iso, desdeIso, hastaIso) {
  const ms = Date.parse(iso)
  return ms >= Date.parse(desdeIso) && ms < Date.parse(hastaIso)
}

describe('_siacRangoDiaSvUtc_ — frontera del día SV (bug del desfase UTC)', () => {
  const ctx = cargarHistoricoPersistente()

  it('calcula [D T06:00:00Z, D+1 T06:00:00Z) para el día SV D', () => {
    const rango = ctx._siacRangoDiaSvUtc_('2026-10-21')
    assert.equal(rango.desdeIso, '2026-10-21T06:00:00.000Z')
    assert.equal(rango.hastaIso, '2026-10-22T06:00:00.000Z')
  })

  it('cruza fin de mes/año al calcular el día siguiente (UTC puro, sin Utilities)', () => {
    assert.equal(ctx._siacFechaSiguienteUtc_('2026-12-31'), '2027-01-01')
    assert.equal(ctx._siacRangoDiaSvUtc_('2026-12-31').hastaIso, '2027-01-01T06:00:00.000Z')
  })

  it('17:59 SV del día D cae dentro del rango correcto de D (zona sin ambigüedad)', () => {
    const rango = ctx._siacRangoDiaSvUtc_('2026-10-21')
    // 2026-10-21 17:59 SV (UTC-6) = 2026-10-21T23:59:00.000Z
    assert.equal(dentroDeRango('2026-10-21T23:59:00.000Z', rango.desdeIso, rango.hastaIso), true)
  })

  it('18:00 SV del día D cae dentro del rango correcto de D (antes: se perdía en el día UTC siguiente)', () => {
    const rango = ctx._siacRangoDiaSvUtc_('2026-10-21')
    // 2026-10-21 18:00 SV (UTC-6) = 2026-10-22T00:00:00.000Z
    const instanteUtc = '2026-10-22T00:00:00.000Z'
    assert.equal(dentroDeRango(instanteUtc, rango.desdeIso, rango.hastaIso), true)

    // Regresión: con la frontera vieja (bare 'YYYY-MM-DD' comparada contra el ISO
    // completo), el límite superior de D era D+1T00:00:00Z — exactamente este
    // instante — así que el LESS_THAN estricto lo excluía de D y lo contaba en D+1.
    const limiteViejoHasta = '2026-10-22T00:00:00.000Z'
    assert.equal(dentroDeRango(instanteUtc, '2026-10-21T00:00:00.000Z', limiteViejoHasta), false)
  })

  it('23:59 SV del día D cae dentro del rango correcto de D (antes: contada en D+1)', () => {
    const rango = ctx._siacRangoDiaSvUtc_('2026-10-21')
    // 2026-10-21 23:59 SV (UTC-6) = 2026-10-22T05:59:00.000Z
    const instanteUtc = '2026-10-22T05:59:00.000Z'
    assert.equal(dentroDeRango(instanteUtc, rango.desdeIso, rango.hastaIso), true)

    // Regresión: con la frontera vieja, el límite superior de D era D+1T00:00:00Z,
    // y este instante ya es posterior a esa medianoche UTC: quedaba fuera de D y
    // se contaba en D+1 (el "día UTC siguiente" del reporte original).
    const limiteViejoHasta = '2026-10-22T00:00:00.000Z'
    assert.equal(dentroDeRango(instanteUtc, '2026-10-21T00:00:00.000Z', limiteViejoHasta), false)
  })

  it('medianoche SV (00:00) y 05:59 SV del día D pertenecen al día SV anterior', () => {
    // 2026-10-21 00:00 SV = 2026-10-21T06:00:00.000Z → frontera INFERIOR exacta de D.
    const rangoD = ctx._siacRangoDiaSvUtc_('2026-10-21')
    assert.equal(dentroDeRango('2026-10-21T06:00:00.000Z', rangoD.desdeIso, rangoD.hastaIso), true)
    // Un minuto antes (2026-10-20 23:59 SV) debe seguir perteneciendo a D-1, no a D.
    assert.equal(dentroDeRango('2026-10-21T05:59:00.000Z', rangoD.desdeIso, rangoD.hastaIso), false)
    const rangoDMenos1 = ctx._siacRangoDiaSvUtc_('2026-10-20')
    assert.equal(dentroDeRango('2026-10-21T05:59:00.000Z', rangoDMenos1.desdeIso, rangoDMenos1.hastaIso), true)
  })
})
