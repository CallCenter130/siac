/**
 * F1 — aviso de reglas del padrón. El resto del flujo (R1, R2, R5, R6)
 * vive en la pantalla y no se importa bajo tsx (Firebase al cargar).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  AVISO_PADRON_NO_DISPONIBLE,
  esFalloReglasPadron,
} from '../src/modules/atus/lib/busquedaPadron.ts'

describe('F1 padrón no disponible', () => {
  it('reconoce permission-denied y no confunde un error de red', () => {
    assert.equal(esFalloReglasPadron({ code: 'permission-denied' }), true)
    assert.equal(esFalloReglasPadron({ code: 'firestore/permission-denied' }), true)
    assert.equal(
      esFalloReglasPadron(new Error('Missing or insufficient permissions')),
      true,
    )
    assert.equal(esFalloReglasPadron(new Error('network')), false)
    assert.equal(esFalloReglasPadron(null), false)
    assert.match(AVISO_PADRON_NO_DISPONIBLE, /Padrón no disponible \(reglas\)/)
  })

  it('el formulario distingue servicio y gestión y no usa correo de respaldo', () => {
    const form = readFileSync('src/modules/atus/components/FormularioAtusSiac.tsx', 'utf8')
    const page = readFileSync('src/modules/presencial/pages/VentanillaPage.tsx', 'utf8')
    assert.match(form, /partirNombreParaFormulario\(turno\.ciudadanoNombre\)/)
    assert.match(form, /tipo: 'servicio'/)
    assert.match(form, /tipo: 'gestion'/)
    assert.match(form, /onComprobanteVisible\?\.\(true\)/)
    assert.doesNotMatch(form, /callcenter@/)
    assert.match(form, /No hay sesión de agente/)
    assert.match(form, /envioRef/)
    assert.match(page, /atusComprobanteAbierto/)
    assert.match(page, /info\.tipo === 'gestion'/)
    assert.match(page, /Gestión registrada/)
    assert.match(page, /setTurno\(null\)/)
  })
})
