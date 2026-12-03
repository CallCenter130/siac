import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  calcularAperturaBuzonDia,
  fechaSvAyer,
  incrementoGestionBuzon,
  pendientesBuzonDia,
  totalRecibidosBuzonVentanaCc,
} from '../src/modules/callcenter/lib/buzonDiaCc.ts'

describe('buzonDiaCc', () => {
  it('día 1: inbox 3|2|1 sin acarreo es la carga', () => {
    const { nuevos, carga } = calcularAperturaBuzonDia(
      { total: 3, asesoria: 2, buzon: 1 },
      { total: 0, asesoria: 0, buzon: 0 }
    )
    assert.deepEqual(carga, { total: 3, asesoria: 2, buzon: 1 })
    assert.deepEqual(nuevos, { total: 3, asesoria: 2, buzon: 1 })
  })

  it('atender deja pendiente = carga − gestionados', () => {
    const carga = { total: 3, asesoria: 2, buzon: 1 }
    const gestionados = { total: 2, asesoria: 1, buzon: 1 }
    assert.deepEqual(pendientesBuzonDia(carga, gestionados), {
      total: 1,
      asesoria: 1,
      buzon: 0,
    })
  })

  it('día 2: leftover en inbox → nuevos 6|4|2 y carga 7|4|3', () => {
    const acarreo = { total: 1, asesoria: 0, buzon: 1 }
    const inbox = { total: 7, asesoria: 4, buzon: 3 }
    const { nuevos, carga } = calcularAperturaBuzonDia(inbox, acarreo)
    assert.deepEqual(nuevos, { total: 6, asesoria: 4, buzon: 2 })
    assert.deepEqual(carga, { total: 7, asesoria: 4, buzon: 3 })
  })

  it('día 2: leftover fuera de Gmail (inbox < acarreo) suma el acarreo', () => {
    const acarreo = { total: 2, asesoria: 1, buzon: 1 }
    const inbox = { total: 1, asesoria: 1, buzon: 0 }
    const { nuevos, carga } = calcularAperturaBuzonDia(inbox, acarreo)
    assert.deepEqual(nuevos, { total: 1, asesoria: 1, buzon: 0 })
    assert.deepEqual(carga, { total: 3, asesoria: 2, buzon: 1 })
  })

  it('incrementoGestionBuzon clasifica asesoría y buzón', () => {
    assert.deepEqual(incrementoGestionBuzon('ASESORIA', 'ASESORIALABORAL@MTPS.GOB.SV'), {
      total: 1,
      asesoria: 1,
      buzon: 0,
    })
    assert.deepEqual(incrementoGestionBuzon('BUZON DE QUEJAS', 'BUZON.SUGERENCIAS@MTPS.GOB.SV'), {
      total: 1,
      asesoria: 0,
      buzon: 1,
    })
  })

  it('fechaSvAyer no se rompe en cambio de mes', () => {
    assert.equal(fechaSvAyer('2026-09-01'), '2026-08-31')
    assert.equal(fechaSvAyer('2026-01-01'), '2025-12-31')
  })

  it('en una ventana suma la carga del primer día y solo los nuevos de los siguientes', () => {
    const total = totalRecibidosBuzonVentanaCc([
      {
        fecha: '2026-12-03',
        acarreo: { total: 5, asesoria: 3, buzon: 2 },
        nuevos: { total: 10, asesoria: 6, buzon: 4 },
        carga: { total: 15, asesoria: 9, buzon: 6 },
      },
      {
        fecha: '2026-12-04',
        acarreo: { total: 3, asesoria: 2, buzon: 1 },
        nuevos: { total: 8, asesoria: 5, buzon: 3 },
        carga: { total: 11, asesoria: 7, buzon: 4 },
      },
    ])
    // 15 (carga día 1) + 8 (nuevos día 2) = 23, no 15+11
    assert.equal(total, 23)
    assert.equal(totalRecibidosBuzonVentanaCc([]), 0)
  })

})
