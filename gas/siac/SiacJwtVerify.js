/**
 * Verificación RS256 para tokens de Firebase App Check.
 * GAS no tiene Utilities.verifyRsa; V8 sí tiene BigInt. La firma se comprueba
 * con la clave pública del JWKS (PKCS#1 v1.5 + SHA-256).
 *
 * JWKS: https://firebaseappcheck.googleapis.com/v1/jwks
 * Caché: CacheService (clave siacAppCheckJwks), máximo 6 h.
 *
 * El ID token de Firebase NO se verifica aquí: accounts:lookup (MarcasSicap.js)
 * ya hace que Google compruebe la firma RS256.
 */

var SIAC_APPCHECK_JWKS_URL_ = 'https://firebaseappcheck.googleapis.com/v1/jwks';
var SIAC_APPCHECK_JWKS_CACHE_ = 'siacAppCheckJwks';
/** clasp/esprima no acepta el sufijo de BigInt. BigInt() sí. */
var BI0_ = BigInt(0);
var BI1_ = BigInt(1);
var BI8_ = BigInt(8);
var BI255_ = BigInt(255);

function siacByte_(n) {
  return n & 255;
}

function siacB64UrlToBytes_(b64url) {
  var s = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  var raw = Utilities.base64Decode(s);
  var out = [];
  var i;
  for (i = 0; i < raw.length; i++) out.push(siacByte_(raw[i]));
  return out;
}

function siacBigIntFromBytes_(bytes) {
  var n = BI0_;
  var i;
  for (i = 0; i < bytes.length; i++) n = (n << BI8_) + BigInt(siacByte_(bytes[i]));
  return n;
}

function siacBytesFromBigInt_(n, len) {
  var out = [];
  var x = n;
  var i;
  for (i = 0; i < len; i++) {
    out.push(Number(x & BI255_));
    x = x >> BI8_;
  }
  out.reverse();
  return out;
}

function siacSha256Utf8_(text) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text));
  var out = [];
  var i;
  for (i = 0; i < raw.length; i++) out.push(siacByte_(raw[i]));
  return out;
}

function siacBytesEqual_(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  var r = 0;
  var i;
  for (i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

function siacModPow_(base, exp, mod) {
  var result = BI1_;
  var b = base % mod;
  var e = exp;
  while (e > BI0_) {
    if (e & BI1_) result = (result * b) % mod;
    e = e >> BI1_;
    b = (b * b) % mod;
  }
  return result;
}

/**
 * PKCS#1 v1.5 / RS256. signingInput es el string "header.payload" del JWT.
 * nB64 y eB64 son los campos JWK (base64url).
 */
function siacVerifyRs256Pkcs1_(signingInput, sigB64, nB64, eB64) {
  var sig = siacB64UrlToBytes_(sigB64);
  var nBytes = siacB64UrlToBytes_(nB64);
  var eBytes = siacB64UrlToBytes_(eB64);
  if (!sig.length || !nBytes.length || !eBytes.length) return false;
  var k = nBytes.length;
  if (sig.length !== k) return false;
  var n = siacBigIntFromBytes_(nBytes);
  var e = siacBigIntFromBytes_(eBytes);
  if (n <= BI1_ || e <= BI0_) return false;
  var m = siacModPow_(siacBigIntFromBytes_(sig), e, n);
  var em = siacBytesFromBigInt_(m, k);
  var hash = siacSha256Utf8_(signingInput);
  var prefix = [
    0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01,
    0x05, 0x00, 0x04, 0x20
  ];
  var tLen = prefix.length + hash.length;
  if (k < tLen + 11) return false;
  if (em[0] !== 0x00 || em[1] !== 0x01) return false;
  var i = 2;
  var ps = 0;
  while (i < k - tLen) {
    if (em[i] === 0x00) break;
    if (em[i] !== 0xff) return false;
    ps++;
    i++;
  }
  if (ps < 8 || em[i] !== 0x00) return false;
  i++;
  var expected = prefix.concat(hash);
  return siacBytesEqual_(em.slice(i), expected);
}

function siacAppCheckJwks_() {
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
    var hit = cache.get(SIAC_APPCHECK_JWKS_CACHE_);
    if (hit) return JSON.parse(hit);
  } catch (ignoreCache) {
    cache = null;
  }
  var resp = UrlFetchApp.fetch(SIAC_APPCHECK_JWKS_URL_, {
    muteHttpExceptions: true,
    followRedirects: true
  });
  if (resp.getResponseCode() !== 200) {
    throw new Error('jwks');
  }
  var data = JSON.parse(resp.getContentText() || '{}');
  if (!data.keys || !data.keys.length) throw new Error('jwks');
  try {
    if (cache) cache.put(SIAC_APPCHECK_JWKS_CACHE_, JSON.stringify(data.keys), 21600);
  } catch (ignorePut) {}
  return data.keys;
}

function siacAppCheckProjectNumber_() {
  var props = PropertiesService.getScriptProperties();
  var n = String(props.getProperty('FIREBASE_PROJECT_NUMBER') || '').replace(/\D/g, '');
  if (n) return n;
  return String(props.getProperty('FIREBASE_MESSAGING_SENDER_ID') || '').replace(/\D/g, '');
}

/**
 * @return {{ok:boolean, limite:boolean, motivo:string}}
 * limite=true: no se pudo comprobar la firma (falta config o JWKS). No es un token falso.
 */
function verificarAppCheckTokenSiac_(token) {
  var tok = String(token || '').trim();
  if (!tok) return { ok: false, limite: false, motivo: 'ausente' };
  var projectNumber = siacAppCheckProjectNumber_();
  if (!projectNumber) return { ok: false, limite: true, motivo: 'sin FIREBASE_PROJECT_NUMBER' };
  var parts = tok.split('.');
  if (parts.length !== 3) return { ok: false, limite: false, motivo: 'formato' };
  var header;
  var claims;
  try {
    header = siacJwtPayloadDesdeParte_(parts[0]);
    claims = siacJwtPayloadDesdeParte_(parts[1]);
  } catch (parseErr) {
    return { ok: false, limite: false, motivo: 'formato' };
  }
  if (!header || header.alg !== 'RS256' || !header.kid) {
    return { ok: false, limite: false, motivo: 'alg' };
  }
  var now = Math.floor(Date.now() / 1000);
  var iss = 'https://firebaseappcheck.googleapis.com/' + projectNumber;
  var aud = 'projects/' + projectNumber;
  var audOk = claims.aud === aud || (Array.isArray(claims.aud) && claims.aud.indexOf(aud) !== -1);
  if (claims.iss !== iss || !audOk) {
    return { ok: false, limite: false, motivo: 'iss-aud' };
  }
  if (!claims.exp || Number(claims.exp) <= now) return { ok: false, limite: false, motivo: 'exp' };
  if (claims.iat && Number(claims.iat) > now + 300) return { ok: false, limite: false, motivo: 'iat' };
  var keys;
  try {
    keys = siacAppCheckJwks_();
  } catch (jwksErr) {
    return { ok: false, limite: true, motivo: 'jwks' };
  }
  var key = null;
  var i;
  for (i = 0; i < keys.length; i++) {
    if (keys[i] && keys[i].kid === header.kid && keys[i].n && keys[i].e) key = keys[i];
  }
  if (!key) return { ok: false, limite: true, motivo: 'kid' };
  var ok = siacVerifyRs256Pkcs1_(parts[0] + '.' + parts[1], parts[2], key.n, key.e);
  return ok
    ? { ok: true, limite: false, motivo: 'ok' }
    : { ok: false, limite: false, motivo: 'firma' };
}

/** Payload de una parte base64url del JWT. No verifica la firma. */
function siacJwtPayloadDesdeParte_(part) {
  var b64 = String(part || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  var txt = Utilities.newBlob(Utilities.base64Decode(b64)).getDataAsString();
  return JSON.parse(txt);
}
