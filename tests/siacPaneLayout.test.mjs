import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  colsDesdeAnchoUtil,
  SIAC_COLS_2_MIN,
  SIAC_COLS_3_MIN,
} from '../src/modules/callcenter/lib/siacPaneLayoutCore.ts'

describe('colsDesdeAnchoUtil', () => {
  it('usa 3 columnas con ancho amplio', () => {
    assert.equal(colsDesdeAnchoUtil(SIAC_COLS_3_MIN), 3)
    assert.equal(colsDesdeAnchoUtil(1400), 3)
  })

  it('usa 2 columnas en rango medio', () => {
    assert.equal(colsDesdeAnchoUtil(SIAC_COLS_2_MIN), 2)
    assert.equal(colsDesdeAnchoUtil(SIAC_COLS_3_MIN - 1), 2)
  })

  it('usa 1 columna cuando el espacio útil es estrecho', () => {
    assert.equal(colsDesdeAnchoUtil(SIAC_COLS_2_MIN - 1), 1)
    assert.equal(colsDesdeAnchoUtil(320), 1)
  })

  it('el zoom alto reduce columnas (ancho / zoom)', () => {
    const pane = 1200
    assert.equal(colsDesdeAnchoUtil(pane / 1), 3)
    assert.equal(colsDesdeAnchoUtil(pane / 1.25), 2)
    assert.equal(colsDesdeAnchoUtil(pane / 2), 1)
  })
})
