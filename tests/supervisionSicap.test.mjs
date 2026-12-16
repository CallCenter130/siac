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
  // Mismo proyecto GAS: SupervisionSicap.js y HistoricoPersistente.js comparten el
  // ámbito global en producción (clasp concatena todos los .js de gas/siac/). Se cargan
  // ambos en el mismo contexto vm para que sicapRangoDiaSvUtc_ pueda delegar en
  // _siacRangoDiaSvUtc_ (definida en HistoricoPersistente.js) tal como ocurre en GAS real.
  const codeHistorico = fs.readFileSync(new URL('../gas/siac/HistoricoPersistente.js', import.meta.url), 'utf8')
  const codeSicap = fs.readFileSync(new URL('../gas/siac/SupervisionSicap.js', import.meta.url), 'utf8')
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
    DriveApp: {},
    LockService: {},
    ScriptApp: {},
    UrlFetchApp: {},
    console,
  }
  vm.createContext(context)
  vm.runInContext(fs.readFileSync(new URL('../gas/siac/SecretosSiac.js', import.meta.url), 'utf8'), context)
  vm.runInContext(codeHistorico, context)
  vm.runInContext(codeSicap, context)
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
    assert.equal(ctx.sicapMaskCorreo_('callcenter@mtps.gob.sv'), 'c***@m***.gob.sv')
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
    const largo = 'nombre.muy.largo.de.prueba.para.exceder.el.limite@example.com'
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
    assert.equal(ctx.sicapAgenteEmailValido_('callcenter@mtps.gob.sv'), true)
    assert.equal(ctx.sicapAgenteEmailValido_('Callcenter@mtps.gob.sv'), false)
    assert.equal(ctx.sicapAgenteEmailValido_('agente1@dominio.test'), false)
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

  it('sicapErrorRespuesta_ colapsa cualquier error no previsto a {ok:false,codigo:"NO_AUTORIZADO",error:"No autorizado"}', () => {
    const ctx = cargarSupervisionSicap()
    const r1 = ctx.sicapErrorRespuesta_(new Error('No autorizado'))
    assert.equal(r1.ok, false)
    assert.equal(r1.codigo, 'NO_AUTORIZADO')
    assert.equal(r1.error, 'No autorizado')
    const r2 = ctx.sicapErrorRespuesta_(new Error('algo inesperado de Firestore'))
    assert.equal(r2.ok, false)
    assert.equal(r2.codigo, 'NO_AUTORIZADO')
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

  it('sicapErrorRespuesta_ agrega un campo `codigo` estable (NO_AUTORIZADO/LIMITE/VALIDACION) sin cambiar `error`', () => {
    const ctx = cargarSupervisionSicap()

    const auth = ctx.sicapErrorRespuesta_(new Error('No autorizado'))
    assert.deepEqual(Object.keys(auth).sort(), ['codigo', 'error', 'ok'])
    assert.equal(auth.codigo, 'NO_AUTORIZADO')
    assert.equal(auth.error, 'No autorizado')

    const inesperado = ctx.sicapErrorRespuesta_(new Error('cualquier otra cosa no prevista'))
    assert.equal(inesperado.codigo, 'NO_AUTORIZADO')
    assert.equal(inesperado.error, 'No autorizado')

    const limite = ctx.sicapErrorRespuesta_(new Error('LIMITE: Demasiadas solicitudes. Intente de nuevo en un minuto.'))
    assert.deepEqual(Object.keys(limite).sort(), ['codigo', 'error', 'ok'])
    assert.equal(limite.codigo, 'LIMITE')
    assert.equal(limite.error, 'Demasiadas solicitudes. Intente de nuevo en un minuto.')

    const validacion = ctx.sicapErrorRespuesta_(new Error('VALIDACION: agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas.'))
    assert.deepEqual(Object.keys(validacion).sort(), ['codigo', 'error', 'ok'])
    assert.equal(validacion.codigo, 'VALIDACION')
    assert.equal(validacion.error, 'agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas.')
  })

  it('el error real de `sicapLimitarTasa_` tras superar el límite produce `codigo:"LIMITE"` sin exponer el token', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    const token = 'token-vigente-16ch'
    for (let i = 0; i < ctx.SICAP_RATE_LIMIT_POR_MIN_; i++) {
      ctx.sicapLimitarTasa_(token)
    }
    let errorCapturado = null
    try {
      ctx.sicapLimitarTasa_(token)
    } catch (err) {
      errorCapturado = err
    }
    assert.ok(errorCapturado, 'se esperaba que se lanzara el error de límite')
    const respuesta = ctx.sicapErrorRespuesta_(errorCapturado)
    assert.equal(respuesta.ok, false)
    assert.equal(respuesta.codigo, 'LIMITE')
    assert.equal(JSON.stringify(respuesta).includes(token), false)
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

  it('espacios o saltos alrededor del mismo token no abren otro contador', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    for (let i = 0; i < 60; i++) {
      const variante = i % 2 === 0 ? 'token-vigente-16ch' : '  token-vigente-16ch  '
      assert.doesNotThrow(() => ctx.sicapLimitarTasa_(variante))
    }
    assert.throws(() => ctx.sicapLimitarTasa_('\ttoken-vigente-16ch\n'), /LIMITE/)
  })

  it('si el lock no se obtiene, rechaza (no atiende sin contar)', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    ctx.LockService = {
      getUserLock() {
        return {
          waitLock() {
            throw new Error('timeout')
          },
          releaseLock() {},
        }
      },
    }
    assert.throws(() => ctx.sicapLimitarTasa_('token-vigente-16ch'), /LIMITE/)
  })

  it('un contador ilegible en caché no deja pasar la solicitud', () => {
    const ctx = cargarSupervisionSicap({ SICAP_SERVICE_TOKEN: 'token-vigente-16ch' })
    const cache = ctx.CacheService.getScriptCache()
    const minuto = Math.floor(Date.now() / 60000)
    const hash = ctx.sicapHashToken_('token-vigente-16ch')
    cache.put('sicapRate:' + hash + ':' + minuto, 'no-es-numero')
    assert.throws(() => ctx.sicapLimitarTasa_('token-vigente-16ch'), /LIMITE/)
  })
})

describe('supervisión SICAP — días inclusive entre fechas', () => {
  const ctx = cargarSupervisionSicap()

  it('mismo día cuenta como 1; un día después como 2', () => {
    assert.equal(ctx.sicapDiasEntreFechasInclusive_('2026-10-21', '2026-10-21'), 1)
    assert.equal(ctx.sicapDiasEntreFechasInclusive_('2026-10-21', '2026-10-22'), 2)
  })

  it('un rango de 21 días calendario (1 al 21) cuenta 21', () => {
    assert.equal(ctx.sicapDiasEntreFechasInclusive_('2026-10-01', '2026-10-21'), 21)
  })

  it('hasta anterior a desde da un valor menor a 1 (el llamador lo rechaza)', () => {
    assert.ok(ctx.sicapDiasEntreFechasInclusive_('2026-10-21', '2026-10-20') < 1)
  })

  it('cruza fin de mes/año correctamente', () => {
    assert.equal(ctx.sicapDiasEntreFechasInclusive_('2026-12-31', '2027-01-01'), 2)
  })
})

describe('supervisión SICAP — referenciaEnmascarada de folios MQ', () => {
  const ctx = cargarSupervisionSicap()

  it('usa telefono normalizado y enmascarado cuando está presente', () => {
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({ telefono: '7012-3456' }), '****3456')
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({ telefono: '+50370129988' }), '****9988')
  })

  it('usa correoContacto enmascarado cuando no hay telefono', () => {
    assert.equal(
      ctx.sicapFolioMqReferenciaEnmascarada_({ telefono: '', correoContacto: 'ana@dominio.test' }),
      'a***@d***.test'
    )
  })

  it('esquema v1_legacy: usa llamadaRef, distinguiendo correo de teléfono por el "@"', () => {
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({ llamadaRef: 'ciudadano@example.com' }), 'c***@e***.com')
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({ llamadaRef: '7012-3456' }), '****3456')
  })

  it('null si no hay ninguna referencia', () => {
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({}), null)
    assert.equal(ctx.sicapFolioMqReferenciaEnmascarada_({ telefono: '', correoContacto: '', llamadaRef: '' }), null)
  })
})

describe('supervisión SICAP — salida de folios MQ (null en campos faltantes)', () => {
  const ctx = cargarSupervisionSicap()

  it('expone solo los campos del contrato, con los valores del documento', () => {
    const out = ctx.sicapFolioMqSalida_({
      folio: 'MQ-2026-10-05-0001',
      fechaEvento: '2026-10-05',
      fecha: '2026-10-06',
      evaluadorEmail: 'alcaldia@mtps.gob.sv',
      canal: 'Voz',
      telefono: '7012-3456',
      correoContacto: '',
      tipoInteraccion: 'consulta_laboral',
      resultadoInteraccion: 'resuelto_primer_contacto',
      score: 92,
      aprobado: true,
      incumplimientoCritico: false,
      // Campos sensibles que NUNCA deben aparecer en la salida, aunque estén en el documento.
      hechoObservado: 'texto libre sensible',
      evidencia: 'texto libre sensible',
      impacto: 'texto libre sensible',
      comentario: 'texto libre sensible',
      asuntoCorreo: 'texto libre sensible',
      items: { saludo: 5 },
      banderasRojas: ['posible_soborno'],
      erroresCriticos: ['info_incorrecta'],
    })
    assert.deepEqual(Object.keys(out).sort(), [
      'aprobado',
      'canal',
      'evaluadorEmail',
      'fechaEvaluacion',
      'fechaEvento',
      'folio',
      'incumplimientoCritico',
      'puntaje',
      'referenciaEnmascarada',
      'resultadoInteraccion',
      'tipoInteraccion',
    ])
    assert.equal(out.folio, 'MQ-2026-10-05-0001')
    assert.equal(out.fechaEvento, '2026-10-05')
    assert.equal(out.fechaEvaluacion, '2026-10-06')
    assert.equal(out.evaluadorEmail, 'alcaldia@mtps.gob.sv')
    assert.equal(out.canal, 'Voz')
    assert.equal(out.referenciaEnmascarada, '****3456')
    assert.equal(out.tipoInteraccion, 'consulta_laboral')
    assert.equal(out.resultadoInteraccion, 'resuelto_primer_contacto')
    assert.equal(out.puntaje, 92)
    assert.equal(out.aprobado, true)
    assert.equal(out.incumplimientoCritico, false)
  })

  it('esquema v1_legacy: devuelve null en los campos que falten (no inventa valores)', () => {
    const out = ctx.sicapFolioMqSalida_({
      agenteEmail: 'callcenter@mtps.gob.sv',
      fechaEvento: '2026-10-10',
      fecha: '2026-10-10',
      evaluadorEmail: 'alcaldia@mtps.gob.sv',
      llamadaRef: 'ciudadano@example.com',
      score: 65,
      esquema: 'v1_legacy',
      // Sin folio, canal, tipoInteraccion, resultadoInteraccion, aprobado, incumplimientoCritico.
    })
    assert.equal(out.folio, null)
    assert.equal(out.canal, null)
    assert.equal(out.tipoInteraccion, null)
    assert.equal(out.resultadoInteraccion, null)
    assert.equal(out.aprobado, null)
    assert.equal(out.incumplimientoCritico, null)
    assert.equal(out.puntaje, 65)
    assert.equal(out.fechaEvaluacion, '2026-10-10')
    assert.equal(out.referenciaEnmascarada, 'c***@e***.com')
  })
})

function construirValorFirestore_(v) {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  }
  return { stringValue: String(v) }
}

function construirCamposFirestore_(obj) {
  const fields = {}
  for (const k of Object.keys(obj)) fields[k] = construirValorFirestore_(obj[k])
  return fields
}

function valorDesdeFirestore_(f) {
  if (!f) return null
  if ('stringValue' in f) return f.stringValue
  if ('integerValue' in f) return Number(f.integerValue)
  if ('doubleValue' in f) return f.doubleValue
  if ('booleanValue' in f) return f.booleanValue
  if ('nullValue' in f) return null
  return null
}

function camposDesdeFirestore_(fields) {
  const out = {}
  if (!fields) return out
  for (const k of Object.keys(fields)) out[k] = valorDesdeFirestore_(fields[k])
  return out
}

/**
 * Carga SupervisionSicap.js y además stubea el cliente Firestore REST (normalmente en
 * Firestore.js, otro archivo del mismo proyecto GAS) para poder probar los handlers completos
 * de extremo a extremo sin red real. `docsPorColeccion` = { [collectionId]: [objetoPlano, ...] }.
 */
function cargarSupervisionSicapConFirestore(propsIniciales, docsPorColeccion) {
  const ctx = cargarSupervisionSicap(propsIniciales)
  ctx._siacFsProjectId = () => 'test-project'
  ctx._siacFsDatabaseId = () => 'siac'
  ctx._siacFsFromFields_ = camposDesdeFirestore_
  ctx._siacFsFetch_ = (_url, opts) => {
    const body = typeof opts.payload === 'string' ? JSON.parse(opts.payload) : opts.payload
    const coleccion = body.structuredQuery.from[0].collectionId
    const docs = (docsPorColeccion && docsPorColeccion[coleccion]) || []
    const limite = body.structuredQuery.limit
    const recortados = typeof limite === 'number' ? docs.slice(0, limite) : docs
    return recortados.map((d, i) => ({
      document: {
        name:
          'projects/test-project/databases/siac/documents/' + coleccion + '/' + (d.__docId || 'doc' + i),
        fields: construirCamposFirestore_(d),
      },
    }))
  }
  return ctx
}

describe('supervisión SICAP — consultaFoliosMqSicap (handler completo, Firestore stub)', () => {
  const agenteEmail = 'callcenter@mtps.gob.sv'
  const docBase = {
    agenteEmail,
    folio: 'MQ-2026-10-05-0001',
    fechaEvento: '2026-10-05',
    fecha: '2026-10-06',
    evaluadorEmail: 'alcaldia@mtps.gob.sv',
    canal: 'Voz',
    telefono: '7012-3456',
    tipoInteraccion: 'consulta_laboral',
    resultadoInteraccion: 'resuelto_primer_contacto',
    score: 92,
    aprobado: true,
    incumplimientoCritico: false,
  }

  it('devuelve los folios del agente dentro del rango, con el contrato completo', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    const out = ctx.handleConsultaFoliosMqSicapPost_({
      token: 'token-vigente-16ch',
      agenteEmail,
      desdeEvento: '2026-10-01',
      hastaEvento: '2026-10-21',
    })
    assert.equal(out.ok, true)
    assert.equal(out.truncado, false)
    assert.equal(out.folios.length, 1)
    assert.equal(out.folios[0].folio, 'MQ-2026-10-05-0001')
    assert.equal(out.folios[0].referenciaEnmascarada, '****3456')
    assert.equal(out.folios[0].puntaje, 92)
  })

  it('trunca a 500 registros y marca truncado:true cuando hay más', () => {
    const docs = []
    for (let i = 0; i < 501; i++) {
      docs.push({ ...docBase, folio: 'MQ-' + i })
    }
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: docs }
    )
    const out = ctx.handleConsultaFoliosMqSicapPost_({
      token: 'token-vigente-16ch',
      agenteEmail,
      desdeEvento: '2026-10-01',
      hastaEvento: '2026-10-21',
    })
    assert.equal(out.truncado, true)
    assert.equal(out.folios.length, 500)
  })

  it('registra en la bitácora (sin el token) la acción consultaFoliosMqSicap', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    ctx.handleConsultaFoliosMqSicapPost_({
      token: 'token-vigente-16ch',
      agenteEmail,
      desdeEvento: '2026-10-01',
      hastaEvento: '2026-10-21',
    })
    const bitacora = ctx.verBitacoraSicap()
    const ultima = bitacora[bitacora.length - 1]
    assert.equal(ultima.accion, 'consultaFoliosMqSicap')
    assert.equal(ultima.agenteEmail, agenteEmail)
    assert.equal(ultima.conteo, 1)
    assert.equal(JSON.stringify(bitacora).includes('token-vigente-16ch'), false)
  })

  it('rechaza sin token / con token incorrecto', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    assert.throws(
      () =>
        ctx.handleConsultaFoliosMqSicapPost_({
          token: 'token-incorrecto',
          agenteEmail,
          desdeEvento: '2026-10-01',
          hastaEvento: '2026-10-21',
        }),
      /No autorizado/
    )
  })

  it('rechaza agenteEmail inválido', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    assert.throws(
      () =>
        ctx.handleConsultaFoliosMqSicapPost_({
          token: 'token-vigente-16ch',
          agenteEmail: 'Callcenter@mtps.gob.sv',
          desdeEvento: '2026-10-01',
          hastaEvento: '2026-10-21',
        }),
      /VALIDACION/
    )
  })

  it('rechaza fechas inválidas', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    assert.throws(
      () =>
        ctx.handleConsultaFoliosMqSicapPost_({
          token: 'token-vigente-16ch',
          agenteEmail,
          desdeEvento: '2026-02-30',
          hastaEvento: '2026-10-21',
        }),
      /VALIDACION/
    )
  })

  it('rechaza hastaEvento anterior a desdeEvento', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    assert.throws(
      () =>
        ctx.handleConsultaFoliosMqSicapPost_({
          token: 'token-vigente-16ch',
          agenteEmail,
          desdeEvento: '2026-10-21',
          hastaEvento: '2026-10-01',
        }),
      /VALIDACION/
    )
  })

  it('rechaza rango mayor a 31 días', () => {
    const ctx = cargarSupervisionSicapConFirestore(
      { SICAP_SERVICE_TOKEN: 'token-vigente-16ch' },
      { ccMonitoreoCalidad: [docBase] }
    )
    assert.throws(
      () =>
        ctx.handleConsultaFoliosMqSicapPost_({
          token: 'token-vigente-16ch',
          agenteEmail,
          desdeEvento: '2026-01-01',
          hastaEvento: '2026-03-01',
        }),
      /VALIDACION/
    )
  })
})
