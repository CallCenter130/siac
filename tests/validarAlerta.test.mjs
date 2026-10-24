import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validarAlertaEntrada } from '../src/modules/alertas/lib/validarAlerta.ts'

const base = {
  titulo: 'Aviso de prueba',
  mensaje: 'Texto de ejemplo para la sede.',
  seccion: 'SISTEMA',
  linkTo: '/callcenter',
  prioridad: 10,
  rolesAudience: ['AGENTE_CC'],
  sedeIds: ['sede-ejemplo'],
}

describe('validar alerta', () => {
  it('acepta una entrada acotada', () => {
    assert.doesNotThrow(() => validarAlertaEntrada(base))
  })

  it('rechaza un enlace que no es ruta interna', () => {
    assert.throws(
      () => validarAlertaEntrada({ ...base, linkTo: 'javascript:alert(1)' }),
      /ruta interna/,
    )
  })

  it('rechaza título vacío, sección ajena y rol inventado', () => {
    assert.throws(() => validarAlertaEntrada({ ...base, titulo: '   ' }), /título/i)
    assert.throws(() => validarAlertaEntrada({ ...base, seccion: 'OTRA' }), /Sección/)
    assert.throws(
      () => validarAlertaEntrada({ ...base, rolesAudience: ['DUEÑO'] }),
      /Rol de audiencia/,
    )
  })
})
