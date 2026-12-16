/**
 * SIAC — Cliente Firestore REST (named DB `siac`)
 * Auth: ScriptApp OAuth de la cuenta que ejecuta; FIREBASE_SA_JSON solo como respaldo
 * mientras exista (ver SecretosSiac.js, retirarFirebaseSaJsonSiac).
 * Doc: 15 · F0.4
 */

var SIAC_FS = {
  PROJECT_ID_PROP: 'FIREBASE_PROJECT_ID',
  DATABASE_ID_PROP: 'FIRESTORE_DB_ID',
  SA_JSON_PROP: 'FIREBASE_SA_JSON',
  DEFAULT_PROJECT: 'mtpssv',
  DEFAULT_DB: 'siac',
  DATASTORE_SCOPE: 'https://www.googleapis.com/auth/datastore',
};

/** Token OAuth cacheado (evita solicitar uno por cada lote batchWrite). */
var _siacFsTokenCache_ = { value: null, exp: 0 };

function _siacFsProjectId() {
  return getProp(SIAC_FS.PROJECT_ID_PROP) || SIAC_FS.DEFAULT_PROJECT;
}

function _siacFsDatabaseId() {
  return getProp(SIAC_FS.DATABASE_ID_PROP) || SIAC_FS.DEFAULT_DB;
}

function _siacFsBaseUrl() {
  return (
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents'
  );
}

/**
 * Token OAuth para Firestore.
 * 1) ScriptApp.getOAuthToken() de la cuenta que ejecuta (scope datastore del manifiesto).
 * 2) Solo si Firestore rechaza ese token (401/403) y aún existe FIREBASE_SA_JSON en
 *    Script Properties, se usa la cuenta de servicio (transición). Tras retirar
 *    FIREBASE_SA_JSON no queda ninguna clave privada almacenada.
 * Caché por USUARIO (User Cache): el token OAuth pertenece a la cuenta que ejecuta.
 */
function _siacFsTokenCacheStore_() {
  try {
    return CacheService.getUserCache();
  } catch (ignoreCache) {
    return null;
  }
}

function _siacFsGuardarToken_(token, origen) {
  var now = Math.floor(Date.now() / 1000);
  _siacFsTokenCache_ = { value: token, exp: now + 3000, origen: origen };
  var cache = _siacFsTokenCacheStore_();
  if (cache && token) {
    try {
      cache.put('siacFsTok', token, 3000);
      cache.put('siacFsTokOrigen', origen, 3000);
    } catch (ignorePut) {}
  }
}

function _siacFsAccessToken() {
  var now = Math.floor(Date.now() / 1000);
  if (_siacFsTokenCache_.value && _siacFsTokenCache_.exp > now + 60) {
    return _siacFsTokenCache_.value;
  }
  var cache = _siacFsTokenCacheStore_();
  if (cache) {
    var guardado = cache.get('siacFsTok');
    if (guardado) {
      _siacFsTokenCache_ = {
        value: guardado,
        exp: now + 3000,
        origen: cache.get('siacFsTokOrigen') || 'oauth',
      };
      return guardado;
    }
  }
  var token = ScriptApp.getOAuthToken();
  _siacFsGuardarToken_(token, 'oauth');
  return token;
}

/** Token de la cuenta de servicio si FIREBASE_SA_JSON sigue en Script Properties; si no, ''. */
function _siacFsTokenSaRespaldo_() {
  var raw = '';
  try {
    raw = getProp(SIAC_FS.SA_JSON_PROP);
  } catch (ignoreProp) {
    raw = '';
  }
  if (!raw) return '';
  var token = _siacFsTokenFromServiceAccount_(JSON.parse(raw));
  _siacFsGuardarToken_(token, 'sa');
  return token;
}

function _siacFsTokenFromServiceAccount_(sa) {
  var header = { alg: 'RS256', typ: 'JWT' };
  var now = Math.floor(Date.now() / 1000);
  var claim = {
    iss: sa.client_email,
    scope: SIAC_FS.DATASTORE_SCOPE,
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  };
  var encHeader = Utilities.base64EncodeWebSafe(JSON.stringify(header)).replace(/=+$/, '');
  var encClaim = Utilities.base64EncodeWebSafe(JSON.stringify(claim)).replace(/=+$/, '');
  var toSign = encHeader + '.' + encClaim;
  var sigBytes = Utilities.computeRsaSha256Signature(toSign, sa.private_key);
  var jwt = toSign + '.' + Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');

  var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    },
    muteHttpExceptions: true,
  });
  var body = JSON.parse(resp.getContentText());
  if (resp.getResponseCode() >= 300 || !body.access_token) {
    throw new Error('Token SA Firestore: ' + resp.getContentText());
  }
  return body.access_token;
}

function _siacFsFetch_(pathOrUrl, options) {
  var url = pathOrUrl.indexOf('http') === 0 ? pathOrUrl : _siacFsBaseUrl() + pathOrUrl;
  var opts = options || {};
  opts.headers = opts.headers || {};
  opts.headers.Authorization = 'Bearer ' + _siacFsAccessToken();
  opts.muteHttpExceptions = true;
  if (opts.payload && typeof opts.payload !== 'string') {
    opts.contentType = 'application/json';
    opts.payload = JSON.stringify(opts.payload);
  }
  var resp = UrlFetchApp.fetch(url, opts);
  var code = resp.getResponseCode();
  if ((code === 401 || code === 403) && _siacFsTokenCache_.origen !== 'sa') {
    var tokenSa = '';
    try {
      tokenSa = _siacFsTokenSaRespaldo_();
    } catch (ignoreSa) {
      tokenSa = '';
    }
    if (tokenSa) {
      opts.headers.Authorization = 'Bearer ' + tokenSa;
      resp = UrlFetchApp.fetch(url, opts);
      code = resp.getResponseCode();
    }
  }
  var text = resp.getContentText();
  var parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch (e) {
    parsed = { raw: text };
  }
  if (code >= 300) {
    throw new Error('Firestore HTTP ' + code + ': ' + text);
  }
  return parsed;
}

/** Convierte objeto JS plano → fields Firestore REST (soporta maps/arrays anidados). */
function _siacFsToFields_(obj) {
  var fields = {};
  Object.keys(obj).forEach(function (k) {
    fields[k] = _siacFsToValue_(obj[k]);
  });
  return fields;
}

function _siacFsToValue_(v) {
  if (v === null || v === undefined) {
    return { nullValue: null };
  }
  if (typeof v === 'boolean') {
    return { booleanValue: v };
  }
  if (typeof v === 'number') {
    if (Math.floor(v) === v) return { integerValue: String(v) };
    return { doubleValue: v };
  }
  if (Array.isArray(v)) {
    return {
      arrayValue: {
        values: v.map(function (item) {
          return _siacFsToValue_(item);
        }),
      },
    };
  }
  if (v instanceof Date) {
    return { timestampValue: v.toISOString() };
  }
  if (typeof v === 'object' && v._firestore === 'timestamp') {
    return { timestampValue: String(v.value) };
  }
  if (typeof v === 'object' && v._firestore === 'reference') {
    return { referenceValue: String(v.value) };
  }
  if (typeof v === 'object' && v._firestore === 'geoPoint') {
    return {
      geoPointValue: {
        latitude: v.latitude,
        longitude: v.longitude,
      },
    };
  }
  if (typeof v === 'object') {
    return { mapValue: { fields: _siacFsToFields_(v) } };
  }
  return { stringValue: String(v) };
}

function _siacFsFromFields_(fields) {
  var out = {};
  if (!fields) return out;
  Object.keys(fields).forEach(function (k) {
    out[k] = _siacFsFromValue_(fields[k]);
  });
  return out;
}

function _siacFsFromValue_(f) {
  if (!f) return null;
  if ('stringValue' in f) return f.stringValue;
  if ('integerValue' in f) return Number(f.integerValue);
  if ('doubleValue' in f) return f.doubleValue;
  if ('booleanValue' in f) return f.booleanValue;
  if ('nullValue' in f) return null;
  if ('arrayValue' in f) {
    var vals = (f.arrayValue && f.arrayValue.values) || [];
    return vals.map(function (item) {
      return _siacFsFromValue_(item);
    });
  }
  if ('mapValue' in f) {
    return _siacFsFromFields_((f.mapValue && f.mapValue.fields) || {});
  }
  if ('timestampValue' in f) return { _firestore: 'timestamp', value: f.timestampValue };
  if ('referenceValue' in f) return { _firestore: 'reference', value: f.referenceValue };
  if ('geoPointValue' in f) {
    return {
      _firestore: 'geoPoint',
      latitude: f.geoPointValue.latitude,
      longitude: f.geoPointValue.longitude,
    };
  }
  return null;
}

function siacFsGetDocument(collection, docId) {
  try {
    var doc = _siacFsFetch_('/' + collection + '/' + encodeURIComponent(docId), {
      method: 'get',
    });
    return { success: true, data: _siacFsFromFields_(doc.fields), name: doc.name };
  } catch (e) {
    if (String(e.message).indexOf('HTTP 404') !== -1) {
      return { success: true, data: null };
    }
    return { success: false, error: e.message };
  }
}

/**
 * batchWrite: writes = [{ collection, docId, data }, ...]
 * Máx ~400 por llamada (límite API 500).
 * name = projects/{p}/databases/{db}/documents/{collection}/{docId}  (sin https://…)
 */
function siacFsBatchSet(writes) {
  var resourceRoot =
    'projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents';
  var chunkSize = 400;
  var total = 0;
  for (var i = 0; i < writes.length; i += chunkSize) {
    var slice = writes.slice(i, i + chunkSize);
    var body = {
      writes: slice.map(function (w) {
        return {
          update: {
            name: resourceRoot + '/' + w.collection + '/' + w.docId,
            fields: _siacFsToFields_(w.data),
          },
        };
      }),
    };
    _siacFsFetch_(
      'https://firestore.googleapis.com/v1/projects/' +
        _siacFsProjectId() +
        '/databases/' +
        _siacFsDatabaseId() +
        '/documents:batchWrite',
      { method: 'post', payload: body }
    );
    total += slice.length;
  }
  return { success: true, count: total };
}

/**
 * batchWrite estricto: comprueba el estado de cada escritura (la API responde 200 aunque
 * una escritura individual falle) y admite precondición por escritura.
 * writes = [{ collection, docId, data, precondicion? }]
 *   precondicion: { exists: false } (solo crear) | { updateTime: '...' } (solo si no cambió)
 * Devuelve { success, count, fallidos: [{ collection, docId, code, message }] }.
 * code 6 = ya existía (precondición exists:false). No lanza por fallos individuales.
 */
function siacFsBatchSetEstricto(writes) {
  var resourceRoot =
    'projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents';
  var chunkSize = 400;
  var ok = 0;
  var fallidos = [];
  for (var i = 0; i < writes.length; i += chunkSize) {
    var slice = writes.slice(i, i + chunkSize);
    var body = {
      writes: slice.map(function (w) {
        var out = {
          update: {
            name: resourceRoot + '/' + w.collection + '/' + w.docId,
            fields: _siacFsToFields_(w.data),
          },
        };
        if (w.precondicion) out.currentDocument = w.precondicion;
        return out;
      }),
    };
    var resp = _siacFsFetch_(
      'https://firestore.googleapis.com/v1/projects/' +
        _siacFsProjectId() +
        '/databases/' +
        _siacFsDatabaseId() +
        '/documents:batchWrite',
      { method: 'post', payload: body }
    );
    var estados = (resp && resp.status) || [];
    for (var j = 0; j < slice.length; j++) {
      var st = estados[j];
      // Sin estado para una escritura no es un éxito: no hay forma de saber si se aplicó.
      var code = st ? Number(st.code || 0) : -1;
      if (code === 0) {
        ok++;
      } else {
        fallidos.push({
          collection: slice[j].collection,
          docId: slice[j].docId,
          code: code,
          message: st ? String(st.message || '') : 'Sin estado en la respuesta de batchWrite',
        });
      }
    }
  }
  return { success: fallidos.length === 0, count: ok, fallidos: fallidos };
}

/**
 * Actualiza solo los campos indicados (updateMask). No borra el resto del documento.
 * @param {string} collection
 * @param {string} docId
 * @param {Object} data
 */
function siacFsPatchDocument(collection, docId, data) {
  var keys = Object.keys(data || {});
  if (!keys.length) return { success: true, count: 0 };
  var resourceRoot =
    'projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents';
  var body = {
    writes: [
      {
        update: {
          name: resourceRoot + '/' + collection + '/' + encodeURIComponent(docId),
          fields: _siacFsToFields_(data),
        },
        updateMask: { fieldPaths: keys },
      },
    ],
  };
  _siacFsFetch_(
    'https://firestore.googleapis.com/v1/projects/' +
      _siacFsProjectId() +
      '/databases/' +
      _siacFsDatabaseId() +
      '/documents:batchWrite',
    { method: 'post', payload: body }
  );
  return { success: true, count: 1 };
}

function _siacFsDocName_(coleccion, docId) {
  return (
    'projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents/' +
    coleccion +
    '/' +
    docId
  );
}

/** Commit atómico. writes: [{ delete } | { name, fields, transforms }]. // SIAC-2026-10-0001 */
function siacFsCommit_(writes, transaction) {
  var rest = (writes || []).map(function (w) {
    if (w.delete) {
      var borrado = { delete: w.delete };
      if (w.currentDocument) borrado.currentDocument = w.currentDocument;
      return borrado;
    }
    var fields = _siacFsToFields_(w.fields || {});
    var transforms = w.transforms || [];
    transforms.forEach(function (path) {
      delete fields[path];
    });
    var out = { update: { name: w.name, fields: fields } };
    if (transforms.length) {
      out.updateTransforms = transforms.map(function (path) {
        return { fieldPath: path, setToServerValue: 'REQUEST_TIME' };
      });
    }
    if (w.updateMask) out.updateMask = { fieldPaths: w.updateMask };
    if (w.currentDocument) out.currentDocument = w.currentDocument;
    return out;
  });
  var body = { writes: rest };
  if (transaction) body.transaction = transaction;
  return _siacFsFetch_(':commit', { method: 'post', payload: body });
}

function siacFsBeginTransaction_() {
  var res = _siacFsFetch_(':beginTransaction', { method: 'post', payload: {} });
  return res && res.transaction ? res.transaction : '';
}

function siacFsRollback_(transaction) {
  if (!transaction) return;
  try {
    _siacFsFetch_(':rollback', { method: 'post', payload: { transaction: transaction } });
  } catch (ignoreRollback) {}
}

function siacFsGetEnTransaccion_(coleccion, docId, transaction) {
  var res = _siacFsFetch_(':batchGet', {
    method: 'post',
    payload: {
      documents: [_siacFsDocName_(coleccion, docId)],
      transaction: transaction,
    },
  });
  var lista = [];
  if (Array.isArray(res)) lista = res;
  else if (res && Array.isArray(res.found)) lista = res.found;
  else if (res) lista = [res];
  var first = lista[0] || {};
  var doc = first.found || first;
  if (first.missing || !doc || !doc.fields) {
    return { success: true, data: null, updateTime: '' };
  }
  return {
    success: true,
    data: _siacFsFromFields_(doc.fields),
    updateTime: doc.updateTime || '',
  };
}

function siacFsRunQuery_(structuredQuery) {
  return _siacFsFetch_(':runQuery', {
    method: 'post',
    payload: { structuredQuery: structuredQuery },
  });
}

/**
 * Lee el antes, sube _rev y escribe documento + auditLog en un commit.
 * data null = eliminar. ts y updatedAt van con REQUEST_TIME. // SIAC-2026-10-0001
 */
function siacFsMascaraCambio_(base, cuerpo) {
  var reservados = { _rev: 1, _auditId: 1, _histId: 1, updatedBy: 1, updatedAt: 1 };
  var mask = [];
  var campos = {};
  var fijos = ['_rev', '_auditId', '_histId', 'updatedBy'];
  var i;
  for (i = 0; i < fijos.length; i++) {
    if (cuerpo[fijos[i]] !== undefined) {
      campos[fijos[i]] = cuerpo[fijos[i]];
      mask.push(fijos[i]);
    }
  }
  var clave;
  for (clave in cuerpo) {
    if (!Object.prototype.hasOwnProperty.call(cuerpo, clave) || reservados[clave]) continue;
    if (JSON.stringify(base[clave]) !== JSON.stringify(cuerpo[clave])) {
      campos[clave] = cuerpo[clave];
      mask.push(clave);
    }
  }
  return { campos: campos, mask: mask };
}

function siacFsCommitAuditado_(coleccion, docId, data, meta) {
  var info = meta || {};
  var prev = info.transaction
    ? siacFsGetEnTransaccion_(coleccion, docId, info.transaction)
    : siacFsGetDocument(coleccion, docId);
  if (!prev.success) throw new Error('No autorizado');
  var antes = prev.data || null;
  var rev = antes ? Number(antes._rev || 0) + 1 : 1;
  if (data === null && !antes) throw new Error('No autorizado');
  var auditId = coleccion + '__' + docId + '__' + rev;
  var actor = String(info.actorEmail || 'system@siac').toLowerCase();
  var accion = data === null ? 'eliminar' : antes ? 'actualizar' : 'crear';
  var cuerpo = null;
  var writes = [];
  var precondicion = antes && prev.updateTime ? { updateTime: prev.updateTime } : { exists: false };
  if (data === null) {
    writes.push({
      delete: _siacFsDocName_(coleccion, docId),
      currentDocument: precondicion,
    });
  } else {
    cuerpo = {};
    var clave;
    var base = antes || {};
    for (clave in base) {
      if (Object.prototype.hasOwnProperty.call(base, clave)) cuerpo[clave] = base[clave];
    }
    for (clave in data) {
      if (Object.prototype.hasOwnProperty.call(data, clave)) cuerpo[clave] = data[clave];
    }
    cuerpo._rev = rev;
    cuerpo._auditId = auditId;
    cuerpo.updatedBy = actor;
    var parche = siacFsMascaraCambio_(base, cuerpo);
    parche.mask.push('updatedAt');
    writes.push({
      name: _siacFsDocName_(coleccion, docId),
      fields: parche.campos,
      transforms: ['updatedAt'],
      updateMask: parche.mask,
      currentDocument: precondicion,
    });
  }
  writes.push({
    name: _siacFsDocName_('auditLog', auditId),
    fields: {
      actorUid: info.actorUid || 'gas',
      actorEmail: actor,
      coleccion: coleccion,
      docId: docId,
      rev: rev,
      accion: accion,
      antes: antes,
      despues: data === null ? null : cuerpo,
      motivo: info.motivo || '',
      ticket: info.ticket || '',
      origen: info.origen || 'gas',
    },
    transforms: ['ts'],
    currentDocument: { exists: false },
  });
  if (info.extra && info.extra.length) {
    writes = writes.concat(info.extra);
  }
  siacFsCommit_(writes, info.transaction || '');
  return { rev: rev, auditId: auditId };
}

/** Parche de gestión con historial en el mismo commit. // SIAC-2026-10-0001 */
function siacFsParcheGestionConHistorial_(gestionId, patch) {
  var tx = siacFsBeginTransaction_();
  try {
    var prev = tx
      ? siacFsGetEnTransaccion_('gestiones', gestionId, tx)
      : siacFsGetDocument('gestiones', gestionId);
    if (!prev.success || !prev.data) throw new Error('No autorizado');
    var antes = prev.data;
    var rev = Number(antes._rev || 0) + 1;
    var histId = 'gestiones__' + gestionId + '__' + rev;
    var despues = {};
    var k;
    for (k in antes) {
      if (Object.prototype.hasOwnProperty.call(antes, k)) despues[k] = antes[k];
    }
    for (k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) despues[k] = patch[k];
    }
    despues._rev = rev;
    despues._histId = histId;
    despues.updatedBy = 'system@siac';
    var parche = siacFsMascaraCambio_(antes, despues);
    parche.campos._histId = histId;
    if (parche.mask.indexOf('_histId') === -1) parche.mask.push('_histId');
    siacFsCommit_(
      [
        {
          name: _siacFsDocName_('gestiones', gestionId),
          fields: parche.campos,
          updateMask: parche.mask,
          currentDocument: prev.updateTime ? { updateTime: prev.updateTime } : { exists: false },
        },
        {
          name: _siacFsDocName_('gestiones/' + gestionId + '/historial', String(rev)),
          fields: {
            rev: rev,
            actorUid: 'gas',
            actorEmail: 'system@siac',
            accion: 'actualizar',
            antes: antes,
            despues: despues,
          },
          transforms: ['ts'],
          currentDocument: { exists: false },
        },
      ],
      tx
    );
    return { rev: rev };
  } catch (errParche) {
    siacFsRollback_(tx);
    throw errParche;
  }
}

if (typeof module !== 'undefined') {
  module.exports = {
    _siacFsFromValue_: _siacFsFromValue_,
    _siacFsToValue_: _siacFsToValue_,
  };
}
