/**
 * SIAC — Export semanal gestiones Call Center → Google Sheet (Drive).
 * Misma lógica que ProductividadDriveAuto / export-datastudio.mjs (ds_gestiones_cc).
 * Destino: hoja DB_DatosCCSIAC en el spreadsheet de captura SIAC.
 * Trigger: jueves 00:01 America/El_Salvador · jueves ant. → miércoles vigente.
 * Primera corrida: desde el día 1 del mes actual hasta hoy.
 */

var GESTIONES_CC_DRIVE_HOJA_DEFAULT = 'DB_DatosCCSIAC';
var GESTIONES_CC_DRIVE_MAX_FILAS = 15000;
var GESTIONES_CC_DRIVE_PROP_INICIAL = 'GESTIONES_CC_DRIVE_INICIAL_HECHO';

/** Columnas informe CC — geo llamada ≠ empresa; sin estado/keyAtus/casoId */
var GESTIONES_CC_DRIVE_HEADERS = [
  'gestionId',
  'fecha_sv',
  'hora_sv',
  'hora_entero',
  'dia_semana',
  'registradoEn',
  'agenteEmail',
  'agenteNombre',
  'canal',
  'subcanal',
  'tipoServicio',
  'tramiteNombre',
  'motivos',
  'prioridad',
  'tipoContacto',
  'contactoNombre',
  'sexo',
  'telefonoContacto',
  'paisCodigo',
  'lugarContacto',
  'distritoLlamada',
  'municipioLlamada',
  'departamentoLlamada',
  'region_iso_code',
  'tipoLlamada',
  'extensionDestino',
  'personeria',
  'sectorEmpresa',
  'clasificacionEmpresa',
  'empresaNombre',
  'empresaPatrono',
  'empresaDireccion',
  'empresaDistrito',
  'empresaMunicipio',
  'empresaDepartamento',
  'empresaTelefono',
  'empresaEmail',
  'denuncianteNombre',
  'denuncianteDui',
  'denuncianteTelefono',
  'denuncianteCorreo',
  'denuncianteDistrito',
  'cierreMotivo',
];

function exportarGestionesCcSemanalDrive() {
  try {
    var rango = _gestCcDriveResolverRango_();
    var out = _gestCcDriveExportarRango_(rango.desde, rango.hasta);
    if (out.ok && rango.inicial) {
      PropertiesService.getScriptProperties().setProperty(
        GESTIONES_CC_DRIVE_PROP_INICIAL,
        'S'
      );
    }
    logAction(
      out.ok ? 'AUDIT' : 'ERROR',
      'exportarGestionesCcSemanalDrive',
      out.message
    );
    if (!out.ok) _gestCcDriveEmailError_(out);
    return out;
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    logAction('ERROR', 'exportarGestionesCcSemanalDrive', msg);
    var fail = { ok: false, message: msg };
    _gestCcDriveEmailError_(fail);
    return fail;
  }
}

function exportarGestionesCcSemanalDriveUi() {
  var out = exportarGestionesCcSemanalDrive();
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (eUi) {
    /* sin UI */
  }
  return out;
}

function instalarTriggerGestionesCcDriveSemanal() {
  var handler = 'exportarGestionesCcSemanalDrive';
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
    'Trigger instalado: exportarGestionesCcSemanalDrive · jueves ~00:01 America/El_Salvador';
  logAction('AUDIT', 'instalarTriggerGestionesCcDriveSemanal', message);
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (eUi) {
    /* sin UI */
  }
  return { ok: true, message: message };
}

/**
 * ID del Sheet destino, SOLO desde Script Properties (sin valor por defecto en el código).
 * @throws {Error} si falta ID_FILE_GESTIONES_CC_DRIVE.
 */
function _gestCcDriveSsId_() {
  var id = String(
    (typeof getProp === 'function' && getProp('ID_FILE_GESTIONES_CC_DRIVE')) || ''
  ).trim();
  if (!id) {
    throw new Error(
      'Falta Script Property ID_FILE_GESTIONES_CC_DRIVE (Sheet destino del export semanal de gestiones CC).'
    );
  }
  return id;
}

function _gestCcDriveHoja_() {
  var name = String(
    (typeof getProp === 'function' && getProp('TBL_GESTIONES_CC_DRIVE')) || ''
  ).trim();
  return name || GESTIONES_CC_DRIVE_HOJA_DEFAULT;
}

/** Semana operativa: jueves anterior → miércoles (al disparar el jueves 00:01). */
function _gestCcDriveRangoJuevesMiercoles_() {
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
  dDesde.setDate(dDesde.getDate() - 6); // jueves anterior
  return {
    desde: Utilities.formatDate(dDesde, 'America/El_Salvador', 'yyyy-MM-dd'),
    hasta: Utilities.formatDate(dHasta, 'America/El_Salvador', 'yyyy-MM-dd'),
    inicial: false,
  };
}

function _gestCcDriveResolverRango_() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var hecho = String(
    PropertiesService.getScriptProperties().getProperty(GESTIONES_CC_DRIVE_PROP_INICIAL) ||
      ''
  )
    .trim()
    .toUpperCase();
  var hojaVacia = _gestCcDriveDestinoSoloHeader_();
  if (hecho !== 'S' || hojaVacia) {
    // Carga inicial: día 1 del mes → ayer (ej. el 17/09 carga 01–16).
    // Así el jueves siguiente ya usa jueves→miércoles.
    var parts = hoy.split('-');
    var dAyer = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
    dAyer.setDate(dAyer.getDate() - 1);
    var hastaAyer = Utilities.formatDate(dAyer, 'America/El_Salvador', 'yyyy-MM-dd');
    return {
      desde: hoy.slice(0, 8) + '01',
      hasta: hastaAyer,
      inicial: true,
    };
  }
  return _gestCcDriveRangoJuevesMiercoles_();
}

function _gestCcDriveDestinoSoloHeader_() {
  try {
    var ss = SpreadsheetApp.openById(_gestCcDriveSsId_());
    var sh = ss.getSheetByName(_gestCcDriveHoja_());
    if (!sh) return true;
    return sh.getLastRow() <= 1;
  } catch (e) {
    return true;
  }
}

function _gestCcDriveExportarRango_(desde, hasta) {
  var hist = _gestCcDriveLeerGestiones_(desde, hasta);
  if (!hist.success) {
    return {
      ok: false,
      message: hist.message || 'No se pudieron leer gestiones CALLCENTER',
      desde: desde,
      hasta: hasta,
    };
  }

  var ss = SpreadsheetApp.openById(_gestCcDriveSsId_());
  var hojaName = _gestCcDriveHoja_();
  var sh = ss.getSheetByName(hojaName);
  if (!sh) sh = ss.insertSheet(hojaName);

  _gestCcDriveAsegurarHeadersYRegionIso_(sh);

  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), GESTIONES_CC_DRIVE_HEADERS.length);
  var existingKeys = {};

  if (lastRow < 1) {
    lastRow = 1;
  }

  // Deduplicación incremental: solo se lee la columna gestionId (no la hoja completa).
  var header = sh
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function (h) {
      return String(h || '')
        .trim()
        .toLowerCase();
    });
  var iId = header.indexOf('gestionid');
  if (iId < 0) iId = 0;
  if (lastRow >= 2) {
    var idsCol = sh.getRange(2, iId + 1, lastRow - 1, 1).getValues();
    for (var r = 0; r < idsCol.length; r++) {
      var gid = String(idsCol[r][0] || '').trim();
      if (gid) existingKeys[gid] = true;
    }
  }
  // Gestiones archivadas (años cerrados movidos a 08_BACKUP) no se vuelven a agregar.
  var archivadas = _gestCcDriveIdsArchivados_();
  for (var ka in archivadas) existingKeys[ka] = true;

  var rows = [];
  var skipped = 0;
  for (var i = 0; i < hist.rows.length; i++) {
    var row = hist.rows[i];
    var key = String(row[0] || '').trim();
    if (key && existingKeys[key]) {
      skipped += 1;
      continue;
    }
    if (key) existingKeys[key] = true;
    rows.push(row);
  }

  if (rows.length) {
    var startRow = Math.max(sh.getLastRow(), 1) + 1;
    if (sh.getLastRow() < 1) {
      sh.getRange(1, 1, 1, GESTIONES_CC_DRIVE_HEADERS.length).setValues([
        GESTIONES_CC_DRIVE_HEADERS,
      ]);
      startRow = 2;
    }
    // getRange(row, column, numRows, numColumns) — NO lastRow/lastColumn
    sh.getRange(startRow, 1, rows.length, GESTIONES_CC_DRIVE_HEADERS.length).setValues(rows);
  }

  try {
    var propsW = PropertiesService.getScriptProperties();
    var prevW = String(propsW.getProperty('GESTIONES_CC_DRIVE_ULTIMA_FECHA') || '');
    if (String(hasta) > prevW) propsW.setProperty('GESTIONES_CC_DRIVE_ULTIMA_FECHA', String(hasta));
    if (typeof respaldoSheetsRecortar_ === 'function') respaldoSheetsRecortar_(sh, 50);
    if (typeof respaldoSheetsActualizarEstado_ === 'function') respaldoSheetsActualizarEstado_('GESTIONES_CC', ss);
  } catch (eCap) {
    console.log('[SIAC] capacidad DB_DatosCCSIAC: ' + (eCap && eCap.message ? eCap.message : eCap));
  }

  var prefijo = '';
  try {
    var pDesde = String(desde || '').split('-');
    if (pDesde.length === 3 && Number(pDesde[2]) === 1) prefijo = '[carga inicial mes] ';
  } catch (ePref) {}
  return {
    ok: true,
    message:
      prefijo +
      'Gestiones CC Drive ' +
      desde +
      '…' +
      hasta +
      ': +' +
      rows.length +
      ' filas' +
      (skipped ? ', ' + skipped + ' ya existían' : '') +
      (hist.truncado ? ' (truncado)' : ''),
    desde: desde,
    hasta: hasta,
    appended: rows.length,
    skipped: skipped,
    truncado: !!hist.truncado,
  };
}

/**
 * Actualiza encabezados al esquema vigente, remapea filas si cambió el orden
 * de columnas, y rellena geo de llamada (municipio/departamento/region_iso).
 * También normaliza lugarContacto/distrito a nombre corto y registradoEn a yyyy-MM-dd HH:mm.
 */
function _gestCcDriveAsegurarHeadersYRegionIso_(sh) {
  var headers = GESTIONES_CC_DRIVE_HEADERS.slice();
  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), headers.length);

  if (lastRow < 1) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    return { backfilled: 0 };
  }

  // Esquema vigente: solo se lee la fila de encabezados. Si coincide y ya se hizo el relleno geo una vez
  // (GESTIONES_CC_DRIVE_ESQUEMA_OK), no se relee ni reescribe la hoja completa en cada corrida.
  var propsEsq = PropertiesService.getScriptProperties();
  var firmaEsq = headers.join('|').toLowerCase();
  if (lastRow >= 1) {
    var hdrActual = sh
      .getRange(1, 1, 1, lastCol)
      .getValues()[0]
      .map(function (h) {
        return String(h || '').trim().toLowerCase();
      });
    while (hdrActual.length && !hdrActual[hdrActual.length - 1]) hdrActual.pop();
    if (
      hdrActual.join('|') === firmaEsq &&
      String(propsEsq.getProperty('GESTIONES_CC_DRIVE_ESQUEMA_OK') || '') === firmaEsq
    ) {
      return { backfilled: 0, omitido: true };
    }
  }

  var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var oldHeaders = data[0].map(function (h) {
    return String(h || '').trim();
  });
  var oldLower = oldHeaders.map(function (h) {
    return h.toLowerCase();
  });

  var schemaChanged = false;
  if (oldHeaders.length !== headers.length) {
    schemaChanged = true;
  } else {
    for (var c = 0; c < headers.length; c++) {
      if (String(oldHeaders[c] || '').toLowerCase() !== String(headers[c] || '').toLowerCase()) {
        schemaChanged = true;
        break;
      }
    }
  }

  if (schemaChanged && lastRow >= 2) {
    var remapped = [];
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      var out = [];
      for (var h = 0; h < headers.length; h++) {
        var name = headers[h];
        var iOld = oldLower.indexOf(String(name).toLowerCase());
        // Alias legacy
        if (iOld < 0 && name === 'distritoLlamada') iOld = oldLower.indexOf('distrito');
        if (iOld < 0 && name === 'municipioLlamada') iOld = oldLower.indexOf('municipio');
        if (iOld < 0 && name === 'departamentoLlamada') iOld = oldLower.indexOf('departamento');
        out.push(iOld >= 0 && iOld < row.length ? row[iOld] : '');
      }
      remapped.push(out);
    }
    var clearCols = Math.max(lastCol, headers.length);
    if (clearCols > headers.length) {
      sh.getRange(1, headers.length + 1, lastRow, clearCols - headers.length).clearContent();
    }
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(2, 1, remapped.length, headers.length).setValues(remapped);
    data = [headers].concat(remapped);
    oldLower = headers.map(function (h) {
      return String(h).toLowerCase();
    });
  } else {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }

  if (lastRow < 2 && !schemaChanged) return { backfilled: 0 };
  if (data.length < 2) return { backfilled: 0 };

  var idx = function (name) {
    return headers.indexOf(name);
  };
  var idxOld = function (name) {
    return oldLower.indexOf(String(name).toLowerCase());
  };

  var iLugar = idx('lugarContacto');
  var iDist = idx('distritoLlamada');
  if (iDist < 0) iDist = idx('distrito');
  var iGeo = idx('geoId');
  var iReg = idx('registradoEn');
  var iMun = idx('municipioLlamada');
  if (iMun < 0) iMun = idx('municipio');
  var iDep = idx('departamentoLlamada');
  if (iDep < 0) iDep = idx('departamento');
  var iIso = idx('region_iso_code');

  var iLugarOld = idxOld('lugarContacto');
  var iDistOld = idxOld('distritoLlamada');
  if (iDistOld < 0) iDistOld = idxOld('distrito');
  var iGeoOld = idxOld('geoId');
  var iRegOld = idxOld('registradoEn');
  var iMunOld = idxOld('municipioLlamada');
  if (iMunOld < 0) iMunOld = idxOld('municipio');
  var iDepOld = idxOld('departamentoLlamada');
  if (iDepOld < 0) iDepOld = idxOld('departamento');
  var iIsoOld = idxOld('region_iso_code');

  var geoMeta =
    typeof _regionIsoMetaDesdeGeoSeed_ === 'function' ? _regionIsoMetaDesdeGeoSeed_() : {};

  var backfilled = 0;
  var colLugar = [];
  var colDist = [];
  var colReg = [];
  var colMun = [];
  var colDep = [];
  var colIso = [];

  for (var r2 = 1; r2 < data.length; r2++) {
    var row2 = data[r2];
    var cell = function (iNew, iOld) {
      if (iOld >= 0 && iOld < row2.length) return String(row2[iOld] || '').trim();
      if (iNew >= 0 && iNew < row2.length) return String(row2[iNew] || '').trim();
      return '';
    };

    var lugarRaw = cell(iLugar, iLugarOld);
    var distRaw = cell(iDist, iDistOld);
    var geoId = cell(iGeo, iGeoOld).toUpperCase();
    var regRaw = cell(iReg, iRegOld);
    var munExisting = cell(iMun, iMunOld);
    var depExisting = cell(iDep, iDepOld);
    var isoExisting = cell(iIso, iIsoOld).toUpperCase();

    var fakeExtra = {
      lugarContacto: lugarRaw,
      distrito: distRaw,
      municipio: munExisting,
      departamento: depExisting,
      geoId: geoId,
      regionIso: isoExisting,
    };
    var geo =
      typeof _regionIsoResolverGeo_ === 'function'
        ? _regionIsoResolverGeo_(fakeExtra, geoMeta)
        : fakeExtra;

    if (geo.municipio || geo.departamento || geo.regionIso) backfilled++;

    colLugar.push([geo.lugarContacto || lugarRaw]);
    colDist.push([geo.distrito || distRaw]);
    colMun.push([geo.municipio || munExisting]);
    colDep.push([geo.departamento || depExisting]);
    colIso.push([geo.regionIso || isoExisting]);

    var regFmt = regRaw;
    if (regRaw && (regRaw.indexOf('T') >= 0 || regRaw.indexOf('Z') >= 0 || regRaw.length > 16)) {
      regFmt = _gestCcDriveRegistradoEnFmt_(regRaw);
    }
    colReg.push([regFmt]);
  }

  function writeCol(i, values) {
    if (i < 0 || !values.length) return;
    sh.getRange(2, i + 1, values.length, 1).setValues(values);
  }

  writeCol(iLugar, colLugar);
  writeCol(iDist, colDist);
  writeCol(iReg, colReg);
  writeCol(iMun, colMun);
  writeCol(iDep, colDep);
  writeCol(iIso, colIso);

  try {
    PropertiesService.getScriptProperties().setProperty('GESTIONES_CC_DRIVE_ESQUEMA_OK', firmaEsq);
  } catch (eEsq) {}
  return { backfilled: backfilled };
}

/**
 * Lee gestiones origen=CALLCENTER día a día en [desde, hasta].
 */
function _gestCcDriveLeerGestiones_(desde, hasta) {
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
      if (docs.length >= GESTIONES_CC_DRIVE_MAX_FILAS) {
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
  var sexoStats = {
    hombre: 0,
    mujer: 0,
    inferido: 0,
    noContesta: 0,
    anonimo: 0,
    huerfano: 0,
    explicito: 0,
  };
  for (var j = 0; j < docs.length; j++) {
    var gDoc = docs[j];
    var keyA = String(gDoc.keyAtus || '')
      .trim()
      .toUpperCase();
    var civJ = (ciudadanoMap && ciudadanoMap[keyA]) || {};
    var sr =
      typeof _sexoCcResolver_ === 'function'
        ? _sexoCcResolver_(gDoc, civJ)
        : { label: '', fuente: 'HUERFANO' };
    if (sr.label === 'HOMBRE') sexoStats.hombre++;
    else if (sr.label === 'MUJER') sexoStats.mujer++;
    if (sr.fuente === 'NO_CONTESTA') sexoStats.noContesta++;
    else if (sr.fuente === 'ANONIMO') sexoStats.anonimo++;
    else if (sr.fuente === 'HUERFANO') sexoStats.huerfano++;
    else if (sr.fuente === 'EXPLICITO' || sr.fuente === 'CIUDADANO') sexoStats.explicito++;
    else if (
      sr.fuente === 'NOMBRE' ||
      sr.fuente === 'CORREO' ||
      sr.fuente === 'COMENTARIO'
    ) {
      sexoStats.inferido++;
    }
    rows.push(_gestCcDriveMapFila_(gDoc, ciudadanoMap, geoMeta));
  }
  rows.sort(function (a, b) {
    return String(a[1]).localeCompare(String(b[1])) || String(a[5]).localeCompare(String(b[5]));
  });

  return { success: true, rows: rows, truncado: truncado, sexoStats: sexoStats };
}

function _gestCcDriveFechasEntre_(desde, hasta) {
  var out = [];
  var parts = String(desde).split('-');
  var cur = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  var endParts = String(hasta).split('-');
  var end = new Date(
    Number(endParts[0]),
    Number(endParts[1]) - 1,
    Number(endParts[2]),
    12,
    0,
    0
  );
  while (cur <= end) {
    out.push(Utilities.formatDate(cur, 'America/El_Salvador', 'yyyy-MM-dd'));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function _gestCcDriveMapaCiudadanos_(docs) {
  var map = {};
  var seen = {};
  var keys = [];
  for (var i = 0; i < docs.length; i++) {
    var k = String(docs[i].keyAtus || '')
      .trim()
      .toUpperCase();
    if (!k || seen[k]) continue;
    seen[k] = true;
    keys.push(k);
  }
  var maxKeys = 400;
  for (var j = 0; j < keys.length && j < maxKeys; j++) {
    try {
      var got = siacFsGetDocument('ciudadanos', keys[j]);
      if (got && got.success && got.data) {
        var c = got.data;
        map[keys[j]] = {
          sexo: _gestCcDriveEtiquetaSexo_(c.sexo),
          nombre:
            c.nombreCompleto ||
            [c.nombres, c.apellidos].filter(Boolean).join(' ').trim() ||
            '',
          telefono: c.telefono || c.celular || c.tel || '',
          correo: c.correo || c.email || '',
          dui: c.dui || c.numeroDocumento || keys[j] || '',
        };
      }
    } catch (eGet) {
      /* ignore */
    }
  }
  return map;
}

/** @deprecated usar _gestCcDriveMapaCiudadanos_ */
function _gestCcDriveMapaSexo_(docs) {
  var full = _gestCcDriveMapaCiudadanos_(docs);
  var map = {};
  for (var k in full) {
    if (full[k] && full[k].sexo) map[k] = full[k].sexo;
  }
  return map;
}

function _gestCcDriveMapFila_(g, ciudadanoMap, geoMeta) {
  var extra = g.datosExtra || {};
  var sec = extra.seccionServicio || g.seccionServicio || {};
  var empresa = g.datosEmpresa || {};
  var du = sec.datosUsuario || extra.datosUsuario || {};
  var fechaStr = _gestCcDriveFechaSv_(g.registradoEn);
  var diaSemana = _gestCcDriveDiaSemana_(fechaStr);
  var geo =
    typeof _regionIsoResolverGeo_ === 'function'
      ? _regionIsoResolverGeo_(extra, geoMeta || {})
      : {
          lugarContacto: extra.lugarContacto || '',
          distrito: extra.distrito || '',
          municipio: extra.municipio || '',
          departamento: extra.departamento || '',
          geoId: extra.geoId || '',
          regionIso: extra.regionIso || '',
        };

  var motivosArr = sec.motivos || extra.motivos || [];
  if (!Array.isArray(motivosArr)) motivosArr = [];

  var tramites = sec.tramites || [];
  if (!Array.isArray(tramites)) tramites = [];

  var keyAtus = String(g.keyAtus || '').trim();
  var civ = (ciudadanoMap && ciudadanoMap[keyAtus.toUpperCase()]) || {};

  var tipoServicio = String(g.tipoServicio || g.tramiteCod || '')
    .trim()
    .toUpperCase();
  var tipoLlamada = String(sec.tipoLlamada || '').trim();
  /** Conmutador: el trámite es fijo; el tipo de llamada actúa como motivo. */
  var motivosTexto =
    tipoServicio === 'CONMUTADOR' && tipoLlamada
      ? tipoLlamada
      : motivosArr.join(' | ');

  var noContesta =
    tipoServicio === 'CONMUTADOR' &&
    String(tipoLlamada).trim().toUpperCase() === 'NO CONTESTA';

  var sexoRes =
    typeof _sexoCcResolver_ === 'function'
      ? _sexoCcResolver_(g, civ)
      : {
          label:
            _gestCcDriveSexoDesdeGestion_(g) ||
            _gestCcDriveEtiquetaSexo_(civ.sexo) ||
            '',
          fuente: 'LEGACY',
        };
  var sexo = sexoRes.label || '';

  var anonimo =
    noContesta ||
    extra.anonimo === true ||
    String(extra.contactoNombres || '').toUpperCase() === 'ANÓNIMO' ||
    String(extra.contactoNombres || '').toUpperCase() === 'ANONIMO';

  var contactoNombre = String(
    extra.contactoNombre ||
      [extra.contactoNombres, extra.contactoApellidos].filter(Boolean).join(' ') ||
      civ.nombre ||
      ''
  ).trim();
  if (anonimo || noContesta) contactoNombre = 'ANÓNIMO';

  var denunciaAnon =
    extra.denunciaAnonima === true ||
    sec.denunciaAnonima === true ||
    anonimo;
  var denuncianteNombre = String(du.nombre || '').trim();
  if (!denuncianteNombre && denunciaAnon) denuncianteNombre = 'ANÓNIMO';

  var telefonoContacto = String(
    g.telefonoLlamada || extra.telefonoContacto || civ.telefono || ''
  ).trim();
  var paisCodigo = String(extra.paisCodigo || '').trim();

  return [
    g.gestionId || '',
    fechaStr,
    _gestCcDriveHoraLocal_(g.registradoEn),
    _gestCcDriveHoraEntero_(g.registradoEn),
    diaSemana,
    _gestCcDriveRegistradoEnFmt_(g.registradoEn),
    g.agenteEmail || '',
    g.agenteNombre || '',
    g.canal || '',
    g.subcanal || '',
    g.tipoServicio || g.tramiteCod || '',
    tramites[0] || g.tramiteNombre || '',
    motivosTexto,
    g.prioridad || '',
    extra.tipoContacto || '',
    contactoNombre,
    sexo,
    telefonoContacto,
    paisCodigo,
    geo.lugarContacto || '',
    geo.distrito || '',
    geo.municipio || '',
    geo.departamento || '',
    geo.regionIso || '',
    tipoLlamada,
    sec.extensionDestino || '',
    empresa.personeria || '',
    empresa.sector || '',
    empresa.clasificacion || '',
    empresa.nombre || '',
    empresa.patrono || '',
    empresa.direccion || '',
    empresa.distritoDenuncia || '',
    empresa.municipioDenuncia || '',
    empresa.departamentoDenuncia || '',
    empresa.telefonoEmpresa || '',
    empresa.emailEmpresa || '',
    denuncianteNombre,
    String(du.dui || '').trim(),
    String(du.celular || du.fijo || '').trim(),
    String(du.correo || extra.correoUsuario || '').trim(),
    String(du.distritoResidencia || '').trim(),
    g.cierreMotivo || '',
  ];
}

function _gestCcDriveRegistradoEnFmt_(val) {
  if (!val) return '';
  try {
    var d = new Date(String(val));
    if (isNaN(d.getTime())) return String(val).slice(0, 16);
    return Utilities.formatDate(d, 'America/El_Salvador', 'yyyy-MM-dd HH:mm');
  } catch (e) {
    return String(val).slice(0, 16);
  }
}

function _gestCcDriveFechaSv_(val) {
  if (!val) return '';
  try {
    var d = new Date(String(val));
    if (isNaN(d.getTime())) return String(val).slice(0, 10);
    return Utilities.formatDate(d, 'America/El_Salvador', 'yyyy-MM-dd');
  } catch (e) {
    return String(val).slice(0, 10);
  }
}

function _gestCcDriveHoraLocal_(val) {
  if (!val) return '';
  try {
    var d = new Date(String(val));
    if (isNaN(d.getTime())) return '';
    return Utilities.formatDate(d, 'America/El_Salvador', 'HH:mm');
  } catch (e) {
    return '';
  }
}

function _gestCcDriveHoraEntero_(val) {
  var hm = _gestCcDriveHoraLocal_(val);
  if (!hm) return '';
  return String(Number(hm.slice(0, 2)));
}

function _gestCcDriveDiaSemana_(fechaStr) {
  if (!fechaStr || fechaStr.length < 10) return '';
  var parts = fechaStr.split('-');
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  var nombres = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
  ];
  return nombres[d.getDay()] || '';
}

function _gestCcDriveEtiquetaSexo_(raw) {
  var v = String(raw || '')
    .trim()
    .toUpperCase();
  if (!v) return '';
  if (v === 'H' || v === 'MASCULINO' || v === 'HOMBRE' || v === 'MALE') return 'HOMBRE';
  if (v === 'M' || v === 'F' || v === 'FEMENINO' || v === 'MUJER' || v === 'FEMALE') {
    return 'MUJER';
  }
  return v;
}

function _gestCcDriveSexoDesdeGestion_(g) {
  var extra = g.datosExtra || {};
  var sec = extra.seccionServicio || g.seccionServicio || {};
  var du = sec.datosUsuario || extra.datosUsuario || {};
  return _gestCcDriveEtiquetaSexo_(g.sexo || extra.sexo || sec.sexo || du.sexo);
}

function _gestCcDriveEmailError_(info) {
  try {
    var to =
      String(
        (typeof getProp === 'function' && getProp('GESTIONES_CC_DRIVE_INFORME_TO')) || ''
      ).trim() || 'callcenter@mtps.gob.sv';
    MailApp.sendEmail({
      to: to,
      subject: '[SIAC][ERROR] Gestiones CC Drive semanal',
      body:
        'Falló el export automático de gestiones Call Center a Google Sheet.\n\n' +
        'Mensaje: ' +
        (info && info.message ? info.message : '(sin detalle)') +
        '\n\nDestino: ' +
        _gestCcDriveSsId_() +
        ' / ' +
        _gestCcDriveHoja_() +
        '\n',
    });
  } catch (eMail) {
    console.log('[SIAC] gestiones CC drive email: ' + eMail.message);
  }
}

/** Ids de gestiones ya movidas al archivo de años cerrados (lee solo la columna gestionId del archivo). */
function _gestCcDriveIdsArchivados_() {
  var out = {};
  var id = String(PropertiesService.getScriptProperties().getProperty('ID_FILE_GESTIONES_CC_ARCHIVO') || '').trim();
  if (!id) return out;
  try {
    var ss = SpreadsheetApp.openById(id);
    var sh = ss.getSheetByName('ARCHIVO') || ss.getSheets()[0];
    if (!sh || sh.getLastRow() < 2) return out;
    var col = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < col.length; i++) {
      var k = String(col[i][0] || '').trim();
      if (k) out[k] = true;
    }
  } catch (e) {
    throw new Error('No se pudo leer el archivo de gestiones CC archivadas: ' + (e && e.message ? e.message : e));
  }
  return out;
}

/**
 * MANUAL (no automático): mueve de DB_DatosCCSIAC al archivo SIAC_GESTIONES_CC_ARCHIVO (08_BACKUP)
 * solo las filas de años anteriores al año en curso (hora SV). El archivo único conserva su id y hoja.
 * Primero copia al archivo, verifica y después borra del archivo único.
 * Archivo: gas/siac/GestionesCcDriveAuto.js
 */
function archivarGestionesCcAniosCerradosManual() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60 * 1000)) return { ok: false, message: 'Otro proceso de gestiones CC en curso' };
  try {
    var anioActual = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy');
    var ss = SpreadsheetApp.openById(_gestCcDriveSsId_());
    var sh = ss.getSheetByName(_gestCcDriveHoja_());
    if (!sh || sh.getLastRow() < 2) return { ok: true, message: 'Sin filas para archivar', movidas: 0 };
    var nCols = GESTIONES_CC_DRIVE_HEADERS.length;
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, nCols).getValues();
    var header = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), nCols)).getValues()[0].map(function (h) {
      return String(h || '').trim().toLowerCase();
    });
    var iFecha = header.indexOf('fecha_sv');
    if (iFecha < 0) iFecha = 1;
    var mover = [];
    var quedan = [];
    for (var i = 0; i < data.length; i++) {
      var f = data[i][iFecha];
      var fs = f instanceof Date ? Utilities.formatDate(f, 'America/El_Salvador', 'yyyy-MM-dd') : String(f || '').trim();
      var anio = fs.slice(0, 4);
      if (/^\d{4}$/.test(anio) && anio < anioActual && String(data[i][0] || '').trim()) mover.push(data[i]);
      else quedan.push(data[i]);
    }
    if (!mover.length) return { ok: true, message: 'No hay años cerrados anteriores a ' + anioActual, movidas: 0 };

    var props = PropertiesService.getScriptProperties();
    var archId = String(props.getProperty('ID_FILE_GESTIONES_CC_ARCHIVO') || '').trim();
    var archSs;
    if (archId) archSs = SpreadsheetApp.openById(archId);
    else {
      archSs = respaldoSheetsCrearArchivo_('SIAC_GESTIONES_CC_ARCHIVO', 'ARCHIVO', GESTIONES_CC_DRIVE_HEADERS);
      props.setProperty('ID_FILE_GESTIONES_CC_ARCHIVO', archSs.getId());
    }
    var archSh = archSs.getSheetByName('ARCHIVO') || archSs.getSheets()[0];
    var ya = _gestCcDriveIdsArchivados_();
    var nuevas = mover.filter(function (r) { return !ya[String(r[0] || '').trim()]; });
    if (nuevas.length) {
      var inicio = archSh.getLastRow() + 1;
      var nec = inicio + nuevas.length - 1 + 10;
      if (archSh.getMaxRows() < nec) archSh.insertRowsAfter(archSh.getMaxRows(), nec - archSh.getMaxRows());
      archSh.getRange(inicio, 1, nuevas.length, nCols).setValues(nuevas);
      SpreadsheetApp.flush();
    }
    var verif = _gestCcDriveIdsArchivados_();
    for (var m = 0; m < mover.length; m++) {
      if (!verif[String(mover[m][0] || '').trim()]) {
        return { ok: false, message: 'Verificación falló: no se borró nada de DB_DatosCCSIAC', movidas: 0 };
      }
    }
    // Reescribe solo las filas que quedan (mismo orden) y limpia el resto.
    var totalAntes = data.length;
    if (quedan.length) sh.getRange(2, 1, quedan.length, nCols).setValues(quedan);
    if (totalAntes > quedan.length) {
      sh.getRange(2 + quedan.length, 1, totalAntes - quedan.length, Math.max(sh.getLastColumn(), nCols)).clearContent();
    }
    SpreadsheetApp.flush();
    respaldoSheetsRecortar_(sh, 50);
    respaldoSheetsRecortar_(archSh, 50);
    respaldoSheetsActualizarEstado_('GESTIONES_CC', ss);
    var msg = 'Archivadas ' + mover.length + ' gestiones de años anteriores a ' + anioActual + ' en SIAC_GESTIONES_CC_ARCHIVO; quedan ' + quedan.length + ' en DB_DatosCCSIAC.';
    try { logAction('AUDIT', 'archivarGestionesCcAniosCerradosManual', msg); } catch (ig) {}
    return { ok: true, message: msg, movidas: mover.length, archivoId: archSs.getId() };
  } finally {
    lock.releaseLock();
  }
}
