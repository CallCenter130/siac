import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { puedeCapturarPantallaCc } from '../src/core/auth/roles.ts'
import { siacGasPostInit } from '../src/core/siacGasClient.ts'
import { esRutaCallCenter } from '../src/modules/capturas/lib/rutaCallCenter.ts'
import {
  CAPTURA_MAX_BYTES,
  armarCuerpoCaptura,
  bytesDeBase64,
  capturaDentroDeLimite,
  escalaParaLimite,
  extraerBase64Png,
  limitarMotivo,
  limitarTexto,
  mensajeErrorCaptura,
} from '../src/modules/capturas/lib/imagenCaptura.ts'

const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('captura de pantalla', () => {
  it('extrae el base64 de un data URL PNG y rechaza otro tipo', () => {
    assert.equal(extraerBase64Png(`data:image/png;base64,${PNG_1X1}`), PNG_1X1)
    assert.throws(() => extraerBase64Png('data:image/jpeg;base64,/9j/4AAQSkZJRg'), /PNG/)
  })

  it('cuenta bytes del base64 y el tope', () => {
    assert.equal(bytesDeBase64('YQ=='), 1)
    assert.equal(bytesDeBase64('YWI='), 2)
    assert.equal(bytesDeBase64('YWJj'), 3)
    assert.equal(capturaDentroDeLimite(bytesDeBase64(PNG_1X1)), true)
    assert.equal(capturaDentroDeLimite(CAPTURA_MAX_BYTES + 1), false)
    assert.equal(capturaDentroDeLimite(10), false)
  })

  it('escala solo si el lado mayor pasa el máximo', () => {
    assert.equal(escalaParaLimite(800, 600), 1)
    assert.equal(escalaParaLimite(3200, 800), 0.5)
  })

  it('arma el cuerpo sin secretos de Chat y sin el prefijo data:', () => {
    const cuerpo = armarCuerpoCaptura({
      idToken: 'tok.en',
      imageBase64: `data:image/png;base64,${PNG_1X1}`,
      comentario: '  falla   al guardar  ',
      nombre: 'Ana Pérez',
      ruta: '/callcenter',
      modo: 'pantalla',
    })
    assert.deepEqual(Object.keys(cuerpo).sort(), [
      'action',
      'idToken',
      'imageBase64',
      'modo',
      'motivo',
      'nombre',
      'ruta',
    ])
    assert.equal('roles' in cuerpo, false)
    assert.equal(cuerpo.action, 'enviarCapturaPantalla')
    assert.equal(cuerpo.imageBase64, PNG_1X1)
    assert.equal(cuerpo.motivo, 'falla al guardar')
    assert.equal(cuerpo.modo, 'pantalla')
    assert.equal(JSON.stringify(cuerpo).includes('CHAT_CAPTURAS'), false)
    assert.equal(JSON.stringify(cuerpo).includes('webhook'), false)
  })

  it('rechaza sesión vacía y un PNG que supera el tope', () => {
    assert.throws(() => armarCuerpoCaptura({ idToken: '  ', imageBase64: PNG_1X1 }), /Sesión/)
    const enorme = PNG_1X1.replace(/=+$/, '') + 'A'.repeat(5_000_000)
    assert.throws(() => armarCuerpoCaptura({ idToken: 'tok', imageBase64: enorme }), /demasiado grande/)
  })

  it('autoriza solo roles de Call Center y solo sus rutas', () => {
    for (const rol of ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC']) {
      assert.equal(puedeCapturarPantallaCc([rol]), true, rol)
    }
    assert.equal(puedeCapturarPantallaCc(['AGENTE_CC', 'VENTANILLA']), true)
    assert.equal(
      puedeCapturarPantallaCc(['AGENTE_CC', 'VENTANILLA', 'SUPERVISOR_CC', 'CORREO_CC']),
      true
    )
    assert.equal(puedeCapturarPantallaCc(['ROOT']), false)
    assert.equal(puedeCapturarPantallaCc(['ADMIN']), false)
    assert.equal(puedeCapturarPantallaCc(['VENTANILLA']), false)
    assert.equal(puedeCapturarPantallaCc(['SUPERVISOR']), false)
    assert.equal(puedeCapturarPantallaCc(undefined), false)
    assert.equal(esRutaCallCenter('/callcenter'), true)
    assert.equal(esRutaCallCenter('/callcenter/'), true)
    assert.equal(esRutaCallCenter('/call'), true)
    assert.equal(esRutaCallCenter('/cc'), true)
    assert.equal(esRutaCallCenter('/supervision'), false)
    assert.equal(esRutaCallCenter('/ventanilla'), false)
    assert.equal(esRutaCallCenter('/'), false)
    assert.equal(esRutaCallCenter('/callcenter-otro'), false)
  })

  it('conserva el motivo con saltos de línea y lo recorta', () => {
    assert.equal(limitarMotivo('  Línea 1\n\nLínea 2  ', 800), 'Línea 1\n\nLínea 2')
    assert.equal(limitarMotivo('abcdef', 3), 'abc')
  })

  it('acorta texto y traduce la falta de URL del Web App', () => {
    assert.equal(limitarTexto('  a   b  ', 10), 'a b')
    assert.equal(limitarTexto('abcdef', 3), 'abc')
    assert.match(mensajeErrorCaptura(new Error('Sin VITE_SIAC_GAS_URL')), /mantenimiento/)
    assert.equal(mensajeErrorCaptura({ name: 'NotAllowedError' }), 'Captura de pantalla cancelada.')
  })

  it('el POST usa text/plain para no disparar preflight CORS', () => {
    const init = siacGasPostInit({ action: 'enviarCapturaPantalla', imageBase64: 'abc' })
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'follow')
    assert.equal(init.credentials, 'omit')
    const headers = init.headers
    assert.equal(headers['Content-Type'], 'text/plain;charset=utf-8')
    const parsed = JSON.parse(String(init.body))
    assert.equal(parsed.action, 'enviarCapturaPantalla')
    assert.equal(String(init.body).includes('?'), false)
  })

  it('la captura automática usa otra acción y no pide pantalla completa', () => {
    const cuerpo = armarCuerpoCaptura({
      idToken: 'tok',
      imageBase64: PNG_1X1,
      motivo: '⚠️ Llamada entrante en pausa/calificando',
      origen: 'automatica',
      modo: 'pantalla',
      callKey: 'uid_123',
      estado: 'calificando',
      telefono: '70123456',
    })
    assert.equal(cuerpo.action, 'enviarCapturaPantallaAutomatica')
    assert.equal(cuerpo.origen, 'automatica')
    assert.equal(cuerpo.modo, 'vista')
    assert.equal(cuerpo.estado, 'calificando')
    assert.equal(cuerpo.callKey, 'uid_123')
  })
})
