/**
 * SIAC → SICAP: consulta de SOLO LECTURA de datos de supervisión (F-02/F-03), servidor a servidor.
 *
 * Mismo Web App /exec (sin deployments ni URLs nuevas). Se llama por doPost,
 * Content-Type text/plain, cuerpo JSON. Acciones:
 *   consultaSupervisionSicap       — un agente, un día SV.
 *   consultaSupervisionRangoSicap  — un agente, rango de días SV (tope 31 días / 500 gestiones).
 *   consultaFoliosMqSicap          — folios de monitoreo de calidad (ccMonitoreoCalidad) de un
 *                                    agente en un rango de fechaEvento (tope 31 días / 500
 *                                    registros). Nunca escribe en ccMonitoreoCalidad; nunca
 *                                    devuelve texto libre ni listas de hallazgos (ver abajo).
 *
 * Autenticación: token de servicio PROPIO (independiente de SIAC_API_TOKEN / SIAC_AUTH_MODE,
 * sin ID token ni App Check). Comparación en tiempo constante propia (sicapTokensEqual_):
 * recorre ambos candidatos, vigente y anterior, sin retorno anticipado. Script Properties
 * (cargar a mano, nunca por código):
 *   SICAP_SERVICE_TOKEN           — token vigente (mín. 16 caracteres)
 *   SICAP_SERVICE_TOKEN_ANTERIOR  — token previo, aceptado durante la rotación
 * Reutiliza también:
 *   SICAP_ASISTENCIA_SS_ID        — mismo Sheet MARCAS_SIAC que MarcasSicap.js (horaIngreso)
 *
 * Diagnóstico en el editor (sin argumentos, nunca imprime el valor del token):
 *   estadoServicioSicap()
 *   verBitacoraSicap()
 *
 * Contrato completo, ejemplos y despliegue: gas/docs/API-SUPERVISION-SICAP.md
 */

var SICAP_SERVICE_TOKEN_PROP_ = 'SICAP_SERVICE_TOKEN';
var SICAP_SERVICE_TOKEN_ANTERIOR_PROP_ = 'SICAP_SERVICE_TOKEN_ANTERIOR';
var SICAP_RATE_LIMIT_POR_MIN_ = 60;
var SICAP_RANGO_DIAS_MAX_ = 31;
var SICAP_RANGO_GESTIONES_MAX_ = 500;
var SICAP_BITACORA_KEY_ = 'sicapSupervisionBitacora';
var SICAP_BITACORA_MAX_ = 50;
var SICAP_MAIL_DOMAIN_SV_ = '@mtps.gob.sv';
var SICAP_TRONCAL_INTL_SV_ = '50300';
var SICAP_KEY_ATUS_MAX_ = 48;
/** America/El_Salvador no observa horario de verano: offset fijo -06:00. */
var SICAP_SV_OFFSET_MIN_ = 360;

/* ───────────────────────── Autenticación (token propio, fail-closed) ───────────────────────── */

function sicapServiceTokenCandidates_() {
  var props = PropertiesService.getScriptProperties();
  var keys = [SICAP_SERVICE_TOKEN_PROP_, SICAP_SERVICE_TOKEN_ANTERIOR_PROP_];
  var out = [];
  var seen = {};
  for (var i = 0; i < keys.length; i++) {
    var v = String(props.getProperty(keys[i]) || '').trim();
    if (v.length >= 16 && !seen[v]) {
      seen[v] = true;
      out.push(v);
    }
  }
  return out;
}

/**
 * Comparación en tiempo constante, propia de este endpoint (no delega en siacTokensEqual_,
 * que regresa de inmediato si las longitudes difieren y filtra la longitud del secreto).
 * Recorre max(len(izq), len(der), 64) siempre; un token vacío nunca coincide.
 */
function sicapTokensEqual_(left, right) {
  var x = String(left || '');
  var y = String(right || '');
  var max = x.length > y.length ? x.length : y.length;
  if (max < 64) max = 64;
  var r = x.length === y.length && x.length > 0 ? 0 : 1;
  for (var i = 0; i < max; i++) {
    var cx = i < x.length ? x.charCodeAt(i) : 0;
    var cy = i < y.length ? y.charCodeAt(i) : 0;
    r |= cx ^ cy;
  }
  return r === 0;
}

/**
 * Exige SICAP_SERVICE_TOKEN (o SICAP_SERVICE_TOKEN_ANTERIOR). No exige idToken ni App Check
 * y no depende de SIAC_AUTH_MODE.
 * @throws {Error} 'No autorizado' (mensaje genérico; nunca revela si faltan properties).
 */
function assertSicapServiceToken_(token) {
  var expected = sicapServiceTokenCandidates_();
  var got = String(token || '').trim();
  if (!expected.length || !got) throw new Error('No autorizado');
  // Siempre se comparan TODOS los candidatos (vigente y anterior). Un return al primer
  // acierto filtraría, por tiempo, cuál de los dos tokens coincidió.
  var ok = false;
  for (var i = 0; i < expected.length; i++) {
    if (sicapTokensEqual_(got, expected[i])) ok = true;
  }
  if (!ok) throw new Error('No autorizado');
}

/** Editor, SIN argumentos. Nunca muestra el valor del token. */
function estadoServicioSicap() {
  var props = PropertiesService.getScriptProperties();
  var actual = String(props.getProperty(SICAP_SERVICE_TOKEN_PROP_) || '').trim();
  var anterior = String(props.getProperty(SICAP_SERVICE_TOKEN_ANTERIOR_PROP_) || '').trim();
  var asistenciaSsId = String(props.getProperty('SICAP_ASISTENCIA_SS_ID') || '').trim();
  var resultado = {
    tokenConfigurado: actual.length >= 16,
    tokenAnteriorConfigurado: anterior.length >= 16,
    asistenciaSheetConfigurado: !!asistenciaSsId,
    limitePorMinuto: SICAP_RATE_LIMIT_POR_MIN_,
    rangoMaxDias: SICAP_RANGO_DIAS_MAX_,
    rangoMaxGestiones: SICAP_RANGO_GESTIONES_MAX_,
  };
  // Solo booleanos/números (nunca el valor de un token); así se ve el resultado al ejecutar
  // esta función desde el editor GAS, donde el valor de retorno no se muestra en ningún lado.
  console.log('estadoServicioSicap: ' + JSON.stringify(resultado));
  return resultado;
}

/* ───────────────────────── Control de abuso (CacheService; nada en Sheets) ───────────────────────── */

function sicapHashToken_(token) {
  try {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token || ''));
    var hex = '';
    for (var i = 0; i < digest.length; i++) {
      var b = digest[i] & 255;
      hex += (b < 16 ? '0' : '') + b.toString(16);
    }
    return hex;
  } catch (ignoreErr) {
    return 'sin-hash';
  }
}

/**
 * 60/min por token canónico (trim, el mismo valor que usa assertSicapServiceToken_).
 * La clave de caché es el hash del token, nunca el valor.
 * El incremento va dentro de getUserLock(): el Web App corre como USER_DEPLOYING, así que
 * todas las peticiones comparten ese lock y el get/put deja de ser un hueco (varias
 * peticiones paralelas leían el mismo contador y lo pisaban). No usa getScriptLock(),
 * que ya ocupan capturas, marcas y fin de día. Si el lock no se obtiene, se rechaza
 * (fail-closed): no se atiende la consulta sin haber contado.
 */
function sicapLimitarTasa_(token) {
  var tokenNorm = String(token || '').trim();
  var lock = null;
  var tomado = false;
  try {
    if (typeof LockService !== 'undefined' && LockService.getUserLock) {
      lock = LockService.getUserLock();
      lock.waitLock(5000);
      tomado = true;
    }
  } catch (eLock) {
    throw new Error('LIMITE: Demasiadas solicitudes, intente de nuevo en un minuto.');
  }
  try {
    var cache = CacheService.getScriptCache();
    var hash = sicapHashToken_(tokenNorm);
    var minuto = Math.floor(Date.now() / 60000);
    var key = 'sicapRate:' + hash + ':' + minuto;
    var actual = Number(cache.get(key) || '0');
    if (!isFinite(actual) || actual < 0) actual = SICAP_RATE_LIMIT_POR_MIN_;
    if (actual >= SICAP_RATE_LIMIT_POR_MIN_) {
      throw new Error('LIMITE: Demasiadas solicitudes, intente de nuevo en un minuto.');
    }
    cache.put(key, String(actual + 1), 90);
  } finally {
    if (tomado && lock) {
      try {
        lock.releaseLock();
      } catch (ignoreRel) {}
    }
  }
}

/** Bitácora mínima en caché: fecha, acción, agenteEmail consultado, conteo. Nunca el token. */
function sicapBitacoraAgregar_(accion, agenteEmail, conteo) {
  try {
    var cache = CacheService.getScriptCache();
    var actual = [];
    var raw = cache.get(SICAP_BITACORA_KEY_);
    if (raw) {
      try {
        actual = JSON.parse(raw);
      } catch (ignoreParse) {
        actual = [];
      }
    }
    actual.push({
      fecha: new Date().toISOString(),
      accion: String(accion || ''),
      agenteEmail: String(agenteEmail || ''),
      conteo: Number(conteo || 0),
    });
    if (actual.length > SICAP_BITACORA_MAX_) actual = actual.slice(actual.length - SICAP_BITACORA_MAX_);
    cache.put(SICAP_BITACORA_KEY_, JSON.stringify(actual), 21600);
  } catch (ignoreErr) {
    // Best-effort: la bitácora nunca debe tumbar la consulta.
  }
}

/** Editor, SIN argumentos. Últimas consultas (sin tokens). */
function verBitacoraSicap() {
  try {
    var raw = CacheService.getScriptCache().get(SICAP_BITACORA_KEY_);
    return raw ? JSON.parse(raw) : [];
  } catch (ignoreErr) {
    return [];
  }
}

/* ───────────────────────── Fechas / horas SV (puras, sin Utilities/Intl) ───────────────────────── */

function sicapPad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

/** 'YYYY-MM-DD' sintáctica y calendáricamente válida (rechaza 2026-02-30, etc.). */
function sicapFechaValida_(fecha) {
  var s = String(fecha || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-');
  var y = Number(p[0]);
  var m = Number(p[1]);
  var d = Number(p[2]);
  var dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Rango UTC del día SV 'fecha': [D T06:00:00.000Z, D+1 T06:00:00.000Z).
 * Valida aquí (propio de este endpoint: mensaje VALIDACION: puntual) y delega el cálculo
 * del rango a _siacRangoDiaSvUtc_ (gas/siac/HistoricoPersistente.js) — misma fórmula,
 * mismo proyecto GAS (ámbito global compartido), para no mantener dos implementaciones.
 */
function sicapRangoDiaSvUtc_(fecha) {
  if (!sicapFechaValida_(fecha)) throw new Error('VALIDACION: fecha inválida, use yyyy-MM-dd.');
  return _siacRangoDiaSvUtc_(fecha);
}

/**
 * Días calendario entre dos fechas 'YYYY-MM-DD', AMBAS inclusive (en UTC puro, sin
 * Utilities/Intl). Ej. mismo día → 1; un día después → 2. Negativo o cero si hasta < desde
 * (el llamador decide si eso es un error).
 */
function sicapDiasEntreFechasInclusive_(desde, hasta) {
  var pD = String(desde).split('-');
  var pH = String(hasta).split('-');
  var msD = Date.UTC(Number(pD[0]), Number(pD[1]) - 1, Number(pD[2]));
  var msH = Date.UTC(Number(pH[0]), Number(pH[1]) - 1, Number(pH[2]));
  return Math.round((msH - msD) / 86400000) + 1;
}

/** ms UTC → 'YYYY-MM-DDTHH:mm:ss-06:00' (hora SV, offset fijo, sin Utilities/Intl). */
function sicapIsoSv_(utcMs) {
  var d = new Date(utcMs - SICAP_SV_OFFSET_MIN_ * 60000);
  return (
    d.getUTCFullYear() +
    '-' +
    sicapPad2_(d.getUTCMonth() + 1) +
    '-' +
    sicapPad2_(d.getUTCDate()) +
    'T' +
    sicapPad2_(d.getUTCHours()) +
    ':' +
    sicapPad2_(d.getUTCMinutes()) +
    ':' +
    sicapPad2_(d.getUTCSeconds()) +
    '-06:00'
  );
}

/** ms UTC → 'YYYY-MM-DD' del día calendario SV (para agrupar por día en el rango). */
function sicapFechaSvDeMs_(ms) {
  var local = new Date(ms - SICAP_SV_OFFSET_MIN_ * 60000);
  return local.getUTCFullYear() + '-' + sicapPad2_(local.getUTCMonth() + 1) + '-' + sicapPad2_(local.getUTCDate());
}

/**
 * Parsea 'yyyy-MM-dd' o 'yyyy-MM-ddTHH:mm' (hora SV) → { ms, fecha, soloFecha } o null.
 * `ms` es el instante UTC equivalente (SV = UTC-6, fijo).
 */
function sicapParseFechaHoraSv_(raw) {
  var s = String(raw || '').trim();
  var mFechaHora = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(s);
  var mSoloFecha = /^(\d{4}-\d{2}-\d{2})$/.exec(s);
  var fecha, h, mi, soloFecha;
  if (mFechaHora) {
    fecha = mFechaHora[1];
    h = Number(mFechaHora[2]);
    mi = Number(mFechaHora[3]);
    soloFecha = false;
  } else if (mSoloFecha) {
    fecha = mSoloFecha[1];
    h = 0;
    mi = 0;
    soloFecha = true;
  } else {
    return null;
  }
  if (!sicapFechaValida_(fecha)) return null;
  if (h > 23 || mi > 59) return null;
  var p = fecha.split('-');
  var utcMs = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), h, mi, 0) + SICAP_SV_OFFSET_MIN_ * 60000;
  return { ms: utcMs, fecha: fecha, soloFecha: soloFecha };
}

/* ───────────────────────── Validación de entrada ───────────────────────── */

/** @mtps.gob.sv, exactamente en minúsculas. */
function sicapAgenteEmailValido_(raw) {
  var email = String(raw || '').trim();
  if (!email) return false;
  if (email !== email.toLowerCase()) return false;
  return /^[^\s@]+@mtps\.gob\.sv$/.test(email);
}

/* ───────────────────────── Teléfono (puro; porta telefonoFmtCc.ts) ───────────────────────── */

function sicapSoloDigitos_(raw) {
  return String(raw || '').replace(/\D/g, '');
}

/** Quita el prefijo de planta 50300; null si no aplica, '' si el número era solo 50300. */
function sicapStripTroncalIntl_(digits) {
  var d = String(digits || '');
  if (d === SICAP_TRONCAL_INTL_SV_) return '';
  if (d.indexOf(SICAP_TRONCAL_INTL_SV_) === 0 && d.length > SICAP_TRONCAL_INTL_SV_.length) {
    return d.slice(SICAP_TRONCAL_INTL_SV_.length);
  }
  return null;
}

function sicapAnalizarTelefono_(raw) {
  var trimmed = String(raw || '').trim();
  var digits = sicapSoloDigitos_(trimmed);

  var trasTroncal = sicapStripTroncalIntl_(digits);
  if (trasTroncal !== null) {
    digits = trasTroncal;
    if (!digits || digits.length < 8) {
      return { tipo: 'INVALIDO', digits: digits, local8: digits.slice(-8) };
    }
    return { tipo: 'INTERNACIONAL', digits: digits, local8: digits.slice(-8) };
  }

  if (digits.length < 7) {
    return { tipo: 'INVALIDO', digits: digits, local8: digits.slice(-8) };
  }

  // E.164 SV: 503 + 8 nacionales (no 50300…)
  if (digits.indexOf('503') === 0 && digits.indexOf('50300') !== 0 && digits.length >= 11) {
    return { tipo: 'LOCAL_503', digits: digits, local8: digits.slice(-8) };
  }

  if (digits.length === 8) {
    return { tipo: 'LOCAL_SV', digits: digits, local8: digits };
  }

  if (digits.length < 8) {
    return { tipo: 'INVALIDO', digits: digits, local8: digits };
  }

  return { tipo: 'INTERNACIONAL', digits: digits, local8: digits.slice(-8) };
}

/** Últimos 8 si es SV; dígitos completos si internacional (mismo contrato que normalizarTelefonoCc). */
function sicapNormalizarTelefono_(raw) {
  var a = sicapAnalizarTelefono_(raw);
  if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') return a.local8;
  return a.digits;
}

/** Variantes de comparación: [8 dígitos SV, crudo (solo dígitos del input), 503+8d]. */
function sicapVariantesTelefono_(raw) {
  var a = sicapAnalizarTelefono_(raw);
  var set = {};
  var crudo = sicapSoloDigitos_(raw);
  if (crudo) set[crudo] = true;
  if (a.local8 && a.local8.length === 8) {
    set[a.local8] = true;
    set['503' + a.local8] = true;
  }
  if (a.digits) set[a.digits] = true;
  return Object.keys(set);
}

/** Compara el teléfono normalizado del filtro contra telefonoLlamada (texto crudo, sin normalizar). */
function sicapTelefonoCoincide_(telefonoFiltroRaw, telefonoLlamadaCrudo) {
  if (!telefonoFiltroRaw) return false;
  var crudoLlamada = sicapSoloDigitos_(telefonoLlamadaCrudo);
  if (!crudoLlamada) return false;
  var variantes = sicapVariantesTelefono_(telefonoFiltroRaw);
  for (var i = 0; i < variantes.length; i++) {
    if (variantes[i] === crudoLlamada) return true;
  }
  return false;
}

function sicapMaskTelefono_(raw) {
  var digits = sicapSoloDigitos_(raw);
  if (digits.length < 4) return null;
  return '****' + digits.slice(-4);
}

/* ───────────────────────── Correo (puro; porta identidadCorreoCc.ts) ───────────────────────── */

function sicapNormalizarCorreo_(raw) {
  return String(raw || '').trim().toLowerCase();
}

function sicapCorreoValido_(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sicapNormalizarCorreo_(raw));
}

function sicapHash8Correo_(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  }
  var hex = h.toString(16);
  while (hex.length < 8) hex = '0' + hex;
  return hex.slice(0, 8).toUpperCase();
}

/** KEY_ATUS 'MAIL-correo' (o compacto+hash si excede 48 chars). Mismo contrato que construirKeyMail. */
function sicapConstruirKeyMail_(correo) {
  var email = sicapNormalizarCorreo_(correo);
  if (!sicapCorreoValido_(email) || email.indexOf('/') !== -1) return null;
  var full = ('MAIL-' + email).toUpperCase();
  if (full.length <= SICAP_KEY_ATUS_MAX_) return full;
  var compact = email.replace(/[^a-z0-9]/g, '').toUpperCase();
  var h = sicapHash8Correo_(email);
  var room = SICAP_KEY_ATUS_MAX_ - 'MAIL-'.length - h.length;
  if (room < 1) room = 1;
  return 'MAIL-' + compact.slice(0, room) + h;
}

/** Compara trim().toLowerCase() contra datosExtra.correoUsuario, correoRemitenteNotify y keyAtus MAIL-. */
function sicapCorreoCoincide_(correoFiltroRaw, gestion) {
  var filtro = sicapNormalizarCorreo_(correoFiltroRaw);
  if (!filtro) return false;
  var g = gestion || {};
  var candidatos = [];
  if (g.datosExtra && g.datosExtra.correoUsuario) candidatos.push(g.datosExtra.correoUsuario);
  if (g.correoRemitenteNotify) candidatos.push(g.correoRemitenteNotify);
  for (var i = 0; i < candidatos.length; i++) {
    if (sicapNormalizarCorreo_(candidatos[i]) === filtro) return true;
  }
  var keyFiltro = sicapConstruirKeyMail_(filtro);
  if (keyFiltro && g.keyAtus && String(g.keyAtus).toUpperCase() === keyFiltro) return true;
  return false;
}

function sicapMaskCorreo_(raw) {
  var email = sicapNormalizarCorreo_(raw);
  if (!email || email.indexOf('@') === -1) return null;
  var partes = email.split('@');
  var usuario = partes[0] || '';
  var dominio = partes[1] || '';
  var dominioPartes = dominio.split('.');
  var dominioNombre = dominioPartes[0] || '';
  var tld = dominioPartes.length > 1 ? dominioPartes.slice(1).join('.') : 'test';
  var u0 = usuario.charAt(0) || 'c';
  var d0 = dominioNombre.charAt(0) || 'd';
  return u0 + '***@' + d0 + '***.' + tld;
}

/* ───────────────────────── Firestore (REST; reusa primitivas de Firestore.js) ───────────────────────── */

function sicapFsUrlRunQuery_() {
  return (
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents:runQuery'
  );
}

/** gestiones: origen=CALLCENTER AND agenteEmail=X AND registradoEn en [desdeIso, hastaIso). */
function sicapFsQueryGestiones_(agenteEmail, desdeIso, hastaIso, limiteFilas) {
  var body = {
    structuredQuery: {
      from: [{ collectionId: 'gestiones' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'origen' }, op: 'EQUAL', value: { stringValue: 'CALLCENTER' } } },
            {
              fieldFilter: {
                field: { fieldPath: 'agenteEmail' },
                op: 'EQUAL',
                value: { stringValue: agenteEmail },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'registradoEn' },
                op: 'GREATER_THAN_OR_EQUAL',
                value: { stringValue: desdeIso },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'registradoEn' },
                op: 'LESS_THAN',
                value: { stringValue: hastaIso },
              },
            },
          ],
        },
      },
      orderBy: [{ field: { fieldPath: 'registradoEn' }, direction: 'ASCENDING' }],
      limit: limiteFilas,
    },
  };
  var parsed = _siacFsFetch_(sicapFsUrlRunQuery_(), { method: 'post', payload: body });
  var out = [];
  if (!parsed || !parsed.length) return out;
  for (var i = 0; i < parsed.length; i++) {
    var item = parsed[i];
    if (!item.document || !item.document.fields) continue;
    var data = _siacFsFromFields_(item.document.fields);
    var name = String(item.document.name || '');
    data.gestionId = data.gestionId || name.split('/').pop();
    out.push(data);
  }
  return out;
}

/** ccLlamadasDia.gestionId → extension, en lotes de 30 (límite del operador IN de Firestore). */
function sicapFsExtensionesPorGestionIds_(gestionIds) {
  var mapa = {};
  var ids = (gestionIds || []).filter(function (id) {
    return !!id;
  });
  if (!ids.length) return mapa;
  var chunkSize = 30;
  for (var i = 0; i < ids.length; i += chunkSize) {
    var slice = ids.slice(i, i + chunkSize);
    var body = {
      structuredQuery: {
        from: [{ collectionId: 'ccLlamadasDia' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'gestionId' },
            op: 'IN',
            value: {
              arrayValue: {
                values: slice.map(function (id) {
                  return { stringValue: id };
                }),
              },
            },
          },
        },
        limit: slice.length * 4,
      },
    };
    try {
      var parsed = _siacFsFetch_(sicapFsUrlRunQuery_(), { method: 'post', payload: body });
      if (parsed && parsed.length) {
        for (var j = 0; j < parsed.length; j++) {
          var item = parsed[j];
          if (!item.document || !item.document.fields) continue;
          var data = _siacFsFromFields_(item.document.fields);
          if (data.gestionId && !mapa[data.gestionId]) mapa[data.gestionId] = String(data.extension || '');
        }
      }
    } catch (ignoreErr) {
      // Si falla el lote de extensiones, se omiten (nunca se bloquea la consulta de gestiones).
    }
  }
  return mapa;
}

/**
 * ccMonitoreoCalidad: agenteEmail=X AND fechaEvento en [desdeEvento, hastaEvento], AMBOS
 * extremos inclusive (fechaEvento se guarda como string 'YYYY-MM-DD', no como timestamp:
 * comparación lexicográfica = comparación cronológica, sin el desfase de día UTC/SV).
 * SOLO LECTURA: esta consulta nunca escribe en ccMonitoreoCalidad.
 */
function sicapFsQueryFoliosMq_(agenteEmail, desdeEvento, hastaEvento, limiteFilas) {
  var body = {
    structuredQuery: {
      from: [{ collectionId: 'ccMonitoreoCalidad' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'agenteEmail' },
                op: 'EQUAL',
                value: { stringValue: agenteEmail },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'fechaEvento' },
                op: 'GREATER_THAN_OR_EQUAL',
                value: { stringValue: desdeEvento },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'fechaEvento' },
                op: 'LESS_THAN_OR_EQUAL',
                value: { stringValue: hastaEvento },
              },
            },
          ],
        },
      },
      orderBy: [{ field: { fieldPath: 'fechaEvento' }, direction: 'ASCENDING' }],
      limit: limiteFilas,
    },
  };
  var parsed = _siacFsFetch_(sicapFsUrlRunQuery_(), { method: 'post', payload: body });
  var out = [];
  if (!parsed || !parsed.length) return out;
  for (var i = 0; i < parsed.length; i++) {
    var item = parsed[i];
    if (!item.document || !item.document.fields) continue;
    out.push(_siacFsFromFields_(item.document.fields));
  }
  return out;
}

/* ───────────────────────── MARCAS_SIAC (horaIngreso de PRIMER_ACCESO) ───────────────────────── */

/** Lee (sin escribir) la fila PRIMER_ACCESO de MARCAS_SIAC para fecha+email; null si no existe. */
function sicapHoraIngresoSv_(fecha, email) {
  var ssId = String(PropertiesService.getScriptProperties().getProperty('SICAP_ASISTENCIA_SS_ID') || '').trim();
  if (!ssId) return null;
  var mail = sicapNormalizarCorreo_(email);
  var sh;
  try {
    sh = SpreadsheetApp.openById(ssId).getSheetByName(SICAP_MARCAS_HOJA_);
  } catch (errOpen) {
    return null;
  }
  if (!sh) return null;
  var last = sh.getLastRow();
  if (last < 1) return null;
  // B=fecha, C=email, D=timestampIso, E=evento (mismo orden que marcarPrimerAccesoSiac_).
  var vals = sh.getRange(1, 2, last, 4).getValues();
  for (var i = vals.length - 1; i >= 0; i--) {
    var f = vals[i][0];
    var fStr =
      f instanceof Date ? Utilities.formatDate(f, SICAP_MARCAS_TZ_, 'yyyy-MM-dd') : String(f || '').trim();
    var evento = String(vals[i][3] || '').trim();
    if (fStr === fecha && sicapNormalizarCorreo_(vals[i][1]) === mail && evento === 'PRIMER_ACCESO') {
      var tsRaw = vals[i][2];
      var tsIso = tsRaw instanceof Date ? tsRaw.toISOString() : String(tsRaw || '').trim();
      if (!tsIso) return null;
      var ms = Date.parse(tsIso);
      if (!isFinite(ms)) return null;
      return sicapIsoSv_(ms);
    }
  }
  return null;
}

/* ───────────────────────── Salida (máscaras + exclusión de PII libre) ───────────────────────── */

/** Nunca incluye DUI, texto libre, nombre del ciudadano ni IDs de Sheet. */
function sicapSalidaGestion_(g, extensiones) {
  var correoOrigen = (g.datosExtra && g.datosExtra.correoUsuario) || g.correoRemitenteNotify || '';
  return {
    gestionId: g.gestionId || '',
    fechaHoraSv: sicapIsoSv_(Date.parse(g.registradoEn)),
    canal: g.canal || '',
    subcanal: g.subcanal || '',
    tipoServicio: g.tipoServicio || '',
    estado: g.estado || '',
    callId: g.callId || '',
    extension: (extensiones && extensiones[g.gestionId]) || '',
    telefonoEnmascarado: sicapMaskTelefono_(g.telefonoLlamada),
    correoEnmascarado: sicapMaskCorreo_(correoOrigen),
  };
}

/**
 * referenciaEnmascarada de un folio de monitoreo de calidad: teléfono normalizado y
 * enmascarado (si hay `telefono`), o correo enmascarado (si hay `correoContacto`). Si el
 * registro es esquema v1_legacy (sin canalContacto/telefono/correoContacto separados), usa el
 * campo `llamadaRef` legado, distinguiendo correo de teléfono por la presencia de '@'. Null si
 * no hay ninguna referencia.
 */
function sicapFolioMqReferenciaEnmascarada_(d) {
  var telefono = d.telefono ? String(d.telefono).trim() : '';
  if (telefono) {
    var maskedTel = sicapMaskTelefono_(sicapNormalizarTelefono_(telefono));
    if (maskedTel) return maskedTel;
  }
  var correo = d.correoContacto ? String(d.correoContacto).trim() : '';
  if (correo) {
    var maskedCorreo = sicapMaskCorreo_(correo);
    if (maskedCorreo) return maskedCorreo;
  }
  var legado = d.llamadaRef ? String(d.llamadaRef).trim() : '';
  if (legado) {
    if (legado.indexOf('@') !== -1) {
      var maskedLegadoCorreo = sicapMaskCorreo_(legado);
      if (maskedLegadoCorreo) return maskedLegadoCorreo;
    } else {
      var maskedLegadoTel = sicapMaskTelefono_(sicapNormalizarTelefono_(legado));
      if (maskedLegadoTel) return maskedLegadoTel;
    }
  }
  return null;
}

/**
 * Salida de UN folio de ccMonitoreoCalidad para SICAP. SOLO estos campos — nunca texto libre
 * (hechoObservado/evidencia/impacto/comentario/asuntoCorreo), nunca items/banderasRojas/
 * erroresCriticos. Esquema v1_legacy: devuelve null en cualquier campo que falte en el
 * documento (no inventa valores por defecto).
 */
function sicapFolioMqSalida_(d) {
  var g = d || {};
  return {
    folio: g.folio ? String(g.folio) : null,
    fechaEvento: g.fechaEvento ? String(g.fechaEvento) : null,
    fechaEvaluacion: g.fecha ? String(g.fecha) : null,
    evaluadorEmail: g.evaluadorEmail ? String(g.evaluadorEmail) : null,
    canal: g.canal ? String(g.canal) : null,
    referenciaEnmascarada: sicapFolioMqReferenciaEnmascarada_(g),
    tipoInteraccion: g.tipoInteraccion ? String(g.tipoInteraccion) : null,
    resultadoInteraccion: g.resultadoInteraccion ? String(g.resultadoInteraccion) : null,
    puntaje: typeof g.score === 'number' ? g.score : null,
    aprobado: typeof g.aprobado === 'boolean' ? g.aprobado : null,
    incumplimientoCritico: typeof g.incumplimientoCritico === 'boolean' ? g.incumplimientoCritico : null,
  };
}

/* ───────────────────────── Handlers (una ruta propia cada uno) ───────────────────────── */

/** {token, agenteEmail, fecha:'yyyy-MM-dd', telefono?, correo?} */
function handleConsultaSupervisionSicapPost_(body) {
  var b = body || {};
  assertSicapServiceToken_(b.token);
  sicapLimitarTasa_(b.token);

  var agenteEmail = String(b.agenteEmail || '').trim();
  if (!sicapAgenteEmailValido_(agenteEmail)) {
    throw new Error('VALIDACION: agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas.');
  }
  var fecha = String(b.fecha || '').trim();
  if (!sicapFechaValida_(fecha)) {
    throw new Error('VALIDACION: fecha inválida; use yyyy-MM-dd.');
  }

  var rango = sicapRangoDiaSvUtc_(fecha);
  var docs = sicapFsQueryGestiones_(agenteEmail, rango.desdeIso, rango.hastaIso, 2000);

  var telefonoFiltro = b.telefono ? String(b.telefono).trim() : '';
  var correoFiltro = b.correo ? String(b.correo).trim() : '';

  var filtrados = docs;
  if (telefonoFiltro) {
    filtrados = filtrados.filter(function (g) {
      return sicapTelefonoCoincide_(telefonoFiltro, g.telefonoLlamada);
    });
  }
  if (correoFiltro) {
    filtrados = filtrados.filter(function (g) {
      return sicapCorreoCoincide_(correoFiltro, g);
    });
  }

  var extensiones = sicapFsExtensionesPorGestionIds_(
    filtrados.map(function (g) {
      return g.gestionId;
    })
  );

  var gestiones = filtrados.map(function (g) {
    return sicapSalidaGestion_(g, extensiones);
  });

  var horaIngreso = sicapHoraIngresoSv_(fecha, agenteEmail);

  sicapBitacoraAgregar_('consultaSupervisionSicap', agenteEmail, gestiones.length);

  return {
    ok: true,
    agenteEmail: agenteEmail,
    fecha: fecha,
    horaIngreso: horaIngreso,
    gestiones: gestiones,
  };
}

/**
 * {token, desdeSv, hastaSv, agenteEmail}. 'unidad' no se soporta: users/{uid} solo tiene
 * unidadIds (arreglo), sin un campo escalar claro de "unidad del agente" — ver docs.
 */
function handleConsultaSupervisionRangoSicapPost_(body) {
  var b = body || {};
  assertSicapServiceToken_(b.token);
  sicapLimitarTasa_(b.token);

  if (!b.agenteEmail) {
    throw new Error(
      'VALIDACION: agenteEmail es requerido (unidad no soportado en esta versión; ver gas/docs/API-SUPERVISION-SICAP.md).'
    );
  }
  var agenteEmail = String(b.agenteEmail || '').trim();
  if (!sicapAgenteEmailValido_(agenteEmail)) {
    throw new Error('VALIDACION: agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas.');
  }

  var desde = sicapParseFechaHoraSv_(b.desdeSv);
  var hasta = sicapParseFechaHoraSv_(b.hastaSv);
  if (!desde || !hasta) {
    throw new Error("VALIDACION: desdeSv/hastaSv inválidos; use yyyy-MM-dd o yyyy-MM-dd'T'HH:mm.");
  }

  var desdeMs = desde.ms;
  // hastaSv solo-fecha incluye el día completo (hasta el siguiente 06:00 UTC, exclusivo).
  var hastaMs = hasta.soloFecha ? hasta.ms + 86400000 : hasta.ms;
  if (hastaMs <= desdeMs) {
    throw new Error('VALIDACION: hastaSv debe ser posterior a desdeSv.');
  }
  var dias = Math.ceil((hastaMs - desdeMs) / 86400000);
  if (dias > SICAP_RANGO_DIAS_MAX_) {
    throw new Error('VALIDACION: rango máximo ' + SICAP_RANGO_DIAS_MAX_ + ' días.');
  }

  var desdeIso = new Date(desdeMs).toISOString();
  var hastaIso = new Date(hastaMs).toISOString();

  var docs = sicapFsQueryGestiones_(agenteEmail, desdeIso, hastaIso, SICAP_RANGO_GESTIONES_MAX_ + 1);
  var truncado = docs.length > SICAP_RANGO_GESTIONES_MAX_;
  if (truncado) docs = docs.slice(0, SICAP_RANGO_GESTIONES_MAX_);

  var extensiones = sicapFsExtensionesPorGestionIds_(
    docs.map(function (g) {
      return g.gestionId;
    })
  );

  var porDia = {};
  for (var i = 0; i < docs.length; i++) {
    var g = docs[i];
    var ms = Date.parse(g.registradoEn);
    var fechaSvDia = sicapFechaSvDeMs_(ms);
    if (!porDia[fechaSvDia]) porDia[fechaSvDia] = [];
    porDia[fechaSvDia].push(sicapSalidaGestion_(g, extensiones));
  }

  var fechasOrdenadas = Object.keys(porDia).sort();
  var diasOut = fechasOrdenadas.map(function (fecha) {
    return {
      fecha: fecha,
      horaIngreso: sicapHoraIngresoSv_(fecha, agenteEmail),
      gestiones: porDia[fecha],
    };
  });

  sicapBitacoraAgregar_('consultaSupervisionRangoSicap', agenteEmail, docs.length);

  return {
    ok: true,
    agenteEmail: agenteEmail,
    desdeSv: String(b.desdeSv || ''),
    hastaSv: String(b.hastaSv || ''),
    truncado: truncado,
    dias: diasOut,
  };
}

/**
 * {token, agenteEmail, desdeEvento:'yyyy-MM-dd', hastaEvento:'yyyy-MM-dd'}. SOLO LECTURA:
 * nunca escribe en ccMonitoreoCalidad. Tope 31 días / 500 registros (truncado:true). No
 * devuelve texto libre ni listas de hallazgos — ver gas/docs/API-SUPERVISION-SICAP.md.
 */
function handleConsultaFoliosMqSicapPost_(body) {
  var b = body || {};
  assertSicapServiceToken_(b.token);
  sicapLimitarTasa_(b.token);

  var agenteEmail = String(b.agenteEmail || '').trim();
  if (!sicapAgenteEmailValido_(agenteEmail)) {
    throw new Error('VALIDACION: agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas.');
  }

  var desdeEvento = String(b.desdeEvento || '').trim();
  var hastaEvento = String(b.hastaEvento || '').trim();
  if (!sicapFechaValida_(desdeEvento) || !sicapFechaValida_(hastaEvento)) {
    throw new Error('VALIDACION: desdeEvento/hastaEvento inválidos; use yyyy-MM-dd.');
  }
  var dias = sicapDiasEntreFechasInclusive_(desdeEvento, hastaEvento);
  if (dias < 1) {
    throw new Error('VALIDACION: hastaEvento debe ser igual o posterior a desdeEvento.');
  }
  if (dias > SICAP_RANGO_DIAS_MAX_) {
    throw new Error('VALIDACION: rango máximo ' + SICAP_RANGO_DIAS_MAX_ + ' días.');
  }

  var docs = sicapFsQueryFoliosMq_(agenteEmail, desdeEvento, hastaEvento, SICAP_RANGO_GESTIONES_MAX_ + 1);
  var truncado = docs.length > SICAP_RANGO_GESTIONES_MAX_;
  if (truncado) docs = docs.slice(0, SICAP_RANGO_GESTIONES_MAX_);

  var folios = docs.map(sicapFolioMqSalida_);

  sicapBitacoraAgregar_('consultaFoliosMqSicap', agenteEmail, folios.length);

  return {
    ok: true,
    agenteEmail: agenteEmail,
    desdeEvento: desdeEvento,
    hastaEvento: hastaEvento,
    truncado: truncado,
    folios: folios,
  };
}

/* ───────────────────────── Puente con doPost (WebApi.js) ───────────────────────── */

/**
 * Ejecuta `handler(body)` y responde SIEMPRE JSON por ContentService dentro de try/catch.
 * Cualquier fallo de auth (o no previsto) colapsa a {ok:false,error:'No autorizado'}.
 * Errores de validación/límite (prefijo VALIDACION:/LIMITE:) devuelven un mensaje puntual,
 * sin datos sensibles.
 */
function sicapResponderPost_(handler, body) {
  try {
    var out = handler(body);
    return siacWebJson_(out);
  } catch (err) {
    return siacWebJson_(sicapErrorRespuesta_(err));
  }
}

/**
 * `codigo` es estable para que el llamador (SICAP) pueda ramificar sin parsear el texto de
 * `error` (que es para humanos y puede cambiar de redacción). No reemplaza ni debilita el
 * colapso a 'No autorizado' en fallos de auth/no previstos: ese texto de error no cambia.
 */
function sicapErrorRespuesta_(err) {
  var m = String((err && err.message) || err || '');
  if (m.indexOf('VALIDACION:') === 0) {
    return { ok: false, codigo: 'VALIDACION', error: m.slice('VALIDACION:'.length).trim() };
  }
  if (m.indexOf('LIMITE:') === 0) {
    return { ok: false, codigo: 'LIMITE', error: m.slice('LIMITE:'.length).trim() };
  }
  return { ok: false, codigo: 'NO_AUTORIZADO', error: 'No autorizado' };
}
