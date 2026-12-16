/**
 * SIAC — Fin de día: archiva turnos Firestore → Sheet SIAC_HIST_TURNOS (+ CSV en Drive).
 * F05.12 · F1.4 · docs/18 §4.3
 *
 * Homologación con Supervisión → Productividad (columnas UI):
 *   Fecha            → fecha
 *   Registro         → tomado_at
 *   Documento        → documento (= ciudadano_key_atus o tipo+doc_norm)
 *   Nombre           → ciudadano_nombre
 *   Turno            → codigo
 *   Agente           → atendido_por_email (uid estricto en atendido_por_uid)
 *   Cola             → cola_nombre (+ cola_id estricto)
 *   Estado           → estado
 *   Atención         → inicio_atencion_at / fin_atencion_at
 *   AWT              → awt_ms (= espera_tras_llamado_ms)
 *   AST              → ast_ms (= atencion_ms)
 *   ESTADOS          → estados_legibles (+ estados_eventos máquina)
 *
 * Condiciones mínimas/estrictas se conservan: IDs (sede_id, cola_id, uid),
 * key_atus, tipo/doc_norm, timestamps ISO, ms crudos, eventos máquina.
 *
 * Filtros Productividad ↔ columnas HIST:
 *   desde/hasta → fecha | cola → cola_id | agente → atendido_por_* |
 *   tipo+doc → ciudadano_tipo_doc + ciudadano_doc_norm / ciudadano_key_atus
 *
 * Flujo:
 *  1. Lee turnos de la fecha (America/El_Salvador)
 *  2. Append a hoja DATOS de ID_FILE_HIST_TURNOS
 *  3. Copia CSV en ID_FOLDER_HISTORICOS
 *  4. Por defecto (FIN_DIA_PURGE_PUBLICOS_FS=S): borra turnosPublicos (links QR /consulta)
 *     Opcional (FIN_DIA_PURGE_FS=S): borra también turnos (+ gestiones/casos en HIST completo)
 *  5. Informe ejecutivo por correo a callcenter@mtps.gob.sv (FIN_DIA_PURGE_INFORME_TO)
 *  6. logAction INFO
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
  'atendido_por_uid',
  'atendido_por_email',
  'puesto_etiqueta',
  'espera_tras_llamado_ms',
  'atencion_ms',
  'estados_eventos',
  'archivado_en',
  // Homologación Productividad (append-only: no mueve columnas históricas)
  'sede_nombre',
  'cola_nombre',
  'documento',
  'awt_ms',
  'ast_ms',
  'estados_legibles',
];

/** Documento homologado UI: KEY_ATUS o tipo+número. */
function _siacHistDocumento_(t) {
  var key = String(t.ciudadanoKeyAtus || '').trim();
  if (key) return key;
  var tipo = String(t.ciudadanoTipoDoc || '').trim();
  var norm = String(t.ciudadanoDocNorm || t.ciudadanoDui || '').trim();
  if (tipo && norm) return tipo + norm;
  return norm;
}

/** Eventos máquina: TIPO|iso;… */
function _siacHistEstadosEventos_(eventos) {
  if (!eventos || !eventos.length) return '';
  var parts = [];
  for (var i = 0; i < eventos.length; i++) {
    var e = eventos[i] || {};
    parts.push(String(e.tipo || '') + '|' + String(e.ts || ''));
  }
  return parts.join(';');
}

/** Eventos legibles UI: TIPO@HH:MM → … */
function _siacHistEstadosLegibles_(eventos) {
  if (!eventos || !eventos.length) return '';
  var parts = [];
  for (var i = 0; i < eventos.length; i++) {
    var e = eventos[i] || {};
    var tipo = String(e.tipo || '');
    var ts = String(e.ts || '');
    var hora = '';
    if (ts) {
      try {
        hora = Utilities.formatDate(new Date(ts), 'America/El_Salvador', 'HH:mm');
      } catch (errH) {
        hora = '';
      }
    }
    parts.push(hora ? tipo + '@' + hora : tipo);
  }
  return parts.join(' → ');
}

/** Cache nombre sede/cola para el lote del día (IDs estrictos se conservan). */
function _siacHistResolverNombres_(docs) {
  var sedeCache = {};
  var colaCache = {};
  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    var sid = String(t.sedeId || '').trim();
    var cid = String(t.colaId || '').trim();
    if (sid && sedeCache[sid] === undefined) {
      try {
        var s = siacFsGetDocument('sedes', sid);
        sedeCache[sid] =
          s && s.success && s.data && s.data.nombre ? String(s.data.nombre) : '';
      } catch (eS) {
        sedeCache[sid] = '';
      }
    }
    if (cid && colaCache[cid] === undefined) {
      try {
        var c = siacFsGetDocument('colas', cid);
        colaCache[cid] =
          c && c.success && c.data && c.data.nombre ? String(c.data.nombre) : '';
      } catch (eC) {
        colaCache[cid] = '';
      }
    }
  }
  return { sedes: sedeCache, colas: colaCache };
}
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
  var nombres = _siacHistResolverNombres_(docs);
  var sheetRows = [];
  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    var awt = t.esperaTrasLlamadoMs != null ? String(t.esperaTrasLlamadoMs) : '';
    var ast = t.atencionMs != null ? String(t.atencionMs) : '';
    var sedeId = t.sedeId || '';
    var colaId = t.colaId || '';
    sheetRows.push([
      fecha,
      t.turnoId || '',
      t.fecha || fecha,
      sedeId,
      colaId,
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
      t.atendidoPorUid || '',
      t.atendidoPorEmail || '',
      t.puestoEtiqueta || '',
      awt,
      ast,
      _siacHistEstadosEventos_(t.eventos),
      archivadoEn,
      nombres.sedes[sedeId] || '',
      nombres.colas[colaId] || '',
      _siacHistDocumento_(t),
      awt,
      ast,
      _siacHistEstadosLegibles_(t.eventos),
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

  var purgarPublicosProp =
    String(getProp('FIN_DIA_PURGE_PUBLICOS_FS') || 'S').toUpperCase() !== 'N';
  var purgarTurnosProp = String(getProp('FIN_DIA_PURGE_FS') || 'N').toUpperCase() === 'S';
  var purgarPublicos =
    opts.purgarPublicos === true ||
    (opts.purgarPublicos !== false && purgarPublicosProp);
  var purgarTurnos =
    opts.purgarFs === true || (opts.purgarFs !== false && purgarTurnosProp);
  var purged = 0;
  var purgeError = '';
  if ((purgarPublicos || purgarTurnos) && docs.length) {
    try {
      purged = _siacFinDiaPurgarFs_(docs, {
        publicos: purgarPublicos || purgarTurnos,
        turnos: purgarTurnos,
      });
    } catch (ePurge) {
      purgeError = ePurge && ePurge.message ? ePurge.message : String(ePurge);
      logAction('ERROR', 'archivarTurnosFinDeDia', 'Purge: ' + purgeError, '');
      try {
        _siacFinDiaInformePurgaEmail_({
          ok: false,
          fecha: fecha,
          rows: docs.length,
          purged: 0,
          purgarPublicos: purgarPublicos || purgarTurnos,
          purgarTurnos: purgarTurnos,
          truncated: truncated,
          error: purgeError,
          docs: docs,
        });
      } catch (eMail) {
        logAction('WARN', 'archivarTurnosFinDeDia', 'Informe purga (mail): ' + eMail.message);
      }
      return {
        ok: false,
        fecha: fecha,
        rows: docs.length,
        message:
          'Archivado en Sheet OK (' +
          docs.length +
          '), pero falló la purga FS: ' +
          purgeError,
      };
    }
  }

  var msg =
    'Fin de día ' +
    fecha +
    ': ' +
    docs.length +
    ' turnos → SIAC_HIST_TURNOS' +
    (purgarPublicos || purgarTurnos
      ? ' · purga FS=' +
        purged +
        (purgarTurnos ? ' (turnos+QR)' : ' (solo QR/turnosPublicos)')
      : ' · sin purga FS') +
    (truncated ? ' · TRUNCADO' : '');
  logAction('INFO', 'archivarTurnosFinDeDia', msg);

  if (purgarPublicos || purgarTurnos) {
    try {
      _siacFinDiaInformePurgaEmail_({
        ok: true,
        fecha: fecha,
        rows: docs.length,
        purged: purged,
        purgarPublicos: purgarPublicos || purgarTurnos,
        purgarTurnos: purgarTurnos,
        truncated: truncated,
        error: '',
        docs: docs,
      });
    } catch (eMailOk) {
      logAction('WARN', 'archivarTurnosFinDeDia', 'Informe purga (mail): ' + eMailOk.message);
    }
  }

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
  var need = FIN_DIA_HIST_HEADERS.length;
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, need).setValues([FIN_DIA_HIST_HEADERS]);
    return;
  }
  var first = String(sh.getRange(1, 1).getValue() || '');
  var lastCol = sh.getLastColumn();
  if (first !== 'fechaArchivo') {
    sh.insertRowBefore(1);
    sh.getRange(1, 1, 1, need).setValues([FIN_DIA_HIST_HEADERS]);
    return;
  }
  // Amplía encabezado si faltan columnas nuevas (AWT/AST/agente/estados).
  if (lastCol < need) {
    sh.getRange(1, 1, 1, need).setValues([FIN_DIA_HIST_HEADERS]);
  }
}

function _siacHistAppendTurnos_(histId, rows) {
  if (typeof respaldoSheetsArchivoActivo_ === 'function') {
    // Respaldo con rotación por capacidad: escribe en el archivo activo del dominio TURNOS.
    var ssActivo = respaldoSheetsArchivoActivo_('TURNOS', FIN_DIA_HIST_HEADERS, 'DATOS');
    var shActivo = ssActivo.getSheetByName('DATOS') || ssActivo.getSheets()[0];
    _siacHistEnsureHeader_(shActivo);
    if (rows.length) {
      var necesariasT = shActivo.getLastRow() + rows.length + 10;
      if (shActivo.getMaxRows() < necesariasT) shActivo.insertRowsAfter(shActivo.getMaxRows(), necesariasT - shActivo.getMaxRows());
      shActivo.getRange(shActivo.getLastRow() + 1, 1, rows.length, FIN_DIA_HIST_HEADERS.length).setValues(rows);
      SpreadsheetApp.flush();
    }
    respaldoSheetsRecortar_(shActivo, 50);
    respaldoSheetsActualizarEstado_('TURNOS', ssActivo);
    return;
  }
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
 * Purga FS tras archivar a HIST.
 * - publicos: turnosPublicos (links QR /consulta) — default del fin de día
 * - turnos: colección operativa `turnos` (opcional; productividad ≤30d lee FS)
 * No toca `colaState`: el primer turno del día siguiente reinicia por cambio de `fecha`.
 * @param {object[]} docs
 * @param {{ publicos?: boolean, turnos?: boolean }|string} optsOrFecha
 * @returns {number} documentos borrados aprox.
 */
function _siacFinDiaPurgarFs_(docs, optsOrFecha) {
  var opts =
    optsOrFecha && typeof optsOrFecha === 'object'
      ? optsOrFecha
      : { publicos: true, turnos: true };
  var doPublicos = opts.publicos !== false;
  var doTurnos = opts.turnos === true;
  var deletes = [];
  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    var tid = t.turnoId || '';
    if (!tid) continue;
    if (doTurnos) deletes.push({ collection: 'turnos', docId: tid });
    if (doPublicos) deletes.push({ collection: 'turnosPublicos', docId: tid });
  }
  return siacFsBatchDelete(deletes).count || 0;
}

/**
 * Informe ejecutivo por correo tras la purga de fin de día (registro operativo).
 * Destino: FIN_DIA_PURGE_INFORME_TO o callcenter@mtps.gob.sv
 */
function _siacFinDiaInformePurgaEmail_(info) {
  var to =
    String(
      (typeof getProp === 'function' && getProp('FIN_DIA_PURGE_INFORME_TO')) || ''
    ).trim() || 'callcenter@mtps.gob.sv';
  var fecha = String(info.fecha || '');
  var rows = Number(info.rows || 0) || 0;
  var purged = Number(info.purged || 0) || 0;
  var ok = info.ok !== false;
  var ahora = Utilities.formatDate(
    new Date(),
    'America/El_Salvador',
    'yyyy-MM-dd HH:mm:ss'
  );
  var alcance = info.purgarTurnos
    ? 'Turnos operativos + links QR (turnos + turnosPublicos)'
    : 'Solo links QR /consulta (turnosPublicos)';
  var porEstado = _siacFinDiaContarEstados_(info.docs || []);
  var histId = String(
    (typeof getProp === 'function' && getProp('ID_FILE_HIST_TURNOS')) || ''
  ).trim();
  var histUrl = histId
    ? 'https://docs.google.com/spreadsheets/d/' + histId + '/edit'
    : '(no configurado)';

  var asunto =
    (ok ? '[SIAC] Informe fin de día / purga QR' : '[SIAC][ERROR] Purga fin de día') +
    ' · ' +
    fecha;

  var cuerpo =
    'INFORME EJECUTIVO — Fin de día SIAC (STT)\n' +
    '========================================\n\n' +
    'Fecha operativa:     ' +
    fecha +
    '\n' +
    'Ejecutado (SV):      ' +
    ahora +
    '\n' +
    'Resultado:           ' +
    (ok ? 'OK' : 'ERROR EN PURGA') +
    '\n\n' +
    '1) Archivo histórico\n' +
    '   Turnos enviados a SIAC_HIST_TURNOS: ' +
    rows +
    '\n' +
    '   Libro HIST: ' +
    histUrl +
    '\n' +
    (info.truncated ? '   AVISO: consulta Firestore truncada (revisar volumen del día).\n' : '') +
    '\n' +
    '2) Purga Firestore\n' +
    '   Alcance: ' +
    alcance +
    '\n' +
    '   Documentos eliminados (aprox.): ' +
    purged +
    '\n' +
    '   Links /consulta del día: ' +
    (info.purgarPublicos
      ? ok
        ? 'desechados (ya no responden)'
        : 'NO desechados — falló la purga'
      : 'no aplicó') +
    '\n' +
    '   Colección turnos (operativa): ' +
    (info.purgarTurnos
      ? ok
        ? 'también purgada'
        : 'intento fallido'
      : 'conservada (productividad ≤30 días)') +
    '\n\n' +
    '3) Resumen por estado (turnos del día)\n' +
    porEstado +
    '\n' +
    (info.error
      ? '\n4) Error\n   ' + String(info.error) + '\n'
      : '') +
    '\n' +
    'Este correo es registro automático del job 23:20 (America/El_Salvador).\n' +
    'Sistema Integral de Atención al Ciudadano (SIAC)\n' +
    'Ministerio de Trabajo y Previsión Social\n';

  MailApp.sendEmail({ to: to, subject: asunto, body: cuerpo });
  logAction(
    'INFO',
    'informePurgaFinDeDia',
    (ok ? 'OK' : 'ERROR') + ' → ' + to + ' · ' + fecha + ' · purged=' + purged
  );
}

/** Líneas "ESTADO: n" para el informe. */
function _siacFinDiaContarEstados_(docs) {
  var map = {};
  for (var i = 0; i < docs.length; i++) {
    var est = String((docs[i] && docs[i].estado) || 'SIN_ESTADO').toUpperCase();
    map[est] = (map[est] || 0) + 1;
  }
  var keys = Object.keys(map).sort();
  if (!keys.length) return '   (sin turnos)\n';
  var lines = '';
  for (var k = 0; k < keys.length; k++) {
    lines += '   ' + keys[k] + ': ' + map[keys[k]] + '\n';
  }
  return lines;
}

/**
 * Activa descarte de links QR al fin de día + asegura trigger 23:20 SV.
 * Conserva turnos en FS (reportes). Purga completa: FIN_DIA_PURGE_FS=S aparte.
 */
function activarPurgaLinksConsultaFinDeDia() {
  if (typeof saveConfigProperty === 'function') {
    saveConfigProperty('FIN_DIA_PURGE_PUBLICOS_FS', 'S');
  } else {
    PropertiesService.getScriptProperties().setProperty('FIN_DIA_PURGE_PUBLICOS_FS', 'S');
  }
  var trig = instalarTriggerFinDeDia();
  var msg =
    'FIN_DIA_PURGE_PUBLICOS_FS=S (borra turnosPublicos tras HIST). ' +
    (trig && trig.message ? trig.message : 'Trigger 23:20');
  logAction('AUDIT', 'activarPurgaLinksConsultaFinDeDia', msg);
  return { ok: true, message: msg };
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

/**
 * Inyecta turnos FS → HIST sin purgar (demo / backfill).
 * @param {string=} fechaDesde YYYY-MM-DD (default: hoy-6)
 * @param {string=} fechaHasta YYYY-MM-DD (default: hoy)
 * @returns {{ ok: boolean, message: string, detalle?: Object[] }}
 */
function inyectarHistTurnosExistentes(fechaDesde, fechaHasta) {
  var hasta = String(fechaHasta || '').trim() || _siacFechaHoySv_();
  var desde = String(fechaDesde || '').trim();
  if (!desde) {
    var d = new Date(hasta + 'T12:00:00-06:00');
    d.setDate(d.getDate() - 6);
    desde = Utilities.formatDate(d, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  var cur = new Date(desde + 'T12:00:00-06:00');
  var end = new Date(hasta + 'T12:00:00-06:00');
  if (isNaN(cur.getTime()) || isNaN(end.getTime()) || cur > end) {
    return { ok: false, message: 'Rango inválido: ' + desde + ' … ' + hasta };
  }
  var detalle = [];
  var total = 0;
  var okAll = true;
  while (cur <= end) {
    var ymd = Utilities.formatDate(cur, 'America/El_Salvador', 'yyyy-MM-dd');
    var out = _archivarTurnosFinDeDiaCore_(ymd, { purgarFs: false, ui: false });
    detalle.push({ fecha: ymd, ok: out.ok, rows: out.rows || 0, message: out.message });
    if (!out.ok) okAll = false;
    else total += out.rows || 0;
    cur.setDate(cur.getDate() + 1);
  }
  var msg =
    'Inyección HIST ' +
    desde +
    '…' +
    hasta +
    ': ' +
    total +
    ' filas (sin purge FS)' +
    (okAll ? '' : ' · con errores');
  logAction(okAll ? 'INFO' : 'WARN', 'inyectarHistTurnosExistentes', msg);
  return { ok: okAll, message: msg, detalle: detalle, rows: total };
}

function inyectarHistTurnosExistentesUi() {
  var hoy = _siacFechaHoySv_();
  var ui = null;
  try {
    ui = SpreadsheetApp.getUi();
  } catch (eNoUi) {
    ui = null;
  }
  if (!ui) {
    // Editor GAS / clasp: sin UI de spreadsheet → últimos 7 días.
    var outHeadless = inyectarHistTurnosExistentes('', hoy);
    Logger.log(outHeadless.message);
    return outHeadless;
  }
  var r = ui.prompt(
    'Inyectar turnos FS → HIST (sin purgar)',
    'Rango YYYY-MM-DD…YYYY-MM-DD (default últimos 7 días hasta ' + hoy + ')',
    ui.ButtonSet.OK_CANCEL
  );
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var raw = String(r.getResponseText() || '').trim();
  var desde = '';
  var hasta = hoy;
  if (raw) {
    var parts = raw.split(/[.…\s]+/);
    desde = parts[0] || '';
    if (parts[1]) hasta = parts[1];
  }
  var out = inyectarHistTurnosExistentes(desde, hasta);
  ui.alert(out.message);
  return out;
}

function _siacFechaHoySv_() {
  return Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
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
