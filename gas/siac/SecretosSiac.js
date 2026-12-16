/**
 * SIAC — Secretos fuera de las Propiedades del script.
 *
 * Problema: las Propiedades del script se ven en texto plano (Configuración del proyecto)
 * por cualquier persona con acceso de edición al proyecto GAS.
 *
 * Diseño:
 *  - Los secretos se guardan en un libro de Google Sheets dedicado (pestaña SECRETOS,
 *    columnas CLAVE | VALOR), cuyo ID queda en la Script Property SIAC_SECRETOS_SS_ID
 *    (el ID no es secreto). El libro lo crea la migración, privado para quien la ejecuta;
 *    debe compartirse SOLO con las cuentas que ejecutan código que necesita secretos
 *    (triggers de otras cuentas, quien despliega el Web App).
 *  - siacGetSecret_(nombre): lee primero el libro (con caché por usuario, User Cache, 5 min) y,
 *    si el libro no está configurado, no es accesible para la cuenta que ejecuta o no
 *    contiene la clave, usa la Script Property del mismo nombre (compatibilidad antes
 *    de migrar y durante la transición).
 *  - siacSetSecret_(nombre, valor): si el libro está configurado escribe allí y borra la
 *    copia en Script Properties; si no, escribe en Script Properties como antes.
 *  - FIREBASE_SA_JSON no se mueve: Firestore pasa a usar el token OAuth de la cuenta que
 *    ejecuta (scope datastore ya declarado). Se elimina con retirarFirebaseSaJsonSiac().
 *
 * Límite honesto: quien puede editar el código puede agregar código que lea el libro
 * cuando se ejecute como una cuenta con acceso. La protección real es limitar editores
 * y rotar las claves.
 *
 * Funciones del editor (archivo gas/siac/SecretosSiac.js). Nunca registran valores:
 *  - migrarSecretosSiacAHoja()              copia secretos de Script Properties al libro
 *  - verificarSecretosSiac()               estado por nombre y prueba Firestore con OAuth
 *  - retirarSecretosSiacDeScriptProperties() borra de Script Properties los secretos ya
 *                                          verificados en el libro
 *  - retirarFirebaseSaJsonSiac()           prueba Firestore con OAuth y, si responde,
 *                                          borra FIREBASE_SA_JSON
 */

var SIAC_SECRETOS_NOMBRES_ = [
  'SIAC_API_TOKEN',
  'SIAC_BUZONES_TOKEN',
  'SIAC_API_TOKEN_ANTERIOR',
  'SICAP_SERVICE_TOKEN',
  'SICAP_SERVICE_TOKEN_ANTERIOR',
  'SIAC_ROLES_PUSH_TOKEN',
  'SIAC_ROLES_PUSH_TOKEN_ANTERIOR',
  'CHAT_CAPTURAS_WEBHOOK_URL',
  'NUM_LOOKUP_API_KEY',
  'FIREBASE_WEB_API_KEY',
];

var SIAC_SECRETOS_SS_ID_PROP_ = 'SIAC_SECRETOS_SS_ID';
var SIAC_SECRETOS_HOJA_ = 'SECRETOS';
var SIAC_SECRETOS_CACHE_KEY_ = 'siacSecretosHoja.v1';
/** Caché por USUARIO: una cuenta sin acceso al libro no recibe lo que cacheó otra cuenta. */
var SIAC_SECRETOS_CACHE_FALLO_KEY_ = 'siacSecretosHoja.fallo.v1';
var SIAC_SECRETOS_CACHE_SEG_ = 300;
var SIAC_SECRETOS_CACHE_FALLO_SEG_ = 60;
/** Límite de caché por valor: 100 KB. */
var SIAC_SECRETOS_CACHE_MAX_ = 90000;

/** Mapa {clave: valor} leído en esta ejecución (evita releer la hoja). */
var _siacSecretosMemo_ = null;

function siacEsSecreto_(nombre) {
  return SIAC_SECRETOS_NOMBRES_.indexOf(String(nombre || '').trim()) !== -1;
}

function siacSecretosCache_() {
  try {
    if (typeof CacheService !== 'undefined' && CacheService) return CacheService.getUserCache();
  } catch (ignore) {}
  return null;
}

function siacSecretosSsId_() {
  try {
    return String(PropertiesService.getScriptProperties().getProperty(SIAC_SECRETOS_SS_ID_PROP_) || '').trim();
  } catch (ignore) {
    return '';
  }
}

/** Lee la pestaña SECRETOS. Lanza si no hay acceso. Devuelve {clave: valor}. */
function siacSecretosLeerHoja_(ssId) {
  var ss = SpreadsheetApp.openById(ssId);
  var hoja = ss.getSheetByName(SIAC_SECRETOS_HOJA_);
  var out = {};
  if (!hoja) return out;
  var ultima = hoja.getLastRow();
  if (ultima < 2) return out;
  var datos = hoja.getRange(2, 1, ultima - 1, 2).getValues();
  for (var i = 0; i < datos.length; i++) {
    var k = String(datos[i][0] || '').trim();
    if (k && siacEsSecreto_(k)) out[k] = String(datos[i][1] == null ? '' : datos[i][1]);
  }
  return out;
}

/**
 * Mapa de secretos del libro, o null si no hay libro configurado o no se pudo leer.
 * Orden: memoria de la ejecución → User Cache → hoja.
 */
function siacSecretosMapa_() {
  if (_siacSecretosMemo_) return _siacSecretosMemo_;
  var ssId = siacSecretosSsId_();
  if (!ssId) return null;
  var cache = siacSecretosCache_();
  if (cache) {
    try {
      var guardado = cache.get(SIAC_SECRETOS_CACHE_KEY_);
      if (guardado) {
        _siacSecretosMemo_ = JSON.parse(guardado);
        return _siacSecretosMemo_;
      }
      if (cache.get(SIAC_SECRETOS_CACHE_FALLO_KEY_) === '1') return null;
    } catch (ignoreCache) {}
  }
  var mapa;
  try {
    mapa = siacSecretosLeerHoja_(ssId);
  } catch (errLectura) {
    // Sin acceso (p. ej. cuenta sin permiso sobre el libro): se usa Script Properties si aún existen.
    try {
      console.warn('[SIAC secretos] No se pudo leer el libro de secretos; se usa Script Properties si existe.');
    } catch (ignoreLog) {}
    if (cache) {
      try {
        cache.put(SIAC_SECRETOS_CACHE_FALLO_KEY_, '1', SIAC_SECRETOS_CACHE_FALLO_SEG_);
      } catch (ignorePut) {}
    }
    return null;
  }
  _siacSecretosMemo_ = mapa;
  if (cache) {
    try {
      var json = JSON.stringify(mapa);
      if (json.length <= SIAC_SECRETOS_CACHE_MAX_) cache.put(SIAC_SECRETOS_CACHE_KEY_, json, SIAC_SECRETOS_CACHE_SEG_);
    } catch (ignorePut2) {}
  }
  return mapa;
}

function siacSecretosInvalidarCache_() {
  _siacSecretosMemo_ = null;
  var cache = siacSecretosCache_();
  if (!cache) return;
  try {
    cache.remove(SIAC_SECRETOS_CACHE_KEY_);
    cache.remove(SIAC_SECRETOS_CACHE_FALLO_KEY_);
  } catch (ignore) {}
}

/**
 * Valor de un secreto: libro de secretos primero; si falta, Script Property del mismo nombre.
 * Devuelve '' si no existe en ningún lado.
 */
function siacGetSecret_(nombre) {
  var k = String(nombre || '').trim();
  var mapa = siacSecretosMapa_();
  if (mapa && mapa[k] != null && String(mapa[k]) !== '') return String(mapa[k]);
  try {
    var v = PropertiesService.getScriptProperties().getProperty(k);
    return v == null ? '' : String(v);
  } catch (ignore) {
    return '';
  }
}

/** Escribe una clave en la pestaña SECRETOS (actualiza o agrega). Lanza si no hay acceso. */
function siacSecretosEscribirHoja_(ssId, clave, valor) {
  var ss = SpreadsheetApp.openById(ssId);
  var hoja = ss.getSheetByName(SIAC_SECRETOS_HOJA_) || ss.insertSheet(SIAC_SECRETOS_HOJA_);
  if (hoja.getLastRow() === 0) hoja.getRange(1, 1, 1, 2).setValues([['CLAVE', 'VALOR']]);
  var ultima = hoja.getLastRow();
  if (ultima >= 2) {
    var claves = hoja.getRange(2, 1, ultima - 1, 1).getValues();
    for (var i = 0; i < claves.length; i++) {
      if (String(claves[i][0] || '').trim() === clave) {
        hoja.getRange(i + 2, 2).setNumberFormat('@').setValue(String(valor));
        return;
      }
    }
  }
  hoja.appendRow([clave, String(valor)]);
  hoja.getRange(hoja.getLastRow(), 2).setNumberFormat('@');
}

/**
 * Guarda un secreto. Con libro configurado: escribe en el libro y borra la copia de
 * Script Properties. Sin libro: Script Properties (comportamiento anterior).
 * Devuelve { ok, destino } sin valores.
 */
function siacSetSecret_(nombre, valor) {
  var k = String(nombre || '').trim();
  var v = valor == null ? '' : String(valor);
  var props = PropertiesService.getScriptProperties();
  var ssId = siacSecretosSsId_();
  if (ssId && siacEsSecreto_(k)) {
    siacSecretosEscribirHoja_(ssId, k, v);
    try {
      props.deleteProperty(k);
    } catch (ignoreDel) {}
    siacSecretosInvalidarCache_();
    return { ok: true, destino: 'hoja' };
  }
  props.setProperty(k, v);
  return { ok: true, destino: 'scriptProperties' };
}

function siacSecretosCuentaEjecutora_() {
  try {
    return String(Session.getEffectiveUser().getEmail() || '');
  } catch (ignore) {
    return '';
  }
}

function siacSecretosLog_(etiqueta, obj) {
  try {
    console.log(etiqueta + ': ' + JSON.stringify(obj));
  } catch (ignore) {}
  try {
    Logger.log(etiqueta + ': ' + JSON.stringify(obj));
  } catch (ignore2) {}
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Copia los secretos presentes en Script
 * Properties al libro de secretos. Si no existe libro, crea uno privado
 * «SIAC_SECRETOS (acceso restringido)» y guarda su ID en SIAC_SECRETOS_SS_ID.
 * NO borra nada de Script Properties. Registra solo nombres.
 * Ejecutar con una cuenta que sea dueña/editora del libro (ideal: callcenter@).
 */
function migrarSecretosSiacAHoja() {
  var props = PropertiesService.getScriptProperties();
  var ssId = siacSecretosSsId_();
  var creado = false;
  if (!ssId) {
    var nuevo = SpreadsheetApp.create('SIAC_SECRETOS (acceso restringido)');
    ssId = nuevo.getId();
    var hojaNueva = nuevo.getSheets()[0];
    hojaNueva.setName(SIAC_SECRETOS_HOJA_);
    hojaNueva.getRange(1, 1, 1, 2).setValues([['CLAVE', 'VALOR']]);
    props.setProperty(SIAC_SECRETOS_SS_ID_PROP_, ssId);
    creado = true;
  }
  var enHoja = siacSecretosLeerHoja_(ssId);
  var copiados = [];
  var yaIguales = [];
  var distintos = [];
  var ausentes = [];
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var v = props.getProperty(k);
    if (v == null || String(v) === '') {
      if (!(enHoja[k] != null && enHoja[k] !== '')) ausentes.push(k);
      continue;
    }
    if (enHoja[k] != null && enHoja[k] !== '') {
      if (String(enHoja[k]) === String(v)) yaIguales.push(k);
      else distintos.push(k); // no se sobrescribe: revisar a mano
      continue;
    }
    siacSecretosEscribirHoja_(ssId, k, String(v));
    copiados.push(k);
  }
  siacSecretosInvalidarCache_();
  var res = {
    success: distintos.length === 0,
    cuenta: siacSecretosCuentaEjecutora_(),
    libroId: ssId,
    libroCreado: creado,
    copiados: copiados,
    yaEnLibro: yaIguales,
    distintosEnLibro: distintos,
    sinValor: ausentes,
    firebaseSaJson: props.getProperty('FIREBASE_SA_JSON') ? 'presente (usar retirarFirebaseSaJsonSiac)' : 'ausente',
    siguiente: 'Compartir el libro solo con las cuentas que ejecutan triggers/Web App y ejecutar verificarSecretosSiac desde cada una.',
  };
  siacSecretosLog_('migrarSecretosSiacAHoja', res);
  return res;
}

/** Prueba Firestore REST con el token OAuth de la cuenta que ejecuta. Solo código HTTP. */
function siacSecretosProbarFirestoreOauth_() {
  try {
    var url = _siacFsBaseUrl() + '?pageSize=1';
    var resp = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    return { ok: code >= 200 && code < 300, http: code };
  } catch (err) {
    return { ok: false, http: 0, error: String(err && err.message ? err.message : err).substring(0, 160) };
  }
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Estado por NOMBRE (nunca valores):
 * dónde está cada secreto, si el libro es legible por la cuenta que ejecuta y si
 * Firestore responde con el token OAuth de esa cuenta. Ejecutar desde cada cuenta
 * que tenga triggers o haya desplegado el Web App.
 */
function verificarSecretosSiac() {
  var props = PropertiesService.getScriptProperties();
  var ssId = siacSecretosSsId_();
  var libro = { configurado: !!ssId, legible: false };
  var enHoja = {};
  if (ssId) {
    try {
      enHoja = siacSecretosLeerHoja_(ssId);
      libro.legible = true;
    } catch (err) {
      libro.error = 'sin acceso al libro desde esta cuenta';
    }
  }
  var detalle = {};
  var pendientes = [];
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var sp = String(props.getProperty(k) || '') !== '';
    var sh = String(enHoja[k] || '') !== '';
    detalle[k] = { enScriptProperties: sp, enLibro: sh };
    if (sp) pendientes.push(k);
  }
  var res = {
    cuenta: siacSecretosCuentaEjecutora_(),
    libro: libro,
    secretos: detalle,
    aunEnScriptProperties: pendientes,
    firebaseSaJsonEnScriptProperties: String(props.getProperty('FIREBASE_SA_JSON') || '') !== '',
    firestoreConOauth: siacSecretosProbarFirestoreOauth_(),
  };
  siacSecretosLog_('verificarSecretosSiac', res);
  return res;
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Borra de Script Properties cada secreto
 * cuyo valor en el libro coincide exactamente (o que ya no está en Script Properties).
 * Si alguno difiere o falta en el libro, no borra ese. No toca FIREBASE_SA_JSON.
 * Antes: verificarSecretosSiac desde TODAS las cuentas ejecutoras.
 */
function retirarSecretosSiacDeScriptProperties() {
  var props = PropertiesService.getScriptProperties();
  var ssId = siacSecretosSsId_();
  if (!ssId) {
    var sinLibro = { success: false, error: 'No hay libro de secretos (falta SIAC_SECRETOS_SS_ID). Ejecute migrarSecretosSiacAHoja.' };
    siacSecretosLog_('retirarSecretosSiacDeScriptProperties', sinLibro);
    return sinLibro;
  }
  var enHoja;
  try {
    enHoja = siacSecretosLeerHoja_(ssId);
  } catch (err) {
    var sinAcceso = { success: false, error: 'Esta cuenta no puede leer el libro de secretos.' };
    siacSecretosLog_('retirarSecretosSiacDeScriptProperties', sinAcceso);
    return sinAcceso;
  }
  var borrados = [];
  var noBorrados = [];
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var sp = props.getProperty(k);
    if (sp == null || String(sp) === '') continue;
    if (enHoja[k] != null && String(enHoja[k]) === String(sp)) {
      props.deleteProperty(k);
      borrados.push(k);
    } else {
      noBorrados.push(k);
    }
  }
  siacSecretosInvalidarCache_();
  var res = { success: noBorrados.length === 0, borrados: borrados, noBorrados: noBorrados };
  siacSecretosLog_('retirarSecretosSiacDeScriptProperties', res);
  return res;
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Si Firestore responde con el token
 * OAuth de la cuenta que ejecuta, borra FIREBASE_SA_JSON y el token SA en caché.
 * Ejecutar desde cada cuenta ejecutora la prueba de verificarSecretosSiac antes.
 * Después: revocar/eliminar la clave de la cuenta de servicio en Google Cloud / Firebase.
 */
function retirarFirebaseSaJsonSiac() {
  var props = PropertiesService.getScriptProperties();
  var prueba = siacSecretosProbarFirestoreOauth_();
  var presente = String(props.getProperty('FIREBASE_SA_JSON') || '') !== '';
  var res = { cuenta: siacSecretosCuentaEjecutora_(), firestoreConOauth: prueba, firebaseSaJsonPresente: presente, borrado: false };
  if (prueba.ok && presente) {
    props.deleteProperty('FIREBASE_SA_JSON');
    res.borrado = true;
  }
  try {
    CacheService.getUserCache().remove('siacFsTok');
  } catch (ignore) {}
  _siacFsTokenCache_ = { value: null, exp: 0 };
  siacSecretosLog_('retirarFirebaseSaJsonSiac', res);
  return res;
}
