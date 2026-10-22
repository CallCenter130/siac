/**
 * SIAC — Web API mínima (JSONP) para Hosting / Mant / Call Center.
 * Proyecto: 16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou
 *
 * Deploy: Implementar → Web App → Ejecutar como Yo → Cualquier persona
 *         (JSONP cross-origin). Acciones sensibles EXIGEN token
 *         (SiacApiAuth.js / SIAC_BUZONES_TOKEN).
 * Buzones Gmail: ejecutar Web App como asesorialaboral@mtps.gob.sv + scopes gmail.*
 *
 * NumLookup: Property NUM_LOOKUP_API_KEY (nunca en VITE_* ni Firestore).
 *   configurarNumLookupSiac('clave')
 * Token API: configurarSiacApiToken('…')  — mismo valor que VITE_SIAC_BUZONES_TOKEN
 */

/** Respuesta JSON de doPost. No usa JSONP: un callback reflejado sería XSS. */
function siacWebJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj || {})).setMimeType(
    ContentService.MimeType.JSON
  );
}

function jsonpOrJson_(e, obj) {
  const cb = e && e.parameter && e.parameter.callback;
  const body = JSON.stringify(obj);
  if (cb && /^[A-Za-z_$][\w$]*$/.test(String(cb))) {
    return ContentService
      .createTextOutput(String(cb) + '(' + body + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Punto de entrada HTTP del Web App SIAC.
 * ?page=api&action=lookupPhone&phone=+1…
 * ?page=api&action=ping
 * ?page=api&action=notifyGestion&gestionId=…&kind=oficina|cita|trasladoRemitente|trasladoArea
 * ?page=api&action=notifyAcceso&email=… | &emails=a,b,c
 * ?page=api&action=marcarPrimerAcceso&idToken=… (MarcasSicap.js; ID token Firebase, sin token compartido)
 * ?page=api&action=marcarCierreSesion&idToken=… (MarcasSicap.js; ID token Firebase, sin token compartido; sin dedupe)
 * ?page=api&action=pingBuzones|listCorreos|syncCorreos|detalleCorreo|cerrarCorreo (BuzonesSiac.js)
 *
 * POST (mismo /exec, Content-Type text/plain, cuerpo JSON):
 *   { action: 'enviarCapturaPantalla', idToken, imageBase64, ... }
 *   CapturasChat.js — Drive + webhook de Google Chat. Siempre responde JSON.
 */
function doGet(e) {
  const page = e && e.parameter && e.parameter.page;
  const action = e && e.parameter && e.parameter.action;

  if (page === 'api' && action === 'ping') {
    try {
      assertSiacApiToken_(e);
      return jsonpOrJson_(e, {
        success: true,
        app: 'SIAC',
        authenticated: true,
        numLookupConfigured: !!String(PropertiesService.getScriptProperties().getProperty('NUM_LOOKUP_API_KEY') || '').trim(),
        gmailCuentaBuzones: typeof siacGmailCuentaBuzones_ === 'function' ? siacGmailCuentaBuzones_() : '',
        gmailBuzonesOk: typeof siacGmailServicioOk_ === 'function' ? siacGmailServicioOk_() : false
      });
    } catch (authErr) {
      return jsonpOrJson_(e, { success: true, app: 'SIAC', authenticated: false });
    }
  }

  if (page === 'api' && action === 'marcarPrimerAcceso') {
    try {
      return jsonpOrJson_(e, handleMarcarPrimerAccesoApi_(e));
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: String(err && err.message ? err.message : err)
      });
    }
  }

  if (page === 'api' && action === 'marcarCierreSesion') {
    try {
      return jsonpOrJson_(e, handleMarcarCierreSesionApi_(e));
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: String(err && err.message ? err.message : err)
      });
    }
  }

  if (
    page === 'api' &&
    action &&
    typeof handleSiacBuzonesApi_ === 'function'
  ) {
    const buz = handleSiacBuzonesApi_(e);
    if (buz) return jsonpOrJson_(e, buz);
  }

  if (page === 'api' && action === 'lookupPhone') {
    try {
      assertSiacApiToken_(e);
      const phone = (e.parameter && (e.parameter.phone || e.parameter.telefono)) || '';
      const out = lookupPhoneSiac_(phone);
      return jsonpOrJson_(e, out);
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        country: 'Internacional (Error)',
        message: String(err && err.message ? err.message : err)
      });
    }
  }

  if (page === 'api' && action === 'notifyGestion') {
    try {
      assertSiacApiToken_(e);
      const gestionId = (e.parameter && e.parameter.gestionId) || '';
      const kind = (e.parameter && e.parameter.kind) || '';
      const out = notifyGestionCc(gestionId, kind);
      return jsonpOrJson_(e, out);
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: String(err && err.message ? err.message : err)
      });
    }
  }

  if (page === 'api' && action === 'notifyAcceso') {
    try {
      assertSiacApiToken_(e);
      const one = (e.parameter && e.parameter.email) || '';
      const many = (e.parameter && e.parameter.emails) || '';
      const out = notifyAccesoSiac(many || one);
      return jsonpOrJson_(e, out);
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: String(err && err.message ? err.message : err)
      });
    }
  }

  if (page === 'api' && action === 'productividadHist') {
    try {
      assertSiacApiToken_(e);
      const out = siacProductividadHist_({
        sedeId: (e.parameter && e.parameter.sedeId) || '',
        desde: (e.parameter && e.parameter.desde) || '',
        hasta: (e.parameter && e.parameter.hasta) || '',
        colaId: (e.parameter && e.parameter.colaId) || '',
        agente: (e.parameter && e.parameter.agente) || '',
        tipoDoc: (e.parameter && e.parameter.tipoDoc) || '',
        documento: (e.parameter && e.parameter.documento) || '',
      });
      return jsonpOrJson_(e, out);
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: String(err && err.message ? err.message : err),
      });
    }
  }

  return jsonpOrJson_(e, {
    success: false,
    message:
      'SIAC Web API. GET page=api&action=ping|lookupPhone|marcarPrimerAcceso|marcarCierreSesion|notifyGestion|notifyAcceso|productividadHist|listCorreos|syncCorreos|detalleCorreo|pingBuzones|cerrarCorreo. POST JSON action=enviarCapturaPantalla|enviarCapturaPantallaAutomatica'
  });
}

function lookupPhoneSiac_(phone) {
  const apiKey = String(
    PropertiesService.getScriptProperties().getProperty('NUM_LOOKUP_API_KEY') || ''
  ).trim();
  if (!apiKey) {
    return {
      success: false,
      valid: false,
      country: 'Internacional (configure NUM_LOOKUP_API_KEY en GAS SIAC)'
    };
  }

  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) {
    return { success: false, valid: false, country: 'Internacional (teléfono vacío)' };
  }

  const encoded = encodeURIComponent(digits.startsWith('+') ? digits : '+' + digits);
  const url = 'https://api.numlookupapi.com/v1/validate/' + encoded + '?apikey=' + encodeURIComponent(apiKey);
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  const code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    return { success: false, valid: false, country: 'Internacional (API ' + code + ')' };
  }

  let data;
  try {
    data = JSON.parse(resp.getContentText() || '{}');
  } catch (parseErr) {
    return { success: false, valid: false, country: 'Internacional (respuesta inválida)' };
  }

  const country = String(data.country_name || data.country || '').trim();
  const valid = data.valid === true;
  if (!country) {
    return { success: true, valid: valid, country: 'Internacional (No identificado)' };
  }
  return {
    success: true,
    valid: valid,
    country: country,
    countryCode: data.country_code || '',
    location: data.location || '',
    country_name: country,
    country_code: data.country_code || ''
  };
}

/**
 * Ejecutar UNA vez en el editor (con la clave NumLookup):
 *   configurarNumLookupSiac('pega_clave')
 */
function configurarNumLookupSiac(apiKey) {
  const val = String(apiKey || '').trim();
  if (!val || val.length < 8) {
    return { success: false, message: 'Clave vacía o demasiado corta.' };
  }
  PropertiesService.getScriptProperties().setProperty('NUM_LOOKUP_API_KEY', val);
  try {
    if (typeof saveConfigProperty === 'function') {
      // No espejar la key en el Sheet (evita exponer secreto en Drive).
      // Solo Properties.
    }
  } catch (e) { /* ignore */ }
  return {
    success: true,
    message: 'NUM_LOOKUP_API_KEY guardada en Script Properties (SIAC).',
    preview: val.slice(0, 4) + '…' + val.slice(-4)
  };
}

/** Diagnóstico sin revelar la key. */
function estadoNumLookupSiac() {
  const t = String(PropertiesService.getScriptProperties().getProperty('NUM_LOOKUP_API_KEY') || '').trim();
  return { configured: !!t, length: t.length };
}

/**
 * POST del Web App existente (/exec). No crear otra implementación.
 * El front envía Content-Type text/plain y un JSON en el cuerpo.
 * Siempre devuelve ContentService JSON. No llama a logAction.
 * La primera línea de traza se escribe antes de JSON.parse.
 */
function doPost(e) {
  siacDoPostActivo_ = true;
  var traza = null;
  try {
    if (typeof nuevaTrazaCaptura_ === 'function') {
      trazaCapturaActual_ = nuevaTrazaCaptura_('doPost');
      traza = trazaCapturaActual_;
    }
  } catch (ignoreNueva) {
    traza = null;
  }
  var raw = '';
  try {
    raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '';
  } catch (ignoreRaw) {
    raw = '';
  }
  try {
    if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'inicio', 'bytes=' + raw.length);
  } catch (ignoreInicio) {}
  try {
    if (!raw) {
      return responderPostCaptura_(traza, { success: false, ok: false, message: 'Cuerpo JSON vacío.' });
    }
    var body;
    try {
      body = JSON.parse(raw);
    } catch (parseErr) {
      try {
        if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'error', parseErr);
      } catch (ignoreParseLog) {}
      try {
        if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'parse', 'invalido');
      } catch (ignoreParseEtapa) {}
      return responderPostCaptura_(traza, { success: false, ok: false, message: 'El cuerpo no es JSON.' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return responderPostCaptura_(traza, { success: false, ok: false, message: 'Cuerpo JSON inválido.' });
    }
    var action = String(body.action || '').trim();
    try {
      if (typeof anotarTrazaCaptura_ === 'function') {
        anotarTrazaCaptura_(traza, 'parse', 'action=' + (action || 'vacia') + ' bytes=' + raw.length);
      }
    } catch (ignoreAccion) {}
    var resultado;
    if (action === 'enviarCapturaPantalla') {
      resultado = handleEnviarCapturaPantallaPost_(body);
    } else if (action === 'enviarCapturaPantallaAutomatica') {
      resultado = handleEnviarCapturaPantallaAutomaticaPost_(body);
    } else {
      resultado = {
        success: false,
        ok: false,
        message: 'Acción POST no reconocida. Use action=enviarCapturaPantalla o enviarCapturaPantallaAutomatica.'
      };
    }
    return responderPostCaptura_(traza, resultado);
  } catch (err) {
    try {
      if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'error', err);
    } catch (ignoreErr) {}
    try {
      return responderPostCaptura_(traza, {
        success: false,
        ok: false,
        message: String(err && err.message ? err.message : err).substring(0, 300)
      });
    } catch (errSalida) {
      try {
        if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'error', errSalida);
      } catch (ignoreSalida) {}
      return ContentService.createTextOutput('{"success":false,"ok":false,"message":"Error al responder."}').setMimeType(
        ContentService.MimeType.JSON
      );
    }
  } finally {
    siacDoPostActivo_ = false;
  }
}

/** Quita imagen, token y cualquier campo largo. El front solo necesita success y message. */
function respuestaCapturaCorta_(obj) {
  var src = obj && typeof obj === 'object' ? obj : {};
  var url = String(src.url || src.fileUrl || '').substring(0, 300);
  var fileId = String(src.fileId || '').substring(0, 80);
  var out = {
    success: src.success === true,
    ok: src.success === true,
    message: String(src.message || '').substring(0, 300)
  };
  if (fileId) out.fileId = fileId;
  if (url) {
    out.url = url;
    out.fileUrl = url;
  }
  if (src.code) out.code = String(src.code).substring(0, 40);
  if (src.ts) out.ts = String(src.ts).substring(0, 40);
  return out;
}

/** Arma el JSON de doPost. No llama a getContent ni a la hoja de log. */
function responderPostCaptura_(traza, obj) {
  var corto = respuestaCapturaCorta_(obj);
  var salida;
  try {
    salida = siacWebJson_(corto);
  } catch (errJson) {
    try {
      if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'error', errJson);
    } catch (ignoreJson) {}
    salida = ContentService.createTextOutput('{"success":false,"ok":false,"message":"Error al responder."}').setMimeType(
      ContentService.MimeType.JSON
    );
  }
  try {
    if (typeof anotarTrazaCaptura_ === 'function') {
      anotarTrazaCaptura_(traza, 'respuesta', 'chars=' + JSON.stringify(corto).length);
    }
  } catch (ignoreResp) {}
  try {
    if (typeof anotarTrazaCaptura_ === 'function') {
      anotarTrazaCaptura_(traza, 'antes de return', corto.success ? 'ok' : 'fail');
    }
  } catch (ignoreRet) {}
  return salida;
}
