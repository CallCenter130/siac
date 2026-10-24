/**
 * Identidad de la Web API, por fases.
 *
 * Script Property SIAC_AUTH_MODE = legacy | dual | strict.
 * Si no existe o no es uno de esos valores, el modo es dual.
 *
 *   legacy — solo el token estático (SIAC_API_TOKEN / SIAC_BUZONES_TOKEN).
 *   dual   — el token estático sigue siendo obligatorio en las acciones que ya
 *            lo pedían. Si llega un ID token de Firebase se verifica
 *            (accounts:lookup). Si no llega, se acepta y se anota el action.
 *            Un ID token presente pero inválido se rechaza.
 *            App Check se verifica (JWKS RS256) y, si falta o no cierra, solo
 *            se anota: en dual no corta el tráfico.
 *   strict — exige ID token válido y App Check válido, además del token estático.
 *            Si no hay FIREBASE_PROJECT_NUMBER, strict rechaza (no hay ancla).
 *
 * Cambiar el modo (editor GAS, misma implementación /exec, sin deployment nuevo):
 *   fijarAuthModeSiac('dual')
 *   fijarAuthModeSiac('strict')
 *   fijarAuthModeSiac('legacy')
 *   estadoAuthSiac()
 *   limpiarAuthAusentesSiac()
 *
 * App Check necesita el número de proyecto (no el project id mtpssv):
 *   configurarFirebaseProjectNumberSiac('123456789012')
 * Sin esa property la firma no se puede anclar a mtpssv: en dual se anota y
 * se deja pasar; en strict se rechaza.
 *
 * El ID token viaja en el query (JSONP) o en el cuerpo JSON (POST text/plain).
 * No usar cabeceras custom: el Web App no responde el preflight CORS.
 */

var SIAC_AUTH_AUSENTES_KEY_ = 'SIAC_AUTH_AUSENTES';

function siacAuthMode_() {
  var m = String(PropertiesService.getScriptProperties().getProperty('SIAC_AUTH_MODE') || '')
    .trim()
    .toLowerCase();
  if (m === 'legacy' || m === 'dual' || m === 'strict') return m;
  return 'dual';
}

function anotarAuthAusente_(falta, action) {
  var act = String(action || 'desconocida').substring(0, 48);
  var que = String(falta || 'idToken').substring(0, 32);
  console.log('[SIAC AUTH] falta ' + que + ' action=' + act + ' mode=' + siacAuthMode_());
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
    var ck = 'siacAuthAus:' + act + ':' + que;
    if (cache.get(ck)) return;
    cache.put(ck, '1', 600);
  } catch (ignoreCache) {
    cache = null;
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var arr = [];
    try {
      arr = JSON.parse(props.getProperty(SIAC_AUTH_AUSENTES_KEY_) || '[]');
    } catch (ignoreParse) {
      arr = [];
    }
    if (!Array.isArray(arr)) arr = [];
    arr.push({ t: new Date().toISOString(), action: act, falta: que });
    if (arr.length > 40) arr = arr.slice(arr.length - 40);
    var text = JSON.stringify(arr);
    if (text.length > 8000) text = JSON.stringify(arr.slice(-15));
    props.setProperty(SIAC_AUTH_AUSENTES_KEY_, text);
  } catch (ignoreProp) {
    console.log('[SIAC AUTH] no se pudo guardar el ausente');
  }
}

/**
 * @param {{parameter?: {idToken?: string, appCheckToken?: string}}} e
 * @param {string} action
 */
function exigirIdentidadSiac_(e, action) {
  var mode = siacAuthMode_();
  if (mode === 'legacy') return;
  var params = (e && e.parameter) || {};
  var idToken = String(params.idToken || '').trim();
  var appCheck = String(params.appCheckToken || params.appCheck || '').trim();
  var act = String(action || '');
  function exigirRolDespues_() {
    if (typeof exigirRolSiac_ === 'function') exigirRolSiac_(e, act);
  }

  if (!idToken) {
    anotarAuthAusente_('idToken', act);
    if (mode === 'strict') throw new Error('No autorizado');
  } else {
    try {
      verificarFirebaseIdTokenSiac_(idToken);
    } catch (idErr) {
      throw new Error('No autorizado');
    }
  }

  if (!appCheck) {
    anotarAuthAusente_('appCheck', act);
    if (mode === 'strict') throw new Error('No autorizado');
    exigirRolDespues_();
    return;
  }
  var ver = { ok: false, limite: true, motivo: 'verifier' };
  try {
    if (typeof verificarAppCheckTokenSiac_ === 'function') {
      ver = verificarAppCheckTokenSiac_(appCheck);
    }
  } catch (appErr) {
    ver = { ok: false, limite: true, motivo: 'verifier' };
  }
  if (ver.ok) {
    exigirRolDespues_();
    return;
  }
  anotarAuthAusente_('appCheck:' + String(ver.motivo || 'rechazo'), act);
  if (mode === 'strict') throw new Error('No autorizado');
  exigirRolDespues_();
}

/** Editor GAS. modo: legacy | dual | strict. */
function fijarAuthModeSiac(modo) {
  var m = String(modo || '')
    .trim()
    .toLowerCase();
  if (m !== 'legacy' && m !== 'dual' && m !== 'strict') {
    return { success: false, message: 'Use legacy, dual o strict.' };
  }
  PropertiesService.getScriptProperties().setProperty('SIAC_AUTH_MODE', m);
  return { success: true, mode: m, message: 'SIAC_AUTH_MODE=' + m };
}

/** Editor GAS. Número de proyecto Firebase (messagingSenderId), no el project id. */
function configurarFirebaseProjectNumberSiac(projectNumber) {
  var v = String(projectNumber || '').replace(/\D/g, '');
  if (v.length < 6) return { success: false, message: 'Número de proyecto inválido.' };
  PropertiesService.getScriptProperties().setProperty('FIREBASE_PROJECT_NUMBER', v);
  return { success: true, message: 'FIREBASE_PROJECT_NUMBER guardado.' };
}

/** Editor GAS. Borra la bitácora de llamadas sin ID token o sin App Check. */
function limpiarAuthAusentesSiac() {
  PropertiesService.getScriptProperties().deleteProperty(SIAC_AUTH_AUSENTES_KEY_);
  return { success: true, message: 'SIAC_AUTH_AUSENTES borrado.' };
}

/** Editor GAS. No imprime tokens ni la apiKey. */
function estadoAuthSiac() {
  var props = PropertiesService.getScriptProperties();
  var ausentes = [];
  try {
    ausentes = JSON.parse(props.getProperty(SIAC_AUTH_AUSENTES_KEY_) || '[]');
  } catch (ignore) {
    ausentes = [];
  }
  if (!Array.isArray(ausentes)) ausentes = [];
  var jwks = false;
  try {
    jwks = !!CacheService.getScriptCache().get('siacAppCheckJwks');
  } catch (ignoreJwks) {
    jwks = false;
  }
  var resultado = {
    success: true,
    mode: siacAuthMode_(),
    propertyDefinida: !!String(props.getProperty('SIAC_AUTH_MODE') || '').trim(),
    firebaseWebApiKey: !!String(props.getProperty('FIREBASE_WEB_API_KEY') || '').trim(),
    firebaseProjectNumber: !!siacAppCheckProjectNumber_(),
    appCheckJwksEnCache: jwks,
    ausentes: ausentes
  };
  // De 'ausentes' solo se imprime fecha/acción/lo-que-falta (ya es todo lo que guarda cada
  // entrada; ver anotarAuthAusente_): nunca tokens ni correos completos, aunque llegaran a
  // aparecer ahí en el futuro.
  console.log(
    '[SIAC AUTH] estadoAuthSiac: ' +
      JSON.stringify({
        success: resultado.success,
        mode: resultado.mode,
        propertyDefinida: resultado.propertyDefinida,
        firebaseWebApiKey: resultado.firebaseWebApiKey,
        firebaseProjectNumber: resultado.firebaseProjectNumber,
        appCheckJwksEnCache: resultado.appCheckJwksEnCache,
        ausentes: ausentes.map(function (a) {
          return { t: a && a.t, action: a && a.action, falta: a && a.falta };
        })
      })
  );
  return resultado;
}
