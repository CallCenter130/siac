import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  armarRegistroPatronoCc,
  esRowIdPatronoValido,
  generarRowIdPatronoCc,
  normalizarEmpresaParaGuardarCc,
} from '../src/modules/callcenter/lib/patronoRowIdCc.ts'

describe('patronoRowIdCc', () => {
  it('usa la convención ATUS yyMMddHHmmssSSS + 3 dígitos, en hora de El Salvador', () => {
    // 2026-12-04T14:30:15.123Z = 08:30:15.123 en El Salvador (UTC-6)
    const id = generarRowIdPatronoCc(new Date('2026-12-04T14:30:15.123Z'), () => 0.5)
    assert.equal(id, '261204083015123' + '550')
    assert.equal(esRowIdPatronoValido(id), true)
    assert.equal(esRowIdPatronoValido('123'), false)
    assert.equal(esRowIdPatronoValido(''), false)
  })

  it('genera ids distintos en el mismo milisegundo gracias al sufijo aleatorio', () => {
    const f = new Date('2026-12-04T14:30:15.123Z')
    const ids = new Set()
    for (let i = 0; i < 50; i++) ids.add(generarRowIdPatronoCc(f))
    assert.ok(ids.size > 40)
  })

  it('normaliza al guardar: el dueño pasa a nombre y el no registrado recibe ROWID', () => {
    const e = normalizarEmpresaParaGuardarCc(
      { nombre: '', nombreDueno: ' juan demo ', patronoNoRegistrado: true },
      () => '261204083015123550'
    )
    assert.equal(e.nombre, 'juan demo')
    assert.equal(e.nombreDueno, 'juan demo')
    assert.equal(e.patronoRowId, '261204083015123550')
  })

  it('conserva el ROWID existente y no inventa uno para el catálogo', () => {
    const previo = normalizarEmpresaParaGuardarCc(
      { nombre: 'X', patronoNoRegistrado: true, patronoRowId: '261204083015123550' },
      () => '999999999999999999'
    )
    assert.equal(previo.patronoRowId, '261204083015123550')
    const cat = normalizarEmpresaParaGuardarCc({ nombre: 'BANCO DEMO', empresaCod: 'BANCO_DEMO' })
    assert.equal(cat.patronoRowId, undefined)
    assert.equal(normalizarEmpresaParaGuardarCc(null), null)
  })

  it('el registro del patrono no exige NIT/DUI y solo existe para no registrados', () => {
    const reg = armarRegistroPatronoCc({
      nombre: 'TALLER DEMO',
      patronoNoRegistrado: true,
      patronoRowId: '261204083015123550',
    })
    assert.equal(reg.rowId, '261204083015123550')
    assert.equal(reg.patrono, '')
    assert.equal(armarRegistroPatronoCc({ nombre: 'X', patronoNoRegistrado: false }), null)
    assert.equal(
      armarRegistroPatronoCc({ patronoNoRegistrado: true, patronoRowId: '261204083015123550' }),
      null
    )
  })
})
