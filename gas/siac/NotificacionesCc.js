/**
 * SIAC — Notificaciones Call Center (oficina / cita) + auto-cierre no-show.
 * Depende de: Firestore.js, MailApp, Config (getProp opcional).
 *
 * Web API: ?page=api&action=notifyGestion&gestionId=…&kind=oficina|cita
 * Trigger: instalarTriggerCitasCc() → cerrarDerivadasNoPresentadas cada hora
 */

function _ccPublicOrigin_() {
  var o =
    (typeof getProp === 'function' && getProp('SIAC_PUBLIC_ORIGIN')) ||
    PropertiesService.getScriptProperties().getProperty('SIAC_PUBLIC_ORIGIN') ||
    'https://siac-mtps.web.app';
  return String(o).replace(/\/$/, '');
}

function _ccUrlSeguimiento_(gestionId, token) {
  return (
    _ccPublicOrigin_() +
    '/seguimiento?g=' +
    encodeURIComponent(gestionId) +
    '&k=' +
    encodeURIComponent(token)
  );
}

function _ccFmtFechaSv_(iso) {
  try {
    var d = new Date(iso);
    return Utilities.formatDate(d, 'America/El_Salvador', "dd/MM/yyyy 'a las' HH:mm");
  } catch (e) {
    return String(iso || '');
  }
}

/**
 * @param {string} gestionId
 * @param {'oficina'|'cita'} kind
 * @returns {{ success: boolean, message?: string }}
 */
function notifyGestionCc(gestionId, kind) {
  var id = String(gestionId || '').trim();
  var k = String(kind || '').trim().toLowerCase();
  if (!id) return { success: false, message: 'Falta gestionId' };
  if (k !== 'oficina' && k !== 'cita') {
    return { success: false, message: 'kind debe ser oficina|cita' };
  }
  try {
    if (k === 'oficina') return enviarCorreoOficinaGestion(id);
    return enviarCorreoCitaCiudadano(id);
  } catch (err) {
    return {
      success: false,
      message: String(err && err.message ? err.message : err),
    };
  }
}

/**
 * Correo a correoOficina de la unidad (gestión ABIERTA).
 */
function enviarCorreoOficinaGestion(gestionId) {
  var got = siacFsGetDocument('gestiones', gestionId);
  if (!got.success || !got.data) {
    return { success: false, message: 'Gestión no encontrada' };
  }
  var g = got.data;
  if (String(g.origen || '') !== 'CALLCENTER') {
    return { success: false, message: 'No es gestión Call Center' };
  }

  var to = '';
  var unidadId = String(g.unidadId || '').trim();
  if (unidadId) {
    var u = siacFsGetDocument('orgUnidades', unidadId);
    if (u.success && u.data) {
      to = String(
        u.data.correoOficina || u.data.encargadoCorreo || u.data.enlaceCorreo || ''
      )
        .trim()
        .toLowerCase();
    }
  }
  if (!to) {
    return { success: false, message: 'Sin correo de oficina en la gestión/unidad' };
  }

  var asunto =
    '[SIAC Call Center] Gestión abierta · ' +
    String(g.tipoServicio || '') +
    ' · ' +
    String(g.casoId || gestionId);
  var cuerpo =
    'Se registró una gestión ABIERTA que requiere seguimiento de la oficina.\n\n' +
    'Caso: ' +
    String(g.casoId || '') +
    '\n' +
    'Gestión: ' +
    gestionId +
    '\n' +
    'Tipo de servicio: ' +
    String(g.tipoServicio || '') +
    '\n' +
    'Oficina: ' +
    String(g.oficinaNombre || g.oficinaCod || '') +
    '\n' +
    'Agente: ' +
    String(g.agenteEmail || '') +
    '\n' +
    'Comentario usuario:\n' +
    String(g.comentarioUsuario || '') +
    '\n\n' +
    'Respuesta del colaborador:\n' +
    String(g.respuestaColaborador || '') +
    '\n';

  MailApp.sendEmail({
    to: to,
    subject: asunto,
    body: cuerpo,
  });

  var ahora = new Date().toISOString();
  siacFsPatchDocument('gestiones', gestionId, {
    notificadoOficinaAt: ahora,
    notificadoOficinaA: to,
    actualizadoEn: ahora,
  });

  return { success: true, message: 'Correo enviado a ' + to };
}

/**
 * Correo al ciudadano con fecha/sede y link /seguimiento.
 */
function enviarCorreoCitaCiudadano(gestionId) {
  var got = siacFsGetDocument('gestiones', gestionId);
  if (!got.success || !got.data) {
    return { success: false, message: 'Gestión no encontrada' };
  }
  var g = got.data;
  var to = String(g.citaEmailSeguimiento || '').trim().toLowerCase();
  if (!to) return { success: false, message: 'Sin correo de seguimiento' };

  var token = String(g.citaToken || '').trim();
  var url =
    String(g.citaUrlSeguimiento || '').trim() ||
    (token ? _ccUrlSeguimiento_(gestionId, token) : '');

  var cuando = _ccFmtFechaSv_(g.citaProgramadaAt);
  var sede = String(g.citaSedeNombre || g.citaSedeId || '');

  var asunto = '[MTPS] Confirmación de cita presencial';
  var cuerpo =
    'Estimado/a ciudadano/a,\n\n' +
    'Se programó una cita presencial en el Ministerio de Trabajo y Previsión Social.\n\n' +
    'Fecha y hora: ' +
    cuando +
    '\n' +
    'Sede: ' +
    sede +
    '\n' +
    'Servicio: ' +
    String(g.tipoServicio || '') +
    '\n' +
    (g.citaNotas ? 'Notas: ' + String(g.citaNotas) + '\n' : '') +
    '\n' +
    (url
      ? 'Puede consultar el estado de su cita aquí:\n' + url + '\n\n'
      : '') +
    'El día de la cita, acérquese a la sede e identifíquese en kiosco o ventanilla.\n\n' +
    'Ministerio de Trabajo y Previsión Social\n';

  MailApp.sendEmail({
    to: to,
    subject: asunto,
    body: cuerpo,
  });

  return { success: true, message: 'Correo de cita enviado a ' + to };
}

/**
 * Cierra derivadas vencidas sin presentación.
 * @returns {{ success: boolean, closed: number, message: string }}
 */
function cerrarDerivadasNoPresentadas() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    return { success: false, closed: 0, message: 'Otro cierre de citas en curso' };
  }
  try {
    var nowIso = new Date().toISOString();
    var docs = _ccQueryDerivadasVencidas_(nowIso);
    var closed = 0;
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      if (d.presentadoAt) continue;
      if (String(d.citaEstado || '') === 'PRESENTADO') continue;
      if (String(d.citaEstado || '') === 'NO_PRESENTADO') continue;
      var id = String(d._id || d.gestionId || '');
      if (!id) continue;
      var patch = {
        estado: 'CERRADA',
        citaEstado: 'NO_PRESENTADO',
        cierreMotivo: 'NO_PRESENTADO',
        actualizadoEn: nowIso,
        actualizadoPor: 'system:citas-cc',
      };
      siacFsPatchDocument('gestiones', id, patch);
      var token = String(d.citaToken || '').trim();
      if (token) {
        try {
          siacFsPatchDocument('citaSeguimiento', token, {
            estadoCita: 'NO_PRESENTADO',
            actualizadoEn: nowIso,
          });
        } catch (eMirror) {
          /* espejo opcional */
        }
      }
      closed++;
    }
    var msg = 'No-show: ' + closed + ' gestión(es) cerrada(s)';
    if (typeof logAction === 'function') {
      logAction('INFO', 'cerrarDerivadasNoPresentadas', msg);
    }
    return { success: true, closed: closed, message: msg };
  } finally {
    lock.releaseLock();
  }
}

function _ccQueryDerivadasVencidas_(nowIso) {
  var url =
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents:runQuery';
  var body = {
    structuredQuery: {
      from: [{ collectionId: 'gestiones' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'origen' },
                op: 'EQUAL',
                value: { stringValue: 'CALLCENTER' },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'estado' },
                op: 'EQUAL',
                value: { stringValue: 'DERIVADA_PRESENCIAL' },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'citaProgramadaAt' },
                op: 'LESS_THAN',
                value: { stringValue: nowIso },
              },
            },
          ],
        },
      },
      orderBy: [{ field: { fieldPath: 'citaProgramadaAt' }, direction: 'ASCENDING' }],
      limit: 200,
    },
  };
  var parsed = _siacFsFetch_(url, { method: 'post', payload: body });
  var out = [];
  if (!parsed || !parsed.length) return out;
  for (var i = 0; i < parsed.length; i++) {
    var item = parsed[i];
    if (!item.document || !item.document.fields) continue;
    var data = _siacFsFromFields_(item.document.fields);
    var name = String(item.document.name || '');
    data._id = name.split('/').pop();
    out.push(data);
  }
  return out;
}

/** Instala trigger horario (cada hora) para no-show. */
function instalarTriggerCitasCc() {
  var handlers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < handlers.length; i++) {
    if (handlers[i].getHandlerFunction() === 'cerrarDerivadasNoPresentadasTrigger') {
      ScriptApp.deleteTrigger(handlers[i]);
    }
  }
  ScriptApp.newTrigger('cerrarDerivadasNoPresentadasTrigger')
    .timeBased()
    .everyHours(1)
    .create();
  return { success: true, message: 'Trigger citas CC cada hora instalado' };
}

function cerrarDerivadasNoPresentadasTrigger() {
  return cerrarDerivadasNoPresentadas();
}

function instalarTriggerCitasCcUi() {
  var r = instalarTriggerCitasCc();
  try {
    SpreadsheetApp.getUi().alert(r.message || 'OK');
  } catch (e) {
    /* editor sin UI */
  }
  return r;
}
