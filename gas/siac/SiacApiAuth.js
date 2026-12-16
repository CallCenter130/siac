/**
 * Autenticación de la Web API SIAC (POST text/plain y JSONP/GET).
 *
 * Navegador (SPA): SOLO el ID token de Firebase de la sesión. exigirAccesoApiSiac_ lo
 * verifica (aud/iss mtpssv, exp, accounts:lookup), exige usuario activo con un rol
 * permitido para la acción (SiacRoles.js) y App Check según SIAC_AUTH_MODE. El bundle web
 * ya no lleva token compartido; un token= que mande un bundle viejo se ignora.
 *
 * Servicios (sin navegador): token estático SIAC_API_TOKEN (alias SIAC_BUZONES_TOKEN,
 * anterior SIAC_API_TOKEN_ANTERIOR), guardado cifrado (SecretosSiac.js) y aceptado SOLO
 * en las acciones de SIAC_API_ACCIONES_SERVICIO_. Hoy ningún servicio lo usa (SICAP usa su
 * propio SICAP_SERVICE_TOKEN), así que la lista está vacía y el token puede borrarse desde
 * Mantenimiento → Secretos del sistema.
 */

/** Acciones que un servicio puede llamar con el token estático (sin ID token). */
var SIAC_API_ACCIONES_SERVICIO_ = [];

/**
 * Puerta de la Web API. Con ID token: identidad + rol (y App Check según el modo).
 * Sin ID token: solo un servicio con token estático válido en una acción permitida.
 * @returns {{via: string}}
 * @throws {Error} 'No autorizado'
 */
function exigirAccesoApiSiac_(e, action) {
  var act = String(action || '');
  var params = (e && e.parameter) || {};
  var idToken = String(params.idToken || '').trim();
  if (!idToken) {
    if (SIAC_API_ACCIONES_SERVICIO_.indexOf(act) !== -1 && siacApiTokenFromEvent_(e)) {
      assertSiacApiToken_(e);
      return { via: 'servicio' };
    }
    if (typeof anotarAuthAusente_ === 'function') anotarAuthAusente_('idToken', act);
    throw new Error('No autorizado');
  }
  if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, act);
  siacExigirRolPorAccion_(e, act);
  return { via: 'usuario' };
}

function siacApiTokenCandidates_() {
  var keys = ['SIAC_API_TOKEN', 'SIAC_BUZONES_TOKEN', 'SIAC_API_TOKEN_ANTERIOR'];
  var out = [];
  var seen = {};
  var i;
  for (i = 0; i < keys.length; i++) {
    var v = String(siacGetSecret_(keys[i]) || '').trim();
    if (v.length >= 16 && !seen[v]) {
      seen[v] = true;
      out.push(v);
    }
  }
  return out;
}

function siacApiExpectedToken_() {
  var list = siacApiTokenCandidates_();
  return list.length ? list[0] : '';
}

function siacTokensEqual_(left, right) {
  var x = String(left || '');
  var y = String(right || '');
  if (!x.length || x.length !== y.length) return false;
  var r = 0;
  var i;
  for (i = 0; i < x.length; i++) {
    r |= x.charCodeAt(i) ^ y.charCodeAt(i);
  }
  return r === 0;
}

function siacApiTokenFromEvent_(e) {
  return String((e && e.parameter && (e.parameter.token || e.parameter.apiToken)) || '').trim();
}

/**
 * Exige token configurado (≥16) y coincidente.
 * @throws {Error}
 */
function assertSiacApiToken_(e) {
  var expected = siacApiTokenCandidates_();
  if (!expected.length) {
    throw new Error(
      'API SIAC no configurada: token de servicio SIAC_API_TOKEN (mín. 16).'
    );
  }
  var got = siacApiTokenFromEvent_(e);
  var i;
  for (i = 0; i < expected.length; i++) {
    if (siacTokensEqual_(got, expected[i])) return;
  }
  throw new Error('Token API SIAC inválido.');
}

/**
 * Editor GAS: fija el token estático para servicios (ver SIAC_API_ACCIONES_SERVICIO_).
 * Preferir Mantenimiento → Secretos del sistema. La app web ya no lo usa.
 */
function configurarSiacApiToken(token) {
  var val = String(token || '').trim();
  if (val.length < 16) {
    return { success: false, message: 'Token vacío o menor a 16 caracteres.' };
  }
  var prev = String(siacGetSecret_('SIAC_API_TOKEN') || siacGetSecret_('SIAC_BUZONES_TOKEN') || '').trim();
  if (prev && prev !== val) siacSetSecret_('SIAC_API_TOKEN_ANTERIOR', prev);
  siacSetSecret_('SIAC_BUZONES_TOKEN', val);
  siacSetSecret_('SIAC_API_TOKEN', val);
  return {
    success: true,
    message: 'Token API SIAC guardado (SIAC_API_TOKEN + SIAC_BUZONES_TOKEN). El valor previo queda en SIAC_API_TOKEN_ANTERIOR.',
    preview: val.slice(0, 4) + '…' + val.slice(-4),
  };
}
