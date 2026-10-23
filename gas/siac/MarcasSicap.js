/**
 * SIAC → SICAP: marcas en MARCAS_SIAC (inicio y cierre de labores Call Center).
 *
 * Acción Web App: ?page=api&action=marcarPrimerAcceso&idToken=<Firebase ID token>&callback=cb
 * Acción Web App: ?page=api&action=marcarCierreSesion&idToken=<Firebase ID token>&callback=cb
 *   CIERRE_SESION no deduplica por día. Su timestamp lleva offset America/El_Salvador
 *   (yyyy-MM-dd'T'HH:mm:ssXXX) y se guarda como texto plano (formato @), para que
 *   Sheets no lo coercione a Date (eso pierde el offset y se ve como Z).
 *   PRIMER_ACCESO sigue en UTC (toISOString / Z).
 * NO usan el token compartido (SIAC_API_TOKEN / VITE_SIAC_BUZONES_TOKEN):
 * la identidad sale del ID token de Firebase Auth, verificado en el servidor.
 *
 * Verificación: Identity Toolkit accounts:lookup (no RS256 local), porque GAS
 * no ofrece verificación de firmas RSA (Utilities solo firma: computeRsaSha256Signature)
 * y parsear X.509/ASN.1 + RSA con BigInt a mano sería frágil. accounts:lookup
 * rechaza tokens con firma inválida, expirados o de otro proyecto. Además se
 * revisan localmente aud/iss/exp del payload (defensa en profundidad).
 *
 * Script Properties (nunca hardcodear IDs en el código):
 *   SICAP_ASISTENCIA_SS_ID   — ID del Sheet SCIAMT_ASISTENCIA_DEV (hoja MARCAS_SIAC)
 *   FIREBASE_WEB_API_KEY     — apiKey web del proyecto Firebase (mtpssv)
 *   FIREBASE_PROJECT_ID      — opcional; por defecto 'mtpssv'
 *
 * Configurar UNA vez en el editor:
 *   configurarSicapAsistenciaSsId('sheetId')
 *   configurarFirebaseWebApiKeySiac('AIza…')
 */

var SICAP_MARCAS_HOJA_ = 'MARCAS_SIAC';
var SICAP_MARCAS_TZ_ = 'America/El_Salvador';
var SICAP_MAIL_DOMAIN_ = '@mtps.gob.sv';

function siacFirebaseProjectId_() {
  var p = String(PropertiesService.getScriptProperties().getProperty('FIREBASE_PROJECT_ID') || '').trim();
  return p || 'mtpssv';
}

var siacUltimaIdentidad_ = null;

function siacRecordarIdentidad_(email, uid) {
  siacUltimaIdentidad_ = {
    email: String(email || '').trim().toLowerCase(),
    uid: String(uid || ''),
  };
  return siacUltimaIdentidad_.email;
}

function siacIdentidadVerificada_() {
  return siacUltimaIdentidad_;
}

/** Decodifica el payload de un JWT (sin verificar firma). */
function siacJwtPayload_(jwt) {
  var parts = String(jwt || '').split('.');
  if (parts.length !== 3) throw new Error('ID token mal formado.');
  var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  var txt = Utilities.newBlob(Utilities.base64Decode(b64)).getDataAsString();
  return JSON.parse(txt);
}

/**
 * Verifica el ID token de Firebase y devuelve el email institucional.
 * @throws {Error}
 */
function verificarFirebaseIdTokenSiac_(idToken) {
  var tok = String(idToken || '').trim();
  if (!tok) throw new Error('Falta idToken.');

  var projectId = siacFirebaseProjectId_();
  var claims = siacJwtPayload_(tok);
  var nowSec = Math.floor(Date.now() / 1000);
  if (claims.aud !== projectId) throw new Error('ID token: aud inválido.');
  if (claims.iss !== 'https://securetoken.google.com/' + projectId) {
    throw new Error('ID token: iss inválido.');
  }
  if (!claims.exp || Number(claims.exp) <= nowSec) throw new Error('ID token expirado.');
  if (claims.iat && Number(claims.iat) > nowSec + 300) throw new Error('ID token: iat futuro.');
  if (!claims.sub) throw new Error('ID token: sin sub.');

  var cacheKey = '';
  try {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, tok);
    var hex = '';
    var di;
    for (di = 0; di < digest.length; di++) {
      var b = digest[di] & 255;
      hex += (b < 16 ? '0' : '') + b.toString(16);
    }
    cacheKey = 'siacIdTok:' + hex;
    var cached = CacheService.getScriptCache().get(cacheKey);
    if (cached && cached.charAt(0) === '{') {
      var previa = JSON.parse(cached);
      if (previa && previa.email && previa.uid) {
        siacRecordarIdentidad_(previa.email, previa.uid);
        return String(previa.email);
      }
    }
  } catch (ignoreCache) {
    cacheKey = '';
  }

  var apiKey = String(
    PropertiesService.getScriptProperties().getProperty('FIREBASE_WEB_API_KEY') || ''
  ).trim();
  if (!apiKey) throw new Error('Configure FIREBASE_WEB_API_KEY en Script Properties.');

  var resp = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey),
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken: tok }),
      muteHttpExceptions: true
    }
  );
  if (resp.getResponseCode() !== 200) throw new Error('ID token rechazado por Firebase.');
  var data = JSON.parse(resp.getContentText() || '{}');
  var u = data.users && data.users[0];
  if (!u || u.localId !== claims.sub) throw new Error('ID token: usuario no coincide.');
  if (u.disabled === true) throw new Error('Usuario deshabilitado.');

  var email = String(u.email || '').trim().toLowerCase();
  if (!email || email.slice(-SICAP_MAIL_DOMAIN_.length) !== SICAP_MAIL_DOMAIN_) {
    throw new Error('Solo cuentas ' + SICAP_MAIL_DOMAIN_);
  }
  // accounts:lookup usa emailVerified (boolean); el JWT trae email_verified
  if (u.emailVerified !== true && claims.email_verified !== true) {
    throw new Error('Email no verificado.');
  }
  siacRecordarIdentidad_(email, claims.sub);
  if (cacheKey && claims.exp && Number(claims.exp) > Math.floor(Date.now() / 1000) + 90) {
    try {
      CacheService.getScriptCache().put(
        cacheKey,
        JSON.stringify({ email: email, uid: String(claims.sub) }),
        300
      );
    } catch (ignorePut) {}
  }
  return email;
}

/**
 * Registra PRIMER_ACCESO en MARCAS_SIAC (idempotente por fecha+email).
 * Columnas: id, fecha, email, timestampIso, evento, origen, procesado, obs1, obs2
 */
function marcarPrimerAccesoSiac_(email) {
  var ssId = String(
    PropertiesService.getScriptProperties().getProperty('SICAP_ASISTENCIA_SS_ID') || ''
  ).trim();
  if (!ssId) throw new Error('Configure SICAP_ASISTENCIA_SS_ID en Script Properties.');

  var fecha = Utilities.formatDate(new Date(), SICAP_MARCAS_TZ_, 'yyyy-MM-dd');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Ocupado, reintente.');
  try {
    var sh = SpreadsheetApp.openById(ssId).getSheetByName(SICAP_MARCAS_HOJA_);
    if (!sh) throw new Error('No existe la hoja ' + SICAP_MARCAS_HOJA_ + '.');

    var last = sh.getLastRow();
    if (last >= 1) {
      // B=fecha, C=email (si fila 1 es encabezado no coincidirá con yyyy-MM-dd)
      var vals = sh.getRange(1, 2, last, 3).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        var f = vals[i][0];
        var fStr =
          f instanceof Date
            ? Utilities.formatDate(f, SICAP_MARCAS_TZ_, 'yyyy-MM-dd')
            : String(f || '').trim();
        if (fStr === fecha && String(vals[i][1] || '').trim().toLowerCase() === email) {
          return { success: true, duplicado: true, fecha: fecha, email: email };
        }
      }
    }
    sh.appendRow([
      Utilities.getUuid(),
      fecha,
      email,
      new Date().toISOString(),
      'PRIMER_ACCESO',
      'SIAC',
      false,
      '',
      ''
    ]);
    SpreadsheetApp.flush();
    return { success: true, duplicado: false, fecha: fecha, email: email };
  } finally {
    lock.releaseLock();
  }
}

/** Handler de la acción Web API; siempre objeto JSON-serializable. */
function handleMarcarPrimerAccesoApi_(e) {
  try {
    var idToken = (e && e.parameter && e.parameter.idToken) || '';
    var email = verificarFirebaseIdTokenSiac_(idToken);
    return marcarPrimerAccesoSiac_(email);
  } catch (err) {
    return {
      success: false,
      message: typeof mensajePublicoApi_ === 'function' ? mensajePublicoApi_(err) : 'No autorizado'
    };
  }
}

/**
 * Registra CIERRE_SESION en MARCAS_SIAC. Sin dedupe: cada cierre intencional es una fila.
 * Columnas (mismo orden que PRIMER_ACCESO): id, fecha, email, timestampIso, evento, origen, procesado, obs1, obs2
 * timestampIso (columna D): texto plano con hora America/El_Salvador y offset
 * (yyyy-MM-dd'T'HH:mm:ssXXX), p.ej. 2026-10-15T16:04:35-06:00. No es un Date de Sheets.
 * La respuesta JSON devuelve esa misma cadena en ts_servidor.
 */
function marcarCierreSesionSiac_(email) {
  var mail = String(email || '').trim().toLowerCase();
  if (!mail) throw new Error('Email vacío.');

  var ssId = String(
    PropertiesService.getScriptProperties().getProperty('SICAP_ASISTENCIA_SS_ID') || ''
  ).trim();
  if (!ssId) throw new Error('Configure SICAP_ASISTENCIA_SS_ID en Script Properties.');

  var ahora = new Date();
  var fecha = Utilities.formatDate(ahora, SICAP_MARCAS_TZ_, 'yyyy-MM-dd');
  var ts = Utilities.formatDate(ahora, SICAP_MARCAS_TZ_, "yyyy-MM-dd'T'HH:mm:ssXXX");

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Ocupado, reintente.');
  try {
    var sh = SpreadsheetApp.openById(ssId).getSheetByName(SICAP_MARCAS_HOJA_);
    if (!sh) throw new Error('No existe la hoja ' + SICAP_MARCAS_HOJA_ + '.');

    // La columna timestampIso va vacía en el append: si el ISO entra en appendRow,
    // Sheets lo parsea a Date y el offset -06:00 se pierde (la celda se ve como Z).
    sh.appendRow([
      Utilities.getUuid(),
      fecha,
      mail,
      '',
      'CIERRE_SESION',
      'SIAC',
      false,
      '',
      ''
    ]);
    var celdaTs = sh.getRange(sh.getLastRow(), 4);
    celdaTs.setNumberFormat('@');
    SpreadsheetApp.flush();
    celdaTs.setValue(ts);
    SpreadsheetApp.flush();
    return {
      success: true,
      fecha: fecha,
      email: mail,
      evento: 'CIERRE_SESION',
      ts_servidor: ts
    };
  } finally {
    lock.releaseLock();
  }
}

/** Handler Web API de cierre; siempre objeto JSON-serializable. */
function handleMarcarCierreSesionApi_(e) {
  try {
    var idToken = (e && e.parameter && e.parameter.idToken) || '';
    var email = verificarFirebaseIdTokenSiac_(idToken);
    return marcarCierreSesionSiac_(email);
  } catch (err) {
    return {
      success: false,
      message: typeof mensajePublicoApi_ === 'function' ? mensajePublicoApi_(err) : 'No autorizado'
    };
  }
}

/** Ejecutar UNA vez en el editor GAS. */
function configurarSicapAsistenciaSsId(spreadsheetId) {
  var val = String(spreadsheetId || '').trim();
  if (!val || val.length < 20) {
    return { success: false, message: 'ID de Sheet vacío o demasiado corto.' };
  }
  PropertiesService.getScriptProperties().setProperty('SICAP_ASISTENCIA_SS_ID', val);
  return {
    success: true,
    message: 'SICAP_ASISTENCIA_SS_ID guardado.',
    preview: val.slice(0, 6) + '…' + val.slice(-4)
  };
}

/** Ejecutar UNA vez (mismo valor que VITE_FIREBASE_API_KEY / apiKey del SDK web). */
function configurarFirebaseWebApiKeySiac(apiKey) {
  var val = String(apiKey || '').trim();
  if (!val || val.length < 20) {
    return { success: false, message: 'API key vacía o demasiado corta.' };
  }
  PropertiesService.getScriptProperties().setProperty('FIREBASE_WEB_API_KEY', val);
  return {
    success: true,
    message: 'FIREBASE_WEB_API_KEY guardada en Script Properties.',
    preview: val.slice(0, 4) + '…' + val.slice(-4)
  };
}
