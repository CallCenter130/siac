/**
 * SIAC — Secretos cifrados fuera de las Propiedades del script (confianza dividida).
 *
 * Problema: las Propiedades del script se ven en texto plano (Configuración del proyecto)
 * para cualquier persona con acceso de edición al proyecto GAS.
 *
 * Diseño (costo cero):
 *  - Texto cifrado en Firestore, colección ccSecretosSiac/{NOMBRE}. Las reglas niegan TODA
 *    lectura y escritura desde clientes (incluido ROOT). GAS llega por REST con OAuth/IAM.
 *  - Llave de datos (32 bytes aleatorios) en el libro restringido «SIAC_SECRETOS (acceso
 *    restringido)», pestaña LLAVE, fila DEK_V1. Su ID va en la Script Property
 *    SIAC_SECRETOS_SS_ID (el ID no es secreto). Ninguno de los dos almacenes, solo, revela
 *    un secreto.
 *  - Cifrado autenticado con Utilities (GAS no trae AES): flujo HMAC-SHA256 en modo CTR,
 *    IV aleatorio de 16 bytes por valor, cifrar-luego-MAC con HMAC-SHA256 sobre
 *    versión|nombre|IV|cifrado (el nombre va atado: no se puede mover un cifrado a otra
 *    clave) y comparación del MAC en tiempo constante. Llaves derivadas por HMAC.
 *  - Bitácora sin valores en ccSecretosSiacAuditoria (también cerrada a clientes).
 *  - siacGetSecret_: cifrado → Script Property del mismo nombre (solo hasta la migración).
 *  - Mantenimiento «Secretos del sistema» (app SIAC): solo ROOT, verificado aquí con el ID
 *    token de Firebase, reautenticación de menos de 5 min y bloqueo tras fallos repetidos.
 *    Solo escribe; nunca devuelve valores.
 *
 * Límite honesto: quien puede editar el código puede agregar código que descifre cuando
 * corra como una cuenta con acceso al libro y a Firestore. La protección real es limitar
 * editores y rotar las claves.
 *
 * Funciones del editor (archivo gas/siac/SecretosSiac.js). Nunca registran valores:
 *  migrarSecretosSiacCifrados, verificarSecretosSiac, retirarSecretosSiacDeScriptProperties,
 *  retirarSecretosSiacDeHojaConfig, retirarFirebaseSaJsonSiac.
 */

var SIAC_SECRETOS_DEF_ = {
  SIAC_API_TOKEN: { min: 16, etiqueta: 'Token estático de la Web API (solo servicios)' },
  SIAC_BUZONES_TOKEN: { min: 16, etiqueta: 'Token estático de la Web API (alias, solo servicios)' },
  SIAC_API_TOKEN_ANTERIOR: { min: 16, etiqueta: 'Token estático anterior de la Web API (rotación)' },
  SICAP_SERVICE_TOKEN: { min: 16, etiqueta: 'Token de servicio SICAP → SIAC' },
  SICAP_SERVICE_TOKEN_ANTERIOR: { min: 16, etiqueta: 'Token anterior de servicio SICAP (rotación)' },
  SIAC_ROLES_PUSH_TOKEN: { min: 32, etiqueta: 'Token del envío de roles SIAC → SICAP' },
  SIAC_ROLES_PUSH_TOKEN_ANTERIOR: { min: 32, etiqueta: 'Token anterior del envío de roles (rotación)' },
  CHAT_CAPTURAS_WEBHOOK_URL: { min: 40, webhook: true, etiqueta: 'Webhook de Google Chat (capturas)' },
  NUM_LOOKUP_API_KEY: { min: 8, etiqueta: 'Clave del servicio de consulta de números' },
  FIREBASE_WEB_API_KEY: { min: 20, etiqueta: 'apiKey web de Firebase' },
};
var SIAC_SECRETOS_NOMBRES_ = Object.keys(SIAC_SECRETOS_DEF_);

/** Rotación: el vigente pasa a «anterior»; los espejos reciben el mismo valor nuevo. */
var SIAC_SECRETOS_ROTACION_ = {
  SIAC_API_TOKEN: { anterior: 'SIAC_API_TOKEN_ANTERIOR', espejos: ['SIAC_BUZONES_TOKEN'] },
  SICAP_SERVICE_TOKEN: { anterior: 'SICAP_SERVICE_TOKEN_ANTERIOR', espejos: [] },
  SIAC_ROLES_PUSH_TOKEN: { anterior: 'SIAC_ROLES_PUSH_TOKEN_ANTERIOR', espejos: [] },
};

var SIAC_SECRETOS_COL_ = 'ccSecretosSiac';
var SIAC_SECRETOS_COL_AUDIT_ = 'ccSecretosSiacAuditoria';
var SIAC_SECRETOS_SS_ID_PROP_ = 'SIAC_SECRETOS_SS_ID';
var SIAC_SECRETOS_HOJA_LLAVE_ = 'LLAVE';
var SIAC_SECRETOS_FILA_LLAVE_ = 'DEK_V1';
var SIAC_SECRETOS_CACHE_CT_ = 'siacSecretosCt.v1';
var SIAC_SECRETOS_CACHE_DEK_ = 'siacSecretosDek.v1';
var SIAC_SECRETOS_CACHE_FALLO_ = 'siacSecretosFallo.v1';
var SIAC_SECRETOS_CACHE_SEG_ = 300;
var SIAC_SECRETOS_REAUTH_SEG_ = 300;
var SIAC_SECRETOS_VALOR_MAX_ = 4096;
var SIAC_SECRETOS_FALLOS_MAX_ = 5;
var SIAC_SECRETOS_FALLOS_GLOBAL_MAX_ = 30;
var SIAC_SECRETOS_BLOQUEO_SEG_ = 900;

var _siacSecretosCtMemo_ = null;
var _siacSecretosDekMemo_ = null;

function siacEsSecreto_(nombre) {
  return Object.prototype.hasOwnProperty.call(SIAC_SECRETOS_DEF_, String(nombre || '').trim());
}

/* ───────────────────────── Bytes y cifrado ───────────────────────── */

function siacCrS8_(v) {
  v = v & 255;
  return v > 127 ? v - 256 : v;
}

function siacCrUtf8_(texto) {
  return Utilities.newBlob(String(texto)).getBytes();
}

function siacCrDeUtf8_(bytes) {
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function siacCrConcat_() {
  var out = [];
  for (var a = 0; a < arguments.length; a++) {
    var x = arguments[a];
    for (var i = 0; i < x.length; i++) out.push(siacCrS8_(x[i]));
  }
  return out;
}

function siacCrHmac_(datos, llave) {
  var r = Utilities.computeHmacSha256Signature(datos, llave);
  var out = [];
  for (var i = 0; i < r.length; i++) out.push(siacCrS8_(r[i]));
  return out;
}

/** n bytes aleatorios. UUID v4 (generador seguro del servidor) pasados por SHA-256. */
function siacCrAleatorio_(n) {
  var out = [];
  while (out.length < n) {
    var semilla = Utilities.getUuid() + '|' + Utilities.getUuid() + '|' + Date.now() + '|' + out.length;
    var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, semilla);
    for (var i = 0; i < d.length && out.length < n; i++) out.push(siacCrS8_(d[i]));
  }
  return out;
}

function siacCrIgualesCt_(a, b) {
  var r = a.length === b.length ? 0 : 1;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) {
    var x = i < a.length ? a[i] & 255 : 0;
    var y = i < b.length ? b[i] & 255 : 0;
    r |= x ^ y;
  }
  return r === 0;
}

function siacCrLlaves_(dek) {
  return {
    enc: siacCrHmac_(siacCrUtf8_('siac-secretos-enc-v1'), dek),
    mac: siacCrHmac_(siacCrUtf8_('siac-secretos-mac-v1'), dek),
    huella: siacCrHmac_(siacCrUtf8_('siac-secretos-huella-v1'), dek),
  };
}

function siacCrFlujo_(llaveEnc, iv, n) {
  var out = [];
  var bloque = 0;
  while (out.length < n) {
    var ctr = [siacCrS8_(bloque >>> 24), siacCrS8_(bloque >>> 16), siacCrS8_(bloque >>> 8), siacCrS8_(bloque)];
    var ks = siacCrHmac_(siacCrConcat_(iv, ctr), llaveEnc);
    for (var i = 0; i < ks.length && out.length < n; i++) out.push(ks[i]);
    bloque++;
  }
  return out;
}

function siacCrXor_(a, b) {
  var out = [];
  for (var i = 0; i < a.length; i++) out.push(siacCrS8_(a[i] ^ b[i]));
  return out;
}

function siacCrMac_(llaveMac, nombre, iv, ct) {
  return siacCrHmac_(siacCrConcat_(siacCrUtf8_('v1|' + nombre + '|'), iv, ct), llaveMac);
}

/** Cifra texto. Devuelve { v, iv, ct, tag } en base64. */
function siacCifrarSecreto_(nombre, texto, dek) {
  var k = siacCrLlaves_(dek);
  var iv = siacCrAleatorio_(16);
  var pt = siacCrUtf8_(texto);
  var ct = siacCrXor_(pt, siacCrFlujo_(k.enc, iv, pt.length));
  var tag = siacCrMac_(k.mac, nombre, iv, ct);
  return {
    v: 1,
    iv: Utilities.base64Encode(iv),
    ct: Utilities.base64Encode(ct),
    tag: Utilities.base64Encode(tag),
  };
}

/** Descifra. Lanza si el MAC no coincide (alterado, llave o nombre incorrectos). */
function siacDescifrarSecreto_(nombre, sobre, dek) {
  if (!sobre || Number(sobre.v) !== 1) throw new Error('Formato de secreto no soportado.');
  var k = siacCrLlaves_(dek);
  var iv = siacCrConcat_(Utilities.base64Decode(String(sobre.iv || '')));
  var ct = siacCrConcat_(Utilities.base64Decode(String(sobre.ct || '')));
  var tag = siacCrConcat_(Utilities.base64Decode(String(sobre.tag || '')));
  if (iv.length !== 16) throw new Error('Secreto alterado o llave incorrecta.');
  var esperado = siacCrMac_(k.mac, nombre, iv, ct);
  if (!siacCrIgualesCt_(esperado, tag)) throw new Error('Secreto alterado o llave incorrecta.');
  return siacCrDeUtf8_(siacCrXor_(ct, siacCrFlujo_(k.enc, iv, ct.length)));
}

/** Huella corta no reversible (8 hex) que depende de la llave: sirve para ver si cambió. */
function siacHuellaSecreto_(texto, dek) {
  var h = siacCrHmac_(siacCrUtf8_(String(texto)), siacCrLlaves_(dek).huella);
  var hex = '';
  for (var i = 0; i < 4; i++) {
    var b = h[i] & 255;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

/* ───────────────────────── Almacenes ───────────────────────── */

function siacSecretosScriptCache_() {
  try {
    return CacheService.getScriptCache();
  } catch (ignore) {
    return null;
  }
}

function siacSecretosUserCache_() {
  try {
    return CacheService.getUserCache();
  } catch (ignore) {
    return null;
  }
}

function siacSecretosSsId_() {
  try {
    return String(PropertiesService.getScriptProperties().getProperty(SIAC_SECRETOS_SS_ID_PROP_) || '').trim();
  } catch (ignore) {
    return '';
  }
}

function siacSecretosLeerLlaveHoja_(ssId) {
  var hoja = SpreadsheetApp.openById(ssId).getSheetByName(SIAC_SECRETOS_HOJA_LLAVE_);
  if (!hoja) return null;
  var n = hoja.getLastRow();
  if (n < 1) return null;
  var datos = hoja.getRange(1, 1, n, 2).getValues();
  for (var i = 0; i < datos.length; i++) {
    if (String(datos[i][0] || '').trim() === SIAC_SECRETOS_FILA_LLAVE_) {
      var b64 = String(datos[i][1] || '').trim();
      if (!b64) return null;
      var bytes = siacCrConcat_(Utilities.base64Decode(b64));
      return bytes.length === 32 ? bytes : null;
    }
  }
  return null;
}

/** Llave de datos o null si esta cuenta no puede leer el libro. Caché por usuario 5 min. */
function siacSecretosLlave_() {
  if (_siacSecretosDekMemo_) return _siacSecretosDekMemo_;
  var ssId = siacSecretosSsId_();
  if (!ssId) return null;
  var uc = siacSecretosUserCache_();
  if (uc) {
    try {
      var c = uc.get(SIAC_SECRETOS_CACHE_DEK_);
      if (c) {
        _siacSecretosDekMemo_ = siacCrConcat_(Utilities.base64Decode(c));
        return _siacSecretosDekMemo_;
      }
      if (uc.get(SIAC_SECRETOS_CACHE_FALLO_) === '1') return null;
    } catch (ignoreCache) {}
  }
  var dek = null;
  try {
    dek = siacSecretosLeerLlaveHoja_(ssId);
  } catch (errHoja) {
    dek = null;
  }
  if (!dek) {
    try {
      console.warn('[SIAC secretos] Esta cuenta no puede leer la llave; se usa Script Properties si existe.');
    } catch (ignoreLog) {}
    if (uc) {
      try {
        uc.put(SIAC_SECRETOS_CACHE_FALLO_, '1', 60);
      } catch (ignorePut) {}
    }
    return null;
  }
  _siacSecretosDekMemo_ = dek;
  if (uc) {
    try {
      uc.put(SIAC_SECRETOS_CACHE_DEK_, Utilities.base64Encode(dek), SIAC_SECRETOS_CACHE_SEG_);
    } catch (ignorePut2) {}
  }
  return dek;
}

/** Mapa {NOMBRE: documento} de ccSecretosSiac (solo cifrados y metadatos) o null si falla. */
function siacSecretosDocs_() {
  if (_siacSecretosCtMemo_) return _siacSecretosCtMemo_;
  var sc = siacSecretosScriptCache_();
  if (sc) {
    try {
      var c = sc.get(SIAC_SECRETOS_CACHE_CT_);
      if (c) {
        _siacSecretosCtMemo_ = JSON.parse(c);
        return _siacSecretosCtMemo_;
      }
    } catch (ignoreCache) {}
  }
  var mapa = {};
  try {
    var res = _siacFsFetch_('/' + SIAC_SECRETOS_COL_ + '?pageSize=100', { method: 'get' });
    var docs = (res && res.documents) || [];
    for (var i = 0; i < docs.length; i++) {
      var nombre = String(docs[i].name || '').split('/').pop();
      if (siacEsSecreto_(nombre)) mapa[nombre] = _siacFsFromFields_(docs[i].fields || {});
    }
  } catch (errFs) {
    return null;
  }
  _siacSecretosCtMemo_ = mapa;
  if (sc) {
    try {
      sc.put(SIAC_SECRETOS_CACHE_CT_, JSON.stringify(mapa), SIAC_SECRETOS_CACHE_SEG_);
    } catch (ignorePut) {}
  }
  return mapa;
}

function siacSecretosInvalidarCache_() {
  _siacSecretosCtMemo_ = null;
  var sc = siacSecretosScriptCache_();
  if (sc) {
    try {
      sc.remove(SIAC_SECRETOS_CACHE_CT_);
    } catch (ignore) {}
  }
}

/** Valor descifrado de un secreto cifrado, '' si no existe, o lanza si no se puede descifrar. */
function siacSecretoCifrado_(nombre) {
  var docs = siacSecretosDocs_();
  if (!docs || !docs[nombre] || !docs[nombre].ct) return '';
  var dek = siacSecretosLlave_();
  if (!dek) throw new Error('Sin llave');
  return siacDescifrarSecreto_(nombre, docs[nombre], dek);
}

/**
 * Valor de un secreto: cifrado (Firestore + llave del libro) primero; si falta o esta cuenta
 * no puede descifrar, la Script Property del mismo nombre (solo existe hasta la migración).
 */
function siacGetSecret_(nombre) {
  var k = String(nombre || '').trim();
  if (siacEsSecreto_(k)) {
    try {
      var v = siacSecretoCifrado_(k);
      if (v) return v;
    } catch (errCifrado) {
      try {
        console.warn('[SIAC secretos] No se pudo descifrar ' + k + '; se usa Script Properties si existe.');
      } catch (ignoreLog) {}
    }
  }
  try {
    var sp = PropertiesService.getScriptProperties().getProperty(k);
    return sp == null ? '' : String(sp);
  } catch (ignore) {
    return '';
  }
}

function siacSecretosCuentaEjecutora_() {
  try {
    return String(Session.getEffectiveUser().getEmail() || '');
  } catch (ignore) {
    return '';
  }
}

function siacSecretosAuditWrite_(nombre, accion, meta, huella) {
  var m = meta || {};
  return {
    name: _siacFsDocName_(SIAC_SECRETOS_COL_AUDIT_, Utilities.getUuid()),
    fields: {
      nombre: String(nombre || ''),
      accion: String(accion || ''),
      email: String(m.email || siacSecretosCuentaEjecutora_() || ''),
      uid: String(m.uid || ''),
      origen: String(m.origen || 'editor'),
      huella: String(huella || ''),
      fecha: null,
    },
    transforms: ['fecha'],
  };
}

/** Lanza si el almacén cifrado no está listo para esta cuenta (libro + Firestore). */
function siacSecretosExigirListo_() {
  var dek = siacSecretosLlave_();
  if (!dek) throw new Error('Almacén cifrado no configurado o sin acceso a la llave para esta cuenta.');
  return dek;
}

/**
 * Guarda un secreto CIFRADO y borra su copia en Script Properties. Si el almacén cifrado
 * no está listo, guarda en Script Properties (comportamiento previo a la migración), salvo
 * meta.soloCifrado (Mantenimiento SIAC: nunca escribe en claro).
 */
function siacSetSecret_(nombre, valor, meta) {
  var k = String(nombre || '').trim();
  var v = valor == null ? '' : String(valor);
  var m = meta || {};
  var props = PropertiesService.getScriptProperties();
  if (!siacEsSecreto_(k)) {
    props.setProperty(k, v);
    return { ok: true, destino: 'scriptProperties' };
  }
  var dek = siacSecretosLlave_();
  if (!dek) {
    if (m.soloCifrado) throw new Error('Almacén cifrado no configurado.');
    props.setProperty(k, v);
    return { ok: true, destino: 'scriptProperties' };
  }
  var sobre = siacCifrarSecreto_(k, v, dek);
  var huella = siacHuellaSecreto_(v, dek);
  siacFsCommit_([
    {
      name: _siacFsDocName_(SIAC_SECRETOS_COL_, k),
      fields: {
        v: sobre.v,
        iv: sobre.iv,
        ct: sobre.ct,
        tag: sobre.tag,
        huella: huella,
        actualizadoPor: String(m.email || siacSecretosCuentaEjecutora_() || ''),
        actualizadoPorUid: String(m.uid || ''),
        origen: String(m.origen || 'editor'),
        actualizadoEn: null,
      },
      transforms: ['actualizadoEn'],
    },
    siacSecretosAuditWrite_(k, m.accion || 'GUARDAR', m, huella),
  ]);
  if (!m.conservarScriptProperty) {
    try {
      props.deleteProperty(k);
    } catch (ignoreDel) {}
  }
  siacSecretosInvalidarCache_();
  return { ok: true, destino: 'cifrado', huella: huella };
}

/** Borra un secreto del almacén cifrado y de Script Properties, con bitácora. */
function siacDeleteSecret_(nombre, meta) {
  var k = String(nombre || '').trim();
  if (!siacEsSecreto_(k)) throw new Error('Nombre no permitido.');
  siacFsCommit_([
    { delete: _siacFsDocName_(SIAC_SECRETOS_COL_, k) },
    siacSecretosAuditWrite_(k, 'BORRAR', meta, ''),
  ]);
  try {
    PropertiesService.getScriptProperties().deleteProperty(k);
  } catch (ignoreDel) {}
  siacSecretosInvalidarCache_();
  return { ok: true };
}

/** Valida un valor nuevo. Devuelve '' si sirve o el motivo (sin repetir el valor). */
function siacValidarValorSecreto_(nombre, valor) {
  var def = SIAC_SECRETOS_DEF_[nombre];
  if (!def) return 'Nombre no permitido.';
  var v = String(valor == null ? '' : valor);
  if (v !== v.trim()) return 'El valor no puede empezar ni terminar con espacios.';
  if (v.length < def.min) return 'El valor debe tener al menos ' + def.min + ' caracteres.';
  if (v.length > SIAC_SECRETOS_VALOR_MAX_) return 'El valor es demasiado largo.';
  if (/[\u0000-\u001f\u007f]/.test(v)) return 'El valor tiene caracteres de control.';
  if (def.webhook) {
    if (typeof webhookCapturasOk_ === 'function' && !webhookCapturasOk_(v)) {
      return 'No es un webhook de Google Chat válido.';
    }
  } else if (/\s/.test(v)) {
    return 'El valor no puede tener espacios.';
  }
  if (nombre === 'SIAC_ROLES_PUSH_TOKEN' || nombre === 'SIAC_ROLES_PUSH_TOKEN_ANTERIOR') {
    var servicio = siacGetSecret_('SICAP_SERVICE_TOKEN');
    if (typeof tokenPushAceptable_ === 'function' && !tokenPushAceptable_(v, servicio)) {
      return 'Token de push no aceptado (mínimo 32 y distinto del token de servicio SICAP).';
    }
  }
  return '';
}

/* ───────────────────────── Hoja SIAC_CONFIG (TBL_CONFIGURACION) ───────────────────────── */

function siacSecretosHojaConfig_() {
  var id = String(PropertiesService.getScriptProperties().getProperty('ID_FILE_CONFIGURACION') || '').trim();
  if (!id) return null;
  var nombreHoja =
    String(PropertiesService.getScriptProperties().getProperty('TBL_CONFIGURACION') || '').trim() || 'TBL_CONFIGURACION';
  return SpreadsheetApp.openById(id).getSheetByName(nombreHoja);
}

/** {NOMBRE: {fila, valor}} de las filas de secretos en TBL_CONFIGURACION. Lanza sin acceso. */
function siacSecretosFilasConfig_() {
  var hoja = siacSecretosHojaConfig_();
  var out = {};
  if (!hoja) return out;
  var n = hoja.getLastRow();
  if (n < 2) return out;
  var datos = hoja.getRange(1, 1, n, 2).getValues();
  for (var i = 1; i < datos.length; i++) {
    var k = String(datos[i][0] || '').trim();
    if (siacEsSecreto_(k) || k === 'FIREBASE_SA_JSON') {
      out[k] = out[k] || [];
      out[k].push({ fila: i + 1, valor: String(datos[i][1] == null ? '' : datos[i][1]).trim() });
    }
  }
  return out;
}

/* ───────────────────────── Funciones del editor ───────────────────────── */

function siacSecretosLog_(etiqueta, obj) {
  try {
    console.log(etiqueta + ': ' + JSON.stringify(obj));
  } catch (ignore) {}
}

/** Crea el libro de la llave si no existe. Devuelve { ssId, creado, llaveCreada }. */
function siacSecretosAsegurarLibro_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = siacSecretosSsId_();
  var creado = false;
  var ss;
  if (!ssId) {
    ss = SpreadsheetApp.create('SIAC_SECRETOS (acceso restringido)');
    ssId = ss.getId();
    ss.getSheets()[0].setName(SIAC_SECRETOS_HOJA_LLAVE_);
    props.setProperty(SIAC_SECRETOS_SS_ID_PROP_, ssId);
    creado = true;
  } else {
    ss = SpreadsheetApp.openById(ssId);
  }
  var hoja = ss.getSheetByName(SIAC_SECRETOS_HOJA_LLAVE_) || ss.insertSheet(SIAC_SECRETOS_HOJA_LLAVE_);
  var llaveCreada = false;
  if (!siacSecretosLeerLlaveHoja_(ssId)) {
    if (hoja.getLastRow() === 0) hoja.appendRow(['CLAVE', 'VALOR']);
    hoja.appendRow([SIAC_SECRETOS_FILA_LLAVE_, Utilities.base64Encode(siacCrAleatorio_(32))]);
    llaveCreada = true;
  }
  _siacSecretosDekMemo_ = null;
  var uc = siacSecretosUserCache_();
  if (uc) {
    try {
      uc.remove(SIAC_SECRETOS_CACHE_DEK_);
      uc.remove(SIAC_SECRETOS_CACHE_FALLO_);
    } catch (ignore) {}
  }
  return { ssId: ssId, creado: creado, llaveCreada: llaveCreada };
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Crea el libro de la llave si falta y cifra
 * en Firestore cada secreto que esté en Script Properties (o, si no, en TBL_CONFIGURACION).
 * NO borra nada. Si ya hay un cifrado distinto, no lo pisa. Registra solo nombres.
 */
function migrarSecretosSiacCifrados() {
  var props = PropertiesService.getScriptProperties();
  var libro = siacSecretosAsegurarLibro_();
  var dek = siacSecretosExigirListo_();
  siacSecretosInvalidarCache_();
  var docs = siacSecretosDocs_();
  if (!docs) throw new Error('Esta cuenta no puede leer Firestore con OAuth/IAM ni con la cuenta de servicio.');
  var filasConfig = {};
  var configLegible = true;
  try {
    filasConfig = siacSecretosFilasConfig_();
  } catch (errConfig) {
    configLegible = false;
  }
  var res = { cifrados: [], yaCifrados: [], distintos: [], sinValor: [] };
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var v = String(props.getProperty(k) || '');
    var origen = 'scriptProperties';
    if (!v && filasConfig[k]) {
      for (var f = 0; f < filasConfig[k].length; f++) {
        if (filasConfig[k][f].valor) {
          v = filasConfig[k][f].valor;
          origen = 'hojaConfig';
          break;
        }
      }
    }
    if (!v) {
      if (!(docs[k] && docs[k].ct)) res.sinValor.push(k);
      continue;
    }
    if (docs[k] && docs[k].ct) {
      var actual = '';
      try {
        actual = siacDescifrarSecreto_(k, docs[k], dek);
      } catch (ignoreDesc) {
        actual = '';
      }
      if (actual === v) res.yaCifrados.push(k);
      else res.distintos.push(k);
      continue;
    }
    siacSetSecret_(k, v, { origen: 'migracion-' + origen, accion: 'MIGRAR', conservarScriptProperty: true });
    res.cifrados.push(k);
  }
  var out = {
    success: res.distintos.length === 0,
    cuenta: siacSecretosCuentaEjecutora_(),
    libroCreado: libro.creado,
    llaveCreada: libro.llaveCreada,
    hojaConfigLegible: configLegible,
    cifrados: res.cifrados,
    yaCifrados: res.yaCifrados,
    distintos: res.distintos,
    sinValor: res.sinValor,
    siguiente:
      'Compartir el libro SIAC_SECRETOS solo con las cuentas que ejecutan triggers o el Web App y ejecutar verificarSecretosSiac desde cada una.',
  };
  siacSecretosLog_('migrarSecretosSiacCifrados', out);
  return out;
}

/** Prueba Firestore REST con el token OAuth de la cuenta que ejecuta. Solo código HTTP. */
function siacSecretosProbarFirestoreOauth_() {
  try {
    var resp = UrlFetchApp.fetch(_siacFsBaseUrl() + '/' + SIAC_SECRETOS_COL_ + '?pageSize=1', {
      method: 'get',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    return { ok: code >= 200 && code < 300, http: code };
  } catch (err) {
    return { ok: false, http: 0 };
  }
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Estado por NOMBRE, nunca valores. Ejecutar
 * desde cada cuenta que tenga triggers o haya desplegado el Web App.
 */
function verificarSecretosSiac() {
  var props = PropertiesService.getScriptProperties();
  siacSecretosInvalidarCache_();
  _siacSecretosDekMemo_ = null;
  var dek = siacSecretosLlave_();
  var docs = siacSecretosDocs_();
  var filasConfig = null;
  try {
    filasConfig = siacSecretosFilasConfig_();
  } catch (ignoreConfig) {
    filasConfig = null;
  }
  var detalle = {};
  var aunEnScriptProperties = [];
  var noDescifran = [];
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var cif = !!(docs && docs[k] && docs[k].ct);
    var descifra = false;
    if (cif && dek) {
      try {
        siacDescifrarSecreto_(k, docs[k], dek);
        descifra = true;
      } catch (ignoreDesc) {
        descifra = false;
      }
    }
    var sp = String(props.getProperty(k) || '') !== '';
    detalle[k] = {
      cifrado: cif,
      descifraOk: descifra,
      enScriptProperties: sp,
      enHojaConfig: filasConfig ? !!filasConfig[k] : 'sin acceso',
    };
    if (sp) aunEnScriptProperties.push(k);
    if (cif && !descifra) noDescifran.push(k);
  }
  var out = {
    cuenta: siacSecretosCuentaEjecutora_(),
    llaveLegible: !!dek,
    firestoreLegible: !!docs,
    firestoreConOauth: siacSecretosProbarFirestoreOauth_(),
    secretos: detalle,
    aunEnScriptProperties: aunEnScriptProperties,
    noDescifran: noDescifran,
    firebaseSaJsonEnScriptProperties: String(props.getProperty('FIREBASE_SA_JSON') || '') !== '',
    firebaseSaJsonEnHojaConfig: filasConfig ? !!filasConfig.FIREBASE_SA_JSON : 'sin acceso',
  };
  siacSecretosLog_('verificarSecretosSiac', out);
  return out;
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Borra de Script Properties cada secreto cuyo
 * cifrado descifra al MISMO valor. Luego intenta limpiar TBL_CONFIGURACION (si esta cuenta
 * puede editarla). No toca FIREBASE_SA_JSON (ver retirarFirebaseSaJsonSiac).
 */
function retirarSecretosSiacDeScriptProperties() {
  var props = PropertiesService.getScriptProperties();
  var dek = siacSecretosExigirListo_();
  siacSecretosInvalidarCache_();
  var docs = siacSecretosDocs_();
  if (!docs) throw new Error('Esta cuenta no puede leer Firestore.');
  var borrados = [];
  var noBorrados = [];
  for (var i = 0; i < SIAC_SECRETOS_NOMBRES_.length; i++) {
    var k = SIAC_SECRETOS_NOMBRES_[i];
    var sp = props.getProperty(k);
    if (sp == null || String(sp) === '') continue;
    var igual = false;
    if (docs[k] && docs[k].ct) {
      try {
        igual = siacDescifrarSecreto_(k, docs[k], dek) === String(sp);
      } catch (ignoreDesc) {
        igual = false;
      }
    }
    if (igual) {
      props.deleteProperty(k);
      borrados.push(k);
    } else {
      noBorrados.push(k);
    }
  }
  if (borrados.length) {
    try {
      siacFsCommit_([siacSecretosAuditWrite_(borrados.join(','), 'RETIRAR_SCRIPT_PROPERTIES', { origen: 'editor' }, '')]);
    } catch (ignoreAudit) {}
  }
  var hoja = retirarSecretosSiacDeHojaConfig_(dek, docs);
  var out = { success: noBorrados.length === 0, borrados: borrados, noBorrados: noBorrados, hojaConfig: hoja };
  siacSecretosLog_('retirarSecretosSiacDeScriptProperties', out);
  return out;
}

function retirarSecretosSiacDeHojaConfig_(dek, docs) {
  var filas;
  try {
    filas = siacSecretosFilasConfig_();
  } catch (errAcceso) {
    return { ok: false, motivo: 'Esta cuenta no puede abrir TBL_CONFIGURACION (ejecute retirarSecretosSiacDeHojaConfig con su dueño).' };
  }
  var hoja = siacSecretosHojaConfig_();
  var aBorrar = [];
  var borrados = [];
  var noBorrados = [];
  Object.keys(filas).forEach(function (k) {
    var ok = false;
    if (k === 'FIREBASE_SA_JSON') {
      ok = String(PropertiesService.getScriptProperties().getProperty('FIREBASE_SA_JSON') || '') === '';
    } else if (docs[k] && docs[k].ct) {
      try {
        var cif = siacDescifrarSecreto_(k, docs[k], dek);
        ok = filas[k].every(function (x) {
          return !x.valor || x.valor === cif;
        });
      } catch (ignoreDesc) {
        ok = false;
      }
    }
    if (ok) {
      filas[k].forEach(function (x) {
        aBorrar.push(x.fila);
      });
      borrados.push(k);
    } else {
      noBorrados.push(k);
    }
  });
  aBorrar.sort(function (a, b) {
    return b - a;
  });
  for (var i = 0; i < aBorrar.length; i++) hoja.deleteRow(aBorrar[i]);
  if (borrados.length) {
    try {
      siacFsCommit_([siacSecretosAuditWrite_(borrados.join(','), 'RETIRAR_HOJA_CONFIG', { origen: 'editor' }, '')]);
    } catch (ignoreAudit) {}
  }
  return { ok: noBorrados.length === 0, borrados: borrados, noBorrados: noBorrados };
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Quita de SIAC_CONFIG / TBL_CONFIGURACION las
 * filas de secretos cuyo valor ya está cifrado igual (y FIREBASE_SA_JSON si ya no está en
 * Script Properties). Ejecutar con la cuenta dueña de SIAC_CONFIG (callcenter@).
 */
function retirarSecretosSiacDeHojaConfig() {
  var dek = siacSecretosExigirListo_();
  siacSecretosInvalidarCache_();
  var docs = siacSecretosDocs_();
  if (!docs) throw new Error('Esta cuenta no puede leer Firestore.');
  var out = retirarSecretosSiacDeHojaConfig_(dek, docs);
  siacSecretosLog_('retirarSecretosSiacDeHojaConfig', out);
  return out;
}

/**
 * Editor GAS (archivo gas/siac/SecretosSiac.js). Si Firestore responde con el token OAuth de
 * la cuenta que ejecuta, borra FIREBASE_SA_JSON. Después: eliminar la clave de la cuenta de
 * servicio en Google Cloud / Firebase.
 */
function retirarFirebaseSaJsonSiac() {
  var props = PropertiesService.getScriptProperties();
  var prueba = siacSecretosProbarFirestoreOauth_();
  var presente = String(props.getProperty('FIREBASE_SA_JSON') || '') !== '';
  var out = { cuenta: siacSecretosCuentaEjecutora_(), firestoreConOauth: prueba, firebaseSaJsonPresente: presente, borrado: false };
  if (prueba.ok && presente) {
    props.deleteProperty('FIREBASE_SA_JSON');
    out.borrado = true;
    try {
      siacFsCommit_([siacSecretosAuditWrite_('FIREBASE_SA_JSON', 'RETIRAR_SCRIPT_PROPERTIES', { origen: 'editor' }, '')]);
    } catch (ignoreAudit) {}
  }
  try {
    CacheService.getUserCache().remove('siacFsTok');
    CacheService.getUserCache().remove('siacFsTokOrigen');
  } catch (ignore) {}
  _siacFsTokenCache_ = { value: null, exp: 0 };
  siacSecretosLog_('retirarFirebaseSaJsonSiac', out);
  return out;
}

/* ───────────────────────── Mantenimiento SIAC (Web App) ───────────────────────── */

function siacSecretosHash_(texto) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto || ''));
  var hex = '';
  for (var i = 0; i < 8; i++) {
    var b = d[i] & 255;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function siacSecretosBloqueado_(clave) {
  var sc = siacSecretosScriptCache_();
  if (!sc) return false;
  var n = Number(sc.get('siacSecFallos:' + clave) || '0');
  var g = Number(sc.get('siacSecFallos:global') || '0');
  return n >= SIAC_SECRETOS_FALLOS_MAX_ || g >= SIAC_SECRETOS_FALLOS_GLOBAL_MAX_;
}

function siacSecretosAnotarFallo_(clave) {
  var sc = siacSecretosScriptCache_();
  if (!sc) return;
  try {
    var n = Number(sc.get('siacSecFallos:' + clave) || '0') + 1;
    sc.put('siacSecFallos:' + clave, String(n), SIAC_SECRETOS_BLOQUEO_SEG_);
    var g = Number(sc.get('siacSecFallos:global') || '0') + 1;
    sc.put('siacSecFallos:global', String(g), SIAC_SECRETOS_BLOQUEO_SEG_);
  } catch (ignore) {}
}

/**
 * Verifica el ID token de Firebase, el rol ROOT leído en el momento de users/{uid} y, para
 * escrituras, que la última autenticación tenga menos de 5 min. Devuelve { uid, email }.
 */
function siacSecretosExigirRoot_(body, escritura) {
  var idToken = String((body && body.idToken) || '').trim();
  var claims = null;
  try {
    claims = siacJwtPayload_(idToken);
  } catch (ignoreJwt) {
    claims = null;
  }
  var claveFallo = siacSecretosHash_(claims && claims.sub ? claims.sub : 'sin-sub');
  if (siacSecretosBloqueado_(claveFallo)) {
    var bloq = new Error('Demasiados intentos fallidos. Espere 15 minutos.');
    bloq.codigo = 'BLOQUEADO';
    throw bloq;
  }
  try {
    if (!idToken || !claims) throw new Error('x');
    if (typeof exigirIdentidadSiac_ === 'function') {
      exigirIdentidadSiac_(
        { parameter: { idToken: idToken, appCheckToken: String(body.appCheckToken || body.appCheck || '') } },
        'secretosSiac'
      );
    }
    var email = String(verificarFirebaseIdTokenSiac_(idToken) || '').toLowerCase();
    var ident = siacIdentidadVerificada_();
    var uid = ident && ident.uid ? String(ident.uid) : '';
    if (!uid || !email || uid !== String(claims.sub)) throw new Error('x');
    var doc = siacFsGetDocument('users', uid);
    if (!doc || !doc.success || !doc.data) throw new Error('x');
    var perfil = doc.data;
    if (perfil.activo === false) throw new Error('x');
    if (String(perfil.email || '').toLowerCase() !== email) throw new Error('x');
    var roles = Array.isArray(perfil.roles) ? perfil.roles : [];
    if (roles.indexOf('ROOT') === -1) throw new Error('x');
    if (escritura) {
      var ahora = Math.floor(Date.now() / 1000);
      var authTime = Number(claims.auth_time || 0);
      if (!authTime || ahora - authTime > SIAC_SECRETOS_REAUTH_SEG_ || authTime > ahora + 60) {
        var re = new Error('Vuelva a autenticarse (menos de 5 minutos) antes de cambiar un secreto.');
        re.codigo = 'REAUTENTICAR';
        throw re;
      }
    }
    return { uid: uid, email: email };
  } catch (err) {
    if (err && err.codigo === 'REAUTENTICAR') throw err;
    siacSecretosAnotarFallo_(claveFallo);
    var no = new Error('No autorizado');
    no.codigo = 'NO_AUTORIZADO';
    throw no;
  }
}

function siacSecretosFecha_(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  try {
    return new Date(v).toISOString();
  } catch (ignore) {
    return '';
  }
}

function siacSecretosEstado_() {
  var docs = siacSecretosDocs_() || {};
  var props = PropertiesService.getScriptProperties();
  var listo = !!siacSecretosLlave_();
  var lista = SIAC_SECRETOS_NOMBRES_.map(function (k) {
    var d = docs[k];
    var cif = !!(d && d.ct);
    var sp = String(props.getProperty(k) || '') !== '';
    return {
      nombre: k,
      etiqueta: SIAC_SECRETOS_DEF_[k].etiqueta,
      configurado: cif || sp,
      almacen: cif ? 'cifrado' : sp ? 'scriptProperties' : 'ninguno',
      actualizadoEn: cif ? siacSecretosFecha_(d.actualizadoEn) : '',
      actualizadoPor: cif ? String(d.actualizadoPor || '') : '',
      huella: cif ? String(d.huella || '') : '',
      rotable: Object.prototype.hasOwnProperty.call(SIAC_SECRETOS_ROTACION_, k),
    };
  });
  return { ok: true, listo: listo, secretos: lista };
}

function siacSecretosAuditoria_() {
  var res = siacFsRunQuery_({
    from: [{ collectionId: SIAC_SECRETOS_COL_AUDIT_ }],
    orderBy: [{ field: { fieldPath: 'fecha' }, direction: 'DESCENDING' }],
    limit: 50,
  });
  var filas = [];
  (res || []).forEach(function (r) {
    if (!r || !r.document) return;
    var x = _siacFsFromFields_(r.document.fields || {});
    filas.push({
      fecha: siacSecretosFecha_(x.fecha),
      nombre: String(x.nombre || ''),
      accion: String(x.accion || ''),
      email: String(x.email || ''),
      origen: String(x.origen || ''),
      huella: String(x.huella || ''),
    });
  });
  return { ok: true, auditoria: filas };
}

/**
 * Router de doPost para action secretosSiac*. Nunca devuelve ni registra valores.
 *  secretosSiacEstado | secretosSiacAuditoria  (lectura de estado, ROOT)
 *  secretosSiacGuardar {nombre, valor}         (ROOT + reautenticación)
 *  secretosSiacRotar   {nombre, valor}         (ROOT + reautenticación; vigente → anterior)
 *  secretosSiacBorrar  {nombre}                (ROOT + reautenticación)
 */
function handleSecretosSiacPost_(body) {
  var action = String((body && body.action) || '');
  var escritura = action === 'secretosSiacGuardar' || action === 'secretosSiacRotar' || action === 'secretosSiacBorrar';
  try {
    var quien = siacSecretosExigirRoot_(body, escritura);
    var meta = { email: quien.email, uid: quien.uid, origen: 'mantenimiento', soloCifrado: true };
    if (action === 'secretosSiacEstado') return siacSecretosEstado_();
    if (action === 'secretosSiacAuditoria') return siacSecretosAuditoria_();
    var nombre = String(body.nombre || '').trim();
    if (!siacEsSecreto_(nombre)) return { ok: false, codigo: 'NOMBRE', message: 'Nombre no permitido.' };
    siacSecretosExigirListo_();
    if (action === 'secretosSiacBorrar') {
      siacDeleteSecret_(nombre, meta);
      return { ok: true, message: 'Secreto borrado.' };
    }
    var valor = typeof body.valor === 'string' ? body.valor : '';
    var motivo = siacValidarValorSecreto_(nombre, valor);
    if (motivo) return { ok: false, codigo: 'VALOR', message: motivo };
    if (action === 'secretosSiacGuardar') {
      var r = siacSetSecret_(nombre, valor, Object.assign({ accion: 'GUARDAR' }, meta));
      return { ok: true, message: 'Secreto guardado cifrado.', huella: r.huella };
    }
    if (action === 'secretosSiacRotar') {
      var rot = SIAC_SECRETOS_ROTACION_[nombre];
      if (!rot) return { ok: false, codigo: 'NOMBRE', message: 'Este secreto no tiene rotación.' };
      var previo = siacGetSecret_(nombre);
      if (previo && previo === valor) return { ok: false, codigo: 'VALOR', message: 'El valor nuevo es igual al vigente.' };
      if (previo) siacSetSecret_(rot.anterior, previo, Object.assign({ accion: 'ROTAR_ANTERIOR' }, meta));
      for (var i = 0; i < rot.espejos.length; i++) {
        siacSetSecret_(rot.espejos[i], valor, Object.assign({ accion: 'ROTAR' }, meta));
      }
      var r2 = siacSetSecret_(nombre, valor, Object.assign({ accion: 'ROTAR' }, meta));
      return { ok: true, message: 'Secreto rotado: el vigente quedó como anterior.', huella: r2.huella };
    }
    return { ok: false, codigo: 'ACCION', message: 'Acción no reconocida.' };
  } catch (err) {
    var codigo = err && err.codigo ? err.codigo : 'ERROR';
    var msg = codigo === 'ERROR' ? 'No se pudo completar la operación.' : String(err.message);
    try {
      console.warn('[SIAC secretos] ' + action + ' ' + codigo);
    } catch (ignoreLog) {}
    return { ok: false, codigo: codigo, message: msg };
  }
}
