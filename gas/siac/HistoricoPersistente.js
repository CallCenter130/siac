/**
 * SIAC — Histórico persistente gestiones + casos (F1.4 · docs/18 §4.3).
 * Completa el fin de día: turnos ya viven en FinDeDia.js; aquí gestiones y casos cerrados.
 *
 *   archivarHistoricoFinDeDia(fecha?)     → turnos + gestiones + casos
 *   archivarGestionesFinDeDia(fecha?)
 *   archivarCasosFinDeDia(fecha?)
 */

var HIST_GESTIONES_HEADERS = [
  'fechaArchivo',
  'gestion_id',
  'origen',
  'key_atus',
  'tramite_cod',
  'tramite_nombre',
  'valor_extra',
  'oficina_cod',
  'oficina_nombre',
  'unidad_id',
  'proviene',
  'canal',
  'subcanal',
  'tipo_servicio',
  'estado',
  'prioridad',
  'call_id',
  'email_thread_id',
  'comentario_usuario',
  'respuesta_colaborador',
  'turno_id',
  'caso_id',
  'sede_id',
  'agente_email',
  'comentario',
  'registrado_en',
  'archivado_en',
];

var HIST_CASOS_HEADERS = [
  'fechaArchivo',
  'caso_id',
  'key_atus',
  'canal_apertura',
  'estado',
  'sede_id',
  'servicio_id',
  'ciudadano_nombre',
  'ciudadano_tipo_doc',
  'ciudadano_doc_norm',
  'abierto_at',
  'cerrado_at',
  'turno_ids',
  'gestion_ids',
  'flag_nc',
  'archivado_en',
];

/**
 * Orquesta turnos + gestiones + casos del día (F1.4).
 * @returns {{ ok: boolean, message: string, turnos?: object, gestiones?: object, casos?: object }}
 */
function archivarHistoricoFinDeDia(fechaYmd, opts) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(90 * 1000)) {
    return { ok: false, message: 'Otro archivado histórico en curso' };
  }
  try {
    var fecha = String(fechaYmd || '').trim() || _siacFechaAyerSv_();
    var o = opts || {};
    // Core directo: archivarTurnosFinDeDia también usa LockService (no reentrante).
    var turnos = _archivarTurnosFinDeDiaCore_(fecha, o);
    var gestiones = archivarGestionesFinDeDia(fecha, o);
    var casos = archivarCasosFinDeDia(fecha, o);
    var outbox = { ok: true, filas: 0, exportado: false };
    try {
      outbox = exportarSicapOutboxAntiguo_();
    } catch (eOut) {
      outbox = { ok: false, filas: 0, exportado: false };
    }
    var solInsp = { ok: true, filas: 0 };
    try {
      if (typeof appendSolicitudInspeccionFinDeDia === 'function') {
        solInsp = appendSolicitudInspeccionFinDeDia(fecha);
      }
    } catch (eSol) {
      solInsp = { ok: false, filas: 0, message: eSol && eSol.message ? eSol.message : String(eSol) };
    }
    var ok = turnos.ok && gestiones.ok && casos.ok && solInsp.ok !== false;
    var msg =
      'Histórico ' +
      fecha +
      ': turnos=' +
      (turnos.rows || 0) +
      ' gestiones=' +
      (gestiones.rows || 0) +
      ' casos=' +
      (casos.rows || 0) +
      ' outbox=' +
      (outbox.filas || 0) +
      ' solInsp=' +
      (solInsp.filas || 0) +
      (ok ? '' : ' · CON ERRORES');
    logAction(ok ? 'INFO' : 'ERROR', 'archivarHistoricoFinDeDia', msg);
    if (o.ui) {
      try {
        SpreadsheetApp.getUi().alert(msg + (ok ? '' : '\n\n' + _siacHistErrores_(turnos, gestiones, casos)));
      } catch (eUi) {}
    }
    return {
      ok: ok,
      fecha: fecha,
      message: msg,
      turnos: turnos,
      gestiones: gestiones,
      casos: casos,
      solicitudInspeccion: solInsp,
    };
  } finally {
    lock.releaseLock();
  }
}

function _siacHistErrores_(turnos, gestiones, casos) {
  var parts = [];
  if (!turnos.ok) parts.push('Turnos: ' + turnos.message);
  if (!gestiones.ok) parts.push('Gestiones: ' + gestiones.message);
  if (!casos.ok) parts.push('Casos: ' + casos.message);
  return parts.join('\n');
}

function archivarGestionesFinDeDia(fechaYmd, opts) {
  var fecha = String(fechaYmd || '').trim() || _siacFechaAyerSv_();
  var histId = String(getProp('ID_FILE_HIST_GESTIONES') || '').trim();
  if (!histId) {
    return {
      ok: false,
      message: 'Falta ID_FILE_HIST_GESTIONES — bootstrapSiacDriveInfrastructure / syncConfigFromSheet',
    };
  }
  var docs;
  try {
    docs = _siacFsQueryPorRangoIso_('gestiones', 'registradoEn', fecha).docs;
  } catch (err) {
    return { ok: false, message: 'Firestore gestiones: ' + (err && err.message ? err.message : err) };
  }

  var archivadoEn = new Date().toISOString();
  var sheetRows = [];
  for (var i = 0; i < docs.length; i++) {
    var g = docs[i];
    sheetRows.push([
      fecha,
      g.gestionId || '',
      g.origen || 'ATUS',
      g.keyAtus || '',
      g.tramiteCod || '',
      g.tramiteNombre || '',
      g.valorExtra || '',
      g.oficinaCod || '',
      g.oficinaNombre || '',
      g.unidadId || '',
      g.proviene || '',
      g.canal || '',
      g.subcanal || '',
      g.tipoServicio || '',
      g.estado || '',
      g.prioridad || '',
      g.callId || '',
      g.emailThreadId || '',
      g.comentarioUsuario || '',
      g.respuestaColaborador || '',
      g.turnoId || '',
      g.casoId || '',
      g.sedeId || '',
      g.agenteEmail || '',
      g.comentario || '',
      g.registradoEn || '',
      archivadoEn,
    ]);
  }

  try {
    _siacHistAppendGeneric_(histId, 'DATOS', HIST_GESTIONES_HEADERS, sheetRows);
  } catch (e) {
    return { ok: false, message: 'Sheet HIST_GESTIONES: ' + e.message };
  }

  try {
    _siacHistWriteCsvNamed_('siac_hist_gestiones_' + fecha + '.csv', HIST_GESTIONES_HEADERS, sheetRows);
  } catch (eCsv) {
    logAction('WARN', 'archivarGestionesFinDeDia', 'CSV: ' + eCsv.message);
  }

  var purged = 0;
  var purgarProp = String(getProp('FIN_DIA_PURGE_FS') || 'N').toUpperCase() === 'S';
  var purgar = (opts && opts.purgarFs === true) || ((opts || {}).purgarFs !== false && purgarProp);
  if (purgar && docs.length) {
    var deletes = docs
      .filter(function (d) {
        return d.gestionId;
      })
      .map(function (d) {
        return { collection: 'gestiones', docId: d.gestionId };
      });
    purged = siacFsBatchDelete(deletes).count || 0;
  }

  var msg =
    'Gestiones ' + fecha + ': ' + docs.length + ' → SIAC_HIST_GESTIONES' + (purgar ? ' · purge=' + purged : '');
  logAction('INFO', 'archivarGestionesFinDeDia', msg);
  return { ok: true, fecha: fecha, rows: docs.length, purged: purged, message: msg };
}

/**
 * Archiva casos CERRADOS cuyo cerradoAt cae en la fecha operativa.
 * No borra casos ABIERTO.
 */
function archivarCasosFinDeDia(fechaYmd, opts) {
  var fecha = String(fechaYmd || '').trim() || _siacFechaAyerSv_();
  var histId = String(getProp('ID_FILE_HIST_CASOS') || '').trim();
  if (!histId) {
    return {
      ok: false,
      message: 'Falta ID_FILE_HIST_CASOS — bootstrapSiacDriveInfrastructure / syncConfigFromSheet',
    };
  }
  var docs;
  try {
    docs = _siacFsQueryPorRangoIso_('casos', 'cerradoAt', fecha).docs;
  } catch (err) {
    return { ok: false, message: 'Firestore casos: ' + (err && err.message ? err.message : err) };
  }

  // Solo cerrados (cerradoAt en rango ya implica cierre; filtramos por seguridad).
  docs = docs.filter(function (c) {
    return String(c.estado || '').toUpperCase() === 'CERRADO' || Boolean(c.cerradoAt);
  });

  var archivadoEn = new Date().toISOString();
  var sheetRows = [];
  for (var i = 0; i < docs.length; i++) {
    var c = docs[i];
    sheetRows.push([
      fecha,
      c.casoId || '',
      c.keyAtus || '',
      c.canalApertura || '',
      c.estado || '',
      c.sedeId || '',
      c.servicioId || '',
      c.ciudadanoNombre || '',
      c.ciudadanoTipoDoc || '',
      c.ciudadanoDocNorm || '',
      c.abiertoAt || '',
      c.cerradoAt || '',
      Array.isArray(c.turnoIds) ? c.turnoIds.join('|') : c.turnoIds || '',
      Array.isArray(c.gestionIds) ? c.gestionIds.join('|') : c.gestionIds || '',
      c.flagNc === true ? 'true' : 'false',
      archivadoEn,
    ]);
  }

  try {
    _siacHistAppendGeneric_(histId, 'DATOS', HIST_CASOS_HEADERS, sheetRows);
  } catch (e) {
    return { ok: false, message: 'Sheet HIST_CASOS: ' + e.message };
  }

  try {
    _siacHistWriteCsvNamed_('siac_hist_casos_' + fecha + '.csv', HIST_CASOS_HEADERS, sheetRows);
  } catch (eCsv) {
    logAction('WARN', 'archivarCasosFinDeDia', 'CSV: ' + eCsv.message);
  }

  var purged = 0;
  var purgarProp = String(getProp('FIN_DIA_PURGE_FS') || 'N').toUpperCase() === 'S';
  var purgar = (opts && opts.purgarFs === true) || ((opts || {}).purgarFs !== false && purgarProp);
  if (purgar && docs.length) {
    var deletes = docs
      .filter(function (d) {
        return d.casoId;
      })
      .map(function (d) {
        return { collection: 'casos', docId: d.casoId };
      });
    purged = siacFsBatchDelete(deletes).count || 0;
  }

  var msg = 'Casos ' + fecha + ': ' + docs.length + ' → SIAC_HIST_CASOS' + (purgar ? ' · purge=' + purged : '');
  logAction('INFO', 'archivarCasosFinDeDia', msg);
  return { ok: true, fecha: fecha, rows: docs.length, purged: purged, message: msg };
}

/**
 * Siguiente fecha calendario 'YYYY-MM-DD', en UTC puro (sin Utilities/Intl).
 * Pura y testeable: no depende del reloj ni de la zona del servidor GAS.
 */
function _siacFechaSiguienteUtc_(fechaYmd) {
  var p = String(fechaYmd).split('-');
  var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  d.setUTCDate(d.getUTCDate() + 1);
  var pad = function (n) {
    return (n < 10 ? '0' : '') + n;
  };
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

/**
 * Rango UTC del día SV 'fecha': [D T06:00:00.000Z, D+1 T06:00:00.000Z).
 * America/El_Salvador no observa horario de verano: offset fijo -06:00. Antes de este
 * cambio, _siacFsQueryPorRangoIso_ comparaba el ISO completo (registradoEn/cerradoAt)
 * contra fronteras de día UTC puro (medianoche UTC), no de día SV: las gestiones de
 * 18:00 a 23:59 hora SV (que caen en el día UTC siguiente) quedaban contadas en el
 * día equivocado. Los históricos ya archivados con la lógica anterior NO se recalculan
 * con este cambio — solo aplica a partir de este despliegue.
 */
function _siacRangoDiaSvUtc_(fechaYmd) {
  var siguiente = _siacFechaSiguienteUtc_(fechaYmd);
  return {
    desdeIso: fechaYmd + 'T06:00:00.000Z',
    hastaIso: siguiente + 'T06:00:00.000Z',
  };
}

/**
 * Consulta docs cuyo campo ISO (string) cae en el día SV 'fecha':
 * [fecha T06:00:00.000Z, fecha+1 T06:00:00.000Z). Ej. registradoEn / cerradoAt con
 * valores `2026-07-30T…`.
 */
function _siacFsQueryPorRangoIso_(collectionId, fieldPath, fecha) {
  var rango = _siacRangoDiaSvUtc_(fecha);
  var url =
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents:runQuery';

  var body = {
    structuredQuery: {
      from: [{ collectionId: collectionId }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: fieldPath },
                op: 'GREATER_THAN_OR_EQUAL',
                value: { stringValue: rango.desdeIso },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: fieldPath },
                op: 'LESS_THAN',
                value: { stringValue: rango.hastaIso },
              },
            },
          ],
        },
      },
      orderBy: [{ field: { fieldPath: fieldPath }, direction: 'ASCENDING' }],
      limit: 5000,
    },
  };

  var parsed = _siacFsFetch_(url, { method: 'post', payload: body });
  var out = [];
  if (!parsed || !parsed.length) return { docs: out };
  for (var i = 0; i < parsed.length; i++) {
    var item = parsed[i];
    if (!item.document || !item.document.fields) continue;
    var data = _siacFsFromFields_(item.document.fields);
    var name = String(item.document.name || '');
    var id = name.split('/').pop();
    if (collectionId === 'gestiones' && !data.gestionId) data.gestionId = id;
    if (collectionId === 'casos' && !data.casoId) data.casoId = id;
    // Arrays llegan como maps incompletos en _siacFsFromFields_; reparsear si hay arrayValue.
    data.turnoIds = _siacFsArrayField_(item.document.fields.turnoIds);
    data.gestionIds = _siacFsArrayField_(item.document.fields.gestionIds);
    out.push(data);
  }
  return { docs: out };
}

function _siacFsArrayField_(field) {
  if (!field || !field.arrayValue || !field.arrayValue.values) return [];
  return field.arrayValue.values.map(function (v) {
    if ('stringValue' in v) return v.stringValue;
    return '';
  });
}

function _siacHistAppendGeneric_(spreadsheetId, sheetName, headers, rows) {
  if (typeof respaldoSheetsAppend_ === 'function') {
    var dominioHist = headers === HIST_CASOS_HEADERS ? 'HIST_CASOS' : 'HIST_GESTIONES';
    respaldoSheetsAppend_(dominioHist, sheetName, headers, rows);
    return;
  }
  var ss = SpreadsheetApp.openById(spreadsheetId);
  var sh = ss.getSheetByName(sheetName) || ss.getSheets()[0];
  if (!sh) throw new Error('Sin hoja en spreadsheet ' + spreadsheetId);
  if (sh.getName() !== sheetName) {
    try {
      sh.setName(sheetName);
    } catch (e) {}
  }
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var first = String(sh.getRange(1, 1).getValue() || '');
    if (first !== headers[0]) {
      sh.insertRowBefore(1);
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  if (!rows.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  SpreadsheetApp.flush();
}

function _siacHistWriteCsvNamed_(fileName, headers, dataRows) {
  var folderId = String(getProp('ID_FOLDER_HISTORICOS') || '').trim();
  if (!folderId) return;
  var rows = [headers].concat(dataRows);
  var csv = typeof _siacBqToCsv === 'function' ? _siacBqToCsv(rows) : rows.join('\n');
  var folder = DriveApp.getFolderById(folderId);
  var existing = folder.getFilesByName(fileName);
  while (existing.hasNext()) existing.next().setTrashed(true);
  folder.createFile(Utilities.newBlob(csv, 'text/csv', fileName));
}

function archivarHistoricoFinDeDiaUi() {
  var ui = SpreadsheetApp.getUi();
  var def = _siacFechaAyerSv_();
  var r = ui.prompt(
    'Fin de día — histórico completo (F1.4)',
    'Fecha YYYY-MM-DD (default ayer: ' + def + ')\nArchiva turnos + gestiones + casos cerrados.',
    ui.ButtonSet.OK_CANCEL
  );
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var fecha = String(r.getResponseText() || '').trim() || def;
  var out = archivarHistoricoFinDeDia(fecha, { ui: true });
  if (!out.ok) ui.alert(out.message);
}
