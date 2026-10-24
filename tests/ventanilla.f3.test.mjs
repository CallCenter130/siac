/**
 * F3-1 — id determinista de gestión. Zona America/El_Salvador.
 * Datos sintéticos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  MENSAJE_GESTION_YA_REGISTRADA,
  contenidoGestionCanonico,
  gestionIdDeterminista,
  hashCorto,
  minutoOperativoSv,
} from '../src/modules/atus/lib/idGestion.ts'

const contenido = contenidoGestionCanonico({
  keyAtus: 'DUI-000000000',
  tramiteCod: 'VISITA',
  comentario: 'PRUEBA',
  agenteEmail: 'agente@example.com',
})

describe('F3-1 minuto de El Salvador', () => {
  it('04:00Z es el día anterior a las 22:00 y 06:05Z es 00:05', () => {
    assert.equal(minutoOperativoSv(new Date('2026-10-24T04:00:00.000Z')), '202610232200')
    assert.equal(minutoOperativoSv(new Date('2026-10-24T06:05:00.000Z')), '202610240005')
  })
})

describe('F3-1 id de gestión', () => {
  const ahora = new Date('2026-10-24T06:05:00.000Z')

  it('repite el mismo id para el mismo contenido y minuto', () => {
    const a = gestionIdDeterminista({
      keyAtus: 'dui-000000000',
      turnoId: 'sede_cola_20261024_007',
      contenido,
      ahora,
    })
    const b = gestionIdDeterminista({
      keyAtus: 'DUI-000000000',
      turnoId: 'sede_cola_20261024_007',
      contenido,
      ahora,
    })
    assert.equal(a, b)
    assert.match(a, /^G_[0-9a-f]{8}_sede_cola_20261024_007_202610240005_[0-9a-f]{8}$/)
    assert.equal(a.includes('000000000'), false)
    assert.equal(a.includes('DUI'), false)
  })

  it('cambia el hash si cambia el comentario y usa sinTurno si no hay turno', () => {
    const base = gestionIdDeterminista({ keyAtus: 'DUI-000000000', contenido, ahora })
    const otro = gestionIdDeterminista({
      keyAtus: 'DUI-000000000',
      contenido: contenidoGestionCanonico({
        keyAtus: 'DUI-000000000',
        tramiteCod: 'VISITA',
        comentario: 'OTRA',
        agenteEmail: 'agente@example.com',
      }),
      ahora,
    })
    assert.match(base, /_sinTurno_202610240005_/)
    assert.notEqual(base, otro)
    assert.equal(hashCorto(contenido), hashCorto(contenido))
  })

  it('dos visitantes distintos nunca comparten id en el mismo minuto', () => {
    const otraKey = gestionIdDeterminista({ keyAtus: 'PAS-ABCDE', contenido, ahora })
    const base = gestionIdDeterminista({ keyAtus: 'DUI-000000000', contenido, ahora })
    assert.notEqual(otraKey, base)
    assert.equal(otraKey.includes('ABCDE'), false)
  })

  it('registrarGestion escribe con transacción y el mensaje de duplicado', () => {
    const src = readFileSync('src/modules/atus/api/gestiones.ts', 'utf8')
    assert.match(src, /runTransaction/)
    assert.match(src, /gestionIdDeterminista/)
    assert.match(src, /MENSAJE_GESTION_YA_REGISTRADA/)
    assert.doesNotMatch(src, /addDoc/)
    assert.equal(MENSAJE_GESTION_YA_REGISTRADA, 'Gestión ya registrada')
  })
})
