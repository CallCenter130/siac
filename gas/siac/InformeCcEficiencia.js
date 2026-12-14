/**
 * SIAC — Cuadro Eficiencia Call Center desde tbl_transacciones (PBX).
 * Fórmula: completadas / total_filas * 100, por mes calendario completo (America/El_Salvador).
 * Completadas = evento COMPLETADA, CONTESTADA o ANSWERED (igual que la planta semanal).
 * Sheet: Script Property ID_FILE_TRANSACCIONES_CC (hoja tbl_transacciones).
 */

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
function calcularEficienciaCcAnio_(anio, lecOpt) {
  anio = Number(anio);
  var vacio = {
    ok: false,
    anio: anio,
    filas: [],
    total: { completadas: 0, total: 0, eficiencia: 0 },
  };
  var lec = lecOpt || _informeCcEficienciaLeerAnio_(anio);
  if (!lec.ok) {
    vacio.message = lec.message;
    return vacio;
  }
  if (lec.message) vacio.message = lec.message;
  var byMes = lec.byMes || {};
  var filas = [];
  var totC = 0;
  var totT = 0;
  for (var m = 12; m >= 1; m--) {
    var b = byMes[m];
    if (!b || !b.t) continue;
    totC += b.c;
    totT += b.t;
    var fila = {
      mes: m,
      mesNombre: INFORME_CC_EFICIENCIA_MES[m],
      completadas: b.c,
      total: b.t,
      eficiencia: _informeCcEficienciaPct_(b.c, b.t),
    };
    var cob = _informeCcEficienciaCobertura_(b, anio, m);
    fila.diasConDatos = cob.diasConDatos;
    fila.diasMes = cob.diasMes;
    filas.push(fila);
  }
  vacio.ok = true;
  vacio.filas = filas;
  vacio.total = {
    completadas: totC,
    total: totT,
    eficiencia: _informeCcEficienciaPct_(totC, totT),
  };
  if (!lec.message) vacio.message = 'OK eficiencia ' + anio + ' · ' + totT + ' transacciones';
  return vacio;
}

/** Evento que cuenta como llamada completada (mayúsculas, sin espacios). */
function _informeCcEficienciaEsCompletada_(ev) {
  var e = String(ev || '').trim().toUpperCase();
  return e === 'COMPLETADA' || e === 'CONTESTADA' || e === 'ANSWERED';
}

function _informeCcEficienciaPct_(completadas, total) {
  if (!total) return 0;
  return Math.round((completadas / total) * 100 * 100) / 100;
}

/**
 * Fecha YYYY-MM-DD de la fila: columna fecha (Date, serial de Sheets, YYYY-MM-DD o
 * DD/MM/YYYY) y, si no sirve, timestamp. Misma lectura que la planta semanal.
 * @returns {string}
 */
function _informeCcEficienciaFechaDeFila_(row, iFecha, iTs) {
  if (iFecha >= 0) {
    var f = _plantaSemanalFechaDeValor_(row[iFecha]);
    if (f) return f;
  }
  if (iTs >= 0) {
    var t = row[iTs];
    if (t instanceof Date && !isNaN(t.getTime())) {
      return Utilities.formatDate(t, 'America/El_Salvador', 'yyyy-MM-dd');
    }
    var ft = _plantaSemanalFechaDeValor_(t);
    if (ft) return ft;
    // Texto con hora delante de la fecha, p. ej. «10:30 01/11/2026».
    var m = String(t || '').match(/(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      if (m[1]) return m[1] + '-' + m[2] + '-' + m[3];
      return m[6] + '-' + ('0' + m[5]).slice(-2) + '-' + ('0' + m[4]).slice(-2);
    }
  }
  return '';
}

/** Último día del mes (28–31). */
function _informeCcEficienciaUltimoDia_(anio, mes) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

function _informeCcEficienciaPad2_(n) {
  return ('0' + n).slice(-2);
}

/** @returns {{anio:number,mes:number}|null} */
function _informeCcEficienciaMesDeFila_(row, iFecha, iTs) {
  var ymd = _informeCcEficienciaFechaDeFila_(row, iFecha, iTs);
  if (!ymd) return null;
  return { anio: Number(ymd.slice(0, 4)), mes: Number(ymd.slice(5, 7)) };
}

/**
 * Filas de tbl_transacciones del año agrupadas por mes calendario (America/El_Salvador),
 * con los días distintos con datos de cada mes.
 */
function _informeCcEficienciaLeerAnio_(anio) {
  var ssId = _informeCcEficienciaSsId_();
  if (!ssId) {
    return {
      ok: false,
      message:
        'Falta idFileTransaccionesCc en Mantenimiento → CONFIG (configOperativo) o property ID_FILE_TRANSACCIONES_CC.',
    };
  }
  try {
    var ss = SpreadsheetApp.openById(ssId);
    var sh = ss.getSheetByName(INFORME_CC_EFICIENCIA_HOJA);
    if (!sh) return { ok: false, message: 'No existe hoja ' + INFORME_CC_EFICIENCIA_HOJA };
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow < 2) return { ok: true, byMes: {}, message: 'Sin filas en tbl_transacciones' };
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
    if (iEvento < 0) return { ok: false, message: 'tbl_transacciones sin columna evento' };
    var byMes = {};
    var sinFecha = 0;
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      if (iRowid >= 0 && !String(row[iRowid] || '').trim() && !String(row[iEvento] || '').trim()) {
        continue;
      }
      var ymd = _informeCcEficienciaFechaDeFila_(row, iFecha, iTs);
      if (!ymd) {
        sinFecha++;
        continue;
      }
      if (Number(ymd.slice(0, 4)) !== anio) continue;
      var mes = Number(ymd.slice(5, 7));
      if (!byMes[mes]) byMes[mes] = { c: 0, t: 0, dias: {} };
      byMes[mes].t++;
      byMes[mes].dias[ymd] = true;
      var ev = String(row[iEvento] || '')
        .trim()
        .toUpperCase();
      if (_informeCcEficienciaEsCompletada_(ev)) byMes[mes].c++;
    }
    return { ok: true, byMes: byMes, sinFecha: sinFecha };
  } catch (e) {
    return { ok: false, message: e && e.message ? e.message : String(e) };
  }
}

/** Cobertura de días con datos dentro del mes (para avisar si faltan días de planta). */
function _informeCcEficienciaCobertura_(b, anio, mes) {
  var diasMes = _informeCcEficienciaUltimoDia_(anio, mes);
  var dias = b && b.dias ? Object.keys(b.dias).sort() : [];
  return {
    desde: anio + '-' + _informeCcEficienciaPad2_(mes) + '-01',
    hasta: anio + '-' + _informeCcEficienciaPad2_(mes) + '-' + _informeCcEficienciaPad2_(diasMes),
    diasMes: diasMes,
    diasConDatos: dias.length,
    primerDia: dias.length ? dias[0] : '',
    ultimoDia: dias.length ? dias[dias.length - 1] : '',
  };
}

/**
 * Eficiencia de un mes concreto (anio, mes 1-12).
 * @returns {{ok:boolean, anio:number, mes:number, mesNombre:string, completadas:number, total:number, eficiencia:number, message?:string}}
 */
function calcularEficienciaCcMes_(anio, mes) {
  return handleEficienciaCcMesPost_({ anio: anio, mes: mes });
}

/**
 * API SIAC (idToken) — { action, anio, mes } → eficiencia del mes + filas del año.
 * El mes es el mes calendario completo (día 1 al último día, America/El_Salvador).
 * Además informa completadas, total y los días con datos de planta del mes.
 */
function handleEficienciaCcMesPost_(body) {
  var b = body || {};
  var anio = Number(b.anio);
  var mes = Number(b.mes);
  if (!anio || anio < 2020 || anio > 2100 || !mes || mes < 1 || mes > 12) {
    throw new Error('Año/mes inválidos');
  }
  var lec = _informeCcEficienciaLeerAnio_(anio);
  var anioData = calcularEficienciaCcAnio_(anio, lec);
  var b0 = lec.ok && lec.byMes ? lec.byMes[mes] : null;
  var cob = _informeCcEficienciaCobertura_(b0, anio, mes);
  var mesData = {
    ok: !!(anioData && anioData.ok),
    completadas: b0 ? b0.c : 0,
    total: b0 ? b0.t : 0,
    eficiencia: b0 ? _informeCcEficienciaPct_(b0.c, b0.t) : 0,
    message:
      anioData && anioData.ok
        ? b0 && b0.t
          ? ''
          : 'Sin transacciones en el mes'
        : (anioData && anioData.message) || 'Sin datos de eficiencia',
  };
  return {
    ok: !!mesData.ok,
    anio: anio,
    mes: mes,
    mesNombre: INFORME_CC_EFICIENCIA_MES[mes] || String(mes),
    completadas: mesData.completadas,
    total: mesData.total,
    eficiencia: mesData.eficiencia,
    abandonadas: Math.max(0, mesData.total - mesData.completadas),
    desde: cob.desde,
    hasta: cob.hasta,
    diasMes: cob.diasMes,
    diasConDatos: cob.diasConDatos,
    primerDia: cob.primerDia,
    ultimoDia: cob.ultimoDia,
    message: mesData.message || '',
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

/** Tamaño del primer bloque que se lee desde el final de la hoja para ubicar el rango de fechas. */
var PLANTA_SEMANAL_BLOQUE_INICIAL = 4000;
var PLANTA_SEMANAL_BLOQUE_MAX = 120000;

/** Suma `delta` días a un YYYY-MM-DD (aritmética UTC, sin husos). */
function _plantaSemanalDiaMas_(ymd, delta) {
  var p = String(ymd).split('-');
  var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + delta));
  return (
    d.getUTCFullYear() +
    '-' +
    ('0' + (d.getUTCMonth() + 1)).slice(-2) +
    '-' +
    ('0' + d.getUTCDate()).slice(-2)
  );
}

/**
 * Ubica el bloque de filas de la hoja que puede contener [desde, hasta].
 * La hoja es cronológica (log PBX): se lee SOLO la columna de fecha desde el final,
 * en bloques que se duplican, hasta ver una fila anterior a `desde` menos un día.
 * El margen de un día cubre diferencias de huso entre fecha y timestamp.
 * Si la columna no es cronológica (inversiones) o no hay fechas, devuelve toda la hoja:
 * el resultado es el mismo que leyendo todo, solo que más lento.
 *
 * @param {function(number, number): Array} leerFechas (filaInicial, cuantas) → valores crudos de la columna
 * @param {number} lastRow última fila con datos (la 1 es el encabezado)
 * @returns {{inicio:number, fin:number, modo:string, motivo:string, bloques:number, filasEscaneadas:number}}
 */
function _plantaSemanalRangoFilas_(leerFechas, lastRow, desde, hasta, opts) {
  var o = opts || {};
  var bloque = o.bloqueInicial || PLANTA_SEMANAL_BLOQUE_INICIAL;
  var bloqueMax = o.bloqueMax || PLANTA_SEMANAL_BLOQUE_MAX;
  var corteIni = _plantaSemanalDiaMas_(desde, -1);
  var corteFin = _plantaSemanalDiaMas_(hasta, 1);
  var bloques = 0;
  var escaneadas = 0;
  var validas = 0;
  var inversiones = 0;
  var primeraSobre = 0;
  var primeraValidaPosterior = '';
  var fin = lastRow;

  function completo(motivo) {
    return {
      inicio: 2,
      fin: lastRow,
      modo: 'completo',
      motivo: motivo,
      bloques: bloques,
      filasEscaneadas: escaneadas,
    };
  }

  while (fin >= 2) {
    var ini = Math.max(2, fin - bloque + 1);
    var n = fin - ini + 1;
    var vals = leerFechas(ini, n) || [];
    bloques++;
    escaneadas += n;
    var prev = '';
    var primeraValida = '';
    var filaAntes = 0;
    for (var i = 0; i < n; i++) {
      var f = _plantaSemanalFechaDeValor_(vals[i]);
      if (!f) continue;
      validas++;
      if (!primeraValida) primeraValida = f;
      if (prev && f < prev) inversiones++;
      prev = f;
      var fila = ini + i;
      if (f < corteIni) filaAntes = fila;
      if (f > corteFin && (!primeraSobre || fila < primeraSobre)) primeraSobre = fila;
    }
    // Orden descendente (o bloques cruzados): la última fecha del bloque es menor que la primera,
    // o supera a la primera del bloque que sigue. Con fechas de día completo, contar inversiones
    // sueltas no lo detecta (una por cambio de día), por eso estas dos comprobaciones son definitivas.
    if (primeraValida && prev && prev < primeraValida) return completo('no_cronologica');
    if (prev && primeraValidaPosterior && prev > primeraValidaPosterior) return completo('no_cronologica');
    if (primeraValida) primeraValidaPosterior = primeraValida;

    if (!validas) return completo('sin_fechas');
    if (inversiones > Math.max(3, validas * 0.005)) return completo('no_cronologica');

    if (filaAntes) {
      var inicio = filaAntes + 1;
      var finLectura = lastRow;
      if (primeraSobre) {
        if (primeraSobre <= inicio) return completo('inconsistente');
        finLectura = primeraSobre - 1;
      }
      return {
        inicio: inicio,
        fin: finLectura,
        modo: 'cola',
        motivo: '',
        bloques: bloques,
        filasEscaneadas: escaneadas,
      };
    }
    fin = ini - 1;
    bloque = Math.min(bloque * 2, bloqueMax);
  }
  // Ninguna fila anterior a `desde`: el rango empieza en la primera fila.
  var finTodo = lastRow;
  if (primeraSobre && primeraSobre > 2) finTodo = primeraSobre - 1;
  return {
    inicio: 2,
    fin: finTodo,
    modo: 'cola',
    motivo: 'desde_el_inicio',
    bloques: bloques,
    filasEscaneadas: escaneadas,
  };
}

/**
 * Lee solo las columnas necesarias para las filas inicio..fin.
 * Devuelve [filaEncabezadoVacia, ...filas] para que el bucle principal conserve sus índices.
 * Columnas cercanas (hueco ≤ 2) se leen en una sola llamada.
 */
function _plantaSemanalLeerColumnas_(sh, inicio, fin, lastCol, indices) {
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
  var n = fin - inicio + 1;
  if (!needed.length || n < 1) return [new Array(lastCol)];
  var runs = [];
  var cur = null;
  for (i = 0; i < needed.length; i++) {
    if (cur && needed[i] - cur.hasta <= 3) cur.hasta = needed[i];
    else {
      cur = { desde: needed[i], hasta: needed[i] };
      runs.push(cur);
    }
  }
  var rows = [];
  var r;
  for (r = 0; r < n; r++) rows.push(new Array(lastCol));
  for (i = 0; i < runs.length; i++) {
    var run = runs[i];
    var vals = sh.getRange(inicio, run.desde + 1, n, run.hasta - run.desde + 1).getValues();
    for (r = 0; r < n; r++) {
      for (var c = run.desde; c <= run.hasta; c++) {
        rows[r][c] = vals[r][c - run.desde];
      }
    }
  }
  return [new Array(lastCol)].concat(rows);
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
      'plantaSemanalCc.v2.' +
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

    var iColFecha = iFecha >= 0 ? iFecha : iTs;
    var rango =
      iColFecha >= 0
        ? _plantaSemanalRangoFilas_(
            function (filaIni, cuantas) {
              var col = sh.getRange(filaIni, iColFecha + 1, cuantas, 1).getValues();
              var plano = new Array(col.length);
              for (var k = 0; k < col.length; k++) plano[k] = col[k][0];
              return plano;
            },
            lastRow,
            desde,
            hasta
          )
        : { inicio: 2, fin: lastRow, modo: 'completo', motivo: 'sin_columna_fecha', bloques: 0, filasEscaneadas: 0 };

    var data = _plantaSemanalLeerColumnas_(sh, rango.inicio, rango.fin, lastCol, [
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
      var esCompletada = _informeCcEficienciaEsCompletada_(ev);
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
      filasLeidas: rango.fin - rango.inicio + 1,
      filaInicial: rango.inicio,
      modoLectura: rango.modo + (rango.motivo ? ':' + rango.motivo : ''),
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

/**
 * Diagnóstico para ejecutar a mano desde el editor de Apps Script
 * (archivo siac/InformeCcEficiencia.js, función diagnosticoPlantaSemanalCc).
 * Solo lee: registra filas/columnas de tbl_transacciones, encabezados reconocidos
 * y cuánto tarda la consulta de los últimos 7 días. Ver en Ver → Registros.
 */
function diagnosticoPlantaSemanalCc() {
  var t0 = Date.now();
  var ssId = _informeCcEficienciaSsId_();
  var ss = SpreadsheetApp.openById(ssId);
  var sh = ss.getSheetByName(INFORME_CC_EFICIENCIA_HOJA);
  var t1 = Date.now();
  Logger.log('Spreadsheet: ' + ssId + ' (abrir: ' + (t1 - t0) + ' ms)');
  if (!sh) {
    Logger.log('No existe la hoja ' + INFORME_CC_EFICIENCIA_HOJA);
    return;
  }
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  Logger.log('Filas: ' + lastRow + ' · Columnas: ' + lastCol);
  Logger.log('Encabezados: ' + JSON.stringify(sh.getRange(1, 1, 1, lastCol).getValues()[0]));
  if (lastRow >= 2) {
    Logger.log('Primera fila de datos: ' + JSON.stringify(sh.getRange(2, 1, 1, lastCol).getValues()[0]));
    Logger.log('Última fila: ' + JSON.stringify(sh.getRange(lastRow, 1, 1, lastCol).getValues()[0]));
  }
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var hace7 = _plantaSemanalDiaMas_(hoy, -7);
  var t2 = Date.now();
  var r = calcularPlantaSemanalCc_(hace7, hoy);
  Logger.log(
    'plantaSemanal ' + hace7 + '..' + hoy + ': ' + (Date.now() - t2) + ' ms · total=' + r.totalLlamadas +
      ' · modo=' + r.modoLectura + ' · filasLeidas=' + r.filasLeidas + ' · ' + r.message
  );
}
