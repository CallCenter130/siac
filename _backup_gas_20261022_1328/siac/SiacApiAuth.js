/**
 * Autenticación de la Web API SIAC (JSONP / GET).
 *
 * Script Properties (fail-closed):
 *   SIAC_API_TOKEN            — preferido (prod o dev, uno por proyecto GAS)
 *   SIAC_BUZONES_TOKEN        — mismo valor que VITE_SIAC_BUZONES_TOKEN del build
 *   SIAC_API_TOKEN_ANTERIOR   — el token previo, aceptado durante la rotación
 *
 * Dev y prod usan valores distintos. El build de Hosting inyecta
 * VITE_SIAC_BUZONES_TOKEN desde el secret del entorno; no va en el repo.
 *
 * Configurar en el editor:
 *   configurarSiacApiToken('pega_token_min_16')
 *   (guarda el valor vigente y mueve el anterior a SIAC_API_TOKEN_ANTERIOR)
 */

function siacApiTokenCandidates_() {
  var props = PropertiesService.getScriptProperties();
  var keys = ['SIAC_API_TOKEN', 'SIAC_BUZONES_TOKEN', 'SIAC_API_TOKEN_ANTERIOR'];
  var out = [];
  var seen = {};
  var i;
  for (i = 0; i < keys.length; i++) {
    var v = String(props.getProperty(keys[i]) || '').trim();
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
      'API SIAC no configurada: Script Property SIAC_BUZONES_TOKEN o SIAC_API_TOKEN (mín. 16).'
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
 * Ejecutar UNA vez en el editor GAS (el valor debe coincidir con
 * el secreto GitHub VITE_SIAC_BUZONES_TOKEN).
 */
function configurarSiacApiToken(token) {
  var val = String(token || '').trim();
  if (val.length < 16) {
    return { success: false, message: 'Token vacío o menor a 16 caracteres.' };
  }
  var props = PropertiesService.getScriptProperties();
  var prev = String(props.getProperty('SIAC_API_TOKEN') || props.getProperty('SIAC_BUZONES_TOKEN') || '').trim();
  if (prev && prev !== val) props.setProperty('SIAC_API_TOKEN_ANTERIOR', prev);
  props.setProperty('SIAC_BUZONES_TOKEN', val);
  props.setProperty('SIAC_API_TOKEN', val);
  return {
    success: true,
    message: 'Token API SIAC guardado (SIAC_API_TOKEN + SIAC_BUZONES_TOKEN). El valor previo queda en SIAC_API_TOKEN_ANTERIOR.',
    preview: val.slice(0, 4) + '…' + val.slice(-4),
  };
}
