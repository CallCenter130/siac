import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const SRC = readFileSync(
  fileURLToPath(new URL('../gas/siac/InformeCcEficiencia.js', import.meta.url)),
  'utf8'
)

/** Hoja simulada con getRange(...).getValues() y conteo de celdas leídas. */
function hojaFalsa(encabezado, filas) {
  const todas = [encabezado, ...filas]
  const stats = { llamadas: 0, celdas: 0 }
  return {
    stats,
    getLastRow: () => todas.length,
    getLastColumn: () => encabezado.length,
    getRange(fila, col, nFilas = 1, nCols = 1) {
      stats.llamadas += 1
      stats.celdas += nFilas * nCols
      const out = []
      for (let r = 0; r < nFilas; r++) {
        const src = todas[fila - 1 + r] || []
        out.push(src.slice(col - 1, col - 1 + nCols))
      }
      return { getValues: () => out }
    },
  }
}

function cargarGas(hoja) {
  const ctx = {
    console,
    Date,
    Math,
    JSON,
    Object,
    String,
    Number,
    Array,
    isNaN,
    isFinite,
    Utilities: {
      formatDate(d, tz, fmt) {
        const sv = new Date(d.getTime() - (tz === 'UTC' ? 0 : 6) * 3600 * 1000)
        const p = (n) => String(n).padStart(2, '0')
        if (fmt === 'H') return String(sv.getUTCHours())
        return `${sv.getUTCFullYear()}-${p(sv.getUTCMonth() + 1)}-${p(sv.getUTCDate())}`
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

const ENC = ['rowid', 'fecha', 'hora', 'evento', 'duracion', 'espera', 'agente', 'extra1', 'extra2', 'extra3']

/** 60 días cronológicos, 1000 filas/día → 60 000 filas. */
function generarFilas(dias = 60, porDia = 1000) {
  const filas = []
  let id = 0
  for (let d = 0; d < dias; d++) {
    const dia = new Date(Date.UTC(2026, 9, 5 + d)) // desde 2026-10-05
    const ymd = dia.toISOString().slice(0, 10)
    for (let k = 0; k < porDia; k++) {
      id += 1
      const comp = (id * 7) % 10 < 7
      filas.push([
        id,
        ymd,
        8 + (k % 10),
        comp ? 'COMPLETADA' : 'ABANDONADA',
        comp ? 60 + (id % 90) : 0,
        id % 40,
        'agente' + (id % 5),
        'x',
        'y',
        'z',
      ])
    }
  }
  return filas
}

function directo(filas, desde, hasta) {
  let c = 0
  let n = 0
  const porDia = {}
  for (const f of filas) {
    if (f[1] < desde || f[1] > hasta) continue
    const comp = f[3] === 'COMPLETADA'
    if (comp) c++
    else n++
    porDia[f[1]] = (porDia[f[1]] || 0) + 1
  }
  return { c, n, porDia }
}

describe('plantaSemanalCc: selección de filas por cola', () => {
  const filas = generarFilas()
  const rango = { desde: '2026-11-26', hasta: '2026-12-02' } // jue–mié

  it('da el mismo resultado que recorrer toda la hoja y lee solo una fracción', () => {
    const hoja = hojaFalsa(ENC, filas)
    const ctx = cargarGas(hoja)
    const r = ctx.calcularPlantaSemanalCc_(rango.desde, rango.hasta)
    const esp = directo(filas, rango.desde, rango.hasta)
    assert.equal(r.ok, true)
    assert.equal(r.contestadas, esp.c)
    assert.equal(r.noContestadas, esp.n)
    assert.equal(r.totalLlamadas, esp.c + esp.n)
    assert.deepEqual(
      Object.fromEntries(r.porDia.map((d) => [d.fecha, d.total])),
      esp.porDia
    )
    assert.match(r.modoLectura, /^cola/)
    assert.ok(r.filasLeidas < filas.length / 2, `filasLeidas=${r.filasLeidas}`)
    assert.ok(r.filasLeidas >= esp.c + esp.n)
    // celdas leídas: muy por debajo de filas × columnas
    assert.ok(hoja.stats.celdas < filas.length * ENC.length * 0.3, `celdas=${hoja.stats.celdas}`)
  })

  it('un rango reciente lee un bloque pequeño; un rango viejo, más, pero nunca toda la hoja de más', () => {
    const hoja = hojaFalsa(ENC, filas)
    const ctx = cargarGas(hoja)
    const rec = ctx.calcularPlantaSemanalCc_('2026-12-02', '2026-12-04')
    assert.ok(rec.filasLeidas <= 8000, `reciente=${rec.filasLeidas}`)
    const viejo = ctx.calcularPlantaSemanalCc_('2026-10-12', '2026-10-18')
    const esp = directo(filas, '2026-10-12', '2026-10-18')
    assert.equal(viejo.totalLlamadas, esp.c + esp.n)
    // no lee el resto de la hoja posterior al rango
    assert.ok(viejo.filasLeidas < 12000, `viejo=${viejo.filasLeidas}`)
  })

  it('rango que empieza antes de la primera fila lee desde el inicio', () => {
    const ctx = cargarGas(hojaFalsa(ENC, filas))
    const r = ctx.calcularPlantaSemanalCc_('2026-09-01', '2026-10-06')
    const esp = directo(filas, '2026-09-01', '2026-10-06')
    assert.equal(r.totalLlamadas, esp.c + esp.n)
    assert.equal(r.filaInicial, 2)
  })

  it('si la hoja no es cronológica, lee todo y el resultado sigue siendo correcto', () => {
    const barajadas = filas.slice(0, 20000).reverse() // descendente
    const hoja = hojaFalsa(ENC, barajadas)
    const ctx = cargarGas(hoja)
    const r = ctx.calcularPlantaSemanalCc_('2026-10-10', '2026-10-12')
    const esp = directo(barajadas, '2026-10-10', '2026-10-12')
    assert.equal(r.totalLlamadas, esp.c + esp.n)
    assert.match(r.modoLectura, /^completo:no_cronologica/)
  })

  it('acepta fechas como Date, serial de Sheets y texto DD/MM/AAAA', () => {
    const ctx = cargarGas(hojaFalsa(ENC, []))
    assert.equal(ctx._plantaSemanalFechaDeValor_('2026-12-02'), '2026-12-02')
    assert.equal(ctx._plantaSemanalFechaDeValor_('02/12/2026'), '2026-12-02')
    assert.equal(ctx._plantaSemanalFechaDeValor_(46358), '2026-12-02')
    assert.equal(ctx._plantaSemanalFechaDeValor_(new Date('2026-12-02T18:00:00Z')), '2026-12-02')
    assert.equal(ctx._plantaSemanalFechaDeValor_(''), '')
  })
})

describe('_plantaSemanalRangoFilas_ (lógica pura)', () => {
  const ctx = cargarGas(hojaFalsa(ENC, []))
  const lector = (fechas) => (ini, n) => fechas.slice(ini - 2, ini - 2 + n)

  it('ubica el inicio con un día de margen', () => {
    const fechas = []
    for (let d = 1; d <= 30; d++) for (let k = 0; k < 10; k++) fechas.push(`2026-11-${String(d).padStart(2, '0')}`)
    const r = ctx._plantaSemanalRangoFilas_(lector(fechas), fechas.length + 1, '2026-11-20', '2026-11-30', {
      bloqueInicial: 15,
    })
    assert.equal(r.modo, 'cola')
    // primera fila de datos = 2; fila con fecha 2026-11-18 más alta = 2 + 18*10 - 1; inicio = esa + 1 → 11-19
    assert.equal(fechas[r.inicio - 2], '2026-11-19')
    assert.equal(fechas[r.inicio - 3], '2026-11-18')
    assert.equal(r.fin, fechas.length + 1)
  })

  it('recorta el final cuando hay filas posteriores al rango', () => {
    const fechas = []
    for (let d = 1; d <= 30; d++) for (let k = 0; k < 10; k++) fechas.push(`2026-11-${String(d).padStart(2, '0')}`)
    const r = ctx._plantaSemanalRangoFilas_(lector(fechas), fechas.length + 1, '2026-11-10', '2026-11-12', {
      bloqueInicial: 20,
    })
    assert.equal(fechas[r.fin - 2], '2026-11-13')
    assert.equal(fechas[r.fin - 1], '2026-11-14')
  })

  it('sin fechas válidas devuelve toda la hoja', () => {
    const r = ctx._plantaSemanalRangoFilas_(lector(['', '', 'x']), 4, '2026-11-01', '2026-11-02', {})
    assert.equal(r.modo, 'completo')
    assert.equal(r.motivo, 'sin_fechas')
  })
})
