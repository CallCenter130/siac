/**
 * SIAC — Sync filas SolicitudInspeccion a Google Sheet (periodo desde–hasta).
 * Sheet ID: configOperativo/current.idFileSolicitudInspeccion (fallback default).
 * Hoja: SolicitudInspeccion
 */

var SOL_INSPE_HOJA = 'SolicitudInspeccion';
var SOL_INSPE_SS_DEFAULT = '121Q5LYyvGs7fUlynTNclwjnHBTfSSsV1sNv8rNgr4sA';
var SOL_INSPE_HEADERS = [
  'COR',
  'FECHA_GESTION',
  'TICKET',
  'TIPO CONTACTO',
  'VULNERABLE',
  'NOMBRE COMPLETO',
  'SEXO',
  'TELEFONO_USUARIO',
  'CORREO ELECTRONICO O USUARIO',
  'EMPRESA DENUNCIADA',
  'DIRECCION EMPRESA',
  'DISTRITO EMPRESA',
  'MUNICIPIO EMPRESA',
  'DEPARTAMENTO EMPRESA',
  'SECTOR ECONOMICO',
  'CLASIFICACION EMPRESA',
  'SERVICIOS',
  'TIPO SERVICIO',
  'ANONIMO',
  'SNIT',
  'gestionId',
];

function _solInspeSsId_() {
  try {
    if (typeof siacFsGetDocument === 'function') {
      var doc = siacFsGetDocument('configOperativo', 'current');
      if (doc && doc.success && doc.data && doc.data.idFileSolicitudInspeccion) {
        var fromFs = String(doc.data.idFileSolicitudInspeccion || '').trim();
        if (fromFs) return fromFs;
      }
    }
  } catch (ignoreFs) {}
  var id = String(
    (typeof getProp === 'function' && getProp('ID_FILE_SOLICITUD_INSPECCION')) ||
      PropertiesService.getScriptProperties().getProperty('ID_FILE_SOLICITUD_INSPECCION') ||
      SOL_INSPE_SS_DEFAULT ||
      ''
  ).trim();
  return id;
}

function _solInspeFechaKey_(fechaGestion) {
  var s = String(fechaGestion || '').trim();
  // yyyy-MMM-dd o yyyy-mm-dd
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  var leg = s.match(/^(\d{4})-([a-z]{3})-(\d{2})$/i);
  if (leg) {
    var map = {
      ene: '01',
      feb: '02',
      mar: '03',
      abr: '04',
      may: '05',
      jun: '06',
      jul: '07',
      ago: '08',
      sep: '09',
      oct: '10',
      nov: '11',
      dic: '12',
    };
    var mm = map[String(leg[2]).toLowerCase()] || '01';
    return leg[1] + '-' + mm + '-' + leg[3];
  }
  return s.slice(0, 10);
}

/**
 * Reemplaza filas del periodo [desde, hasta] en la hoja SolicitudInspeccion.
 * body: { desde, hasta, filas: [{COR, FECHA_GESTION, ...}] }
 */
function handleSyncSolicitudInspeccionPost_(body) {
  var b = body || {};
  var desde = String(b.desde || '').trim().slice(0, 10);
  var hasta = String(b.hasta || '').trim().slice(0, 10);
  if (!desde || !hasta || hasta < desde) {
    throw new Error('Periodo desde/hasta inválido');
  }
  var filasIn = Array.isArray(b.filas) ? b.filas : [];
  var ssId = _solInspeSsId_();
  if (!ssId) throw new Error('Falta idFileSolicitudInspeccion en CONFIG');

  var ss = SpreadsheetApp.openById(ssId);
  var sh = ss.getSheetByName(SOL_INSPE_HOJA);
  if (!sh) sh = ss.insertSheet(SOL_INSPE_HOJA);

  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), SOL_INSPE_HEADERS.length);
  var kept = [];
  if (lastRow >= 2) {
    var data = sh.getRange(2, 1, lastRow, lastCol).getValues();
    var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    var iFecha = headers.indexOf('FECHA_GESTION');
    if (iFecha < 0) iFecha = 1;
    for (var r = 0; r < data.length; r++) {
      var fk = _solInspeFechaKey_(data[r][iFecha]);
      if (fk && (fk < desde || fk > hasta)) kept.push(data[r]);
    }
  }

  function rowFromObj(obj) {
    var out = [];
    for (var i = 0; i < SOL_INSPE_HEADERS.length; i++) {
      var h = SOL_INSPE_HEADERS[i];
      var v = obj[h];
      out.push(v == null ? '' : v);
    }
    return out;
  }

  var nuevas = [];
  for (var i = 0; i < filasIn.length; i++) {
    nuevas.push(rowFromObj(filasIn[i] || {}));
  }

  // Normalizar COR en el bloque nuevo (1..N del periodo)
  for (var c = 0; c < nuevas.length; c++) {
    nuevas[c][0] = c + 1;
  }

  var all = kept.concat(nuevas);
  sh.clearContents();
  sh.getRange(1, 1, 1, SOL_INSPE_HEADERS.length).setValues([SOL_INSPE_HEADERS]);
  if (all.length) {
    // Re-numerar COR global de la hoja
    for (var n = 0; n < all.length; n++) {
      all[n][0] = n + 1;
      while (all[n].length < SOL_INSPE_HEADERS.length) all[n].push('');
      all[n] = all[n].slice(0, SOL_INSPE_HEADERS.length);
    }
    sh.getRange(2, 1, all.length + 1, SOL_INSPE_HEADERS.length).setValues(all);
  }

  return {
    ok: true,
    filas: nuevas.length,
    totalHoja: all.length,
    message:
      'SolicitudInspeccion · periodo ' +
      desde +
      '–' +
      hasta +
      ' · ' +
      nuevas.length +
      ' filas (hoja ' +
      all.length +
      ')',
  };
}
