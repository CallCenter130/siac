/**
 * SIAC — Informe mensual Call Center → hoja DB_InformeCCSIAC (CONSOLIDADO).
 *
 * No vuelca gestiones fila a fila. Consolida como el PDF «CALL CENTER INFORME MENSUAL»:
 *   GESTION · CONMUTADOR · ASESORIA · SECTOR_ECONOMICO · CLASIFICACION_EMPRESA
 *   · SOLICITUD_INSPECCION · QUEJAS
 * con conteos HOMBRE / MUJER / SIN DATO / total, opcionalmente por colaborador
 * (filtro Looker Studio).
 *
 * Trigger: día 1 ~00:15 America/El_Salvador → mes calendario anterior.
 * getRange(row, column, numRows, numColumns) — no lastRow/lastColumn.
 */

var INFORME_CC_MENSUAL_HOJA_DEFAULT = 'DB_InformeCCSIAC';
var INFORME_CC_MENSUAL_MAX_DOCS = 25000;

/** Esquema consolidado (pocas filas: secciones × categorías × colaborador). */
var INFORME_CC_MENSUAL_HEADERS = [
  'periodo',
  'anio',
  'mes',
  'mesNombre',
  'seccion',
  'categoria',
  'agenteNombre',
  'agenteEmail',
  'hombre',
  'mujer',
  'sinDato',
  'total',
  'generadoEn',
];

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
    var out = _informeCcMensualExportarRango_(rango.desde, rango.hasta);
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

function exportarInformeCcMensualDriveUi() {
  var out = exportarInformeCcMensualDrive();
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (eUi) {}
  return out;
}

function exportarInformeCcMensualMesActualUi() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var parts = hoy.split('-');
  var desde = parts[0] + '-' + parts[1] + '-01';
  var out;
  try {
    out = _informeCcMensualExportarRango_(desde, hoy);
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    logAction('ERROR', 'exportarInformeCcMensualMesActualUi', msg);
    out = { ok: false, message: msg };
    try {
      SpreadsheetApp.getUi().alert(out.message);
    } catch (eUi) {}
    return out;
  }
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
    'Trigger instalado: exportarInformeCcMensualDrive · día 1 ~00:15 (mes anterior, consolidado PDF)';
  logAction('AUDIT', 'instalarTriggerInformeCcMensualDrive', message);
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (eUi) {}
  return { ok: true, message: message };
}

/**
 * ID del Sheet destino, SOLO desde Script Properties (sin valor por defecto en el código).
 * Acepta INFORME_CC_MENSUAL_SS_ID o, como alias legacy, GESTIONES_CC_DRIVE_SS_ID
 * (mismo libro que el export semanal de gestiones si no se configura uno aparte).
 * @throws {Error} si no hay ninguna de las dos properties.
 */
function _informeCcMensualSsId_() {
  var p = PropertiesService.getScriptProperties();
  var id = (
    (p.getProperty('INFORME_CC_MENSUAL_SS_ID') || p.getProperty('GESTIONES_CC_DRIVE_SS_ID') || '') + ''
  ).trim();
  if (!id) {
    throw new Error(
      'Falta Script Property INFORME_CC_MENSUAL_SS_ID (o GESTIONES_CC_DRIVE_SS_ID) — Sheet destino del informe mensual CC.'
    );
  }
  return id;
}

function _informeCcMensualHoja_() {
  var p = PropertiesService.getScriptProperties();
  return (
    (p.getProperty('INFORME_CC_MENSUAL_HOJA') || INFORME_CC_MENSUAL_HOJA_DEFAULT) + ''
  ).trim();
}

function _informeCcMensualResolverRango_() {
  var sv = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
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
  return { desde: desde, hasta: y + '-' + mm + '-' + dd };
}

function _informeCcMensualExportarRango_(desde, hasta) {
  if (typeof _siacFsQueryPorRangoIso_ !== 'function') {
    return {
      ok: false,
      message: 'Falta cliente Firestore (_siacFsQueryPorRangoIso_)',
      desde: desde,
      hasta: hasta,
    };
  }
  if (typeof _gestCcDriveFechasEntre_ !== 'function') {
    return {
      ok: false,
      message: 'Falta GestionesCcDriveAuto (_gestCcDriveFechasEntre_)',
      desde: desde,
      hasta: hasta,
    };
  }

  var leido = _informeCcMensualLeerDocs_(desde, hasta);
  if (!leido.success) {
    return {
      ok: false,
      message: leido.message || 'No se pudieron leer gestiones',
      desde: desde,
      hasta: hasta,
    };
  }

  var consolidado = _informeCcMensualConsolidar_(
    leido.docs,
    desde,
    leido.ciudadanoMap || {}
  );
  var ss = SpreadsheetApp.openById(_informeCcMensualSsId_());
  var hojaName = _informeCcMensualHoja_();
  var sh = ss.getSheetByName(hojaName);
  if (!sh) sh = ss.insertSheet(hojaName);

  _informeCcMensualEscribirConsolidado_(sh, consolidado.periodo, consolidado.rows);

  var st = consolidado.sexoStats || {};
  var msgSexo =
    '\nSexo: H=' +
    (st.hombre || 0) +
    ' M=' +
    (st.mujer || 0) +
    ' | inferidos=' +
    (st.inferido || 0) +
    ' | NO CONTESTA=' +
    (st.noContesta || 0) +
    ' | anónimos=' +
    (st.anonimo || 0) +
    ' | huérfanos (sin pista)=' +
    (st.huerfano || 0);

  return {
    ok: true,
    message:
      'Informe CC mensual consolidado ' +
      desde +
      '…' +
      hasta +
      ' → ' +
      hojaName +
      ': ' +
      consolidado.rows.length +
      ' filas (de ' +
      leido.docs.length +
      ' gestiones)' +
      (leido.truncado ? ' [gestiones truncadas]' : '') +
      msgSexo,
    desde: desde,
    hasta: hasta,
    gestiones: leido.docs.length,
    filas: consolidado.rows.length,
    truncado: !!leido.truncado,
    sexoStats: st,
  };
}

function _informeCcMensualLeerDocs_(desde, hasta) {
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
      if (docs.length >= INFORME_CC_MENSUAL_MAX_DOCS) {
        truncado = true;
        break;
      }
    }
    if (truncado) break;
  }
  var ciudadanoMap =
    typeof _gestCcDriveMapaCiudadanos_ === 'function'
      ? _gestCcDriveMapaCiudadanos_(docs)
      : {};
  return {
    success: true,
    docs: docs,
    truncado: truncado,
    ciudadanoMap: ciudadanoMap,
  };
}

/**
 * Consolida gestiones → filas PDF.
 * Clave: periodo|seccion|categoria|agenteEmail
 * Asesoría / inspección: si la gestión tiene N motivos, suma 1 en cada categoría.
 */
function _informeCcMensualConsolidar_(docs, desde, ciudadanoMap) {
  var periodo = String(desde || '').slice(0, 7);
  var anio = periodo.slice(0, 4);
  var mes = periodo.slice(5, 7);
  var mesNombre = INFORME_CC_MES_NOMBRES[Number(mes)] || '';
  var generadoEn = Utilities.formatDate(
    new Date(),
    'America/El_Salvador',
    'yyyy-MM-dd HH:mm'
  );

  var sexoStats = {
    hombre: 0,
    mujer: 0,
    inferido: 0,
    noContesta: 0,
    anonimo: 0,
    huerfano: 0,
    explicito: 0,
  };

  /** @type {Object.<string, {seccion:string,categoria:string,agenteNombre:string,agenteEmail:string,hombre:number,mujer:number,sinDato:number}>} */
  var map = {};

  function bump(seccion, categoria, agenteNombre, agenteEmail, sexoLabel) {
    var cat = String(categoria || '').trim();
    if (!cat) return;
    var email = String(agenteEmail || '').trim().toLowerCase();
    var nombre = String(agenteNombre || '').trim() || email || '(sin agente)';
    var key = [seccion, cat.toUpperCase(), email].join('\t');
    if (!map[key]) {
      map[key] = {
        seccion: seccion,
        categoria: cat,
        agenteNombre: nombre,
        agenteEmail: email,
        hombre: 0,
        mujer: 0,
        sinDato: 0,
      };
    }
    var s = String(sexoLabel || '').toUpperCase();
    if (s === 'HOMBRE') map[key].hombre += 1;
    else if (s === 'MUJER') map[key].mujer += 1;
    else map[key].sinDato += 1;
  }

  for (var i = 0; i < docs.length; i++) {
    var keyAtus = String(docs[i].keyAtus || '')
      .trim()
      .toUpperCase();
    var civ = (ciudadanoMap && ciudadanoMap[keyAtus]) || {};
    var dims = _informeCcMensualDimsDesdeGestion_(docs[i], civ);
    if (!dims) continue;

    if (dims.sexoLabel === 'HOMBRE') sexoStats.hombre++;
    else if (dims.sexoLabel === 'MUJER') sexoStats.mujer++;
    if (dims.sexoFuente === 'NO_CONTESTA') sexoStats.noContesta++;
    else if (dims.sexoFuente === 'ANONIMO') sexoStats.anonimo++;
    else if (dims.sexoFuente === 'HUERFANO') sexoStats.huerfano++;
    else if (dims.sexoFuente === 'EXPLICITO' || dims.sexoFuente === 'CIUDADANO') {
      sexoStats.explicito++;
    } else if (
      dims.sexoFuente === 'NOMBRE' ||
      dims.sexoFuente === 'CORREO' ||
      dims.sexoFuente === 'COMENTARIO'
    ) {
      sexoStats.inferido++;
    }

    // 1) Gestión — etiquetas PDF exactas
    var catGest = _informeCcPdfMapGestion_(dims.canalGrupo || dims.canal || '');
    if (!catGest && dims.canalGrupo) {
      catGest = _informeCcPdfMapGestion_(dims.canalGrupo);
    }
    if (catGest) {
      bump('GESTION', catGest, dims.agenteNombre, dims.agenteEmail, dims.sexoLabel);
    }

    // 2) Conmutador — excepción: categoría = tipo de llamada (NO CONTESTA, …)
    if (dims.esConmutador) {
      var catCon = String(dims.tipoLlamada || '').trim() || 'CONMUTADOR';
      bump('CONMUTADOR', catCon, dims.agenteNombre, dims.agenteEmail, dims.sexoLabel);
    }

    // 3) Asesorías — rótulos exactos del PDF
    if (dims.esAsesoria) {
      var catsA = dims.motivosAsesoria || [];
      if (!catsA.length) catsA = [''];
      var seenA = {};
      for (var a = 0; a < catsA.length; a++) {
        var labA = _informeCcPdfMapAsesoria_(catsA[a]);
        var kA = labA.toUpperCase();
        if (seenA[kA]) continue;
        seenA[kA] = true;
        bump('ASESORIA', labA, dims.agenteNombre, dims.agenteEmail, dims.sexoLabel);
      }
    }

    // 4–6) Inspección
    if (dims.esInspeccion) {
      var labSec = _informeCcPdfMapSector_(dims.sector);
      if (labSec) {
        bump('SECTOR_ECONOMICO', labSec, dims.agenteNombre, dims.agenteEmail, dims.sexoLabel);
      }
      var labCla = _informeCcPdfMapClasificacion_(dims.clasificacion);
      if (labCla) {
        bump(
          'CLASIFICACION_EMPRESA',
          labCla,
          dims.agenteNombre,
          dims.agenteEmail,
          dims.sexoLabel
        );
      }
      var catsI = dims.motivosInspeccion || [];
      if (!catsI.length) catsI = [''];
      var seenI = {};
      for (var b = 0; b < catsI.length; b++) {
        var labI = _informeCcPdfMapInspeccion_(catsI[b]);
        var kI = labI.toUpperCase();
        if (seenI[kI]) continue;
        seenI[kI] = true;
        bump(
          'SOLICITUD_INSPECCION',
          labI,
          dims.agenteNombre,
          dims.agenteEmail,
          dims.sexoLabel
        );
      }
    }

    // 7) Quejas — etiqueta PDF
    if (dims.esQuejas) {
      bump(
        'QUEJAS',
        _informeCcPdfMapQuejas_(''),
        dims.agenteNombre,
        dims.agenteEmail,
        dims.sexoLabel
      );
    }
  }

  var ordenSeccion = {
    GESTION: 1,
    CONMUTADOR: 2,
    ASESORIA: 3,
    SECTOR_ECONOMICO: 4,
    CLASIFICACION_EMPRESA: 5,
    SOLICITUD_INSPECCION: 6,
    QUEJAS: 7,
  };

  var keys = Object.keys(map);
  keys.sort(function (a, b) {
    var A = map[a];
    var B = map[b];
    var oa = ordenSeccion[A.seccion] || 99;
    var ob = ordenSeccion[B.seccion] || 99;
    if (oa !== ob) return oa - ob;
    var c = String(A.categoria).localeCompare(String(B.categoria), 'es');
    if (c) return c;
    return String(A.agenteNombre).localeCompare(String(B.agenteNombre), 'es');
  });

  var rows = [];
  for (var k = 0; k < keys.length; k++) {
    var r = map[keys[k]];
    var total = r.hombre + r.mujer + r.sinDato;
    rows.push([
      periodo,
      anio,
      mes,
      mesNombre,
      r.seccion,
      r.categoria,
      r.agenteNombre,
      r.agenteEmail,
      r.hombre,
      r.mujer,
      r.sinDato,
      total,
      generadoEn,
    ]);
  }

  return { periodo: periodo, rows: rows, sexoStats: sexoStats };
}

function _informeCcMensualDimsDesdeGestion_(g, civ) {
  if (!g) return null;
  var extra = g.datosExtra || {};
  var sec = extra.seccionServicio || g.seccionServicio || {};
  var empresa = g.datosEmpresa || {};

  var sexoRes =
    typeof _sexoCcResolver_ === 'function'
      ? _sexoCcResolver_(g, civ || {})
      : {
          label: (function () {
            var sexoRaw = '';
            if (typeof _gestCcDriveSexoDesdeGestion_ === 'function') {
              sexoRaw = _gestCcDriveSexoDesdeGestion_(g) || '';
            }
            var su = String(sexoRaw).trim().toUpperCase();
            if (su === 'H' || su === 'HOMBRE') return 'HOMBRE';
            if (su === 'M' || su === 'MUJER') return 'MUJER';
            return '';
          })(),
          fuente: 'LEGACY',
        };
  var sexoLabel = sexoRes.label || '';

  var canal = String(g.canal || '')
    .trim()
    .toUpperCase();
  var canalGrupo = _informeCcMensualCanalGrupo_(canal);

  var tipoServicio = String(g.tipoServicio || g.tramiteCod || '')
    .trim()
    .toUpperCase();
  var tipoLlamada = String(sec.tipoLlamada || '').trim();

  var esConmutador = tipoServicio === 'CONMUTADOR';
  var esAsesoria =
    tipoServicio === 'ASESORIA' || tipoServicio === 'SOLICITUD DE TRAMITE';
  var esInspeccion =
    tipoServicio.indexOf('INSPECCION') >= 0 || tipoServicio.indexOf('INSPECCIÓN') >= 0;
  var esQuejas = tipoServicio.indexOf('QUEJA') >= 0;

  /** Todos los motivos de la gestión (asesoría / denuncia pueden ser varios). */
  var motivosTodos = _informeCcMensualExtraerMotivos_(sec, extra);
  var motivosAsesoria = [];
  var motivosInspeccion = [];

  if (esConmutador && tipoLlamada) {
    motivosAsesoria = [];
  } else if (esAsesoria) {
    motivosAsesoria = motivosTodos.length ? motivosTodos : [];
  }

  if (esInspeccion) {
    var just = _informeCcMensualNormalizarLista_(
      sec.motivosJustifican || extra.motivosJustifican || []
    );
    if (just.length) {
      motivosInspeccion = just;
    } else {
      for (var m = 0; m < motivosTodos.length; m++) {
        if (!_informeCcMensualEsMotivoTipoInspeccion_(motivosTodos[m])) {
          motivosInspeccion.push(motivosTodos[m]);
        }
      }
    }
  }

  return {
    sexoLabel: sexoLabel,
    sexoFuente: sexoRes.fuente || '',
    canalGrupo: canalGrupo,
    agenteNombre: String(g.agenteNombre || '').trim(),
    agenteEmail: String(g.agenteEmail || '').trim(),
    tipoLlamada: tipoLlamada,
    esConmutador: esConmutador,
    esAsesoria: esAsesoria,
    esInspeccion: esInspeccion,
    esQuejas: esQuejas,
    motivosAsesoria: motivosAsesoria,
    motivosInspeccion: motivosInspeccion,
    sector: String(empresa.sector || '').trim(),
    clasificacion: String(empresa.clasificacion || '').trim(),
  };
}

/**
 * Extrae lista de motivos desde array o texto "A | B | C".
 * Deduplica (case-insensitive) conservando el primer label.
 */
function _informeCcMensualExtraerMotivos_(sec, extra) {
  var raw = [];
  var a = sec && sec.motivos;
  var b = extra && extra.motivos;
  if (Array.isArray(a)) raw = raw.concat(a);
  else if (a) raw.push(a);
  if (Array.isArray(b)) raw = raw.concat(b);
  else if (b && !a) raw.push(b);
  return _informeCcMensualNormalizarLista_(raw);
}

function _informeCcMensualNormalizarLista_(raw) {
  var out = [];
  var seen = {};
  var list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (var i = 0; i < list.length; i++) {
    var parts = String(list[i] || '').split('|');
    for (var p = 0; p < parts.length; p++) {
      var n = parts[p].replace(/\s+/g, ' ').trim();
      if (!n) continue;
      var k = n.toUpperCase();
      if (seen[k]) continue;
      seen[k] = true;
      out.push(n);
    }
  }
  return out;
}

/** Tipo de solicitud de inspección (no es “causa” del PDF). */
function _informeCcMensualEsMotivoTipoInspeccion_(nombre) {
  var f = String(nombre || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (f.indexOf('DENUNCIA') >= 0 && f.indexOf('ANONIM') >= 0) return true;
  if (f.indexOf('INSPECCION ESPECIAL') >= 0) return true;
  if (f.indexOf('SOLICITUD DE INSPECCION ESPECIAL') >= 0) return true;
  return false;
}

function _informeCcMensualCanalGrupo_(canalUpper) {
  var c = String(canalUpper || '').toUpperCase();
  if (
    c.indexOf('LLAMADA') >= 0 ||
    c.indexOf('CORREO DE VOZ') >= 0 ||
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

/**
 * Reescribe la hoja: conserva otros periodos, reemplaza el periodo actual,
 * esquema consolidado (no detalle).
 * getRange(row, column, numRows, numColumns).
 */
function _informeCcMensualEscribirConsolidado_(sh, periodo, rows) {
  var headers = INFORME_CC_MENSUAL_HEADERS.slice();
  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), headers.length);
  var kept = [];

  if (lastRow >= 2) {
    var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
    var oldHeaders = data[0].map(function (h) {
      return String(h || '').trim().toLowerCase();
    });
    var iPeriodo = oldHeaders.indexOf('periodo');
    var iSeccion = oldHeaders.indexOf('seccion');
    // Si la hoja aún tiene el esquema viejo (detalle), no conservar filas.
    var esConsolidado = iPeriodo >= 0 && iSeccion >= 0 && oldHeaders.indexOf('hombre') >= 0;
    if (esConsolidado) {
      for (var r = 1; r < data.length; r++) {
        var row = data[r];
        var per = String(row[iPeriodo] || '').trim();
        if (per === periodo) continue;
        var out = [];
        for (var c = 0; c < headers.length; c++) {
          var name = headers[c].toLowerCase();
          var iOld = oldHeaders.indexOf(name);
          out.push(iOld >= 0 && iOld < row.length ? row[iOld] : '');
        }
        kept.push(out);
      }
    }
  }

  var all = kept.concat(rows || []);
  sh.clearContents();
  // Header: 1 fila
  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (all.length) {
    // Datos desde fila 2: numRows = all.length
    sh.getRange(2, 1, all.length, headers.length).setValues(all);
  }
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
      subject: '[SIAC] Error informe mensual CC consolidado → Drive',
      body: (out && out.message) || 'Error desconocido',
    });
  } catch (e) {}
}
