/**
 * SIAC — Sync / lectura / append diario SolicitudInspeccion → Google Sheet.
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

var SOL_INSPE_VULNERABLE_ = {
  DISC: 'Discapacidad',
  MEMB: 'Embarazo',
  MLACT: 'Lactancia',
  AMAY: 'Adulto mayor',
  ECRON: 'Enfermedad crónica',
  SINDI: 'Sindicalizado',
  ADOLE: 'Adolescente',
  LGBTQI: 'LGBTQI+',
  ANONIMO: 'Anónimo',
  NINGUNA: '',
};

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

function _solInspeOpenSheet_() {
  var ssId = _solInspeSsId_();
  if (!ssId) throw new Error('Falta idFileSolicitudInspeccion en CONFIG');
  var ss = SpreadsheetApp.openById(ssId);
  var sh = ss.getSheetByName(SOL_INSPE_HOJA);
  if (!sh) sh = ss.insertSheet(SOL_INSPE_HOJA);
  return { ss: ss, sh: sh };
}

function _solInspeFold_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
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

function _solInspeFormatoFechaDa_(fechaSv) {
  var m = String(fechaSv || '')
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(fechaSv || '');
  var meses = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var mes = meses[Number(m[2])] || m[2];
  return m[1] + '-' + mes + '-' + m[3];
}

function _solInspeEnsureHeaders_(sh) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers =
    sh.getLastRow() >= 1
      ? sh
          .getRange(1, 1, 1, lastCol)
          .getValues()[0]
          .map(function (h) {
            return String(h || '').trim();
          })
      : [];
  if (!headers.length || headers.join('') === '') {
    sh.getRange(1, 1, 1, SOL_INSPE_HEADERS.length).setValues([SOL_INSPE_HEADERS]);
    return SOL_INSPE_HEADERS.slice();
  }
  var missing = [];
  for (var i = 0; i < SOL_INSPE_HEADERS.length; i++) {
    if (headers.indexOf(SOL_INSPE_HEADERS[i]) < 0) missing.push(SOL_INSPE_HEADERS[i]);
  }
  if (missing.length) {
    var extended = headers.concat(missing);
    sh.getRange(1, 1, 1, extended.length).setValues([extended]);
    return extended;
  }
  return headers;
}

function _solInspeHeaderIndexGestionId_(headers) {
  var h = headers || [];
  var names = ['gestionId', 'GESTION_ID', 'gestion_id'];
  for (var i = 0; i < names.length; i++) {
    var ix = h.indexOf(names[i]);
    if (ix >= 0) return ix;
  }
  return -1;
}

function _solInspeDedupeKeyFromRow_(headers, row, obj) {
  var o = obj || {};
  var gid = String(o.gestionId || o.GESTION_ID || o.gestion_id || '').trim();
  if (gid) return 'id:' + gid;
  var iGid = _solInspeHeaderIndexGestionId_(headers);
  if (iGid >= 0 && row && row[iGid]) return 'id:' + String(row[iGid]).trim();
  var snit = String(o.SNIT || '').trim();
  if (snit) return 'snit:' + snit;
  var iSnit = headers.indexOf('SNIT');
  if (iSnit >= 0 && row && row[iSnit]) return 'snit:' + String(row[iSnit]).trim();
  var fecha = String(o.FECHA_GESTION || '').trim();
  var cor = String(o.COR != null ? o.COR : '').trim();
  var emp = String(o['EMPRESA DENUNCIADA'] || '').trim();
  return 'fb:' + fecha + '|' + cor + '|' + emp;
}

function _solInspeRowToObj_(headers, row) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    var k = headers[i];
    if (!k) continue;
    obj[k] = row[i] == null ? '' : row[i];
  }
  if (!obj.gestionId && obj.GESTION_ID) obj.gestionId = obj.GESTION_ID;
  if (!obj.gestionId && obj.gestion_id) obj.gestionId = obj.gestion_id;
  return obj;
}

function rowFromObj(obj) {
  var out = [];
  for (var i = 0; i < SOL_INSPE_HEADERS.length; i++) {
    var h = SOL_INSPE_HEADERS[i];
    var v = obj[h];
    if (v == null && h === 'gestionId') v = obj.GESTION_ID || obj.gestion_id;
    out.push(v == null ? '' : v);
  }
  return out;
}

function _solInspeObjToRowByHeaders_(obj, headers) {
  var out = [];
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    var v = obj[h];
    if (v == null && h === 'gestionId') v = obj.GESTION_ID || obj.gestion_id;
    out.push(v == null ? '' : v);
  }
  return out;
}

function _solInspeCollectDedupeKeys_(sh, headers) {
  var keys = {};
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return keys;
  var lastCol = Math.max(sh.getLastColumn(), headers.length);
  var data = sh.getRange(2, 1, lastRow, lastCol).getValues();
  for (var r = 0; r < data.length; r++) {
    var obj = _solInspeRowToObj_(headers, data[r]);
    keys[_solInspeDedupeKeyFromRow_(headers, data[r], obj)] = true;
  }
  return keys;
}

/**
 * Append con dedupe por gestionId (o SNIT / fecha+cor+empresa).
 * body: { fecha?, filas: [{COR, FECHA_GESTION, gestionId, ...}] }
 */
function _solInspeAppendFilas_(filasIn, opts) {
  var filas = Array.isArray(filasIn) ? filasIn : [];
  var opened = _solInspeOpenSheet_();
  var sh = opened.sh;
  var headers = _solInspeEnsureHeaders_(sh);
  var existentes = _solInspeCollectDedupeKeys_(sh, headers);
  var lastRow = sh.getLastRow();
  var lastCor = 0;
  if (lastRow >= 2) {
    var iCor = headers.indexOf('COR');
    if (iCor < 0) iCor = 0;
    var corVals = sh.getRange(2, iCor + 1, lastRow, iCor + 1).getValues();
    for (var c = 0; c < corVals.length; c++) {
      var n = Number(corVals[c][0]);
      if (!isNaN(n) && n > lastCor) lastCor = n;
    }
  }
  var nuevas = [];
  var omitidas = 0;
  for (var i = 0; i < filas.length; i++) {
    var obj = filas[i] || {};
    var key = _solInspeDedupeKeyFromRow_(headers, null, obj);
    if (existentes[key]) {
      omitidas++;
      continue;
    }
    existentes[key] = true;
    lastCor++;
    obj.COR = lastCor;
    nuevas.push(_solInspeObjToRowByHeaders_(obj, headers));
  }
  if (nuevas.length) {
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, start + nuevas.length - 1, headers.length).setValues(nuevas);
  }
  return {
    ok: true,
    filas: nuevas.length,
    omitidas: omitidas,
    totalHoja: sh.getLastRow() - 1,
    message:
      'SolicitudInspeccion · append +' +
      nuevas.length +
      (omitidas ? ' · ' + omitidas + ' omitidas (dup)' : '') +
      ' · hoja ' +
      Math.max(0, sh.getLastRow() - 1),
  };
}

function handleAppendSolicitudInspeccionDiaPost_(body) {
  var b = body || {};
  var filasIn = Array.isArray(b.filas) ? b.filas : [];
  return _solInspeAppendFilas_(filasIn, b);
}

/**
 * Lee hoja SolicitudInspeccion filtrando FECHA_GESTION ∈ [desde, hasta].
 */
function handleReadSolicitudInspeccionPost_(body) {
  var b = body || {};
  var desde = String(b.desde || '').trim().slice(0, 10);
  var hasta = String(b.hasta || '').trim().slice(0, 10);
  if (!desde || !hasta || hasta < desde) {
    throw new Error('Periodo desde/hasta inválido');
  }
  var opened = _solInspeOpenSheet_();
  var sh = opened.sh;
  var headers = _solInspeEnsureHeaders_(sh);
  var filas = [];
  var lastRow = sh.getLastRow();
  if (lastRow >= 2) {
    var lastCol = Math.max(sh.getLastColumn(), headers.length);
    var data = sh.getRange(2, 1, lastRow, lastCol).getValues();
    var iFecha = headers.indexOf('FECHA_GESTION');
    if (iFecha < 0) iFecha = 1;
    for (var r = 0; r < data.length; r++) {
      var fk = _solInspeFechaKey_(data[r][iFecha]);
      if (!fk || fk < desde || fk > hasta) continue;
      filas.push(_solInspeRowToObj_(headers, data[r]));
    }
  }
  return { ok: true, filas: filas, desde: desde, hasta: hasta, total: filas.length };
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
  var opened = _solInspeOpenSheet_();
  var sh = opened.sh;
  _solInspeEnsureHeaders_(sh);

  var lastRow = sh.getLastRow();
  var lastCol = Math.max(sh.getLastColumn(), SOL_INSPE_HEADERS.length);
  var kept = [];
  if (lastRow >= 2) {
    var data = sh.getRange(2, 1, lastRow, lastCol).getValues();
    var headers = sh
      .getRange(1, 1, 1, lastCol)
      .getValues()[0]
      .map(function (h) {
        return String(h || '').trim();
      });
    var iFecha = headers.indexOf('FECHA_GESTION');
    if (iFecha < 0) iFecha = 1;
    for (var r = 0; r < data.length; r++) {
      var fk = _solInspeFechaKey_(data[r][iFecha]);
      if (fk && (fk < desde || fk > hasta)) kept.push(data[r]);
    }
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

function _solInspeEsTipoInspeccion_(tipo) {
  return _solInspeFold_(tipo).indexOf('INSPECCION') >= 0;
}

function _solInspeEtiquetaSexo_(raw) {
  if (typeof _gestCcDriveEtiquetaSexo_ === 'function') return _gestCcDriveEtiquetaSexo_(raw);
  var f = _solInspeFold_(raw);
  if (!f) return '';
  if (f === 'H' || f.indexOf('HOMB') === 0 || f === 'MASCULINO') return 'HOMBRE';
  if (f === 'M' || f.indexOf('MUJ') === 0 || f === 'FEMENINO') return 'MUJER';
  return '';
}

function _solInspeEsMotivoAnonimo_(nombre) {
  var f = _solInspeFold_(nombre);
  return f.indexOf('DENUNCIA') >= 0 && f.indexOf('ANONIM') >= 0;
}

function _solInspeEsMotivoEspecial_(nombre) {
  var f = _solInspeFold_(nombre);
  return f.indexOf('INSPECCION ESPECIAL') >= 0;
}

function _solInspeMotivosLista_(data) {
  var extra = data.datosExtra || {};
  var sec = extra.seccionServicio || data.seccionServicio || {};
  var out = [];
  var push = function (v) {
    if (!v) return;
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) {
        var t = String(v[i] || '').trim();
        if (t) out.push(t);
      }
    } else {
      var t2 = String(v).trim();
      if (t2) out.push(t2);
    }
  };
  push(sec.motivos);
  push(extra.motivos);
  push(sec.motivosJustifican);
  push(extra.motivosJustifican);
  return out;
}

function _solInspeEtiquetaAnonimo_(extra, sec, motivos, nombre) {
  if (extra.anonimo === true) return 'ANONIMO';
  if (extra.denunciaAnonima === true || (sec && sec.denunciaAnonima === true)) return 'ANONIMO';
  for (var i = 0; i < motivos.length; i++) {
    if (_solInspeEsMotivoAnonimo_(motivos[i])) return 'ANONIMO';
  }
  if (_solInspeFold_(nombre).indexOf('ANONIM') >= 0) return 'ANONIMO';
  return 'PROPORCIONO DATOS';
}

function _solInspeArmarSnit_(parts) {
  return [
    'NOMBRE USUARIO: ' + (parts.nombre || '—'),
    'CONTACTO USUARIO: ' + (parts.telefono || '—'),
    'SEXO: ' + (parts.sexo || '—'),
    'DESCRIPCION DENUNCIA: ' + (parts.comentario || '—'),
    'MOTIVOS DE CONTACTO: ' + (parts.motivos || '—'),
    'LUGAR DE TRABAJO DENUNCIADO: ' + (parts.empresa || '—'),
    'TICKET ASIGNADO: ' + (parts.ticket || '—'),
  ].join(' || ');
}

function _siacFsQueryGestionesPorFechaSv_(fecha) {
  var url =
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents:runQuery';
  var body = {
    structuredQuery: {
      from: [{ collectionId: 'gestiones' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'fechaSv' },
          op: 'EQUAL',
          value: { stringValue: fecha },
        },
      },
      limit: 5000,
    },
  };
  var parsed = _siacFsFetch_(url, { method: 'post', payload: body });
  var out = [];
  if (!parsed || !parsed.length) return { docs: out };
  for (var i = 0; i < parsed.length; i++) {
    var item = parsed[i];
    if (!item.document || !item.document.fields) continue;
    var data = _siacFsFromFields_(item.document.fields);
    var name = String(item.document.name || '');
    var id = name.split('/').pop();
    if (!data.gestionId) data.gestionId = id;
    out.push(data);
  }
  return { docs: out };
}

function _solInspeMapaCiudadanos_(docs) {
  if (typeof _gestCcDriveMapaCiudadanos_ === 'function') {
    return _gestCcDriveMapaCiudadanos_(docs);
  }
  return {};
}

function _solInspeVulnerableDeCiudadano_(civ) {
  if (!civ) return '';
  var car = String(civ.caracteristica || civ.car || '').trim().toUpperCase();
  if (SOL_INSPE_VULNERABLE_[car] !== undefined) return SOL_INSPE_VULNERABLE_[car];
  if (car && car !== 'NINGUNA' && car !== 'ANONIMO') return car;
  return '';
}

function _solInspeMapGestionAFila_(g, gestionId, civMap) {
  var extra = g.datosExtra || {};
  var sec = extra.seccionServicio || g.seccionServicio || {};
  var empresa = g.datosEmpresa || {};
  var du = sec.datosUsuario || extra.datosUsuario || {};
  var keyAtus = String(g.keyAtus || '')
    .trim()
    .toUpperCase();
  var civ = (civMap && civMap[keyAtus]) || {};

  var motivos = _solInspeMotivosLista_(g);
  var nombre =
    String(extra.contactoNombre || '').trim() ||
    [extra.contactoNombres, extra.contactoApellidos].filter(Boolean).join(' ').trim() ||
    String(civ.nombre || '').trim();

  var sexo = '';
  if (typeof _sexoCcResolver_ === 'function') {
    sexo = (_sexoCcResolver_(g, civ).label || '').trim();
  }
  if (!sexo) {
    sexo =
      _solInspeEtiquetaSexo_(g.sexo) ||
      _solInspeEtiquetaSexo_(extra.sexo) ||
      _solInspeEtiquetaSexo_(sec.sexo) ||
      _solInspeEtiquetaSexo_(du.sexo) ||
      _solInspeEtiquetaSexo_(civ.sexo);
  }

  var telefono =
    String(g.telefonoLlamada || extra.telefonoContacto || civ.telefono || '').trim();
  var correo = String(extra.correoUsuario || civ.correo || '').trim();
  var ticket = String(g.casoId || gestionId || '').trim();
  var empresaNom = String(empresa.nombre || empresa.comercial || '').trim();
  var anonimoLabel = _solInspeEtiquetaAnonimo_(extra, sec, motivos, nombre);
  var fechaSv = String(g.fechaSv || '').slice(0, 10);
  var servicios = String(g.servicios || '').trim() || motivos.join(' | ');
  var especiales = [];
  for (var m = 0; m < motivos.length; m++) {
    if (_solInspeEsMotivoEspecial_(motivos[m])) especiales.push(motivos[m]);
  }
  if (!servicios && especiales.length) servicios = especiales.join(' | ');

  return {
    COR: '',
    FECHA_GESTION: _solInspeFormatoFechaDa_(fechaSv),
    TICKET: ticket,
    'TIPO CONTACTO': String(extra.tipoContacto || '').trim().toUpperCase(),
    VULNERABLE: _solInspeVulnerableDeCiudadano_(civ),
    'NOMBRE COMPLETO': anonimoLabel === 'ANONIMO' ? 'ANÓNIMO' : nombre.toUpperCase(),
    SEXO: sexo,
    TELEFONO_USUARIO: telefono,
    'CORREO ELECTRONICO O USUARIO': correo,
    'EMPRESA DENUNCIADA': empresaNom.toUpperCase(),
    'DIRECCION EMPRESA': String(empresa.direccionDenuncia || empresa.direccion || '').trim(),
    'DISTRITO EMPRESA': String(empresa.distritoDenuncia || '').trim().toUpperCase(),
    'MUNICIPIO EMPRESA': String(empresa.municipioDenuncia || '').trim().toUpperCase(),
    'DEPARTAMENTO EMPRESA': String(empresa.departamentoDenuncia || '').trim().toUpperCase(),
    'SECTOR ECONOMICO': String(empresa.sector || '').trim().toUpperCase(),
    'CLASIFICACION EMPRESA': String(empresa.clasificacion || '').trim().toUpperCase(),
    SERVICIOS: servicios,
    'TIPO SERVICIO': String(g.tipoServicio || g.tramiteCod || '').trim().toUpperCase(),
    ANONIMO: anonimoLabel,
    SNIT: _solInspeArmarSnit_({
      nombre: anonimoLabel === 'ANONIMO' ? 'ANÓNIMO' : nombre,
      telefono: telefono,
      sexo: sexo || '—',
      comentario: String(g.comentarioUsuario || '').trim(),
      motivos: motivos.join(' - '),
      empresa: empresaNom,
      ticket: ticket,
    }),
    gestionId: gestionId,
  };
}

function construirFilasSolicitudInspeccionDia_(fechaYmd) {
  var fecha = String(fechaYmd || '').trim().slice(0, 10);
  if (!fecha) throw new Error('Fecha inválida');
  var q = _siacFsQueryGestionesPorFechaSv_(fecha);
  var docs = (q && q.docs) || [];
  var filtered = [];
  for (var i = 0; i < docs.length; i++) {
    var g = docs[i];
    if (String(g.origen || '').toUpperCase() !== 'CALLCENTER') continue;
    var tipo = String(g.tipoServicio || g.tramiteCod || '');
    if (!_solInspeEsTipoInspeccion_(tipo)) continue;
    filtered.push(g);
  }
  var civMap = _solInspeMapaCiudadanos_(filtered);
  var filas = [];
  for (var j = 0; j < filtered.length; j++) {
    var gid = String(filtered[j].gestionId || '').trim();
    filas.push(_solInspeMapGestionAFila_(filtered[j], gid, civMap));
  }
  return { fecha: fecha, filas: filas, consultadas: docs.length };
}

/**
 * Fin de día: append gestiones inspección CC del día (default ayer SV).
 */
function appendSolicitudInspeccionFinDeDia(fechaYmd) {
  var fecha =
    String(fechaYmd || '').trim().slice(0, 10) ||
    (typeof _siacFechaAyerSv_ === 'function' ? _siacFechaAyerSv_() : '');
  try {
    var built = construirFilasSolicitudInspeccionDia_(fecha);
    var out = _solInspeAppendFilas_(built.filas, {});
    logAction(
      'INFO',
      'appendSolicitudInspeccionFinDeDia',
      fecha + ' · consultadas=' + built.consultadas + ' · ' + out.message
    );
    return {
      ok: true,
      fecha: fecha,
      consultadas: built.consultadas,
      candidatas: built.filas.length,
      filas: out.filas,
      omitidas: out.omitidas,
      message: out.message,
    };
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    logAction('ERROR', 'appendSolicitudInspeccionFinDeDia', fecha + ': ' + msg);
    return { ok: false, fecha: fecha, message: msg };
  }
}
