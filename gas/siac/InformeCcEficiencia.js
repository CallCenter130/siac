/**
 * SIAC — Cuadro Eficiencia Call Center desde tbl_transacciones (PBX).
 * Fórmula: (completadas / total_filas * 0.0834) * 100
 * Sheet: Script Property ID_FILE_TRANSACCIONES_CC (hoja tbl_transacciones).
 */

var INFORME_CC_EFICIENCIA_FACTOR = 0.0834;
var INFORME_CC_EFICIENCIA_HOJA = 'tbl_transacciones';
/** Mismo default que SIAC_OPERATIVO_DEFAULTS.idFileTransaccionesCc (front). */
var INFORME_CC_EFICIENCIA_SS_DEFAULT = '1fruORkkMxJFjMR1-_K9WvaPwb67P80WaBVH80PQ7UTU';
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
 * (Mantenimiento → CONFIG) → Script Property legacy → default SIAC.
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
      INFORME_CC_EFICIENCIA_SS_DEFAULT ||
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
 * Eficiencia de un mes concreto (anio, mes 1-12).
 * @returns {{ok:boolean, anio:number, mes:number, mesNombre:string, completadas:number, total:number, eficiencia:number, message?:string}}
 */
function calcularEficienciaCcMes_(anio, mes) {
  anio = Number(anio);
  mes = Number(mes);
  var anioData = calcularEficienciaCcAnio_(anio);
  var base = {
    ok: false,
    anio: anio,
    mes: mes,
    mesNombre: INFORME_CC_EFICIENCIA_MES[mes] || String(mes),
    completadas: 0,
    total: 0,
    eficiencia: 0,
  };
  if (!anioData || !anioData.ok) {
    base.message = (anioData && anioData.message) || 'Sin datos de eficiencia';
    return base;
  }
  for (var i = 0; i < (anioData.filas || []).length; i++) {
    if (anioData.filas[i].mes === mes) {
      return {
        ok: true,
        anio: anio,
        mes: mes,
        mesNombre: anioData.filas[i].mesNombre,
        completadas: anioData.filas[i].completadas,
        total: anioData.filas[i].total,
        eficiencia: anioData.filas[i].eficiencia,
      };
    }
  }
  base.ok = true;
  base.message = 'Sin transacciones en el mes';
  return base;
}

/**
 * API SIAC (idToken) — { action, anio, mes } → eficiencia del mes + filas del año.
 */
function handleEficienciaCcMesPost_(body) {
  var b = body || {};
  var anio = Number(b.anio);
  var mes = Number(b.mes);
  if (!anio || anio < 2020 || anio > 2100 || !mes || mes < 1 || mes > 12) {
    throw new Error('Año/mes inválidos');
  }
  var anioData = calcularEficienciaCcAnio_(anio);
  var mesData = {
    ok: !!(anioData && anioData.ok),
    anio: anio,
    mes: mes,
    mesNombre: INFORME_CC_EFICIENCIA_MES[mes] || String(mes),
    completadas: 0,
    total: 0,
    eficiencia: 0,
    message: anioData && anioData.ok ? 'Sin transacciones en el mes' : (anioData && anioData.message) || 'Sin datos de eficiencia',
  };
  if (anioData && anioData.ok) {
    for (var i = 0; i < (anioData.filas || []).length; i++) {
      var f = anioData.filas[i];
      if (f && f.mes === mes) {
        mesData = {
          ok: true,
          anio: anio,
          mes: mes,
          mesNombre: f.mesNombre,
          completadas: f.completadas,
          total: f.total,
          eficiencia: f.eficiencia,
          message: '',
        };
        break;
      }
    }
  }
  return {
    ok: !!(mesData && mesData.ok),
    anio: anio,
    mes: mes,
    mesNombre: (mesData && mesData.mesNombre) || '',
    completadas: (mesData && mesData.completadas) || 0,
    total: (mesData && mesData.total) || 0,
    eficiencia: (mesData && mesData.eficiencia) || 0,
    message: (mesData && mesData.message) || '',
    eficienciaAnio: anioData || null,
  };
}

function _plantaSemanalParseSegundos_(raw) {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number' && !isNaN(raw)) {
    return raw >= 0 ? raw : 0;
  }
  var s = String(raw).trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) || 0;
  var m = s.match(/^(\d{1,3}):(\d{1,2}):(\d{1,2})$/);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  var m2 = s.match(/^(\d{1,3}):(\d{1,2})$/);
  if (m2) return Number(m2[1]) * 60 + Number(m2[2]);
  return 0;
}

/** Fecha de un Date, un serial de Sheets o un texto YYYY-MM-DD / DD/MM/YYYY. */
function _plantaSemanalFechaDeValor_(raw) {
  if (raw == null || raw === '') return '';
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  if (typeof raw === 'number' && isFinite(raw) && raw > 20000 && raw < 80000) {
    var utc = new Date(Math.round((raw - 25569) * 86400 * 1000));
    return Utilities.formatDate(utc, 'UTC', 'yyyy-MM-dd');
  }
  var sf = String(raw || '').trim();
  var mf = sf.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mf) return mf[1] + '-' + mf[2] + '-' + mf[3];
  var mf2 = sf.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mf2) {
    return mf2[3] + '-' + ('0' + mf2[2]).slice(-2) + '-' + ('0' + mf2[1]).slice(-2);
  }
  return '';
}

function _plantaSemanalFechaHora_(row, iFecha, iTs, iHora) {
  var fecha = '';
  var hora = null;
  if (iFecha >= 0) {
    fecha = _plantaSemanalFechaDeValor_(row[iFecha]);
  }
  if (iTs >= 0) {
    var t = row[iTs];
    if (t instanceof Date && !isNaN(t.getTime())) {
      if (!fecha) fecha = Utilities.formatDate(t, 'America/El_Salvador', 'yyyy-MM-dd');
      hora = Number(Utilities.formatDate(t, 'America/El_Salvador', 'H'));
    } else if (typeof t === 'number' && isFinite(t) && t > 20000 && t < 80000) {
      if (!fecha) fecha = _plantaSemanalFechaDeValor_(t);
    } else {
      var st = String(t || '').trim();
      if (!fecha) fecha = _plantaSemanalFechaDeValor_(st);
      var mh = st.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (mh) hora = Number(mh[1]);
    }
  }
  if (hora == null && iHora >= 0) {
    var hv = row[iHora];
    if (typeof hv === 'number' && !isNaN(hv) && hv >= 0 && hv <= 23) {
      hora = Math.floor(hv);
    } else {
      var shv = String(hv || '').trim();
      var mhv = shv.match(/^(\d{1,2})/);
      if (mhv) {
        var hn = Number(mhv[1]);
        if (hn >= 0 && hn <= 23) hora = hn;
      }
    }
  }
  return { fecha: fecha, hora: hora };
}

function _plantaSemanalLeerColumnas_(sh, lastRow, lastCol, indices) {
  var needed = [];
  var seen = {};
  var i;
  for (i = 0; i < indices.length; i++) {
    var idx = indices[i];
    if (idx >= 0 && !seen[idx]) {
      seen[idx] = true;
      needed.push(idx);
    }
  }
  needed.sort(function (a, b) {
    return a - b;
  });
  if (!needed.length || lastRow < 2) return [];
  if (needed[needed.length - 1] + 1 >= lastCol || needed.length >= lastCol - 1) {
    return sh.getRange(1, 1, lastRow, lastCol).getValues();
  }
  var cols = {};
  var c;
  for (c = 0; c < needed.length; c++) {
    cols[needed[c]] = sh.getRange(1, needed[c] + 1, lastRow, 1).getValues();
  }
  var data = [];
  var r;
  for (r = 0; r < lastRow; r++) {
    var row = new Array(lastCol);
    for (c = 0; c < needed.length; c++) {
      var colIdx = needed[c];
      row[colIdx] = cols[colIdx][r][0];
    }
    data.push(row);
  }
  return data;
}

function calcularPlantaSemanalCc_(desde, hasta) {
  var vacio = {
    ok: false,
    desde: desde,
    hasta: hasta,
    contestadas: 0,
    noContestadas: 0,
    totalLlamadas: 0,
    duracionPromedioSeg: 0,
    totalOperacionHoras: 0,
    nivelServicioPct: 0,
    porDia: [],
    porHora: [],
    message: '',
  };
  var ssId = _informeCcEficienciaSsId_();
  if (!ssId) {
    vacio.message = 'Falta idFileTransaccionesCc en configOperativo o ID_FILE_TRANSACCIONES_CC.';
    return vacio;
  }
  try {
    var ss = SpreadsheetApp.openById(ssId);
    var sh = ss.getSheetByName(INFORME_CC_EFICIENCIA_HOJA);
    if (!sh) {
      vacio.message = 'No existe hoja ' + INFORME_CC_EFICIENCIA_HOJA;
      return vacio;
    }
    var started = Date.now();
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow < 2) {
      vacio.ok = true;
      vacio.message = 'Sin filas en ' + INFORME_CC_EFICIENCIA_HOJA;
      vacio.elapsedMs = Date.now() - started;
      return vacio;
    }
    var cacheKey =
      'plantaSemanalCc.v1.' +
      ssId +
      '.' +
      desde +
      '.' +
      hasta +
      '.' +
      lastRow +
      'x' +
      lastCol;
    try {
      if (typeof CacheService !== 'undefined') {
        var cached = CacheService.getScriptCache().get(cacheKey);
        if (cached) {
          var parsed = JSON.parse(cached);
          parsed.cached = true;
          parsed.elapsedMs = Date.now() - started;
          return parsed;
        }
      }
    } catch (ignoreCache) {}
    var headerRow = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    var headers = headerRow.map(function (h) {
      return String(h || '')
        .trim()
        .toLowerCase();
    });
    function idxAny(names) {
      for (var n = 0; n < names.length; n++) {
        var pos = headers.indexOf(names[n]);
        if (pos >= 0) return pos;
      }
      return -1;
    }
    var iEvento = idxAny(['evento', 'estado', 'event', 'estado_llamada', 'disposition']);
    var iFecha = idxAny(['fecha', 'date', 'fecha_llamada', 'fecha_transaccion', 'calldate']);
    var iTs = idxAny(['timestamp', 'fecha_hora', 'datetime', 'fechahora', 'fecha_registro', 'calldate']);
    var iHora = idxAny(['hora', 'hour', 'hora_llamada']);
    var iRowid = idxAny(['rowid', 'id', 'callid', 'uniqueid']);
    var iDur = idxAny(['duracion', 'duracion_seg', 'duracion_llamada', 'segundos', 'billsec', 'tiempo_llamada', 'duration', 'talk_time']);
    var iEspera = idxAny(['espera', 'tiempo_espera', 'wait', 'ringtime', 'holdtime']);
    if (iEvento < 0) {
      vacio.message = INFORME_CC_EFICIENCIA_HOJA + ' sin columna evento';
      vacio.elapsedMs = Date.now() - started;
      return vacio;
    }

    var data = _plantaSemanalLeerColumnas_(sh, lastRow, lastCol, [
      iEvento,
      iFecha,
      iTs,
      iHora,
      iRowid,
      iDur,
      iEspera,
    ]);

    var contestadas = 0;
    var noContestadas = 0;
    var sumDurSeg = 0;
    var countDur = 0;
    var dentroSl = 0;
    var conEspera = 0;
    var byDia = {};
    var byHora = {};

    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      if (iRowid >= 0 && !String(row[iRowid] || '').trim() && !String(row[iEvento] || '').trim()) {
        continue;
      }
      var fh = _plantaSemanalFechaHora_(row, iFecha, iTs, iHora);
      if (!fh.fecha || fh.fecha < desde || fh.fecha > hasta) continue;

      var ev = String(row[iEvento] || '')
        .trim()
        .toUpperCase();
      var esCompletada = ev === 'COMPLETADA' || ev === 'CONTESTADA' || ev === 'ANSWERED';
      if (esCompletada) contestadas++;
      else noContestadas++;

      if (!byDia[fh.fecha]) byDia[fh.fecha] = { completadas: 0, abandonadas: 0 };
      if (esCompletada) byDia[fh.fecha].completadas++;
      else byDia[fh.fecha].abandonadas++;

      if (fh.hora != null) {
        if (!byHora[fh.hora]) byHora[fh.hora] = { completadas: 0, abandonadas: 0 };
        if (esCompletada) byHora[fh.hora].completadas++;
        else byHora[fh.hora].abandonadas++;
      }

      if (iDur >= 0) {
        var seg = _plantaSemanalParseSegundos_(row[iDur]);
        if (seg > 0) {
          sumDurSeg += seg;
          countDur++;
        }
      }
      if (iEspera >= 0 && esCompletada) {
        var esp = _plantaSemanalParseSegundos_(row[iEspera]);
        conEspera++;
        if (esp <= 20) dentroSl++;
      }
    }

    var total = contestadas + noContestadas;
    var porDia = Object.keys(byDia)
      .sort()
      .map(function (f) {
        var b = byDia[f];
        return {
          fecha: f,
          label: f,
          completadas: b.completadas,
          abandonadas: b.abandonadas,
          total: b.completadas + b.abandonadas,
        };
      });
    var porHora = Object.keys(byHora)
      .map(function (k) {
        return Number(k);
      })
      .sort(function (a, b) {
        return a - b;
      })
      .map(function (h) {
        var b = byHora[h];
        return {
          hora: h,
          label: ('0' + h).slice(-2) + ':00',
          completadas: b.completadas,
          abandonadas: b.abandonadas,
          total: b.completadas + b.abandonadas,
        };
      });

    var durProm = countDur > 0 ? Math.round((sumDurSeg / countDur) * 100) / 100 : 0;
    var opHoras = sumDurSeg > 0 ? Math.round((sumDurSeg / 3600) * 100) / 100 : 0;
    var slPct =
      conEspera > 0
        ? Math.round((dentroSl / conEspera) * 10000) / 100
        : total > 0
          ? Math.round((contestadas / total) * 10000) / 100
          : 0;

    var out = {
      ok: true,
      desde: desde,
      hasta: hasta,
      contestadas: contestadas,
      noContestadas: noContestadas,
      totalLlamadas: total,
      duracionPromedioSeg: durProm,
      totalOperacionHoras: opHoras,
      nivelServicioPct: slPct,
      porDia: porDia,
      porHora: porHora,
      filasHoja: lastRow - 1,
      elapsedMs: Date.now() - started,
      message: total > 0 ? 'OK ' + total + ' transacciones' : 'Sin transacciones en el período',
    };
    try {
      if (typeof CacheService !== 'undefined') {
        CacheService.getScriptCache().put(cacheKey, JSON.stringify(out), 60);
      }
    } catch (ignorePut) {}
    return out;
  } catch (e) {
    vacio.message = e && e.message ? e.message : String(e);
    if (typeof started === 'number') vacio.elapsedMs = Date.now() - started;
    return vacio;
  }
}

function handlePlantaSemanalCcPost_(body) {
  var b = body || {};
  var desde = String(b.desde || '').trim();
  var hasta = String(b.hasta || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    throw new Error('Rango desde/hasta inválido');
  }
  return calcularPlantaSemanalCc_(desde, hasta);
}

