import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  compararListaPorNombre,
  listasPorCategoria,
  opcionesListaConFallback,
  ordenarListasMaestras,
} from '../src/modules/mantenimiento/lib/catalogoUnificado.ts'

function row(cat, cod, lista, orden = 0) {
  return {
    codCategoria: cat,
    categoria: cat,
    codLista: cod,
    lista,
    orden,
    activo: true,
  }
}

describe('catalogoUnificado', () => {
  it('listasPorCategoria ordena por nombre, no por orden numérico', () => {
    const out = listasPorCategoria(
      [row('CENTRORECRE', 'B', 'Zona norte', 1), row('CENTRORECRE', 'A', 'Conchalío', 99)],
      'CENTRORECRE'
    )
    assert.deepEqual(out.map((r) => r.lista), ['Conchalío', 'Zona norte'])
  })

  it('ordenarListasMaestras: categoría A→Z y luego nombre A→Z', () => {
    const out = ordenarListasMaestras([
      { ...row('LIST_TRAM', 'T2', 'Zeta', 1), categoria: 'Trámites' },
      { ...row('LIST_MOTIV', 'M1', 'Alfa', 5), categoria: 'Motivos' },
      { ...row('LIST_TRAM', 'T1', 'Beta', 2), categoria: 'Trámites' },
    ])
    assert.deepEqual(
      out.map((r) => `${r.categoria}:${r.lista}`),
      ['Motivos:Alfa', 'Trámites:Beta', 'Trámites:Zeta']
    )
  })

  it('opcionesListaConFallback ordena fallback alfabéticamente', () => {
    const out = opcionesListaConFallback([], 'CENTRORECRE', ['Zona sur', 'Conchalío', 'Tamarindo'])
    assert.deepEqual(
      out.map((o) => o.label),
      ['Conchalío', 'Tamarindo', 'Zona sur']
    )
  })

  it('compararListaPorNombre ignora mayúsculas/acentos', () => {
    assert.equal(
      compararListaPorNombre(row('X', '1', 'Águila'), row('X', '2', 'aguila')),
      0
    )
  })
})
