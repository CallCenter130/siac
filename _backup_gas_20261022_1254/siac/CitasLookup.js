/**
 * SIAC — Lookup de citas DTIC vía Sheet diario (no Firestore caliente)
 * Doc: 24-integracion-citas-dtic.md
 *
 * Activación: Script Property / CONFIG CITAS_LOOKUP_ENABLED = 'S'
 * Libro: Property ID_FILE_CITAS_DIA → hoja CITAS_HOY
 *
 * Hasta que DTIC entregue el extracto y se cargue el Sheet, el kiosco
 * debe tratar todo como ESPONTANEO (flag en 'N').
 */

var CITAS_HOJA = 'CITAS_HOY';
var CITAS_GRACIA_MIN_ANTES = 10;
var CITAS_GRACIA_MIN_DESPUES = 10;

/**
 * Punto de entrada para kiosco / ventanilla.
 * @param {string} duiRaw
 * @param {string} sedeId  ej. SS-CENTRAL
 * @returns {{ origen: string, citaCodigo?: string, enVentana?: boolean, servicioId?: string, dependenciaCodigo?: string, mensaje?: string }}
 */
function buscarCitaPorDui(duiRaw, sedeId) {
  try {
    if (String(getProp('CITAS_LOOKUP_ENABLED') || 'N').toUpperCase() !== 'S') {
      return { origen: 'ESPONTANEO', mensaje: 'Lookup citas desactivado' };
    }

    var fileId = getProp('ID_FILE_CITAS_DIA');
    if (!fileId) {
      return { origen: 'ESPONTANEO', mensaje: 'Falta ID_FILE_CITAS_DIA' };
    }

    var duiNorm = _siacNormDui(duiRaw);
    if (!duiNorm) {
      return { origen: 'ESPONTANEO', mensaje: 'DUI vacío' };
    }

    var ss = SpreadsheetApp.openById(fileId);
    var sh = ss.getSheetByName(CITAS_HOJA);
    if (!sh || sh.getLastRow() < 2) {
      return { origen: 'ESPONTANEO', mensaje: 'Sin citas cargadas hoy' };
    }

    var data = sh.getDataRange().getValues();
    var headers = data[0].map(function (h) {
      return String(h || '').trim();
    });
    var idx = _siacHeaderIndex(headers);
    var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
    var now = new Date();

    var candidatos = [];
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      var rowNorm = String(row[idx.documento_norm] || '').trim();
      if (!rowNorm) {
        rowNorm = _siacNormDui(row[idx.documento]);
      }
      if (rowNorm !== duiNorm) continue;

      var fecha = _siacCellDate(row[idx.fecha_cita]);
      if (fecha !== hoy) continue;

      var estado = String(row[idx.estado_cita] || 'PROGRAMADA').toUpperCase();
      if (estado === 'CANCELADA' || estado === 'CUMPLIDA') continue;

      var rowSede = String(row[idx.sedeId] || '').trim();
      if (sedeId && rowSede && rowSede !== sedeId) continue;

      candidatos.push(_siacRowToCita(row, idx, now));
    }

    if (!candidatos.length) {
      return { origen: 'ESPONTANEO', mensaje: 'Sin cita para DUI/sede/hoy' };
    }

    candidatos.sort(function (a, b) {
      return Math.abs(a.deltaMs) - Math.abs(b.deltaMs);
    });

    var best = candidatos[0];
    var politicaFuera = String(getProp('CITAS_FUERA_VENTANA_POLITICA') || 'ESPONTANEO').toUpperCase();

    if (!best.enVentana && politicaFuera === 'ESPONTANEO') {
      return {
        origen: 'ESPONTANEO',
        citaCodigo: best.citaCodigo,
        enVentana: false,
        dependenciaCodigo: best.dependenciaCodigo,
        mensaje: 'Cita encontrada pero fuera de ventana (±10 min)',
      };
    }

    return {
      origen: 'CITA',
      citaCodigo: best.citaCodigo,
      enVentana: best.enVentana,
      servicioId: best.servicioId || '',
      dependenciaCodigo: best.dependenciaCodigo || '',
      horaInicio: best.horaInicioIso || '',
    };
  } catch (e) {
    return { origen: 'ESPONTANEO', mensaje: 'Error lookup: ' + e.message };
  }
}

/**
 * Recalcula ventanaInicio/ventanaFin y matchKey en CITAS_HOY (tras carga).
 * No descarga desde DTIC: eso se conecta cuando exista el canal.
 */
function refrescarVentanasCitasHoy() {
  try {
    var fileId = getProp('ID_FILE_CITAS_DIA');
    if (!fileId) return { success: false, error: 'Falta ID_FILE_CITAS_DIA' };
    var sh = SpreadsheetApp.openById(fileId).getSheetByName(CITAS_HOJA);
    if (!sh || sh.getLastRow() < 2) return { success: true, updated: 0 };

    var data = sh.getDataRange().getValues();
    var headers = data[0].map(function (h) {
      return String(h || '').trim();
    });
    var idx = _siacHeaderIndex(headers);
    var updated = 0;

    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      var fecha = _siacCellDate(row[idx.fecha_cita]);
      var inicio = _siacCombineDateTime(fecha, row[idx.hora_inicio]);
      if (!inicio) continue;

      var vIni = new Date(inicio.getTime() - CITAS_GRACIA_MIN_ANTES * 60000);
      var vFin = new Date(inicio.getTime() + CITAS_GRACIA_MIN_DESPUES * 60000);
      var norm = String(row[idx.documento_norm] || '').trim() || _siacNormDui(row[idx.documento]);
      var matchKey = norm + '|' + fecha;

      if (idx.ventanaInicio >= 0) sh.getRange(r + 1, idx.ventanaInicio + 1).setValue(vIni);
      if (idx.ventanaFin >= 0) sh.getRange(r + 1, idx.ventanaFin + 1).setValue(vFin);
      if (idx.matchKey >= 0) sh.getRange(r + 1, idx.matchKey + 1).setValue(matchKey);
      if (idx.documento_norm >= 0 && !row[idx.documento_norm]) {
        sh.getRange(r + 1, idx.documento_norm + 1).setValue(norm);
      }
      updated++;
    }
    SpreadsheetApp.flush();
    return { success: true, updated: updated };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/** Activa o desactiva el lookup (ROOT). */
function setCitasLookupEnabled(enabled) {
  var v = enabled ? 'S' : 'N';
  return saveConfigProperty('CITAS_LOOKUP_ENABLED', v, 'S=kiosco busca cita en Sheet diario');
}

/* ─── helpers ───────────────────────────────────────────────── */

function _siacNormDui(v) {
  return String(v || '').replace(/\D/g, '');
}

function _siacHeaderIndex(headers) {
  function find(name) {
    var i = headers.indexOf(name);
    return i;
  }
  return {
    cita_codigo: find('cita_codigo'),
    documento: find('documento'),
    documento_norm: find('documento_norm'),
    fecha_cita: find('fecha_cita'),
    hora_inicio: find('hora_inicio'),
    hora_fin: find('hora_fin'),
    estado_cita: find('estado_cita'),
    sedeId: find('sedeId'),
    servicioId: find('servicioId'),
    dependencia_codigo: find('dependencia_codigo'),
    ventanaInicio: find('ventanaInicio'),
    ventanaFin: find('ventanaFin'),
    matchKey: find('matchKey'),
  };
}

function _siacCellDate(v) {
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
    return Utilities.formatDate(v, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  var s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  return s;
}

function _siacCombineDateTime(fechaIso, horaCell) {
  if (!fechaIso) return null;
  var hh = '00';
  var mm = '00';
  var ss = '00';
  if (Object.prototype.toString.call(horaCell) === '[object Date]' && !isNaN(horaCell)) {
    hh = ('0' + horaCell.getHours()).slice(-2);
    mm = ('0' + horaCell.getMinutes()).slice(-2);
    ss = ('0' + horaCell.getSeconds()).slice(-2);
  } else {
    var t = String(horaCell || '').trim();
    var m = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      hh = ('0' + m[1]).slice(-2);
      mm = m[2];
      ss = m[3] || '00';
    }
  }
  return new Date(fechaIso + 'T' + hh + ':' + mm + ':' + ss + '-06:00');
}

function _siacRowToCita(row, idx, now) {
  var fecha = _siacCellDate(row[idx.fecha_cita]);
  var inicio = _siacCombineDateTime(fecha, row[idx.hora_inicio]);
  var vIni = inicio
    ? new Date(inicio.getTime() - CITAS_GRACIA_MIN_ANTES * 60000)
    : null;
  var vFin = inicio
    ? new Date(inicio.getTime() + CITAS_GRACIA_MIN_DESPUES * 60000)
    : null;

  if (idx.ventanaInicio >= 0 && row[idx.ventanaInicio]) {
    var a = row[idx.ventanaInicio];
    if (Object.prototype.toString.call(a) === '[object Date]') vIni = a;
  }
  if (idx.ventanaFin >= 0 && row[idx.ventanaFin]) {
    var b = row[idx.ventanaFin];
    if (Object.prototype.toString.call(b) === '[object Date]') vFin = b;
  }

  var enVentana = !!(vIni && vFin && now >= vIni && now <= vFin);
  var deltaMs = inicio ? now.getTime() - inicio.getTime() : Number.MAX_SAFE_INTEGER;

  return {
    citaCodigo: String(row[idx.cita_codigo] || ''),
    servicioId: idx.servicioId >= 0 ? String(row[idx.servicioId] || '') : '',
    dependenciaCodigo: idx.dependencia_codigo >= 0 ? String(row[idx.dependencia_codigo] || '') : '',
    horaInicioIso: inicio ? inicio.toISOString() : '',
    enVentana: enVentana,
    deltaMs: deltaMs,
  };
}
