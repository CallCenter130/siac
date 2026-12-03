/**
 * SIAC — Web API mínima (JSONP) para Hosting / Mant / Call Center.
 * Proyecto: scriptId en .clasp.json local (no versionado).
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

/** Respuesta fija si no hay token ni identidad. Sin nombres de acción ni ayuda de uso. */
function respuestaNoAutorizado_(e) {
  return jsonpOrJson_(e, { success: false, message: 'No autorizado' });
}

function siacErrorEsTokenApi_(err) {
  var m = String(err && err.message ? err.message : err);
  return m.indexOf('Token API SIAC') !== -1 || m.indexOf('API SIAC no configurada') !== -1 || m === 'No autorizado';
}

/** Fallos de token o de identidad. No incluye errores de negocio (rol, cupo, imagen). */
function siacErrorEsIdentidad_(err) {
  if (siacErrorEsTokenApi_(err)) return true;
  var m = String(err && err.message ? err.message : err);
  if (!m) return true;
  if (m.indexOf('Falta idToken') === 0) return true;
  if (m.indexOf('ID token') === 0) return true;
  if (m.indexOf('FIREBASE_WEB_API_KEY') !== -1) return true;
  if (m === 'Usuario deshabilitado.') return true;
  if (m.indexOf('Solo cuentas ') === 0) return true;
  if (m === 'Email no verificado.') return true;
  return false;
}

/** No revela nombres de Script Properties ni el catálogo de acciones. */
function mensajePublicoApi_(err) {
  if (siacErrorEsIdentidad_(err)) return 'No autorizado';
  return String(err && err.message ? err.message : err);
}

/**
 * Punto de entrada HTTP del Web App SIAC.
 * ?page=api&action=lookupPhone&phone=+1…
 * ?page=api&action=ping
 * ?page=api&action=historialAtus&keyAtus=… (HistorialGestionesAtus.js; token + ID token + rol)
 * ?page=api&action=notifyGestion&gestionId=…&kind=oficina|cita|trasladoRemitente|trasladoArea
 * ?page=api&action=notifyAcceso&email=… | &emails=a,b,c
 * ?page=api&action=marcarPrimerAcceso&idToken=… (MarcasSicap.js; ID token Firebase, sin token compartido)
 * ?page=api&action=marcarCierreSesion&idToken=… (MarcasSicap.js; ID token Firebase, sin token compartido; sin dedupe)
 * ?page=api&action=pingBuzones|listCorreos|syncCorreos|detalleCorreo|cerrarCorreo (BuzonesSiac.js)
 *
 * POST (mismo /exec, Content-Type text/plain, cuerpo JSON):
 *   { action: 'enviarCapturaPantalla', idToken, imageBase64, ... }
 *   CapturasChat.js — Drive + webhook de Google Chat. Siempre responde JSON.
 *   { action: 'consultaSupervisionSicap', token, agenteEmail, fecha, telefono?, correo? }
 *   { action: 'consultaSupervisionRangoSicap', token, desdeSv, hastaSv, agenteEmail }
 *   { action: 'consultaFoliosMqSicap', token, agenteEmail, desdeEvento, hastaEvento }
 *   { action: 'informeEstadisticoDaSicap', token, anio, mes } — informe DA CC (cuadros 1–5)
 *   { action: 'eficienciaCcMes', idToken, anio, mes } — eficiencia PBX del mes
 *   { action: 'syncSolicitudInspeccion', idToken, desde, hasta, filas } — Sheet SolicitudInspeccion (replace periodo)
 *   { action: 'readSolicitudInspeccion', idToken, desde, hasta } — lectura Sheet SolicitudInspeccion
 *   { action: 'appendSolicitudInspeccionDia', idToken, filas? } — append dedupe diario
 *   SupervisionSicap.js — SOLO LECTURA, token propio SICAP_SERVICE_TOKEN (sin idToken/App
 *   Check, independiente de SIAC_AUTH_MODE). Ver gas/docs/API-SUPERVISION-SICAP.md.
 */
function siacDoGetRutas_(e) {
  const page = e && e.parameter && e.parameter.page;
  const action = e && e.parameter && e.parameter.action;

  if (page === 'api' && action === 'ping') {
    try {
      assertSiacApiToken_(e);
    } catch (errPing) {
      return respuestaNoAutorizado_(e);
    }
    return jsonpOrJson_(e, { success: true });
  }

  if (page === 'api' && action === 'marcarPrimerAcceso') {
    try {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(e, 'marcarPrimerAcceso');
      return jsonpOrJson_(e, handleMarcarPrimerAccesoApi_(e));
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err)
      });
    }
  }

  if (page === 'api' && action === 'marcarCierreSesion') {
    try {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(e, 'marcarCierreSesion');
      return jsonpOrJson_(e, handleMarcarCierreSesionApi_(e));
    } catch (err) {
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err)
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
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, 'lookupPhone');
      const phone = (e.parameter && (e.parameter.phone || e.parameter.telefono)) || '';
      const out = lookupPhoneSiac_(phone);
      return jsonpOrJson_(e, out);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        success: false,
        country: 'Internacional (Error)',
        message: mensajePublicoApi_(err)
      });
    }
  }

  if (page === 'api' && action === 'notifyGestion') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, 'notifyGestion');
      const gestionId = (e.parameter && e.parameter.gestionId) || '';
      const kind = (e.parameter && e.parameter.kind) || '';
      const out = notifyGestionCc(gestionId, kind);
      return jsonpOrJson_(e, out);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err)
      });
    }
  }

  if (page === 'api' && action === 'notifyAcceso') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, 'notifyAcceso');
      const one = (e.parameter && e.parameter.email) || '';
      const many = (e.parameter && e.parameter.emails) || '';
      const out = notifyAccesoSiac(many || one);
      return jsonpOrJson_(e, out);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err)
      });
    }
  }

  if (page === 'api' && action === 'registrarCalculoLiquidacion') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, action);
      const out = handleRegistrarCalculoLiquidacion_(e.parameter || {});
      return jsonpOrJson_(e, out);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, { success: false, message: mensajePublicoApi_(err) });
    }
  }

  if (page === 'api' && action === 'listarCalculosLiquidacion') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, action);
      var identList =
        typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
      const outList = handleListarCalculosLiquidacion_(
        e.parameter || {},
        (identList && identList.email) || '',
      );
      return jsonpOrJson_(e, outList);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, { success: false, message: mensajePublicoApi_(err) });
    }
  }

  if (page === 'api' && action === 'reporteCalculosLiquidacion') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, action);
      var identRep =
        typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
      const outRep = handleReporteCalculosLiquidacion_(
        e.parameter || {},
        (identRep && identRep.email) || '',
      );
      return jsonpOrJson_(e, outRep);
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, { success: false, message: mensajePublicoApi_(err) });
    }
  }

  // Historial de gestiones del ATUS legado por KEY_ATUS (gas/atus/HistorialGestionesAtus.js).
  if (page === 'api' && action === 'historialAtus') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ !== 'function') throw new Error('No autorizado');
      exigirIdentidadSiac_(e, 'historialAtus');
      // Datos personales: el rol se exige siempre, aunque falte App Check en modo dual.
      exigirRolSiac_(e, 'historialAtus');
      const keyAtus = (e.parameter && e.parameter.keyAtus) || '';
      const sinCache = String((e.parameter && e.parameter.sinCache) || '') === '1';
      return jsonpOrJson_(e, historialGestionesAtus_(keyAtus, { sinCache: sinCache }));
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err),
      });
    }
  }

  if (page === 'api' && action === 'productividadHist') {
    try {
      assertSiacApiToken_(e);
      if (typeof exigirIdentidadSiac_ === 'function') exigirIdentidadSiac_(e, 'productividadHist');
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
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        success: false,
        message: mensajePublicoApi_(err),
      });
    }
  }

  if (page === 'api' && action === 'eficienciaCcMes' && typeof handleEficienciaCcMesPost_ === 'function') {
    try {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(e, 'eficienciaCcMes');
      return jsonpOrJson_(e, handleEficienciaCcMesPost_(e.parameter || {}));
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        ok: false,
        success: false,
        message: mensajePublicoApi_(err),
      });
    }
  }

  if (page === 'api' && action === 'plantaSemanalCc' && typeof handlePlantaSemanalCcPost_ === 'function') {
    try {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(e, 'plantaSemanalCc');
      return jsonpOrJson_(e, handlePlantaSemanalCcPost_(e.parameter || {}));
    } catch (err) {
      if (siacErrorEsTokenApi_(err)) return respuestaNoAutorizado_(e);
      return jsonpOrJson_(e, {
        ok: false,
        success: false,
        message: mensajePublicoApi_(err),
      });
    }
  }

  return respuestaNoAutorizado_(e);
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
  if (!digits || digits.length < 8 || digits.length > 15) {
    return { success: false, valid: false, country: 'Internacional (teléfono inválido)' };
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
/**
 * Acciones que doGet ya atiende. doPost las reenvía al mismo doGet para que
 * idToken y appCheckToken viajen en el cuerpo (text/plain) y no en el query:
 * el query de /exec no alcanza para los dos JWT y GAS veía falta:'appCheck'.
 * No crea otra implementación. callback no se copia: la respuesta es JSON.
 */
function siacAccionApiGet_(action) {
  switch (String(action || '')) {
    case 'ping':
    case 'marcarPrimerAcceso':
    case 'marcarCierreSesion':
    case 'pingBuzones':
    case 'listCorreos':
    case 'syncCorreos':
    case 'detalleCorreo':
    case 'cerrarCorreo':
    case 'lookupPhone':
    case 'notifyGestion':
    case 'notifyAcceso':
    case 'productividadHist':
    case 'eficienciaCcMes':
    case 'plantaSemanalCc':
    case 'historialAtus':
    case 'registrarCalculoLiquidacion':
    case 'listarCalculosLiquidacion':
    case 'reporteCalculosLiquidacion':
      return true;
    default:
      return false;
  }
}

function siacEventoApiDesdeCuerpo_(body) {
  var parameter = { page: 'api' };
  var src = body && typeof body === 'object' ? body : {};
  var k;
  for (k in src) {
    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
    if (k === 'callback') continue;
    var v = src[k];
    if (v == null) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      parameter[k] = String(v);
    }
  }
  if (!parameter.appCheckToken && parameter.appCheck) {
    parameter.appCheckToken = parameter.appCheck;
  }
  parameter.page = 'api';
  parameter.action = String(src.action || parameter.action || '');
  return { parameter: parameter };
}

function siacDoPostRutas_(e) {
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
    if (siacAccionApiGet_(action)) {
      siacEtapaWebApp_('reenvio-get');
      return siacDoGetRutas_(siacEventoApiDesdeCuerpo_(body));
    }
    if (action === 'enviarCapturaPantalla' || action === 'enviarCapturaPantallaAutomatica') {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || ''
          }
        },
        action
      );
    }
    try {
      if (typeof anotarTrazaCaptura_ === 'function') {
        anotarTrazaCaptura_(traza, 'parse', 'action=' + (action || 'vacia') + ' bytes=' + raw.length);
      }
    } catch (ignoreAccion) {}
    if (action === 'consultaSupervisionSicap' && typeof handleConsultaSupervisionSicapPost_ === 'function') {
      return sicapResponderPost_(handleConsultaSupervisionSicapPost_, body);
    }
    if (
      action === 'consultaSupervisionRangoSicap' &&
      typeof handleConsultaSupervisionRangoSicapPost_ === 'function'
    ) {
      return sicapResponderPost_(handleConsultaSupervisionRangoSicapPost_, body);
    }
    if (
      action === 'consultaFoliosMqSicap' &&
      typeof handleConsultaFoliosMqSicapPost_ === 'function'
    ) {
      return sicapResponderPost_(handleConsultaFoliosMqSicapPost_, body);
    }
    if (
      action === 'informeEstadisticoDaSicap' &&
      typeof handleInformeEstadisticoDaSicapPost_ === 'function'
    ) {
      return sicapResponderPost_(handleInformeEstadisticoDaSicapPost_, body);
    }
    if (action === 'eficienciaCcMes' && typeof handleEficienciaCcMesPost_ === 'function') {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || '',
          },
        },
        action
      );
      return siacWebJson_(handleEficienciaCcMesPost_(body));
    }
    if (action === 'plantaSemanalCc' && typeof handlePlantaSemanalCcPost_ === 'function') {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || '',
          },
        },
        action
      );
      return siacWebJson_(handlePlantaSemanalCcPost_(body));
    }
    if (
      action === 'syncSolicitudInspeccion' &&
      typeof handleSyncSolicitudInspeccionPost_ === 'function'
    ) {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || '',
          },
        },
        action
      );
      return siacWebJson_(handleSyncSolicitudInspeccionPost_(body));
    }
    if (
      action === 'readSolicitudInspeccion' &&
      typeof handleReadSolicitudInspeccionPost_ === 'function'
    ) {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || '',
          },
        },
        action
      );
      return siacWebJson_(handleReadSolicitudInspeccionPost_(body));
    }
    if (
      action === 'appendSolicitudInspeccionDia' &&
      typeof handleAppendSolicitudInspeccionDiaPost_ === 'function'
    ) {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || '',
          },
        },
        action
      );
      return siacWebJson_(handleAppendSolicitudInspeccionDiaPost_(body));
    }
    var resultado;
    if (action === 'gestionarAccesoUsuario') {
      if (typeof exigirIdentidadSiac_ !== 'function') {
        throw new Error('No autorizado');
      }
      exigirIdentidadSiac_(
        {
          parameter: {
            idToken: body.idToken,
            appCheckToken: body.appCheckToken || body.appCheck || ''
          }
        },
        action
      );
      resultado = gestionarAccesoUsuarioSiac_(body);
      return siacWebJson_(respuestaAccesoUsuarioSiac_(resultado));
    } else if (action === 'enviarCapturaPantalla') {
      resultado = handleEnviarCapturaPantallaPost_(body);
    } else if (action === 'enviarCapturaPantallaAutomatica') {
      resultado = handleEnviarCapturaPantallaAutomaticaPost_(body);
    } else {
      resultado = { success: false, ok: false, message: 'No autorizado' };
    }
    return responderPostCaptura_(traza, resultado);
  } catch (err) {
    if (action === 'gestionarAccesoUsuario') {
      return siacWebJson_(respuestaAccesoUsuarioSiac_({ ok: false, codigo: 'NO_AUTORIZADO' }));
    }
    try {
      if (typeof anotarTrazaCaptura_ === 'function') anotarTrazaCaptura_(traza, 'error', err);
    } catch (ignoreErr) {}
    try {
      return responderPostCaptura_(traza, {
        success: false,
        ok: false,
        message: mensajePublicoApi_(err).substring(0, 300)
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

/* ------------------------------------------------------------------------- *
 * Envoltura de doGet/doPost: ninguna excepción sale sin respuesta JSON/JSONP.
 * Registra la acción, la etapa y el tiempo con console.log / console.error
 * (panel Ejecuciones) y guarda los últimos errores en la Script Property
 * SIAC_WEBAPP_ERRORES (ver verErroresWebAppSiac en el editor).
 * ------------------------------------------------------------------------- */
var SIAC_WEBAPP_ERRORES_PROP_ = 'SIAC_WEBAPP_ERRORES';
var SIAC_WEBAPP_ERRORES_MAX_ = 20;
var SIAC_WEBAPP_ERRORES_MAX_JSON_ = 8500;
/** Acciones de las que siempre se registra la duración. El resto, solo si pasa de 3 s. */
var SIAC_WEBAPP_LOG_SIEMPRE_ = { plantaSemanalCc: true, eficienciaCcMes: true };
var siacWebAppCtx_ = null;

function doGet(e) {
  return siacEjecutarWebApp_('GET', e, siacDoGetRutas_);
}

function doPost(e) {
  return siacEjecutarWebApp_('POST', e, siacDoPostRutas_);
}

/** Marca la etapa actual de la ejecución del Web App (no lanza nunca). */
function siacEtapaWebApp_(etapa) {
  try {
    if (!siacWebAppCtx_) return;
    var ms = Date.now() - siacWebAppCtx_.t0;
    siacWebAppCtx_.etapa = String(etapa || '').substring(0, 40);
    siacWebAppCtx_.etapas.push(siacWebAppCtx_.etapa + '@' + ms);
    if (siacWebAppCtx_.etapas.length > 30) siacWebAppCtx_.etapas.shift();
  } catch (ignore) {}
}

function siacAccionWebApp_(metodo, e) {
  try {
    if (metodo === 'GET') {
      return String((e && e.parameter && e.parameter.action) || '').substring(0, 60);
    }
    var raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '';
    var m = /"action"\s*:\s*"([A-Za-z0-9_]{1,60})"/.exec(raw.substring(0, 4000));
    return m ? m[1] : '';
  } catch (ignore) {
    return '';
  }
}

function siacEjecutarWebApp_(metodo, e, rutas) {
  var accion = siacAccionWebApp_(metodo, e);
  var ctx = { metodo: metodo, accion: accion, t0: Date.now(), etapa: 'inicio', etapas: [] };
  siacWebAppCtx_ = ctx;
  try {
    var out = rutas(e);
    siacEtapaWebApp_('fin');
    var ms = Date.now() - ctx.t0;
    if (SIAC_WEBAPP_LOG_SIEMPRE_[accion] || ms > 3000) {
      try {
        console.log('[SIAC WebApp] ' + metodo + ' ' + (accion || '-') + ' OK ' + ms + ' ms · ' + ctx.etapas.join(' '));
      } catch (ignoreLog) {}
    }
    if (!out) throw new Error('La ruta no devolvió respuesta');
    return out;
  } catch (err) {
    var etapa = ctx.etapa || 'desconocida';
    var detalle = String(err && err.message ? err.message : err).substring(0, 300);
    try {
      console.error(
        '[SIAC WebApp] ' + metodo + ' ' + (accion || '-') + ' ERROR etapa=' + etapa + ' ' +
          (Date.now() - ctx.t0) + ' ms: ' + detalle + '\n' + String((err && err.stack) || '') +
          '\netapas: ' + ctx.etapas.join(' ')
      );
    } catch (ignoreConsole) {}
    registrarErrorWebAppSiac_(metodo, accion, etapa, err, Date.now() - ctx.t0);
    var publico = 'Error interno';
    try {
      publico = mensajePublicoApi_(err);
    } catch (ignoreMsg) {}
    var cuerpo = {
      success: false,
      ok: false,
      message: String(publico).substring(0, 200) + ' (etapa: ' + etapa + ')',
      stage: etapa,
      action: accion,
    };
    try {
      if (metodo === 'GET') return jsonpOrJson_(e, cuerpo);
      return siacWebJson_(cuerpo);
    } catch (errSalida) {
      return ContentService.createTextOutput(
        '{"success":false,"ok":false,"message":"Error al responder.","stage":"respuesta"}'
      ).setMimeType(ContentService.MimeType.JSON);
    }
  } finally {
    siacWebAppCtx_ = null;
  }
}

/** Guarda el error en Script Properties (últimos 20, < 9 KB). Nunca lanza. */
function registrarErrorWebAppSiac_(metodo, accion, etapa, err, ms) {
  try {
    var props = PropertiesService.getScriptProperties();
    var lista = [];
    try {
      lista = JSON.parse(props.getProperty(SIAC_WEBAPP_ERRORES_PROP_) || '[]');
      if (!Array.isArray(lista)) lista = [];
    } catch (ignoreParse) {
      lista = [];
    }
    var msg = String(err && err.message ? err.message : err)
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]')
      .substring(0, 200);
    var stack = String((err && err.stack) || '')
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]')
      .substring(0, 300);
    lista.push({
      t: new Date().toISOString(),
      m: metodo,
      a: accion,
      etapa: etapa,
      ms: ms,
      msg: msg,
      stack: stack,
    });
    lista = lista.slice(-SIAC_WEBAPP_ERRORES_MAX_);
    var json = JSON.stringify(lista);
    while (lista.length > 1 && json.length > SIAC_WEBAPP_ERRORES_MAX_JSON_) {
      lista.shift();
      json = JSON.stringify(lista);
    }
    props.setProperty(SIAC_WEBAPP_ERRORES_PROP_, json);
  } catch (ignore) {}
}

/** Editor GAS (archivo siac/WebApi.js): muestra los últimos errores capturados del Web App. */
function verErroresWebAppSiac() {
  var raw = PropertiesService.getScriptProperties().getProperty(SIAC_WEBAPP_ERRORES_PROP_) || '[]';
  var lista = [];
  try {
    lista = JSON.parse(raw);
  } catch (ignore) {}
  if (!lista.length) {
    Logger.log('Sin errores registrados del Web App.');
    return lista;
  }
  for (var i = 0; i < lista.length; i++) {
    var x = lista[i];
    Logger.log(x.t + ' ' + x.m + ' ' + x.a + ' etapa=' + x.etapa + ' ' + x.ms + ' ms · ' + x.msg + (x.stack ? '\n  ' + x.stack : ''));
  }
  return lista;
}

/** Editor GAS (archivo siac/WebApi.js): borra el registro de errores del Web App. */
function limpiarErroresWebAppSiac() {
  PropertiesService.getScriptProperties().deleteProperty(SIAC_WEBAPP_ERRORES_PROP_);
  return { success: true };
}
