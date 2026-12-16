/**
 * SIAC — Export semanal de productividad → Google Sheet (Drive).
 * Destino default: DB_DatosSIAC en spreadsheet configurado.
 * Trigger: jueves 00:01 America/El_Salvador · rango jueves ant. → miércoles vigente.
 * Primera corrida: desde el día 1 del mes actual hasta hoy (marca PRODUCTIVIDAD_DRIVE_INICIAL_HECHO).
 */

var PRODUCTIVIDAD_DRIVE_HOJA_DEFAULT = 'DB_DatosSIAC';
var PRODUCTIVIDAD_DRIVE_MAX_FILAS = 12000;
var PRODUCTIVIDAD_DRIVE_PROP_INICIAL = 'PRODUCTIVIDAD_DRIVE_INICIAL_HECHO';
var PRODUCTIVIDAD_DRIVE_HEADERS = [
  'Fecha',
  'Registro',
  'Documento',
  'Nombre',
  'Turno',
  'Agente',
  'Cola',
  'Estado',
  'Inicio atención',
  'Fin atención',
  'AWT',
  'AST',
  'Estados',
];

/**
 * Handler del trigger semanal / menú.
 * @returns {{ ok: boolean, message: string, desde?: string, hasta?: string, appended?: number, skipped?: number }}
 */
function exportarProductividadSemanalDrive() {
  try {
    var rango = _prodDriveResolverRango_();
    var out = _prodDriveExportarRango_(rango.desde, rango.hasta);
    if (out.ok && rango.inicial) {
      PropertiesService.getScriptProperties().setProperty(
        PRODUCTIVIDAD_DRIVE_PROP_INICIAL,
        'S'
      );
    }
    logAction(
      out.ok ? 'AUDIT' : 'ERROR',
      'exportarProductividadSemanalDrive',
      out.message
    );
    if (!out.ok) _prodDriveEmailError_(out);
    return out;
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    logAction('ERROR', 'exportarProductividadSemanalDrive', msg);
    var fail = { ok: false, message: msg };
    _prodDriveEmailError_(fail);
    return fail;
  }
}

/** Menú UI: misma lógica + alert. */
function exportarProductividadSemanalDriveUi() {
  var out = exportarProductividadSemanalDrive();
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (eUi) {
    /* editor sin UI */
  }
  return out;
}

/**
 * Instala trigger jueves ~00:01 America/El_Salvador.
 * @returns {{ ok: boolean, message: string }}
 */
function instalarTriggerProductividadDriveSemanal() {
  var handler = 'exportarProductividadSemanalDrive';
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger(handler)
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.THURSDAY)
    .atHour(0)
    .nearMinute(1)
    .inTimezone('America/El_Salvador')
    .create();
  var message =
    'Trigger instalado: exportarProductividadSemanalDrive · jueves ~00:01 America/El_Salvador';
  logAction('AUDIT', 'instalarTriggerProductividadDriveSemanal', message);
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (eUi) {
    /* editor sin UI */
  }
  return { ok: true, message: message };
}

/**
 * ID del Sheet destino, SOLO desde Script Properties (sin valor por defecto en el código).
 * @throws {Error} si falta ID_FILE_PRODUCTIVIDAD_DRIVE.
 */
function _prodDriveSsId_() {
  var id = String(
    (typeof getProp === 'function' && getProp('ID_FILE_PRODUCTIVIDAD_DRIVE')) || ''
  ).trim();
  if (!id) {
    throw new Error(
      'Falta Script Property ID_FILE_PRODUCTIVIDAD_DRIVE (Sheet destino del export semanal de productividad).'
    );
  }
  return id;
}

function _prodDriveHoja_() {
  var name = String(
    (typeof getProp === 'function' && getProp('TBL_PRODUCTIVIDAD_DRIVE')) || ''
  ).trim();
  return name || PRODUCTIVIDAD_DRIVE_HOJA_DEFAULT;
}

/** Semana operativa: jueves anterior → miércoles (al disparar el jueves 00:01). */
function _prodDriveRangoJuevesMiercoles_() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var parts = hoy.split('-');
  var dHasta = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2]),
    12,
    0,
    0
  );
  dHasta.setDate(dHasta.getDate() - 1); // miércoles
  var dDesde = new Date(dHasta.getTime());
  dDesde.setDate(dDesde.getDate() - 6); // jueves anterior (7 días inclusive)
  return {
    desde: Utilities.formatDate(dDesde, 'America/El_Salvador', 'yyyy-MM-dd'),
    hasta: Utilities.formatDate(dHasta, 'America/El_Salvador', 'yyyy-MM-dd'),
    inicial: false,
  };
}

/** Primera vez: día 1 del mes → hoy. Luego: jueves–jueves. */
function _prodDriveResolverRango_() {
  var hasta = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var hecho = String(
    PropertiesService.getScriptProperties().getProperty(PRODUCTIVIDAD_DRIVE_PROP_INICIAL) ||
      ''
  )
    .trim()
    .toUpperCase();
  var hojaVaciaDatos = _prodDriveDestinoSoloHeader_();
  if (hecho !== 'S' || hojaVaciaDatos) {
    var desdeMes = hasta.slice(0, 8) + '01';
    return { desde: desdeMes, hasta: hasta, inicial: true };
  }
  return _prodDriveRangoJuevesMiercoles_();
}

/** true si la hoja destino no tiene filas de datos (solo header o vacía). */
function _prodDriveDestinoSoloHeader_() {
  try {
    var ss = SpreadsheetApp.openById(_prodDriveSsId_());
    var sh = ss.getSheetByName(_prodDriveHoja_());
    if (!sh) return true;
    return sh.getLastRow() <= 1;
  } catch (e) {
    return true;
  }
}

/**
 * @param {string} desde YYYY-MM-DD
 * @param {string} hasta YYYY-MM-DD
 */
function _prodDriveExportarRango_(desde, hasta) {
  var hist = _prodDriveLeerHist_(desde, hasta);
  if (!hist.success) {
    return {
      ok: false,
      message: hist.message || 'No se pudo leer SIAC_HIST_TURNOS',
      desde: desde,
      hasta: hasta,
    };
  }

  var destId = _prodDriveSsId_();
  var hojaName = _prodDriveHoja_();
  var ss =
    typeof respaldoSheetsArchivoActivo_ === 'function'
      ? respaldoSheetsArchivoActivo_('PRODUCTIVIDAD', PRODUCTIVIDAD_DRIVE_HEADERS, hojaName)
      : SpreadsheetApp.openById(destId);
  var sh = ss.getSheetByName(hojaName);
  if (!sh) {
    sh = ss.insertSheet(hojaName);
  }
  // Partes cerradas del mismo dominio: sus claves también cuentan para no duplicar.
  var idsProductividad =
    typeof respaldoSheetsIdsLectura_ === 'function' ? respaldoSheetsIdsLectura_('PRODUCTIVIDAD', destId) : [destId];

  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), PRODUCTIVIDAD_DRIVE_HEADERS.length);
  var existingKeys = {};
  if (lastRow < 1) {
    sh.getRange(1, 1, 1, PRODUCTIVIDAD_DRIVE_HEADERS.length).setValues([
      PRODUCTIVIDAD_DRIVE_HEADERS,
    ]);
    lastRow = 1;
  } else {
    var firstCell = String(sh.getRange(1, 1).getValue() || '').trim();
    if (!firstCell) {
      sh.getRange(1, 1, 1, PRODUCTIVIDAD_DRIVE_HEADERS.length).setValues([
        PRODUCTIVIDAD_DRIVE_HEADERS,
      ]);
    }
    // Índice de claves Fecha|Turno ya presentes (col A=Fecha, E=Turno si headers estándar).
    var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
    var header = data[0].map(function (h) {
      return String(h || '')
        .trim()
        .toLowerCase();
    });
    var iFecha = header.indexOf('fecha');
    var iTurno = header.indexOf('turno');
    if (iFecha < 0) iFecha = 0;
    if (iTurno < 0) iTurno = 4;
    for (var r = 1; r < data.length; r++) {
      var f = _prodDriveCellFecha_(data[r][iFecha]);
      var t = String(data[r][iTurno] || '').trim();
      if (!f || !t) continue;
      if (f < desde || f > hasta) continue;
      existingKeys[f + '|' + t] = true;
    }
  for (var ip = 0; ip < idsProductividad.length; ip++) {
    if (idsProductividad[ip] === ss.getId()) continue;
    try {
      var ssp = SpreadsheetApp.openById(idsProductividad[ip]);
      var shp = ssp.getSheetByName(hojaName) || ssp.getSheets()[0];
      if (!shp || shp.getLastRow() < 2) continue;
      var dp = shp.getRange(1, 1, shp.getLastRow(), Math.max(shp.getLastColumn(), PRODUCTIVIDAD_DRIVE_HEADERS.length)).getValues();
      var hp = dp[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
      var fp = hp.indexOf('fecha'); if (fp < 0) fp = 0;
      var tp = hp.indexOf('turno'); if (tp < 0) tp = 4;
      for (var rp = 1; rp < dp.length; rp++) {
        var f2 = _prodDriveCellFecha_(dp[rp][fp]);
        var t2 = String(dp[rp][tp] || '').trim();
        if (!f2 || !t2 || f2 < desde || f2 > hasta) continue;
        existingKeys[f2 + '|' + t2] = true;
      }
    } catch (eParte) {
      // Sin las claves de una parte cerrada se podrían duplicar filas: se aborta la corrida.
      throw new Error('No se pudo leer la parte cerrada de productividad ' + idsProductividad[ip] + ': ' + (eParte && eParte.message ? eParte.message : eParte));
    }
  }
  }

  var rows = [];
  var skipped = 0;
  for (var i = 0; i < hist.rows.length; i++) {
    var row = hist.rows[i];
    var key = row[0] + '|' + row[4];
    if (existingKeys[key]) {
      skipped += 1;
      continue;
    }
    existingKeys[key] = true;
    rows.push(row);
  }

  if (rows.length) {
    // getRange(row, column, numRows, numColumns) — no lastRow/lastColumn
    var startRow = sh.getLastRow() + 1;
    sh.getRange(startRow, 1, rows.length, PRODUCTIVIDAD_DRIVE_HEADERS.length).setValues(
      rows
    );
  }

  try {
    if (typeof respaldoSheetsRecortar_ === 'function') respaldoSheetsRecortar_(sh, 50);
    if (typeof respaldoSheetsActualizarEstado_ === 'function') respaldoSheetsActualizarEstado_('PRODUCTIVIDAD', ss);
  } catch (eCap) {}

  var prefijo = rangoInicialHint_(desde, hasta);
  return {
    ok: true,
    message:
      prefijo +
      'Productividad Drive ' +
      desde +
      '…' +
      hasta +
      ': +' +
      rows.length +
      ' filas' +
      (skipped ? ', ' + skipped + ' ya existían' : '') +
      (hist.truncado ? ' (truncado HIST)' : ''),
    desde: desde,
    hasta: hasta,
    appended: rows.length,
    skipped: skipped,
    truncado: !!hist.truncado,
  };
}

function rangoInicialHint_(desde, hasta) {
  var dia1 = String(hasta || '').slice(0, 8) + '01';
  if (desde === dia1) return '[carga inicial mes] ';
  return '';
}

/**
 * Lee SIAC_HIST_TURNOS sin filtrar por sede.
 * @returns {{ success: boolean, message?: string, rows?: Array, truncado?: boolean }}
 */
function _prodDriveLeerHist_(desde, hasta) {
  var histId = String(
    typeof getProp === 'function' ? getProp('ID_FILE_HIST_TURNOS') : ''
  ).trim();
  if (!histId) {
    return { success: false, message: 'Falta ID_FILE_HIST_TURNOS en Script Properties' };
  }

  var ss = SpreadsheetApp.openById(histId);
  var sh = ss.getSheetByName('DATOS') || ss.getSheets()[0];
  if (!sh) return { success: false, message: 'Sin hoja DATOS en SIAC_HIST_TURNOS' };

  // Incluye las partes cerradas si el histórico de turnos rotó por capacidad.
  var values =
    typeof respaldoSheetsLeerPartes_ === 'function'
      ? respaldoSheetsLeerPartes_('TURNOS', histId, 'DATOS')
      : sh.getDataRange().getValues();
  if (!values || values.length < 2) {
    return { success: true, rows: [], truncado: false };
  }

  var header = values[0].map(function (h) {
    return String(h || '')
      .trim()
      .toLowerCase();
  });
  function col(name) {
    return header.indexOf(String(name).toLowerCase());
  }

  var cFecha = col('fecha');
  var cColaNom = col('cola_nombre');
  var cCodigo = col('codigo');
  var cEstado = col('estado');
  var cTipo = col('ciudadano_tipo_doc');
  var cDoc = col('ciudadano_doc_norm');
  var cDui = col('ciudadano_dui');
  var cNombre = col('ciudadano_nombre');
  var cDocumento = col('documento');
  var cTomado = col('tomado_at');
  var cIni = col('inicio_atencion_at');
  var cFin = col('fin_atencion_at');
  var cEmail = col('atendido_por_email');
  var cUid = col('atendido_por_uid');
  var cPuesto = col('puesto_etiqueta');
  var cAwt = col('awt_ms') >= 0 ? col('awt_ms') : col('espera_tras_llamado_ms');
  var cAst = col('ast_ms') >= 0 ? col('ast_ms') : col('atencion_ms');
  var cEv = col('estados_eventos');
  var cEvLeg = col('estados_legibles');

  if (cFecha < 0) {
    return { success: false, message: 'HIST sin columna fecha' };
  }

  var out = [];
  var truncado = false;
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var fecha = _prodDriveCellFecha_(row[cFecha]);
    if (!fecha || fecha < desde || fecha > hasta) continue;

    var codigo = cCodigo >= 0 ? _siacHistCellStr_(row[cCodigo]) : '';
    var tomadoIso = cTomado >= 0 ? _siacHistCellIso_(row[cTomado]) : '';
    var iniIso = cIni >= 0 ? _siacHistCellIso_(row[cIni]) : '';
    var finIso = cFin >= 0 ? _siacHistCellIso_(row[cFin]) : '';

    var tipo = cTipo >= 0 ? _siacHistCellStr_(row[cTipo]) : '';
    var docNorm = cDoc >= 0 ? _siacHistCellStr_(row[cDoc]) : '';
    var dui = cDui >= 0 ? _siacHistCellStr_(row[cDui]) : '';
    var docUi = cDocumento >= 0 ? _siacHistCellStr_(row[cDocumento]) : '';
    var documento = _prodDriveDocumento_(tipo, docNorm, dui, docUi);

    var email = cEmail >= 0 ? _siacHistCellStr_(row[cEmail]) : '';
    var uid = cUid >= 0 ? _siacHistCellStr_(row[cUid]) : '';
    var puesto = cPuesto >= 0 ? _siacHistCellStr_(row[cPuesto]) : '';
    var agente = email || puesto || uid || '';

    var awtRaw = cAwt >= 0 ? row[cAwt] : '';
    var astRaw = cAst >= 0 ? row[cAst] : '';
    var awt = awtRaw === '' || awtRaw == null ? null : Number(awtRaw);
    var ast = astRaw === '' || astRaw == null ? null : Number(astRaw);
    if (awt != null && isNaN(awt)) awt = null;
    if (ast != null && isNaN(ast)) ast = null;

    var estados =
      cEvLeg >= 0
        ? _siacHistCellStr_(row[cEvLeg])
        : _prodDriveEstadosDeEventos_(cEv >= 0 ? _siacHistCellStr_(row[cEv]) : '');

    out.push([
      fecha,
      _prodDriveFmtTs_(tomadoIso),
      documento,
      cNombre >= 0 ? _siacHistCellStr_(row[cNombre]) : '',
      codigo,
      agente,
      cColaNom >= 0 ? _siacHistCellStr_(row[cColaNom]) : '',
      cEstado >= 0 ? _siacHistCellStr_(row[cEstado]) : '',
      _prodDriveFmtTs_(iniIso),
      _prodDriveFmtTs_(finIso),
      _prodDriveFmtDuracion_(awt),
      _prodDriveFmtDuracion_(ast),
      estados,
    ]);

    if (out.length >= PRODUCTIVIDAD_DRIVE_MAX_FILAS) {
      truncado = true;
      break;
    }
  }

  out.sort(function (a, b) {
    var f = String(a[0]).localeCompare(String(b[0]));
    if (f !== 0) return f;
    return String(a[1]).localeCompare(String(b[1]));
  });

  return { success: true, rows: out, truncado: truncado };
}

function _prodDriveCellFecha_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  var s = String(v).trim();
  if (s.length > 10) s = s.slice(0, 10);
  return s;
}

function _prodDriveDocumento_(tipo, docNorm, dui, docUi) {
  var num = docNorm || dui || docUi || '';
  var t = String(tipo || '')
    .replace(/-$/, '')
    .trim();
  if (t && num) return t + ' ' + num;
  return num || '';
}

function _prodDriveFmtTs_(iso) {
  if (!iso) return '';
  try {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return Utilities.formatDate(d, 'America/El_Salvador', 'dd/MM/yyyy HH:mm:ss');
  } catch (e) {
    return String(iso);
  }
}

function _prodDriveFmtDuracion_(ms) {
  if (ms == null || !isFinite(ms) || ms < 0) return '—';
  var total = Math.floor(ms / 1000);
  var h = Math.floor(total / 3600);
  var m = Math.floor((total % 3600) / 60);
  var s = total % 60;
  if (h > 0) {
    return h + ':' + ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
  }
  return ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
}

function _prodDriveEstadosDeEventos_(raw) {
  if (typeof _siacHistParseEventos_ === 'function') {
    var evs = _siacHistParseEventos_(raw);
    if (!evs.length) return '';
    return evs
      .map(function (e) {
        return e.tipo || '';
      })
      .filter(Boolean)
      .join(' → ');
  }
  return String(raw || '');
}

function _prodDriveEmailError_(info) {
  try {
    var to =
      String(
        (typeof getProp === 'function' && getProp('PRODUCTIVIDAD_DRIVE_INFORME_TO')) ||
          ''
      ).trim() || 'callcenter@mtps.gob.sv';
    MailApp.sendEmail({
      to: to,
      subject: '[SIAC][ERROR] Productividad Drive semanal',
      body:
        'Falló el export automático de productividad a Google Sheet.\n\n' +
        'Mensaje: ' +
        (info && info.message ? info.message : '(sin detalle)') +
        '\n\n' +
        'Destino: ' +
        _prodDriveSsId_() +
        ' / ' +
        _prodDriveHoja_() +
        '\n' +
        'Revise permisos de editor de callcenter@ sobre el Sheet y ID_FILE_HIST_TURNOS.\n',
    });
  } catch (eMail) {
    console.log('[SIAC] productividad drive email: ' + eMail.message);
  }
}
