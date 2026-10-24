/**
 * Correo de bienvenida / acceso SIAC (invitación).
 * Web API: ?page=api&action=notifyAcceso&email=… | &emails=a,b,c
 * Solo envía si existe userInvites/{email} (evita spam arbitrario).
 */

function _siacAccesoOrigin_() {
  var o =
    (typeof getProp === 'function' && getProp('SIAC_PUBLIC_ORIGIN')) ||
    PropertiesService.getScriptProperties().getProperty('SIAC_PUBLIC_ORIGIN') ||
    'https://siac-mtps.web.app';
  return String(o).replace(/\/$/, '');
}

/**
 * @param {string} emailCsv un correo o varios separados por coma
 * @returns {{ success: boolean, message?: string, sent?: number, failed?: string[] }}
 */
function notifyAccesoSiac(emailCsv) {
  var raw = String(emailCsv || '').trim();
  if (!raw) return { success: false, message: 'Falta email', sent: 0 };
  if (raw.length > 2000) return { success: false, message: 'Lista de correos demasiado larga', sent: 0 };
  var parts = raw.split(/[,;\s]+/).map(function (s) {
    return String(s || '').trim().toLowerCase();
  }).filter(Boolean);
  var uniq = [];
  var seen = {};
  parts.forEach(function (e) {
    if (!seen[e]) {
      seen[e] = true;
      uniq.push(e);
    }
  });
  if (!uniq.length) return { success: false, message: 'Falta email', sent: 0 };
  if (uniq.length > 20) return { success: false, message: 'Demasiados correos en una sola solicitud', sent: 0 };
  for (var j = 0; j < uniq.length; j++) {
    if (uniq[j].length > 120 || uniq[j].indexOf('@') < 1) {
      return { success: false, message: 'Correo inválido en la lista', sent: 0 };
    }
  }

  var sent = 0;
  var failed = [];
  for (var i = 0; i < uniq.length; i++) {
    var r = enviarCorreoAccesoSiac_(uniq[i]);
    if (r.success) sent++;
    else failed.push(uniq[i] + ': ' + (r.message || 'error'));
  }
  return {
    success: sent > 0,
    sent: sent,
    message:
      sent === uniq.length
        ? 'Correo(s) enviado(s): ' + sent
        : 'Enviados ' + sent + '/' + uniq.length + (failed.length ? '. Fallos: ' + failed.join('; ') : ''),
    failed: failed,
  };
}

function enviarCorreoAccesoSiac_(email) {
  var em = String(email || '').trim().toLowerCase();
  if (!/@mtps\.gob\.sv$/i.test(em)) {
    return { success: false, message: 'Correo no institucional' };
  }
  try {
    var inv = siacFsGetDocument('userInvites', em);
    if (!inv.success || !inv.data) {
      return { success: false, message: 'Sin invitación en SIAC' };
    }
    if (inv.data.activo === false) {
      return { success: false, message: 'Invitación inactiva' };
    }
  } catch (err) {
    return {
      success: false,
      message: String(err && err.message ? err.message : err),
    };
  }

  var url = _siacAccesoOrigin_() + '/';
  var asunto = '[SIAC] Acceso al Sistema Integral de Atención al Ciudadano';
  var cuerpo =
    'Estimado(a) colaborador(a),\n\n' +
    'Se le ha otorgado acceso al Sistema Integral de Atención al Ciudadano (SIAC).\n\n' +
    'Ingrese con su cuenta institucional Google (@mtps.gob.sv) en:\n' +
    url +
    '\n\n' +
    'Si es su primer ingreso y cuenta con roles operativos, el sistema le pedirá completar su ficha personal.\n\n' +
    'Este mensaje es informativo; no responda a este correo.\n\n' +
    'Ministerio de Trabajo y Previsión Social\n' +
    'SIAC — ' +
    url;

  try {
    MailApp.sendEmail({
      to: em,
      subject: asunto,
      body: cuerpo,
    });
    return { success: true };
  } catch (err2) {
    return {
      success: false,
      message: String(err2 && err2.message ? err2.message : err2),
    };
  }
}
