import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const SRC = readFileSync(
  fileURLToPath(new URL('../gas/siac/InformeCcEficiencia.js', import.meta.url)),
  'utf8'
)

function hojaFalsa(encabezado, filas) {
  const todas = [encabezado, ...filas]
  return {
    getLastRow: () => todas.length,
    getLastColumn: () => encabezado.length,
    getRange(fila, col, nFilas = 1, nCols = 1) {
      const out = []
      for (let r = 0; r < nFilas; r++) {
        out.push((todas[fila - 1 + r] || []).slice(col - 1, col - 1 + nCols))
      }
      return { getValues: () => out }
    },
  }
}

function cargarGas(hoja) {
  const ctx = {
    console, Date, Math, JSON, Object, String, Number, Array, isNaN, isFinite,
    Utilities: {
      formatDate(d, tz, fmt) {
        const sv = new Date(d.getTime() - (tz === 'UTC' ? 0 : 6) * 3600 * 1000)
        const p = (n) => String(n).padStart(2, '0')
        if (fmt === 'H') return String(sv.getUTCHours())
        if (fmt === 'yyyy') return String(sv.getUTCFullYear())
        if (fmt === 'M') return String(sv.getUTCMonth() + 1)
        return sv.getUTCFullYear() + '-' + p(sv.getUTCMonth() + 1) + '-' + p(sv.getUTCDate())
      },
    },
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: (n) => (n === 'tbl_transacciones' ? hoja : null) }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'ID_PRUEBA' }) },
  }
  vm.createContext(ctx)
  vm.runInContext(SRC, ctx)
  return ctx
}

const ENC = ['rowid', 'fecha', 'hora', 'evento']

function filasMes(anio, mes, porDia, completadasPorDia, evento = 'COMPLETADA') {
  const filas = []
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  let id = 0
  for (let d = 1; d <= dias; d++) {
    const ymd = anio + '-' + String(mes).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    for (let k = 0; k < porDia; k++) {
      id++
      filas.push([id, ymd, 8, k < completadasPorDia ? evento : 'ABANDONADA'])
    }
  }
  return filas
}

describe('eficiencia del informe estadístico (GAS)', () => {
  it('es completadas ÷ total × 100, sin el factor 0,0834', () => {
    const g = cargarGas(hojaFalsa(ENC, filasMes(2026, 11, 10, 6)))
    const r = g.calcularEficienciaCcMes_(2026, 11)
    assert.equal(r.ok, true)
    assert.equal(r.total, 300)
    assert.equal(r.completadas, 180)
    assert.equal(r.eficiencia, 60)
    assert.equal(g.INFORME_CC_EFICIENCIA_FACTOR, undefined)
  })

  it('cuenta COMPLETADA, CONTESTADA y ANSWERED (sin importar mayúsculas ni espacios)', () => {
    const filas = [
      [1, '2026-11-02', 8, 'COMPLETADA'],
      [2, '2026-11-02', 8, ' contestada '],
      [3, '2026-11-03', 9, 'Answered'],
      [4, '2026-11-03', 9, 'ABANDONADA'],
    ]
    const r = cargarGas(hojaFalsa(ENC, filas)).calcularEficienciaCcMes_(2026, 11)
    assert.equal(r.completadas, 3)
    assert.equal(r.total, 4)
    assert.equal(r.eficiencia, 75)
  })

  it('usa el mes calendario completo (1 al 30 de noviembre) y deja fuera octubre y diciembre', () => {
    const filas = [
      [1, '2026-10-31', 8, 'COMPLETADA'],
      [2, '2026-11-01', 8, 'COMPLETADA'],
      [3, '2026-11-30', 8, 'ABANDONADA'],
      [4, '2026-12-01', 8, 'COMPLETADA'],
    ]
    const r = cargarGas(hojaFalsa(ENC, filas)).calcularEficienciaCcMes_(2026, 11)
    assert.equal(r.total, 2)
    assert.equal(r.completadas, 1)
    assert.equal(r.desde, '2026-11-01')
    assert.equal(r.hasta, '2026-11-30')
    assert.equal(r.diasMes, 30)
    assert.equal(r.diasConDatos, 2)
    assert.equal(r.primerDia, '2026-11-01')
    assert.equal(r.ultimoDia, '2026-11-30')
  })

  it('lee fechas como Date a medianoche de El Salvador, serial de Sheets y DD/MM/AAAA', () => {
    const med = (ymd) => new Date(ymd + 'T00:00:00-06:00')
    const serial = (ymd) => Date.parse(ymd + 'T00:00:00Z') / 86400000 + 25569
    const filas = [
      [1, med('2026-11-01'), 8, 'COMPLETADA'],
      [2, serial('2026-11-15'), 8, 'COMPLETADA'],
      [3, '30/11/2026', 8, 'ABANDONADA'],
      [4, '2026-11-10', 8, 'ABANDONADA'],
    ]
    const r = cargarGas(hojaFalsa(ENC, filas)).calcularEficienciaCcMes_(2026, 11)
    assert.equal(r.total, 4)
    assert.equal(r.completadas, 2)
    assert.equal(r.eficiencia, 50)
  })

  it('la fila del año y el total usan la misma razón de totales (no promedio de porcentajes)', () => {
    const filas = [
      ...filasMes(2026, 10, 2, 2),
      [9000, '2026-11-05', 8, 'ABANDONADA'],
    ]
    const g = cargarGas(hojaFalsa(ENC, filas))
    const a = g.calcularEficienciaCcAnio_(2026)
    assert.equal(a.filas.length, 2)
    assert.equal(a.total.completadas, 62)
    assert.equal(a.total.total, 63)
    assert.equal(a.total.eficiencia, Math.round((62 / 63) * 10000) / 100)
  })

  it('sin transacciones en el mes responde ok con aviso', () => {
    const r = cargarGas(hojaFalsa(ENC, [[1, '2026-10-02', 8, 'COMPLETADA']])).calcularEficienciaCcMes_(2026, 11)
    assert.equal(r.ok, true)
    assert.equal(r.total, 0)
    assert.equal(r.eficiencia, 0)
    assert.match(r.message, /Sin transacciones/)
  })
})
