import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  aplicarGestionRanking,
  clasificarCanalGestionKpiCc,
  emailDocKey,
  etiquetaFechaRanking,
  gestionesDiaVacio,
  nombreRankingColaborador,
  rankingGestionesDia,
} from '../src/modules/callcenter/lib/gestionesDiaCc.ts'

describe('gestionesDiaCc', () => {
  it('emailDocKey quita puntos y arroba para el mapa Firestore', () => {
    assert.equal(emailDocKey('agente1@dominio.test'), 'agente1_dominio_test')
  })

  it('nombreRankingColaborador usa APELLIDOS, NOMBRES', () => {
    assert.equal(
      nombreRankingColaborador({
        nombres: 'Agente Uno',
        apellidos: 'Apellido Ejemplo',
        email: 'agente1@dominio.test',
      }),
      'APELLIDO EJEMPLO, AGENTE UNO'
    )
    assert.equal(
      nombreRankingColaborador({ email: 'agente2@dominio.test' }),
      'AGENTE2'
    )
  })

  it('aplicarGestionRanking suma total y reordena de mayor a menor', () => {
    let doc = gestionesDiaVacio('2026-08-31')
    doc = aplicarGestionRanking(doc, {
      email: 'agente2@dominio.test',
      nombre: 'BETA, ANA',
      actualizadoEn: 't1',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'agente1@dominio.test',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't2',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'agente1@dominio.test',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't3',
    })
    assert.equal(doc.total, 3)
    const ranking = rankingGestionesDia(doc.porAgente)
    assert.equal(ranking[0].email, 'agente1@dominio.test')
    assert.equal(ranking[0].count, 2)
    assert.equal(ranking[1].email, 'agente2@dominio.test')
    assert.equal(ranking[1].count, 1)
  })

  it('etiquetaFechaRanking formatea el día SV', () => {
    const label = etiquetaFechaRanking('2026-08-31')
    assert.match(label, /31/)
    assert.match(label, /2026/)
  })

  it('clasifica canales de llamada y correo para el KPI', () => {
    assert.equal(clasificarCanalGestionKpiCc('LLAMADA ENTRANTE'), 'llamadas')
    assert.equal(clasificarCanalGestionKpiCc('correo de voz'), 'llamadas')
    assert.equal(clasificarCanalGestionKpiCc('CORREOS'), 'correos')
    assert.equal(clasificarCanalGestionKpiCc('EMAIL'), 'correos')
    assert.equal(clasificarCanalGestionKpiCc('MEDIOS DIGITALES'), 'correos')
    assert.equal(clasificarCanalGestionKpiCc('REDES SOCIALES'), 'otros')
  })

  it('acumula llamadas y correos por colaborador y en el total del día', () => {
    let doc = gestionesDiaVacio('2026-12-03')
    doc = aplicarGestionRanking(doc, {
      email: 'agente1@dominio.test',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't1',
      canal: 'LLAMADA ENTRANTE',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'agente1@dominio.test',
      nombre: 'ALFA, JUAN',
      actualizadoEn: 't2',
      canal: 'CORREOS',
    })
    doc = aplicarGestionRanking(doc, {
      email: 'agente2@dominio.test',
      nombre: 'BETA, ANA',
      actualizadoEn: 't3',
      canal: 'EMAIL',
    })
    assert.equal(doc.total, 3)
    assert.equal(doc.llamadas, 1)
    assert.equal(doc.correos, 2)
    const yo = doc.porAgente[emailDocKey('agente1@dominio.test')]
    assert.equal(yo.count, 2)
    assert.equal(yo.llamadas, 1)
    assert.equal(yo.correos, 1)
  })

})
