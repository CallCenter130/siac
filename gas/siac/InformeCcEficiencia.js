/**
 * SIAC — Cuadro Eficiencia Call Center desde tbl_transacciones (PBX).
 * Fórmula: (completadas / total_filas * 0.0834) * 100
 * Sheet: Script Property ID_FILE_TRANSACCIONES_CC (hoja tbl_transacciones).
 */

var INFORME_CC_EFICIENCIA_FACTOR = 0.0834;
var INFORME_CC_EFICIENCIA_HOJA = 'tbl_transacciones';
var INFORME_CC_EFICIENCIA_MES = [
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

/**
 * Prioridad: Firestore configOperativo/current.idFileTransaccionesCc
 * (Mantenimiento → CONFIG) → Script Property legacy ID_FILE_TRANSACCIONES_CC.
 */
function _informeCcEficienciaSsId_() {
  try {
    if (typeof siacFsGetDocument === 'function') {
      var doc = siacFsGetDocument('configOperativo', 'current');
      if (doc && doc.success && doc.data && doc.data.idFileTransaccionesCc) {
        var fromFs = String(doc.data.idFileTransaccionesCc || '').trim();
        if (fromFs) return fromFs;
      }
    }
  } catch (ignoreFs) {}
  var id = String(
    (typeof getProp === 'function' && getProp('ID_FILE_TRANSACCIONES_CC')) ||
      PropertiesService.getScriptProperties().getProperty('ID_FILE_TRANSACCIONES_CC') ||
      ''
  ).trim();
  return id;
}

/**
 * @param {number} anio
 * @returns {{ok:boolean, message?:string, anio:number, filas:Array<{mes:number,mesNombre:string,completadas:number,total:number,eficiencia:number}>, total:{completadas:number,total:number,eficiencia:number}}}
 */
function calcularEficienciaCcAnio_(anio) {
  anio = Number(anio);
  var vacio = {
    ok: false,
    anio: anio,
    filas: [],
    total: { completadas: 0, total: 0, eficiencia: 0 },
  };
  var ssId = _informeCcEficienciaSsId_();
  if (!ssId) {
    vacio.message =
      'Falta idFileTransaccionesCc en Mantenimiento → CONFIG (configOperativo) o property ID_FILE_TRANSACCIONES_CC.';
    return vacio;
  }
  try {
    var ss = SpreadsheetApp.openById(ssId);
    var sh = ss.getSheetByName(INFORME_CC_EFICIENCIA_HOJA);
    if (!sh) {
      vacio.message = 'No existe hoja ' + INFORME_CC_EFICIENCIA_HOJA;
      return vacio;
    }
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow < 2) {
      vacio.ok = true;
      vacio.message = 'Sin filas en tbl_transacciones';
      return vacio;
    }
    var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = data[0].map(function (h) {
      return String(h || '')
        .trim()
        .toLowerCase();
    });
    function idx(name) {
      return headers.indexOf(String(name).toLowerCase());
    }
    var iEvento = idx('evento');
    var iFecha = idx('fecha');
    var iTs = idx('timestamp');
    var iRowid = idx('rowid');
    if (iEvento < 0) {
      vacio.message = 'tbl_transacciones sin columna evento';
      return vacio;
    }
    /** @type {Object.<number,{c:number,t:number}>} */
    var byMes = {};
    var totC = 0;
    var totT = 0;
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      if (iRowid >= 0 && !String(row[iRowid] || '').trim() && !String(row[iEvento] || '').trim()) {
        continue;
      }
      var mesInfo = _informeCcEficienciaMesDeFila_(row, iFecha, iTs);
      if (!mesInfo || mesInfo.anio !== anio) continue;
      var mes = mesInfo.mes;
      if (!byMes[mes]) byMes[mes] = { c: 0, t: 0 };
      byMes[mes].t++;
      totT++;
      var ev = String(row[iEvento] || '')
        .trim()
        .toUpperCase();
      if (ev === 'COMPLETADA') {
        byMes[mes].c++;
        totC++;
      }
    }
    var filas = [];
    for (var m = 12; m >= 1; m--) {
      var b = byMes[m];
      if (!b || !b.t) continue;
      filas.push({
        mes: m,
        mesNombre: INFORME_CC_EFICIENCIA_MES[m],
        completadas: b.c,
        total: b.t,
        eficiencia: _informeCcEficienciaPct_(b.c, b.t),
      });
    }
    return {
      ok: true,
      anio: anio,
      filas: filas,
      total: {
        completadas: totC,
        total: totT,
        eficiencia: _informeCcEficienciaPct_(totC, totT),
      },
      message: 'OK eficiencia ' + anio + ' · ' + totT + ' transacciones',
    };
  } catch (e) {
    vacio.message = e && e.message ? e.message : String(e);
    return vacio;
  }
}

function _informeCcEficienciaPct_(completadas, total) {
  if (!total) return 0;
  return Math.round((completadas / total) * INFORME_CC_EFICIENCIA_FACTOR * 100 * 100) / 100;
}

/** @returns {{anio:number,mes:number}|null} */
function _informeCcEficienciaMesDeFila_(row, iFecha, iTs) {
  if (iFecha >= 0) {
    var f = row[iFecha];
    if (f instanceof Date && !isNaN(f.getTime())) {
      return {
        anio: Number(Utilities.formatDate(f, 'America/El_Salvador', 'yyyy')),
        mes: Number(Utilities.formatDate(f, 'America/El_Salvador', 'M')),
      };
    }
    var s = String(f || '').trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return { anio: Number(m[1]), mes: Number(m[2]) };
  }
  if (iTs >= 0) {
    var t = row[iTs];
    if (t instanceof Date && !isNaN(t.getTime())) {
      return {
        anio: Number(Utilities.formatDate(t, 'America/El_Salvador', 'yyyy')),
        mes: Number(Utilities.formatDate(t, 'America/El_Salvador', 'M')),
      };
    }
    var st = String(t || '').trim();
    // d/m/yyyy h:mm:ss o yyyy-mm-dd
    var m2 = st.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m2) return { anio: Number(m2[1]), mes: Number(m2[2]) };
    var m3 = st.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m3) return { anio: Number(m3[3]), mes: Number(m3[2]) };
  }
  return null;
}

/**
 * Escribe bloque Eficiencia debajo de los cuadros DA (misma hoja).
 * @returns {number} siguiente fila libre
 */
function _informeCcEficienciaEscribirBloque_(sh, startRow, efi) {
  if (!efi || !efi.ok) {
    sh.getRange(startRow, 2).setValue('Eficiencia');
    sh.getRange(startRow + 1, 2).setValue(efi && efi.message ? efi.message : 'Sin datos de eficiencia');
    return startRow + 3;
  }
  var rows = [['', 'Eficiencia'], ['', 'Mes', 'Eficiencia']];
  for (var i = 0; i < efi.filas.length; i++) {
    var f = efi.filas[i];
    rows.push(['', f.mesNombre, f.eficiencia]);
  }
  rows.push(['', 'Total', efi.total.eficiencia]);
  sh.getRange(startRow, 1, rows.length, 3).setValues(rows);
  return startRow + rows.length + 1;
}
