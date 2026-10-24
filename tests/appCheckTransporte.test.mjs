import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'
import { conIdentidadSiac } from '../src/core/siacGasClient.ts'
import {
  avisarAppCheckSinToken,
  leerTokenAppCheckConReintento,
  reiniciarAvisoAppCheck,
} from '../src/core/appCheckToken.ts'

function cargarWebApi() {
  const code = fs.readFileSync(new URL('../gas/siac/WebApi.js', import.meta.url), 'utf8')
  const context = { console, ContentService: {} }
  vm.createContext(context)
  vm.runInContext(code, context)
  return context
}

describe('conIdentidadSiac', () => {
  it('pone idToken y appCheckToken en el cuerpo, no en una URL', () => {
    const body = conIdentidadSiac(
      { action: 'listCorreos', token: 'secreto-16-chars', agenteEmail: 'agente1@dominio.test' },
      { idToken: 'id-jwt', appCheckToken: 'app-jwt' }
    )
    assert.equal(body.idToken, 'id-jwt')
    assert.equal(body.appCheckToken, 'app-jwt')
    assert.equal(body.action, 'listCorreos')
    assert.equal(JSON.stringify(body).includes('http'), false)
  })

  it('no pisa un idToken ya puesto y no manda App Check vacío', () => {
    const body = conIdentidadSiac(
      { action: 'marcarPrimerAcceso', idToken: 'ya' },
      { idToken: 'otro', appCheckToken: '' }
    )
    assert.equal(body.idToken, 'ya')
    assert.equal(body.appCheckToken, undefined)
  })
})

describe('leerTokenAppCheckConReintento', () => {
  it('reintenta una vez si el primer getToken falla y no inventa token', async () => {
    reiniciarAvisoAppCheck()
    let n = 0
    const avisos = []
    const original = console.warn
    console.warn = (m) => avisos.push(String(m))
    try {
      const token = await leerTokenAppCheckConReintento(async () => {
        n += 1
        if (n === 1) {
          const err = new Error('race')
          err.code = 'appCheck/recaptcha-error'
          throw err
        }
        return 'jwt-app-check'
      }, async () => {})
      assert.equal(token, 'jwt-app-check')
      assert.equal(n, 2)
      assert.equal(avisos.length, 0)
    } finally {
      console.warn = original
    }
  })

  it('si los dos intentos fallan devuelve vacío y avisa el código, no el token', async () => {
    reiniciarAvisoAppCheck()
    const avisos = []
    const token = await leerTokenAppCheckConReintento(
      async () => {
        const err = new Error('secreto-no-loguear')
        err.code = 'appCheck/initial-throttle'
        throw err
      },
      async () => {},
      0
    )
    assert.equal(token, '')
    avisarAppCheckSinToken('appCheck/initial-throttle', (m) => avisos.push(m))
    assert.equal(avisos.length, 0)
    reiniciarAvisoAppCheck()
    avisarAppCheckSinToken('appCheck/initial-throttle', (m) => avisos.push(m))
    assert.equal(avisos.length, 1)
    assert.equal(avisos[0].includes('appCheck/initial-throttle'), true)
    assert.equal(avisos[0].includes('secreto'), false)
  })
})

describe('siacEventoApiDesdeCuerpo_', () => {
  const ctx = cargarWebApi()

  it('arma e.parameter con idToken y appCheckToken y sin callback', () => {
    const ev = ctx.siacEventoApiDesdeCuerpo_({
      action: 'cerrarCorreo',
      token: 'secreto',
      idToken: 'id-jwt',
      appCheckToken: 'app-jwt',
      respuesta: 'texto largo de respuesta',
      callback: 'robo',
    })
    assert.equal(ev.parameter.action, 'cerrarCorreo')
    assert.equal(ev.parameter.page, 'api')
    assert.equal(ev.parameter.idToken, 'id-jwt')
    assert.equal(ev.parameter.appCheckToken, 'app-jwt')
    assert.equal(ev.parameter.respuesta, 'texto largo de respuesta')
    assert.equal(ev.parameter.callback, undefined)
    assert.equal(ctx.siacAccionApiGet_('listCorreos'), true)
    assert.equal(ctx.siacAccionApiGet_('marcarPrimerAcceso'), true)
    assert.equal(ctx.siacAccionApiGet_('detalleCorreo'), true)
    assert.equal(ctx.siacAccionApiGet_('consultaSupervisionSicap'), false)
    assert.equal(ctx.siacAccionApiGet_('enviarCapturaPantalla'), false)
  })

  it('acepta el alias appCheck', () => {
    const ev = ctx.siacEventoApiDesdeCuerpo_({ action: 'listCorreos', appCheck: 'app-jwt' })
    assert.equal(ev.parameter.appCheckToken, 'app-jwt')
  })
})
