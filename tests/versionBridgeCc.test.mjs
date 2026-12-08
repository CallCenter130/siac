import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PASOS_ACTUALIZAR_BRIDGE,
  VERSION_BRIDGE_REQUERIDA,
  compararVersiones,
  debeMostrarAvisoExtension,
  estadoAvisoExtension,
  textoAvisoExtension,
  urlDescargaBridge,
} from '../src/modules/callcenter/lib/versionBridgeCc.ts'

describe('versión del bridge en Call Center', () => {
  it('exige 1.4.1 y arma la descarga con cache-busting', () => {
    assert.equal(VERSION_BRIDGE_REQUERIDA, '1.4.1')
    assert.equal(
      urlDescargaBridge(),
      '/extensiones/MTPS-Chrome-Bridge.zip?v=1.4.1'
    )
  })

  it('la 1.5.0 disponible (sin lectura de pausa) no queda desactualizada con la requerida 1.4.1', () => {
    assert.equal(
      estadoAvisoExtension({
        probed: true,
        extensionDetectada: true,
        versionInstalada: '1.5.0',
      }).estado,
      'ok'
    )
  })

  it('compara por números, no como texto', () => {
    assert.equal(compararVersiones('1.4.0', '1.4.1'), -1)
    assert.equal(compararVersiones('1.4.1', '1.4.1'), 0)
    assert.equal(compararVersiones('1.4.2', '1.4.1'), 1)
    assert.equal(compararVersiones('1.10.0', '1.4.1'), 1)
    assert.equal(compararVersiones('1.4', '1.4.1'), -1)
    assert.equal(compararVersiones('2', '1.4.1'), 1)
  })

  it('espera unos segundos, luego ausente, desactualizada o al día', () => {
    assert.equal(
      estadoAvisoExtension({
        probed: false,
        extensionDetectada: false,
        versionInstalada: null,
      }).estado,
      'esperando'
    )
    assert.equal(
      estadoAvisoExtension({
        probed: true,
        extensionDetectada: false,
        versionInstalada: null,
      }).estado,
      'ausente'
    )
    const vieja = estadoAvisoExtension({
      probed: true,
      extensionDetectada: true,
      versionInstalada: '1.4.0',
    })
    assert.equal(vieja.estado, 'desactualizada')
    assert.equal(
      textoAvisoExtension(vieja),
      'Tu extensión está desactualizada (1.4.0). Instalá la 1.4.1'
    )
    const sinVersion = estadoAvisoExtension({
      probed: true,
      extensionDetectada: true,
      versionInstalada: '',
    })
    assert.equal(sinVersion.estado, 'desactualizada')
    assert.match(textoAvisoExtension(sinVersion) || '', /sin versión/)
    assert.equal(
      textoAvisoExtension(
        estadoAvisoExtension({
          probed: true,
          extensionDetectada: false,
          versionInstalada: null,
        })
      ),
      'No se detecta la extensión MTPS-Chrome-Bridge'
    )
    assert.equal(
      estadoAvisoExtension({
        probed: true,
        extensionDetectada: true,
        versionInstalada: '1.4.1',
      }).estado,
      'ok'
    )
    assert.equal(
      estadoAvisoExtension({
        probed: true,
        extensionDetectada: true,
        versionInstalada: '1.4.2',
      }).estado,
      'ok'
    )
    assert.equal(
      textoAvisoExtension({ estado: 'ok', instalada: '1.4.1', requerida: '1.4.1' }),
      null
    )
  })

  it('ocultar dura esta vista; sin esa marca el aviso vuelve', () => {
    assert.equal(debeMostrarAvisoExtension('desactualizada', true), false)
    assert.equal(debeMostrarAvisoExtension('ausente', true), false)
    assert.equal(debeMostrarAvisoExtension('desactualizada', false), true)
    assert.equal(debeMostrarAvisoExtension('ausente', false), true)
    assert.equal(debeMostrarAvisoExtension('ok', false), false)
    assert.equal(debeMostrarAvisoExtension('esperando', false), false)
  })

  it('los pasos cubren carpeta fija, modo desarrollador y recargar', () => {
    const texto = PASOS_ACTUALIZAR_BRIDGE.join('\n')
    assert.match(texto, /carpeta fija/)
    assert.match(texto, /reemplazando la anterior/)
    assert.match(texto, /chrome:\/\/extensions/)
    assert.match(texto, /modo de desarrollador/)
    assert.match(texto, /Volver a cargar/)
    assert.match(texto, /Cargar descomprimida/)
    assert.match(texto, /agente\.php/)
  })
})
