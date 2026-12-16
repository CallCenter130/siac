/**
 * SIAC — Lectura de SIAC_HIST_TURNOS para informes de productividad (rango > 30 días).
 * Expone: siacProductividadHist_(params) → { success, turnos, … }
 * WebApi: ?page=api&action=productividadHist&sedeId=&desde=&hasta=&…
 */

var PRODUCTIVIDAD_HIST_MAX_FILAS = 8000;

/**
 * @param {Object} p
 * @returns {{ success: boolean, message?: string, turnos?: Object[], truncado?: boolean, fuente?: string, rows?: number }}
 */
function siacProductividadHist_(p) {
  p = p || {};
  var sedeId = String(p.sedeId || '').trim();
  var desde = String(p.desde || '').trim();
  var hasta = String(p.hasta || '').trim();
  var colaId = String(p.colaId || '').trim();
  var agente = String(p.agente || '').trim().toLowerCase();
  var tipoDoc = String(p.tipoDoc || '').trim();
  var documento = String(p.documento || '').trim();

  if (!sedeId || sedeId.length > 64 || !/^[A-Za-z0-9_-]+$/.test(sedeId)) {
    return { success: false, message: 'sedeId inválido' };
  }
  if (colaId && (colaId.length > 64 || !/^[A-Za-z0-9_-]+$/.test(colaId))) {
    return { success: false, message: 'colaId inválido' };
  }
  if (agente.length > 120) return { success: false, message: 'agente inválido' };
  if (tipoDoc.length > 20 || (tipoDoc && !/^[A-Za-z0-9_-]+$/.test(tipoDoc))) {
    return { success: false, message: 'tipoDoc inválido' };
  }
  if (documento.length > 32) return { success: false, message: 'documento inválido' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { success: false, message: 'Fechas inválidas (YYYY-MM-DD)' };
  }
  if (desde > hasta) return { success: false, message: 'desde > hasta' };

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
    return { success: true, turnos: [], truncado: false, fuente: 'hist', rows: 0 };
  }

  var header = values[0].map(function (h) {
    return String(h || '')
      .trim()
      .toLowerCase();
  });
  function col(name) {
    var i = header.indexOf(String(name).toLowerCase());
    return i;
  }
  var cFecha = col('fecha');
  var cSede = col('sede_id');
  var cCola = col('cola_id');
  var cColaNom = col('cola_nombre');
  var cTurnoId = col('turno_id');
  var cCodigo = col('codigo');
  var cEstado = col('estado');
  var cKey = col('ciudadano_key_atus');
  var cTipo = col('ciudadano_tipo_doc');
  var cDoc = col('ciudadano_doc_norm');
  var cDui = col('ciudadano_dui');
  var cNombre = col('ciudadano_nombre');
  var cDocumento = col('documento');
  var cTomado = col('tomado_at');
  var cLlamado = col('llamado_at');
  var cIni = col('inicio_atencion_at');
  var cFin = col('fin_atencion_at');
  var cUid = col('atendido_por_uid');
  var cEmail = col('atendido_por_email');
  var cPuesto = col('puesto_etiqueta');
  var cAwt = col('awt_ms') >= 0 ? col('awt_ms') : col('espera_tras_llamado_ms');
  var cAst = col('ast_ms') >= 0 ? col('ast_ms') : col('atencion_ms');
  var cEv = col('estados_eventos');
  var cEvLeg = col('estados_legibles');
  var cServ = col('servicio_id');
  var cPri = col('prioridad');
  var cVeces = col('veces_llamado');
  var cReenc = col('reencolados');

  if (cFecha < 0 || cSede < 0) {
    return { success: false, message: 'HIST sin columnas fecha/sede_id' };
  }

  var keyBuscada = '';
  if (tipoDoc && documento) keyBuscada = tipoDoc + documento;

  var turnos = [];
  var truncado = false;
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var fecha = _siacHistCellStr_(row[cFecha]);
    if (fecha.length > 10) fecha = fecha.slice(0, 10);
    if (fecha < desde || fecha > hasta) continue;
    if (_siacHistCellStr_(row[cSede]) !== sedeId) continue;

    var cola = cCola >= 0 ? _siacHistCellStr_(row[cCola]) : '';
    if (colaId && colaId.toUpperCase() !== 'TODOS' && cola !== colaId) continue;

    var uid = cUid >= 0 ? _siacHistCellStr_(row[cUid]) : '';
    var email = cEmail >= 0 ? _siacHistCellStr_(row[cEmail]) : '';
    if (agente && agente !== 'todos') {
      var okAg =
        uid.toLowerCase() === agente ||
        email.toLowerCase() === agente ||
        email.toLowerCase().indexOf(agente) >= 0;
      if (!okAg) continue;
    }

    var keyAtus = cKey >= 0 ? _siacHistCellStr_(row[cKey]) : '';
    var tipoR = cTipo >= 0 ? _siacHistCellStr_(row[cTipo]) : '';
    var docNorm = cDoc >= 0 ? _siacHistCellStr_(row[cDoc]) : '';
    var dui = cDui >= 0 ? _siacHistCellStr_(row[cDui]) : '';
    var docUi = cDocumento >= 0 ? _siacHistCellStr_(row[cDocumento]) : '';
    if (documento) {
      var okDoc =
        (keyBuscada && keyAtus === keyBuscada) ||
        (tipoDoc && tipoR === tipoDoc && docNorm === documento) ||
        (documento && docNorm === documento) ||
        (documento && dui.replace(/\D/g, '') === documento.replace(/\D/g, '')) ||
        (documento && docUi.indexOf(documento) >= 0) ||
        (keyAtus && keyAtus.indexOf(documento) >= 0);
      if (!okDoc) continue;
    }

    var awtRaw = cAwt >= 0 ? row[cAwt] : '';
    var astRaw = cAst >= 0 ? row[cAst] : '';
    var awt = awtRaw === '' || awtRaw == null ? null : Number(awtRaw);
    var ast = astRaw === '' || astRaw == null ? null : Number(astRaw);
    if (awt != null && isNaN(awt)) awt = null;
    if (ast != null && isNaN(ast)) ast = null;

    var evStr = cEv >= 0 ? _siacHistCellStr_(row[cEv]) : '';
    var eventos = _siacHistParseEventos_(evStr);
    var codigo = cCodigo >= 0 ? _siacHistCellStr_(row[cCodigo]) : '';
    var prefijo = '';
    var secuencia = 0;
    var m = codigo.match(/^([A-Za-z]+)-?(\d+)$/);
    if (m) {
      prefijo = m[1];
      secuencia = parseInt(m[2], 10) || 0;
    }

    turnos.push({
      turnoId: cTurnoId >= 0 ? _siacHistCellStr_(row[cTurnoId]) : codigo || String(r),
      sedeId: sedeId,
      colaId: cola,
      colaNombre: cColaNom >= 0 ? _siacHistCellStr_(row[cColaNom]) : '',
      servicioId: cServ >= 0 ? _siacHistCellStr_(row[cServ]) : '',
      codigo: codigo,
      prefijo: prefijo,
      secuencia: secuencia,
      fecha: fecha,
      estado: cEstado >= 0 ? _siacHistCellStr_(row[cEstado]) : '',
      prioridad: cPri >= 0 ? String(row[cPri]).toLowerCase() === 'true' : false,
      ciudadanoNombre: cNombre >= 0 ? _siacHistCellStr_(row[cNombre]) : '',
      ciudadanoDui: dui,
      ciudadanoTipoDoc: tipoR,
      ciudadanoDocNorm: docNorm,
      ciudadanoKeyAtus: keyAtus || docUi,
      tomadoAt: cTomado >= 0 ? _siacHistCellIso_(row[cTomado]) : '',
      llamadoAt: cLlamado >= 0 ? _siacHistCellIso_(row[cLlamado]) : '',
      inicioAtencionAt: cIni >= 0 ? _siacHistCellIso_(row[cIni]) : '',
      finAtencionAt: cFin >= 0 ? _siacHistCellIso_(row[cFin]) : '',
      esperaTrasLlamadoMs: awt,
      atencionMs: ast,
      atendidoPorUid: uid,
      atendidoPorEmail: email,
      puestoEtiqueta: cPuesto >= 0 ? _siacHistCellStr_(row[cPuesto]) : '',
      eventos: eventos,
      estadosLegibles: cEvLeg >= 0 ? _siacHistCellStr_(row[cEvLeg]) : '',
      vecesLlamado: cVeces >= 0 ? Number(row[cVeces]) || 0 : 0,
      reencolados: cReenc >= 0 ? Number(row[cReenc]) || 0 : 0,
      origenLlegada: 'ESPONTANEO',
    });

    if (turnos.length >= PRODUCTIVIDAD_HIST_MAX_FILAS) {
      truncado = true;
      break;
    }
  }

  turnos.sort(function (a, b) {
    var f = String(a.fecha).localeCompare(String(b.fecha));
    if (f !== 0) return f;
    return String(a.tomadoAt || '').localeCompare(String(b.tomadoAt || ''));
  });

  return {
    success: true,
    fuente: 'hist',
    turnos: turnos,
    truncado: truncado,
    rows: turnos.length,
    message: 'HIST ' + desde + '…' + hasta + ': ' + turnos.length + ' filas',
  };
}

function _siacHistCellStr_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  return String(v).trim();
}

function _siacHistCellIso_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    return v.toISOString();
  }
  return String(v).trim();
}

function _siacHistParseEventos_(raw) {
  var s = String(raw || '').trim();
  if (!s) return [];
  var parts = s.split(';');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (!p) continue;
    var bar = p.indexOf('|');
    if (bar < 0) {
      out.push({ tipo: p, ts: '' });
    } else {
      out.push({ tipo: p.slice(0, bar), ts: p.slice(bar + 1) });
    }
  }
  return out;
}
