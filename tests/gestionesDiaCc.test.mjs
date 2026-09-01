import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  aplicarGestionRanking,
  emailDocKey,
  etiquetaFechaRanking,
  gestionesDiaVacio,
  nombreRankingColaborador,
  rankingGestionesDia,
} from '../src/modules/callcenter/lib/gestionesDiaCc.ts'

describe('gestionesDiaCc', () => {
  it('emailDocKey quita puntos y arroba para el mapa Firestore', () => {
    assert.equal(emailDocKey('Jose.Yanes@mtps.gob.sv'), 'jose_yanes_mtps_gob_sv')
  })

  it('nombreRankingColaborador usa APELLIDOS, NOMBRES', () => {
    assert.equal(
      nombreRankingColaborador({
        nombres: 'Jose Paz',
        apellidos: 'Yanes Flores',
        email: 'jose.yanes@mtps.gob.sv',
      }),
      'YANES FLORES, JOSE PAZ'
    )
    assert.equal(
      nombreRankingColaborador({ email: 'rosario.alfaro@mtps.gob.sv' }),
      'ROSARIO ALFARO'
    )
  })

  it('aplicarGestionRanking suma total y reordena de mayor a menor', () => {
    let doc = gestionesDiaVacio('2026-08-31')
    doc = aplicarGestionRanking(doc, {
      email: 'b@mtps.gob.sv',
      nombre: 'BETA, ANA',
      actualizadoEn: 't1',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'a@mtps.gob.sv',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't2',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'a@mtps.gob.sv',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't3',
    })
    assert.equal(doc.total, 3)
    const ranking = rankingGestionesDia(doc.porAgente)
    assert.equal(ranking[0].email, 'a@mtps.gob.sv')
    assert.equal(ranking[0].count, 2)
    assert.equal(ranking[1].email, 'b@mtps.gob.sv')
    assert.equal(ranking[1].count, 1)
  })

  it('etiquetaFechaRanking formatea el día SV', () => {
    const label = etiquetaFechaRanking('2026-08-31')
    assert.match(label, /31/)
    assert.match(label, /2026/)
  })
})
