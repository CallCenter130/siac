/**
 * Captura del Call Center: toda escritura de `ciudadanos` va con su auditLog en el mismo lote,
 * conserva lo heredado y no pide ticket para altas ni para completar. Datos sintéticos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { armarEntradaFichaAuditada, identidadDeClave, sinUndefined } from '../src/modules/atus/lib/fichaAuditoria.ts'

const ACTOR = { uid: 'u1', email: 'agente01@mtps.gob.sv' }

describe('armarEntradaFichaAuditada', () => {
  it('alta: rev 1, auditId consecutivo, antes null y sin ticket', () => {
    const e = armarEntradaFichaAuditada({
      keyAtus: 'TEL-70000001',
      prevRaw: null,
      cambios: { keyAtus: 'TEL-70000001', tipoDoc: 'TEL-', telefono: undefined, nombres: 'ANÓNIMO' },
      actor: ACTOR,
      motivo: 'alta captura Call Center',
    })
    assert.equal(e.esAlta, true)
    assert.equal(e.cuerpo._rev, 1)
    assert.equal(e.auditId, 'ciudadanos__TEL-70000001__1')
    assert.equal(e.cuerpo._auditId, e.auditId)
    assert.equal('telefono' in e.cuerpo, false)
    assert.equal(e.audit.accion, 'crear')
    assert.equal(e.audit.antes, null)
    assert.equal('ticket' in e.audit, false)
    assert.deepEqual(e.audit.despues, e.cuerpo)
  })

  it('agregar teléfono conserva lo heredado, sube la revisión y no lleva ticket', () => {
    const prev = { keyAtus: 'DUI-1', nombres: 'ANA', apellidos: 'P.', docNorm: '', _rev: 2, notaVieja: 'x' }
    const e = armarEntradaFichaAuditada({
      keyAtus: 'DUI-1',
      prevRaw: prev,
      cambios: { telefono: '70000001' },
      actor: ACTOR,
      motivo: 'agregar teléfono (captura Call Center)',
    })
    assert.equal(e.cuerpo._rev, 3)
    assert.equal(e.cuerpo.apellidos, 'P.')
    assert.equal(e.cuerpo.docNorm, '')
    assert.equal(e.cuerpo.notaVieja, 'x')
    assert.equal(e.cuerpo.telefono, '70000001')
    assert.equal(e.audit.accion, 'actualizar')
    assert.deepEqual(e.audit.antes, prev)
    assert.equal('ticket' in e.audit, false)
  })

  it('el ticket solo se adjunta en una corrección de identidad de ficha existente', () => {
    const conTicket = armarEntradaFichaAuditada({
      keyAtus: 'DUI-1',
      prevRaw: { _rev: 1 },
      cambios: { apellidos: 'LOPEZ' },
      actor: ACTOR,
      motivo: 'corrección',
      ticketIdentidad: 'SIAC-AAAA-MM-NNNN',
    })
    assert.equal(conTicket.audit.ticket, 'SIAC-AAAA-MM-NNNN')
    const alta = armarEntradaFichaAuditada({
      keyAtus: 'DUI-2',
      prevRaw: null,
      cambios: {},
      actor: ACTOR,
      motivo: 'alta',
      ticketIdentidad: 'SIAC-AAAA-MM-NNNN',
    })
    assert.equal('ticket' in alta.audit, false)
  })

  it('sinUndefined omite los opcionales vacíos', () => {
    assert.deepEqual(sinUndefined({ a: 1, b: undefined }), { a: 1 })
  })
})

describe('código de la captura CC', () => {
  const src = readFileSync('src/modules/callcenter/api/ciudadanosCc.ts', 'utf8')

  it('no escribe ciudadanos con setDoc/addDoc: pasa por el lote auditado', () => {
    assert.doesNotMatch(src, /\bsetDoc\(/)
    assert.doesNotMatch(src, /\baddDoc\(/)
    assert.match(src, /escribirFichaCc\(/)
    assert.match(src, /armarEntradaFichaAuditada\(/)
  })

  it('las tres rutas de escritura usan el helper', () => {
    const usos = src.match(/await escribirFichaCc\(/g) || []
    assert.equal(usos.length, 3)
  })

  it('upsertCiudadano de Ventanilla comparte el mismo armado', () => {
    const v = readFileSync('src/modules/atus/api/ciudadanos.ts', 'utf8')
    assert.match(v, /armarEntradaFichaAuditada\(/)
    assert.match(v, /guardarFichaAuditada\(/)
  })
})

describe('identidad de la hidratación: gana la clave', () => {
  it('tipoDoc y docNorm salen de la clave', () => {
    assert.deepEqual(identidadDeClave('DUI-012345678'), {
      tipoDoc: 'DUI-',
      docNorm: '012345678',
      discrepancias: [],
    })
    const tel = identidadDeClave('TEL-70000001', { tipoDoc: 'TEL', docNorm: '70000001' })
    assert.equal(tel.tipoDoc, 'TEL-')
    assert.equal(tel.docNorm, '70000001')
    assert.deepEqual(tel.discrepancias, [])
  })

  it('un candidato con valores distintos no cambia la clave y se anota', () => {
    const r = identidadDeClave('DUI-012345678', { tipoDoc: 'TEL-', docNorm: '999' })
    assert.equal(r.tipoDoc, 'DUI-')
    assert.equal(r.docNorm, '012345678')
    assert.deepEqual(r.discrepancias, ['tipoDoc', 'docNorm'])
    assert.deepEqual(identidadDeClave('RES-55', { docNorm: '56' }).discrepancias, ['docNorm'])
    assert.deepEqual(identidadDeClave('RES-55', { tipoDoc: 'DUI' }).discrepancias, ['tipoDoc'])
  })

  it('una clave sin prefijo o sin cuerpo se rechaza', () => {
    assert.throws(() => identidadDeClave('012345678'), /KEY_ATUS inválida/)
    assert.throws(() => identidadDeClave('DUI-'), /KEY_ATUS inválida/)
    assert.throws(() => identidadDeClave(''), /KEY_ATUS inválida/)
  })

  it('la hidratación usa la clave y anota la discrepancia en el motivo de la auditoría', () => {
    const src = readFileSync('src/modules/callcenter/api/ciudadanosCc.ts', 'utf8')
    assert.match(src, /identidadDeClave\(key, candidato\)/)
    assert.doesNotMatch(src, /candidato\.docNorm/)
    assert.match(src, /gana la clave/)
    assert.match(src, /'difieren' : 'difiere'/)
    assert.match(src, /escribirFichaCc\(key, \{ \.\.\.payload \}, motivoAlta, email\)/)
  })
})
