import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { puedeCapturarPantallaCc } from '../src/core/auth/roles.ts'
import { siacGasPostInit } from '../src/core/siacGasClient.ts'
import { esRutaCallCenter } from '../src/modules/capturas/lib/rutaCallCenter.ts'
import {
  CAPTURA_CIERRE_MS,
  CAPTURA_JPEG_CALIDAD,
  CAPTURA_LADO_MAX,
  CAPTURA_MAX_BYTES,
  CAPTURA_VISTA_JPEG_CALIDAD,
  CAPTURA_VISTA_LADO_MAX,
  CAPTURA_VISTA_MAX_BYTES,
  tipoImagenBase64,
  armarCuerpoCaptura,
  bytesDeBase64,
  capturaDentroDeLimite,
  escalaParaLimite,
  estadoPanelCaptura,
  extraerBase64Imagen,
  limitarMotivo,
  limitarTexto,
  MENSAJE_CAPTURA_QUIZAS_ENVIADA,
  mensajeErrorCaptura,
} from '../src/modules/capturas/lib/imagenCaptura.ts'
import { readFileSync } from 'node:fs'
import {
  ESTILO_CLON_CAPTURA,
  escalaVistaHtml2Canvas,
  opcionesPantallaCompleta,
} from '../src/modules/capturas/lib/tomarCaptura.ts'

const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const JPEG_MINI = '/9j/' + 'A'.repeat(44)

describe('captura de pantalla', () => {
  it('extrae PNG o JPEG y rechaza otro tipo', () => {
    assert.equal(extraerBase64Imagen(`data:image/png;base64,${PNG_1X1}`), PNG_1X1)
    assert.equal(extraerBase64Imagen(`data:image/jpeg;base64,${JPEG_MINI}`), JPEG_MINI)
    assert.equal(CAPTURA_JPEG_CALIDAD, 0.92)
    assert.equal(CAPTURA_LADO_MAX, 3840)
    assert.equal(CAPTURA_MAX_BYTES, 4 * 1024 * 1024)
    // La vista (respaldo y evidencia automática) conserva el tamaño liviano.
    assert.equal(CAPTURA_VISTA_JPEG_CALIDAD, 0.82)
    assert.equal(CAPTURA_VISTA_LADO_MAX, 1600)
    assert.equal(CAPTURA_VISTA_MAX_BYTES, 800 * 1024)
    assert.equal(tipoImagenBase64(PNG_1X1), 'image/png')
    assert.equal(tipoImagenBase64(JPEG_MINI), 'image/jpeg')
    assert.throws(() => extraerBase64Imagen('data:image/gif;base64,R0lGODlhAQABAAAAACw='), /PNG o JPEG/)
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
    assert.equal(escalaParaLimite(3200, 800), 1)
    // Pantalla completa: 1920×1080 y 2560×1440 quedan nativas; 4K es el tope.
    assert.equal(escalaParaLimite(1920, 1080), 1)
    assert.equal(escalaParaLimite(2560, 1440), 1)
    assert.equal(escalaParaLimite(3840, 2160), 1)
    assert.equal(escalaParaLimite(5120, 1440), 3840 / 5120)
    // Vista: sigue bajando a 1600 px.
    assert.equal(escalaParaLimite(3200, 800, CAPTURA_VISTA_LADO_MAX), 0.5)
  })

  it('acepta una imagen de hasta 4 MB y rechaza una mayor', () => {
    const b64De = (bytes) => PNG_1X1.replace(/=+$/, '') + 'A'.repeat(Math.ceil((bytes * 4) / 3))
    const dosMb = b64De(2 * 1024 * 1024)
    assert.equal(armarCuerpoCaptura({ idToken: 'tok', imageBase64: dosMb, modo: 'pantalla' }).modo, 'pantalla')
    const cincoMb = b64De(5 * 1024 * 1024)
    assert.throws(() => armarCuerpoCaptura({ idToken: 'tok', imageBase64: cincoMb }), /demasiado grande/)
  })

  it('el servidor admite 4 MB y un base64 acorde', () => {
    const gas = readFileSync(new URL('../gas/siac/CapturasChat.js', import.meta.url), 'utf8')
    assert.match(gas, /CAPTURAS_CHAT_MAX_BYTES_ = 4 \* 1024 \* 1024;/)
    const m = gas.match(/CAPTURAS_CHAT_MAX_B64_ = (\d+);/)
    assert.ok(m)
    assert.ok(Number(m[1]) >= Math.ceil((CAPTURA_MAX_BYTES * 4) / 3))
  })

  it('html2canvas usa la densidad de pantalla (1 a 2) y normaliza el espaciado', () => {
    assert.equal(escalaVistaHtml2Canvas(1), 1)
    assert.equal(escalaVistaHtml2Canvas(1.25), 1.25)
    assert.equal(escalaVistaHtml2Canvas(2), 2)
    assert.equal(escalaVistaHtml2Canvas(3), 2)
    assert.equal(escalaVistaHtml2Canvas(0.5), 1)
    assert.equal(escalaVistaHtml2Canvas(Number.NaN), 1)
    assert.match(ESTILO_CLON_CAPTURA, /letter-spacing:normal!important/)
    assert.match(ESTILO_CLON_CAPTURA, /word-spacing:normal!important/)
    assert.match(ESTILO_CLON_CAPTURA, /font-variant-ligatures:none!important/)
  })

  it('la pantalla completa prefiere el monitor y reutiliza el flujo de la sesión', () => {
    const o = opcionesPantallaCompleta()
    assert.equal(o.video.displaySurface, 'monitor')
    assert.equal(o.audio, false)
    assert.equal(o.selfBrowserSurface, 'include')
    const src = readFileSync(new URL('../src/modules/capturas/lib/tomarCaptura.ts', import.meta.url), 'utf8')
    // No se detiene el flujo después de cada cuadro.
    assert.doesNotMatch(src, /stream\.getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)\s*\n\s*video\.srcObject = null\s*\n\s*}\s*\n}/)
    assert.match(src, /if \(pistaViva\(streamSesion\)\) return streamSesion/)
    const btn = readFileSync(
      new URL('../src/modules/capturas/components/BotonCapturaChat.tsx', import.meta.url),
      'utf8'
    )
    assert.match(btn, /const b64 = await tomarPantalla\(\)/)
    assert.match(btn, /detenerPantallaCompartida/)
  })

  it('arma el cuerpo con un JPEG y sin secretos de Chat', () => {
    const cuerpo = armarCuerpoCaptura({
      idToken: 'tok.en',
      imageBase64: `data:image/jpeg;base64,${JPEG_MINI}`,
      motivo: 'corte de pantalla',
      nombre: 'Ana Pérez',
      ruta: '/callcenter',
      modo: 'vista',
    })
    assert.equal(cuerpo.imageBase64, JPEG_MINI)
    assert.equal(cuerpo.motivo, 'corte de pantalla')
    assert.equal(cuerpo.action, 'enviarCapturaPantalla')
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
    const enorme = PNG_1X1.replace(/=+$/, '') + 'A'.repeat(6_000_000)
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
    assert.equal(
      mensajeErrorCaptura(new Error('No se pudo contactar el servicio de capturas.')),
      MENSAJE_CAPTURA_QUIZAS_ENVIADA
    )
    assert.equal(
      mensajeErrorCaptura(new Error('El servicio de capturas no respondió JSON.')),
      MENSAJE_CAPTURA_QUIZAS_ENVIADA
    )
    assert.equal(mensajeErrorCaptura(new TypeError('Failed to fetch')), MENSAJE_CAPTURA_QUIZAS_ENVIADA)
    assert.equal(mensajeErrorCaptura(new Error(MENSAJE_CAPTURA_QUIZAS_ENVIADA)), MENSAJE_CAPTURA_QUIZAS_ENVIADA)
    assert.match(mensajeErrorCaptura(new Error('Cupo de avisos automáticos.')), /Cupo/)
  })

  it('al enviar oculta Enviar y se cierra solo; mientras envía, Enviar queda deshabilitado', () => {
    const enviada = estadoPanelCaptura({ enviando: false, enviada: true, hayImagen: true })
    assert.equal(enviada.mostrarEnviar, false)
    assert.equal(enviada.mostrarCancelar, false)
    assert.equal(enviada.mostrarRecaptura, false)
    assert.equal(enviada.mostrarCerrar, true)
    assert.equal(enviada.motivoSoloLectura, true)
    assert.equal(enviada.cerrarAutomaticoMs, CAPTURA_CIERRE_MS)
    assert.equal(CAPTURA_CIERRE_MS, 3000)

    const enviando = estadoPanelCaptura({ enviando: true, enviada: false, hayImagen: true })
    assert.equal(enviando.enviarDeshabilitado, true)
    assert.equal(enviando.mostrarEnviar, true)
    assert.equal(enviando.mostrarCerrar, false)
    assert.equal(enviando.cerrarAutomaticoMs, null)

    const listo = estadoPanelCaptura({ enviando: false, enviada: false, hayImagen: true })
    assert.equal(listo.enviarDeshabilitado, false)
    assert.equal(listo.mostrarCancelar, true)
    assert.equal(listo.mostrarRecaptura, true)
    assert.equal(estadoPanelCaptura({ enviando: false, enviada: false, hayImagen: false }).enviarDeshabilitado, true)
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
