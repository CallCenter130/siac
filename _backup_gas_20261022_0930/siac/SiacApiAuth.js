/**
 * Autenticación de la Web API SIAC (JSONP / GET).
 *
 * Script Properties (fail-closed):
 *   SIAC_API_TOKEN       — preferido
 *   SIAC_BUZONES_TOKEN   — mismo valor que VITE_SIAC_BUZONES_TOKEN en Hosting
 *
 * Configurar UNA vez en el editor:
 *   configurarSiacApiToken('pega_token_min_16')
 */

function siacApiExpectedToken_() {
  var props = PropertiesService.getScriptProperties();
  var preferred = String(props.getProperty('SIAC_API_TOKEN') || '').trim();
  if (preferred) return preferred;
  return String(props.getProperty('SIAC_BUZONES_TOKEN') || '').trim();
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
  var expected = siacApiExpectedToken_();
  if (!expected || expected.length < 16) {
    throw new Error(
      'API SIAC no configurada: Script Property SIAC_BUZONES_TOKEN o SIAC_API_TOKEN (mín. 16).'
    );
  }
  var got = siacApiTokenFromEvent_(e);
  if (!siacTokensEqual_(got, expected)) {
    throw new Error('Token API SIAC inválido.');
  }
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
  props.setProperty('SIAC_BUZONES_TOKEN', val);
  props.setProperty('SIAC_API_TOKEN', val);
  return {
    success: true,
    message: 'Token API SIAC guardado (SIAC_API_TOKEN + SIAC_BUZONES_TOKEN).',
    preview: val.slice(0, 4) + '…' + val.slice(-4),
  };
}
