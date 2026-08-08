/**
 * SIAC — Fin de día: archiva turnos Firestore → Sheet SIAC_HIST_TURNOS (+ CSV en Drive).
 * F05.12 · F1.4 · docs/18 §4.3
 *
 * Flujo:
 *  1. Lee turnos de la fecha (America/El_Salvador)
 *  2. Append a hoja DATOS de ID_FILE_HIST_TURNOS
 *  3. Copia CSV en ID_FOLDER_HISTORICOS
 *  4. Si FIN_DIA_PURGE_FS=S: borra turnos + turnosPublicos de esa fecha y limpia colaState
 *  5. logAction INFO
 *
 * Uso:
 *   archivarTurnosFinDeDia()           → ayer (recomendado en trigger nocturno)
 *   archivarTurnosFinDeDia('2026-07-30')
 *   archivarHistoricoFinDeDia()        → turnos + gestiones + casos (F1.4)
 *   instalarTriggerFinDeDia()          → 23:20 SV, archiva el día en curso casi cerrado
 */

var FIN_DIA_HIST_HEADERS = [
  'fechaArchivo',
  'turno_id',
  'fecha',
  'sede_id',
  'cola_id',
  'servicio_id',
  'codigo',
  'estado',
  'prioridad',
  'requiere_registro',
  'dui_verificado',
  'ciudadano_key_atus',
  'ciudadano_tipo_doc',
  'ciudadano_doc_norm',
  'ciudadano_dui',
  'ciudadano_nombre',
  'cola_destino_id',
  'servicio_destino_id',
  'origen_llegada',
  'tomado_at',
  'llamado_at',
  'inicio_atencion_at',
  'fin_atencion_at',
  'veces_llamado',
  'reencolados',
  'origen_device_code',
  'caso_id',
  'archivado_en',
];

/**
 * @param {string=} fechaYmd  YYYY-MM-DD; default = ayer (SV)
 * @param {{ purgarFs?: boolean, ui?: boolean }=} opts
 * @returns {{ ok: boolean, message: string, rows?: number, purged?: number, fecha?: string }}
 */
function archivarTurnosFinDeDia(fechaYmd, opts) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60 * 1000)) {
    return { ok: false, message: 'Otro fin de día en curso' };
  }
  try {
    return _archivarTurnosFinDeDiaCore_(fechaYmd, opts || {});
  } finally {
    lock.releaseLock();
  }
}

/** Entry point del trigger: archiva el día calendario actual (SV) — turnos + gestiones + casos. */
function archivarTurnosFinDeDiaTrigger() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var r =
    typeof archivarHistoricoFinDeDia === 'function'
      ? archivarHistoricoFinDeDia(hoy, {})
      : archivarTurnosFinDeDia(hoy, {});
  if (!r.ok) {
    logAction('ERROR', 'archivarTurnosFinDeDiaTrigger', r.message);
  }
  return r;
}

function _siacFechaAyerSv_() {
  var d = new Date();
  d.setTime(d.getTime() - 24 * 60 * 60 * 1000);
  return Utilities.formatDate(d, 'America/El_Salvador', 'yyyy-MM-dd');
}

function _archivarTurnosFinDeDiaCore_(fechaYmd, opts) {
  var fecha = String(fechaYmd || '').trim() || _siacFechaAyerSv_();
  var histId = String(getProp('ID_FILE_HIST_TURNOS') || '').trim();
  if (!histId) {
    return {
      ok: false,
      message: 'Falta ID_FILE_HIST_TURNOS — ejecuta bootstrapSiacDriveInfrastructure / syncConfigFromSheet',
    };
  }

  var docs;
  var truncated = false;
  try {
    var q = _siacFsQueryTurnosPorFecha_(fecha);
    docs = q.docs;
    truncated = q.truncated;
  } catch (err) {
    return { ok: false, message: 'Firestore: ' + (err && err.message ? err.message : err) };
  }

  var archivadoEn = new Date().toISOString();
  var sheetRows = [];
  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    sheetRows.push([
      fecha,
      t.turnoId || '',
      t.fecha || fecha,
      t.sedeId || '',
      t.colaId || '',
      t.servicioId || '',
      t.codigo || '',
      t.estado || '',
      t.prioridad === true ? 'true' : 'false',
      t.requiereRegistro === true ? 'true' : 'false',
      t.duiVerificado === true ? 'true' : t.duiVerificado === false ? 'false' : '',
      t.ciudadanoKeyAtus || '',
      t.ciudadanoTipoDoc || '',
      t.ciudadanoDocNorm || '',
      t.ciudadanoDui || '',
      t.ciudadanoNombre || '',
      t.colaDestinoId || '',
      t.servicioDestinoId || '',
      t.origenLlegada || '',
      t.tomadoAt || '',
      t.llamadoAt || '',
      t.inicioAtencionAt || '',
      t.finAtencionAt || '',
      t.vecesLlamado != null ? String(t.vecesLlamado) : '0',
      t.reencolados != null ? String(t.reencolados) : '0',
      t.origenDeviceCode || '',
      t.casoId || '',
      archivadoEn,
    ]);
  }

  try {
    _siacHistAppendTurnos_(histId, sheetRows);
  } catch (e) {
    return { ok: false, message: 'Sheet HIST: ' + e.message };
  }

  try {
    _siacHistWriteCsv_(fecha, sheetRows);
  } catch (eCsv) {
    // CSV es respaldo; no falla el job si el Sheet ya quedó bien
    logAction('WARN', 'archivarTurnosFinDeDia', 'CSV: ' + eCsv.message);
  }

  var purgarProp = String(getProp('FIN_DIA_PURGE_FS') || 'N').toUpperCase() === 'S';
  var purgar = opts.purgarFs === true || (opts.purgarFs !== false && purgarProp);
  var purged = 0;
  if (purgar && docs.length) {
    try {
      purged = _siacFinDiaPurgarFs_(docs, fecha);
    } catch (ePurge) {
      logAction('ERROR', 'archivarTurnosFinDeDia', 'Purge: ' + ePurge.message, '');
      return {
        ok: false,
        fecha: fecha,
        rows: docs.length,
        message:
          'Archivado en Sheet OK (' +
          docs.length +
          '), pero falló la purga FS: ' +
          ePurge.message,
      };
    }
  }

  var msg =
    'Fin de día ' +
    fecha +
    ': ' +
    docs.length +
    ' turnos → SIAC_HIST_TURNOS' +
    (purgar ? ' · purga FS=' + purged : ' · sin purga FS (FIN_DIA_PURGE_FS=N)') +
    (truncated ? ' · TRUNCADO' : '');
  logAction('INFO', 'archivarTurnosFinDeDia', msg);

  if (opts.ui) {
    try {
      SpreadsheetApp.getUi().alert(msg);
    } catch (eUi) {}
  }

  return {
    ok: true,
    fecha: fecha,
    rows: docs.length,
    purged: purged,
    truncated: truncated,
    message: msg,
  };
}

function _siacHistEnsureHeader_(sh) {
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, FIN_DIA_HIST_HEADERS.length).setValues([FIN_DIA_HIST_HEADERS]);
    return;
  }
  var first = String(sh.getRange(1, 1).getValue() || '');
  if (first !== 'fechaArchivo') {
    sh.insertRowBefore(1);
    sh.getRange(1, 1, 1, FIN_DIA_HIST_HEADERS.length).setValues([FIN_DIA_HIST_HEADERS]);
  }
}

function _siacHistAppendTurnos_(histId, rows) {
  var ss = SpreadsheetApp.openById(histId);
  var sh = ss.getSheetByName('DATOS') || ss.getSheets()[0];
  if (!sh) throw new Error('Sin hoja en SIAC_HIST_TURNOS');
  if (sh.getName() !== 'DATOS') {
    try {
      sh.setName('DATOS');
    } catch (e) {}
  }
  _siacHistEnsureHeader_(sh);
  if (!rows.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, FIN_DIA_HIST_HEADERS.length).setValues(rows);
  SpreadsheetApp.flush();
}

function _siacHistWriteCsv_(fecha, dataRows) {
  var folderId = String(getProp('ID_FOLDER_HISTORICOS') || '').trim();
  if (!folderId) return;
  var rows = [FIN_DIA_HIST_HEADERS].concat(dataRows);
  var csv = typeof _siacBqToCsv === 'function' ? _siacBqToCsv(rows) : rows.join('\n');
  var fileName = 'siac_hist_turnos_' + fecha + '.csv';
  var folder = DriveApp.getFolderById(folderId);
  var existing = folder.getFilesByName(fileName);
  while (existing.hasNext()) existing.next().setTrashed(true);
  folder.createFile(Utilities.newBlob(csv, 'text/csv', fileName));
}

/**
 * Borra turnos + turnosPublicos del día.
 * No toca `colaState`: el primer turno del día siguiente reinicia por cambio de `fecha`.
 * @returns {number} documentos borrados aprox.
 */
function _siacFinDiaPurgarFs_(docs, fecha) {
  var deletes = [];
  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    var tid = t.turnoId || '';
    if (tid) {
      deletes.push({ collection: 'turnos', docId: tid });
      deletes.push({ collection: 'turnosPublicos', docId: tid });
    }
  }
  void fecha;
  return siacFsBatchDelete(deletes).count || 0;
}

/** batchWrite deletes. Máx ~400 por request. */
function siacFsBatchDelete(deletes) {
  if (!deletes || !deletes.length) return { success: true, count: 0 };
  var resourceRoot =
    'projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents';
  var chunkSize = 400;
  var total = 0;
  for (var i = 0; i < deletes.length; i += chunkSize) {
    var slice = deletes.slice(i, i + chunkSize);
    var body = {
      writes: slice.map(function (w) {
        return { delete: resourceRoot + '/' + w.collection + '/' + w.docId };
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

/** Menú UI: pide fecha (default ayer). */
function archivarTurnosFinDeDiaUi() {
  var ui = SpreadsheetApp.getUi();
  var def = _siacFechaAyerSv_();
  var r = ui.prompt(
    'Fin de día — archivar turnos',
    'Fecha YYYY-MM-DD (default ayer: ' + def + ')',
    ui.ButtonSet.OK_CANCEL
  );
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var fecha = String(r.getResponseText() || '').trim() || def;
  var out = archivarTurnosFinDeDia(fecha, { ui: true });
  if (!out.ok) ui.alert(out.message);
}

function instalarTriggerFinDeDia() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'archivarTurnosFinDeDiaTrigger') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('archivarTurnosFinDeDiaTrigger')
    .timeBased()
    .atHour(23)
    .nearMinute(20)
    .everyDays(1)
    .inTimezone('America/El_Salvador')
    .create();
  logAction('AUDIT', 'instalarTriggerFinDeDia', 'Trigger 23:20 America/El_Salvador');
  return { ok: true, message: 'Trigger instalado: archivarTurnosFinDeDiaTrigger · 23:20 SV' };
}
