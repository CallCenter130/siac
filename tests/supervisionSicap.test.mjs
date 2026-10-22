import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

function crearPropsStub(valoresIniciales) {
  const store = { ...(valoresIniciales || {}) }
  return {
    getScriptProperties() {
      return {
        getProperty(key) {
          return store[key] !== undefined ? store[key] : null
        },
        setProperty(key, value) {
          store[key] = value
        },
      }
    },
    _store: store,
  }
}

function crearCacheStub() {
  const store = new Map()
  return {
    getScriptCache() {
      return {
        get(key) {
          return store.has(key) ? store.get(key) : null
        },
        put(key, value) {
          store.set(key, value)
        },
      }
    },
  }
}

function cargarSupervisionSicap(propsIniciales) {
  const code = fs.readFileSync(new URL('../gas/siac/SupervisionSicap.js', import.meta.url), 'utf8')
  const context = {
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest(_alg, value) {
        return [...crypto.createHash('sha256').update(Buffer.from(String(value))).digest()]
      },
      formatDate() {
        return ''
      },
    },
    PropertiesService: crearPropsStub(propsIniciales),
    CacheService: crearCacheStub(),
    SpreadsheetApp: {
      openById() {
        throw new Error('sin spreadsheet en pruebas')
      },
    },
    UrlFetchApp: {},
    console,
  }
  vm.createContext(context)
  vm.runInContext(code, context)
  return context
}

describe('supervisión SICAP — máscaras', () => {
  const ctx = cargarSupervisionSicap()

  it('enmascara teléfono con los últimos 4 dígitos', () => {
    assert.equal(ctx.sicapMaskTelefono_('7012-3456'), '****3456')
    assert.equal(ctx.sicapMaskTelefono_('+50370123456'), '****3456')
    assert.equal(ctx.sicapMaskTelefono_('12'), null)
    assert.equal(ctx.sicapMaskTelefono_(''), null)
  })

  it('enmascara correo conservando el dominio/tld', () => {
    assert.equal(ctx.sicapMaskCorreo_('Carlos.Lopez@Dominio.test'), 'c***@d***.test')
    assert.equal(ctx.sicapMaskCorreo_('ana@mtps.gob.sv'), 'a***@m***.gob.sv')
    assert.equal(ctx.sicapMaskCorreo_('no-es-correo'), null)
    assert.equal(ctx.sicapMaskCorreo_(''), null)
  })
})

describe('supervisión SICAP — teléfono (normalización y variantes)', () => {
  const ctx = cargarSupervisionSicap()

  it('normaliza 8 dígitos SV y E.164 +503 al mismo local8', () => {
    assert.equal(ctx.sicapNormalizarTelefono_('7012-3456'), '70123456')
    assert.equal(ctx.sicapNormalizarTelefono_('+50370123456'), '70123456')
  })

  it('quita el troncal de planta 50300 antes de clasificar', () => {
    assert.equal(ctx.sicapNormalizarTelefono_('5030012345678'), '12345678')
    assert.equal(ctx.sicapAnalizarTelefono_('5030012345678').tipo, 'INTERNACIONAL')
    // Solo el troncal sin número detrás: dígitos insuficientes → INVALIDO.
    assert.equal(ctx.sicapAnalizarTelefono_('503001234567').tipo, 'INVALIDO')
  })

  it('arma variantes [8d, crudo, 503+8d] y compara contra telefonoLlamada crudo', () => {
    const variantes = ctx.sicapVariantesTelefono_('7012-3456')
    assert.ok(variantes.includes('70123456'))
    assert.ok(variantes.includes('50370123456'))
    assert.equal(ctx.sicapTelefonoCoincide_('70123456', '7012-3456'), true)
    assert.equal(ctx.sicapTelefonoCoincide_('70123456', '+503 7012-3456'), true)
    assert.equal(ctx.sicapTelefonoCoincide_('70123456', '70129999'), false)
    assert.equal(ctx.sicapTelefonoCoincide_('', '70123456'), false)
  })
})

describe('supervisión SICAP — correo (normalización, keyAtus MAIL- y coincidencia)', () => {
  const ctx = cargarSupervisionSicap()

  it('normaliza con trim+lowercase', () => {
    assert.equal(ctx.sicapNormalizarCorreo_('  Ana@Dominio.TEST '), 'ana@dominio.test')
  })

  it('construye MAIL-<correo> en mayúsculas cuando cabe en 48', () => {
    assert.equal(ctx.sicapConstruirKeyMail_('ana@dominio.test'), 'MAIL-ANA@DOMINIO.TEST')
    assert.equal(ctx.sicapConstruirKeyMail_('no-valido'), null)
  })

  it('usa compacto+hash cuando el correo no cabe en 48 caracteres', () => {
    const largo = 'nombre.muy.largo.de.prueba.para.exceder.el.limite@dominio-largo.test'
    const key = ctx.sicapConstruirKeyMail_(largo)
    assert.ok(key.length <= 48)
    assert.ok(key.startsWith('MAIL-'))
  })

  it('compara contra datosExtra.correoUsuario, correoRemitenteNotify y keyAtus MAIL-', () => {
    assert.equal(
      ctx.sicapCorreoCoincide_('ana@dominio.test', { datosExtra: { correoUsuario: 'ANA@DOMINIO.TEST' } }),
      true
    )
    assert.equal(
      ctx.sicapCorreoCoincide_('ana@dominio.test', { correoRemitenteNotify: 'ana@dominio.test' }),
      true
    )
    assert.equal(ctx.sicapCorreoCoincide_('ana@dominio.test', { keyAtus: 'MAIL-ANA@DOMINIO.TEST' }), true)
    assert.equal(ctx.sicapCorreoCoincide_('ana@dominio.test', { keyAtus: 'TEL-70123456' }), false)
    assert.equal(ctx.sicapCorreoCoincide_('', { correoRemitenteNotify: 'ana@dominio.test' }), false)
  })
})

describe('supervisión SICAP — rango del día SV y formato de hora', () => {
  const ctx = cargarSupervisionSicap()

  it('valida fechas calendario reales', () => {
    assert.equal(ctx.sicapFechaValida_('2026-10-21'), true)
    assert.equal(ctx.sicapFechaValida_('2026-02-30'), false)
    assert.equal(ctx.sicapFechaValida_('2026-13-01'), false)
    assert.equal(ctx.sicapFechaValida_('no-fecha'), false)
  })

  it('calcula [D 06:00:00Z, D+1 06:00:00Z) para el día SV', () => {
    const rango = ctx.sicapRangoDiaSvUtc_('2026-10-21')
    assert.equal(rango.desdeIso, '2026-10-21T06:00:00.000Z')
    assert.equal(rango.hastaIso, '2026-10-22T06:00:00.000Z')
  })

  it('cruza el fin de mes/año al calcular el día siguiente', () => {
    const rango = ctx.sicapRangoDiaSvUtc_('2026-12-31')
    assert.equal(rango.hastaIso, '2027-01-01T06:00:00.000Z')
  })

  it('formatea hora SV con offset fijo -06:00', () => {
    assert.equal(ctx.sicapIsoSv_(Date.parse('2026-10-21T15:00:00.000Z')), '2026-10-21T09:00:00-06:00')
    // Medianoche UTC cae en el día SV anterior (18:00 del día previo en SV).
    assert.equal(ctx.sicapIsoSv_(Date.parse('2026-10-21T00:00:00.000Z')), '2026-10-20T18:00:00-06:00')
  })

  it('obtiene el día calendario SV a partir de un instante UTC', () => {
    assert.equal(ctx.sicapFechaSvDeMs_(Date.parse('2026-10-21T05:59:00.000Z')), '2026-10-20')
    assert.equal(ctx.sicapFechaSvDeMs_(Date.parse('2026-10-21T06:01:00.000Z')), '2026-10-21')
  })
})

describe('supervisión SICAP — parseo desdeSv/hastaSv', () => {
  const ctx = cargarSupervisionSicap()

  it('acepta yyyy-MM-dd y yyyy-MM-ddTHH:mm', () => {
    const soloFecha = ctx.sicapParseFechaHoraSv_('2026-10-21')
    assert.equal(soloFecha.soloFecha, true)
    assert.equal(soloFecha.ms, Date.parse('2026-10-21T06:00:00.000Z'))

    const conHora = ctx.sicapParseFechaHoraSv_('2026-10-21T14:30')
    assert.equal(conHora.soloFecha, false)
    assert.equal(conHora.ms, Date.parse('2026-10-21T20:30:00.000Z'))
  })

  it('rechaza formatos inválidos', () => {
    assert.equal(ctx.sicapParseFechaHoraSv_('21-10-2026'), null)
    assert.equal(ctx.sicapParseFechaHoraSv_('2026-10-21T25:00'), null)
    assert.equal(ctx.sicapParseFechaHoraSv_(''), null)
  })
})

describe('supervisión SICAP — validación de agenteEmail', () => {
  const ctx = cargarSupervisionSicap()

  it('exige @mtps.gob.sv en minúsculas', () => {
    assert.equal(ctx.sicapAgenteEmailValido_('agente@mtps.gob.sv'), true)
    assert.equal(ctx.sicapAgenteEmailValido_('Agente@mtps.gob.sv'), false)
    assert.equal(ctx.sicapAgenteEmailValido_('agente@gmail.com'), false)
    assert.equal(ctx.sicapAgenteEmailValido_(''), false)
  })
})

describe('supervisión SICAP — autenticación (token propio, fail-closed)', () => {
  it('rechaza sin Script Properties configuradas', () => {
    const ctx = cargarSupervisionSicap({})
    assert.throws(() => ctx.assertSicapServiceToken_('cualquier-token-de-16-o-mas'), /No autorizado/)
  })

  it('rechaza sin token / con token incorrecto', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-correcto-16chars' })
    assert.throws(() => ctx.assertSicapServiceToken_(''), /No autorizado/)
    assert.throws(() => ctx.assertSicapServiceToken_('token-incorrecto'), /No autorizado/)
  })

  it('acepta el token vigente y el token anterior durante la rotación', () => {
    const ctx = cargarSupervisionSicap({
      SICAP_SERVICE_TOKEN: 'token-vigente-16ch',
      SICAP_SERVICE_TOKEN_ANTERIOR: 'token-anterior-16c',
    })
    assert.doesNotThrow(() => ctx.assertSicapServiceToken_('token-vigente-16ch'))
    assert.doesNotThrow(() => ctx.assertSicapServiceToken_('token-anterior-16c'))
  })

  it('estadoServicioSicap nunca devuelve el valor del token', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    const estado = ctx.estadoServicioSicap()
    assert.equal(estado.tokenConfigurado, true)
    assert.equal(estado.tokenAnteriorConfigurado, false)
    assert.equal(JSON.stringify(estado).includes('token-vigente-16ch'), false)
  })

  it('sicapErrorRespuesta_ colapsa cualquier error no previsto a {ok:false,error:"No autorizado"}', () => {
    const ctx = cargarSupervisionSicap()
    const r1 = ctx.sicapErrorRespuesta_(new Error('No autorizado'))
    assert.equal(r1.ok, false)
    assert.equal(r1.error, 'No autorizado')
    const r2 = ctx.sicapErrorRespuesta_(new Error('algo inesperado de Firestore'))
    assert.equal(r2.ok, false)
    assert.equal(r2.error, 'No autorizado')
  })

  it('sicapErrorRespuesta_ expone mensajes de validación/límite sin datos sensibles', () => {
    const ctx = cargarSupervisionSicap()
    const r1 = ctx.sicapErrorRespuesta_(new Error('VALIDACION: fecha inválida; use yyyy-MM-dd.'))
    assert.equal(r1.ok, false)
    assert.equal(r1.error, 'fecha inválida; use yyyy-MM-dd.')
    const r2 = ctx.sicapErrorRespuesta_(new Error('LIMITE: Demasiadas solicitudes.'))
    assert.equal(r2.ok, false)
    assert.equal(r2.error, 'Demasiadas solicitudes.')
  })
})

describe('supervisión SICAP — límite de tasa', () => {
  it('bloquea después de superar el límite por minuto para el mismo token', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    for (let i = 0; i < 60; i++) {
      assert.doesNotThrow(() => ctx.sicapLimitarTasa_('token-vigente-16ch'))
    }
    assert.throws(() => ctx.sicapLimitarTasa_('token-vigente-16ch'), /LIMITE/)
  })
})
