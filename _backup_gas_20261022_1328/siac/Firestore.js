/**
 * SIAC — Cliente Firestore REST (named DB `siac`)
 * Auth: Script Property FIREBASE_SA_JSON (cuenta de servicio) o ScriptApp OAuth.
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
 * Preferir FIREBASE_SA_JSON (mismo JSON que Actions); fallback ScriptApp.getOAuthToken().
 */
function _siacFsAccessToken() {
  var now = Math.floor(Date.now() / 1000);
  if (_siacFsTokenCache_.value && _siacFsTokenCache_.exp > now + 60) {
    return _siacFsTokenCache_.value;
  }
  var raw = getProp(SIAC_FS.SA_JSON_PROP);
  var token;
  if (raw) {
    var sa = JSON.parse(raw);
    token = _siacFsTokenFromServiceAccount_(sa);
  } else {
    token = ScriptApp.getOAuthToken();
    _siacFsTokenCache_ = { value: token, exp: now + 3300 };
    return token;
  }
  _siacFsTokenCache_ = { value: token, exp: now + 3300 };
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
