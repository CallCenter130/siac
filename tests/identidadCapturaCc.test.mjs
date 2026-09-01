import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { sinUndefined, sinUndefinedDeep } from '../src/core/sinUndefinedDeep.ts'
import {
  construirKeyMail,
  correoValidoCc,
  esKeyMail,
  identificadoCapturaCc,
} from '../src/modules/callcenter/lib/identidadCorreoCc.ts'

describe('sinUndefinedDeep', () => {
  it('omite undefined anidado (Firestore addDoc)', () => {
    const payload = {
      origen: 'CALLCENTER',
      datosExtra: {
        distrito: 'APOPA',
        lugarInternacional: undefined,
        paisCodigo: undefined,
        seccionServicio: { tipo: 'ASESORIA', detalle: undefined },
      },
    }
    const cleaned = sinUndefined(payload)
    assert.deepEqual(cleaned, {
      origen: 'CALLCENTER',
      datosExtra: {
        distrito: 'APOPA',
        seccionServicio: { tipo: 'ASESORIA' },
      },
    })
    assert.equal('lugarInternacional' in cleaned.datosExtra, false)
  })

  it('conserva null y filtra undefined en arrays', () => {
    const cleaned = sinUndefinedDeep({
      subcanal: null,
      tags: ['a', undefined, 'b'],
    })
    assert.deepEqual(cleaned, { subcanal: null, tags: ['a', 'b'] })
  })
})

describe('identidad correo CC (buzones)', () => {
  it('construirKeyMail: correo típico cabe en 48 (casos.keyAtus)', () => {
    const key = construirKeyMail('lindasteffaniaaguilar@gmail.com')
    assert.equal(key, 'MAIL-LINDASTEFFANIAAGUILAR@GMAIL.COM')
    assert.ok(key && key.length <= 48)
    assert.equal(esKeyMail(key), true)
  })

  it('construirKeyMail: inválido / vacío', () => {
    assert.equal(construirKeyMail(''), null)
    assert.equal(construirKeyMail('no-es-correo'), null)
    assert.equal(correoValidoCc('lindasteffaniaaguilar@gmail.com'), true)
  })

  it('construirKeyMail: correo largo se compacta a 48', () => {
    const key = construirKeyMail(
      'un.nombre.local.extremadamente.largo.para.desbordar@subdominio.ejemplo.com'
    )
    assert.ok(key)
    assert.equal(key.startsWith('MAIL-'), true)
    assert.ok(key.length <= 48)
    assert.equal(esKeyMail(key), true)
  })

  it('identificadoCapturaCc: buzones con correo y sin teléfono', () => {
    assert.equal(
      identificadoCapturaCc({
        anonimo: false,
        tieneFicha: false,
        telefono: '',
        numeroDoc: '',
        correo: 'lindasteffaniaaguilar@gmail.com',
        canalAceptaCorreo: true,
      }),
      true
    )
  })

  it('identificadoCapturaCc: teléfono sigue exigiendo tel o DUI', () => {
    assert.equal(
      identificadoCapturaCc({
        anonimo: false,
        tieneFicha: false,
        telefono: '',
        numeroDoc: '',
        correo: 'alguien@mtps.gob.sv',
        canalAceptaCorreo: false,
      }),
      false
    )
    assert.equal(
      identificadoCapturaCc({
        anonimo: false,
        tieneFicha: false,
        telefono: '70123456',
        numeroDoc: '',
        correo: '',
        canalAceptaCorreo: false,
      }),
      true
    )
  })
})
