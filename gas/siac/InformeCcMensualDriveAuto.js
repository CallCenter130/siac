/**
 * SIAC — Informe mensual Call Center → Google Sheet DB_InformeCCSIAC.
 * Misma base de gestiones que el semanal (DB_DatosCCSIAC), enriquecida para Looker Studio
 * (Data Studio) según el tablero «CALL CENTER INFORME MENSUAL»:
 *   Gestión · Conmutador · Asesorías · Sector · Clasificación · Inspección · Quejas
 * (cruce SEXO HOMBRE/MUJER + filtro COLABORADOR + rango de fechas).
 *
 * Trigger: día 1 de cada mes ~00:15 America/El_Salvador → mes calendario anterior.
 * Menú: exportar mes anterior o mes en curso.
 */

var INFORME_CC_MENSUAL_SS_ID_DEFAULT =
  '1iG_7bLxjAqEiGcqyyu27tZ95XV_O19NkJ_RKRFvoBjE';
var INFORME_CC_MENSUAL_HOJA_DEFAULT = 'DB_InformeCCSIAC';
var INFORME_CC_MENSUAL_MAX_FILAS = 20000;

/**
 * Columnas = gestiones semanales + dimensiones Looker Studio (informe PDF).
 * ticket=1 permite métrica COUNT / SUM en Data Studio.
 */
var INFORME_CC_MENSUAL_HEADERS = GESTIONES_CC_DRIVE_HEADERS.concat([
  'periodo',
  'anio',
  'mes',
  'mesNombre',
  'sexoLabel',
  'canalGrupo',
  'motivoPrincipal',
  'categoriaAsesoria',
  'categoriaInspeccion',
  'esConmutador',
  'esAsesoria',
  'esInspeccion',
  'esQuejas',
  'esGestionCanal',
  'ticket',
]);

var INFORME_CC_MES_NOMBRES = [
  '',
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function exportarInformeCcMensualDrive() {
  try {
    var rango = _informeCcMensualResolverRango_();
    var out = _informeCcMensualExportarRango_(rango.desde, rango.hasta, {
      reemplazarPeriodo: true,
    });
    logAction(
      out.ok ? 'AUDIT' : 'ERROR',
      'exportarInformeCcMensualDrive',
      out.message
    );
    if (!out.ok) _informeCcMensualEmailError_(out);
    return out;
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    logAction('ERROR', 'exportarInformeCcMensualDrive', msg);
    var fail = { ok: false, message: msg };
    _informeCcMensualEmailError_(fail);
    return fail;
  }
}

/** Menú: mes calendario anterior. */
function exportarInformeCcMensualDriveUi() {
  var out = exportarInformeCcMensualDrive();
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (eUi) {}
  return out;
}

/** Menú: mes en curso (día 1 → hoy). */
function exportarInformeCcMensualMesActualUi() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var parts = hoy.split('-');
  var desde = parts[0] + '-' + parts[1] + '-01';
  var out = _informeCcMensualExportarRango_(desde, hoy, { reemplazarPeriodo: true });
  logAction(
    out.ok ? 'AUDIT' : 'ERROR',
    'exportarInformeCcMensualMesActualUi',
    out.message
  );
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (eUi) {}
  return out;
}

function instalarTriggerInformeCcMensualDrive() {
  var handler = 'exportarInformeCcMensualDrive';
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger(handler)
    .timeBased()
    .onMonthDay(1)
    .atHour(0)
    .nearMinute(15)
    .inTimezone('America/El_Salvador')
    .create();
  var message =
    'Trigger instalado: exportarInformeCcMensualDrive · día 1 ~00:15 America/El_Salvador (mes anterior)';
  logAction('AUDIT', 'instalarTriggerInformeCcMensualDrive', message);
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (eUi) {}
  return { ok: true, message: message };
}

function _informeCcMensualSsId_() {
  var p = PropertiesService.getScriptProperties();
  return (
    (p.getProperty('INFORME_CC_MENSUAL_SS_ID') ||
      p.getProperty('GESTIONES_CC_DRIVE_SS_ID') ||
      INFORME_CC_MENSUAL_SS_ID_DEFAULT) + ''
  ).trim();
}

function _informeCcMensualHoja_() {
  var p = PropertiesService.getScriptProperties();
  return (
    (p.getProperty('INFORME_CC_MENSUAL_HOJA') || INFORME_CC_MENSUAL_HOJA_DEFAULT) + ''
  ).trim();
}

/** Mes calendario anterior completo (SV). */
function _informeCcMensualResolverRango_() {
  var hoy = new Date();
  var sv = Utilities.formatDate(hoy, 'America/El_Salvador', 'yyyy-MM-dd');
  var parts = sv.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  if (m === 1) {
    y -= 1;
    m = 12;
  } else {
    m -= 1;
  }
  var mm = m < 10 ? '0' + m : String(m);
  var desde = y + '-' + mm + '-01';
  var lastDay = new Date(y, m, 0).getDate();
  var dd = lastDay < 10 ? '0' + lastDay : String(lastDay);
  var hasta = y + '-' + mm + '-' + dd;
  return { desde: desde, hasta: hasta };
}

function _informeCcMensualExportarRango_(desde, hasta, opts) {
  opts = opts || {};
  if (typeof _gestCcDriveLeerGestiones_ !== 'function') {
    return {
      ok: false,
      message: 'Falta GestionesCcDriveAuto (_gestCcDriveLeerGestiones_)',
      desde: desde,
      hasta: hasta,
    };
  }

  var hist = _informeCcMensualLeerFilas_(desde, hasta);
  if (!hist.success) {
    return {
      ok: false,
      message: hist.message || 'No se pudieron leer gestiones CALLCENTER',
      desde: desde,
      hasta: hasta,
    };
  }

  var ss = SpreadsheetApp.openById(_informeCcMensualSsId_());
  var hojaName = _informeCcMensualHoja_();
  var sh = ss.getSheetByName(hojaName);
  if (!sh) sh = ss.insertSheet(hojaName);

  var headers = INFORME_CC_MENSUAL_HEADERS.slice();
  var periodo = String(desde || '').slice(0, 7);

  if (opts.reemplazarPeriodo) {
    _informeCcMensualReemplazarPeriodo_(sh, headers, periodo, hist.rows);
  } else {
    _informeCcMensualAppend_(sh, headers, hist.rows);
  }

  return {
    ok: true,
    message:
      'Informe CC mensual ' +
      desde +
      '…' +
      hasta +
      ' → ' +
      hojaName +
      ': ' +
      hist.rows.length +
      ' filas' +
      (hist.truncado ? ' (truncado)' : ''),
    desde: desde,
    hasta: hasta,
    filas: hist.rows.length,
    truncado: !!hist.truncado,
  };
}

function _informeCcMensualLeerFilas_(desde, hasta) {
  if (typeof _siacFsQueryPorRangoIso_ !== 'function') {
    return { success: false, message: 'Falta cliente Firestore (_siacFsQueryPorRangoIso_)' };
  }

  var dias = _gestCcDriveFechasEntre_(desde, hasta);
  var docs = [];
  var truncado = false;
  for (var d = 0; d < dias.length; d++) {
    var q;
    try {
      q = _siacFsQueryPorRangoIso_('gestiones', 'registradoEn', dias[d]);
    } catch (e) {
      return {
        success: false,
        message: 'Firestore gestiones ' + dias[d] + ': ' + (e.message || e),
      };
    }
    var dayDocs = (q && q.docs) || [];
    for (var i = 0; i < dayDocs.length; i++) {
      var g = dayDocs[i];
      if (String(g.origen || '').toUpperCase() !== 'CALLCENTER') continue;
      docs.push(g);
      if (docs.length >= INFORME_CC_MENSUAL_MAX_FILAS) {
        truncado = true;
        break;
      }
    }
    if (truncado) break;
  }

  var ciudadanoMap = _gestCcDriveMapaCiudadanos_(docs);
  var geoMeta =
    typeof _regionIsoMetaDesdeGeoSeed_ === 'function' ? _regionIsoMetaDesdeGeoSeed_() : {};
  var rows = [];
  for (var j = 0; j < docs.length; j++) {
    rows.push(_informeCcMensualMapFila_(docs[j], ciudadanoMap, geoMeta));
  }
  rows.sort(function (a, b) {
    return String(a[1]).localeCompare(String(b[1])) || String(a[5]).localeCompare(String(b[5]));
  });

  return { success: true, rows: rows, truncado: truncado };
}

function _informeCcMensualMapFila_(g, ciudadanoMap, geoMeta) {
  var base = _gestCcDriveMapFila_(g, ciudadanoMap, geoMeta);
  var extras = _informeCcMensualLookerDims_(g, base);
  return base.concat(extras);
}

/**
 * Dimensiones Looker Studio alineadas al PDF «Informe mensual».
 * Índices base (GESTIONES_CC_DRIVE_HEADERS):
 *  1 fecha_sv, 8 canal, 10 tipoServicio, 12 motivos, 16 sexo,
 *  27 sectorEmpresa, 28 clasificacionEmpresa, 24 tipoLlamada
 */
function _informeCcMensualLookerDims_(g, baseRow) {
  var fecha = String((baseRow && baseRow[1]) || '').trim();
  var anio = '';
  var mes = '';
  var mesNombre = '';
  var periodo = '';
  if (fecha.length >= 7) {
    periodo = fecha.slice(0, 7);
    anio = fecha.slice(0, 4);
    mes = fecha.slice(5, 7);
    var mi = Number(mes);
    mesNombre = INFORME_CC_MES_NOMBRES[mi] || '';
  }

  var sexoRaw = String((baseRow && baseRow[16]) || '').trim().toUpperCase();
  var sexoLabel =
    sexoRaw === 'H' || sexoRaw === 'HOMBRE' || sexoRaw.indexOf('HOMBRE') === 0
      ? 'HOMBRE'
      : sexoRaw === 'M' || sexoRaw === 'MUJER' || sexoRaw.indexOf('MUJER') === 0
        ? 'MUJER'
        : 'SIN DATO';

  var canal = String((baseRow && baseRow[8]) || g.canal || '')
    .trim()
    .toUpperCase();
  var canalGrupo = _informeCcMensualCanalGrupo_(canal);

  var tipoServicio = String((baseRow && baseRow[10]) || g.tipoServicio || '')
    .trim()
    .toUpperCase();
  var motivos = String((baseRow && baseRow[12]) || '').trim();
  var tipoLlamada = String((baseRow && baseRow[24]) || '').trim();
  var motivoPrincipal = '';
  if (tipoServicio === 'CONMUTADOR' && tipoLlamada) {
    motivoPrincipal = tipoLlamada;
  } else if (motivos) {
    motivoPrincipal = motivos.split('|')[0].trim();
  }

  var esConmutador = tipoServicio === 'CONMUTADOR' ? 'S' : 'N';
  var esAsesoria =
    tipoServicio === 'ASESORIA' || tipoServicio === 'SOLICITUD DE TRAMITE' ? 'S' : 'N';
  var esInspeccion =
    tipoServicio.indexOf('INSPECCION') >= 0 || tipoServicio.indexOf('INSPECCIÓN') >= 0
      ? 'S'
      : 'N';
  var esQuejas = tipoServicio.indexOf('QUEJA') >= 0 ? 'S' : 'N';
  var esGestionCanal =
    canalGrupo === 'Llamadas atendidas' || canalGrupo === 'Correos atendidos' ? 'S' : 'N';

  var categoriaAsesoria = esAsesoria === 'S' ? motivoPrincipal || 'Otras asesorías' : '';
  var categoriaInspeccion = esInspeccion === 'S' ? motivoPrincipal || 'Otras causas' : '';

  return [
    periodo,
    anio,
    mes,
    mesNombre,
    sexoLabel,
    canalGrupo,
    motivoPrincipal,
    categoriaAsesoria,
    categoriaInspeccion,
    esConmutador,
    esAsesoria,
    esInspeccion,
    esQuejas,
    esGestionCanal,
    1,
  ];
}

function _informeCcMensualCanalGrupo_(canalUpper) {
  var c = String(canalUpper || '').toUpperCase();
  if (
    c.indexOf('LLAMADA') >= 0 ||
    c.indexOf('CORREO DE VOZ') >= 0 ||
    c === 'VOZ' ||
    c.indexOf('TELEFON') >= 0
  ) {
    return 'Llamadas atendidas';
  }
  if (
    c.indexOf('CORREO') >= 0 ||
    c === 'EMAIL' ||
    c.indexOf('BUZON') >= 0 ||
    c.indexOf('REDES') >= 0
  ) {
    return 'Correos atendidos';
  }
  return 'Otros canales';
}

function _informeCcMensualReemplazarPeriodo_(sh, headers, periodo, rows) {
  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), headers.length);

  if (lastRow < 1) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (rows.length) {
      sh.getRange(2, 1, 1 + rows.length, headers.length).setValues(rows);
    }
    return;
  }

  var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var oldHeaders = data[0].map(function (h) {
    return String(h || '').trim();
  });
  var iPeriodo = -1;
  for (var h = 0; h < oldHeaders.length; h++) {
    if (String(oldHeaders[h]).toLowerCase() === 'periodo') {
      iPeriodo = h;
      break;
    }
  }
  var iFecha = -1;
  for (var f = 0; f < oldHeaders.length; f++) {
    if (String(oldHeaders[f]).toLowerCase() === 'fecha_sv') {
      iFecha = f;
      break;
    }
  }

  var kept = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var per = '';
    if (iPeriodo >= 0) per = String(row[iPeriodo] || '').trim();
    else if (iFecha >= 0) per = String(row[iFecha] || '').trim().slice(0, 7);
    if (per && per === periodo) continue;
    var out = [];
    for (var c = 0; c < headers.length; c++) {
      var name = headers[c];
      var iOld = -1;
      for (var o = 0; o < oldHeaders.length; o++) {
        if (String(oldHeaders[o]).toLowerCase() === String(name).toLowerCase()) {
          iOld = o;
          break;
        }
      }
      out.push(iOld >= 0 && iOld < row.length ? row[iOld] : '');
    }
    kept.push(out);
  }

  var all = kept.concat(rows);
  sh.clearContents();
  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (all.length) {
    sh.getRange(2, 1, 1 + all.length, headers.length).setValues(all);
  }
}

function _informeCcMensualAppend_(sh, headers, rows) {
  var lastRow = sh.getLastRow();
  if (lastRow < 1) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    lastRow = 1;
  } else {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  if (!rows.length) return;
  var startRow = lastRow + 1;
  sh.getRange(startRow, 1, startRow + rows.length - 1, headers.length).setValues(rows);
}

function _informeCcMensualEmailError_(out) {
  try {
    var to =
      PropertiesService.getScriptProperties().getProperty('GESTIONES_CC_DRIVE_ERROR_TO') ||
      PropertiesService.getScriptProperties().getProperty('SIAC_ALERT_EMAIL') ||
      '';
    if (!to) return;
    MailApp.sendEmail({
      to: to,
      subject: '[SIAC] Error informe mensual CC → Drive',
      body: (out && out.message) || 'Error desconocido',
    });
  } catch (e) {}
}
