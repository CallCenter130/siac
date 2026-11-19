/**
 * SIAC — Historial de gestiones del ATUS legado (hoja `Gestion`) por KEY_ATUS.
 * Solo lectura. Lo consume la pestaña Historial de Ventanilla (y, más adelante, Call Center)
 * vía Web App: ?page=api&action=historialAtus (token + ID token + rol, ver WebApi.js).
 *
 * Script Properties (proyecto GAS SIAC, no van al git):
 *   ATUS_GESTION_SHEET_ID   ID del Spreadsheet que contiene la hoja de gestiones del legado
 *                           (es el mismo valor que DBA_GESTION_ID en el proyecto ATUS legado).
 *   ATUS_GESTION_SHEET_TAB  Opcional. Nombre de la pestaña (default `Gestion`).
 *   ATUS_HIST_CACHE_SEG     Opcional. Segundos de caché por KEY_ATUS (default 600, máx. 21600).
 *
 * Cuotas: no lee la hoja completa. Busca la KEY con TextFinder solo en la columna KEY_ATUS
 * y lee únicamente las filas encontradas (tope ATUS_HIST.MAX_FILAS, las más recientes).
 * La respuesta queda en CacheService por KEY_ATUS. Nunca registra datos personales en el log.
 *
 * Configuración: configurarHistorialGestionesAtus('<id>') una vez en el editor.
 * Diagnóstico sin datos personales: diagnosticoHistorialGestionesAtus().
 */

var ATUS_HIST = {
  DEFAULT_TAB: 'Gestion',
  // Spreadsheet de gestiones ATUS (= DBA_GESTION_ID de CRM_ATUS). Evita usar otra Script Property (límite del editor).
  DEFAULT_SHEET_ID: '1T5clLanDEV3wHfo0Rdwnj0h7w17gqSRUKUNHlVDAMhk',
  MAX_FILAS: 50,
  MAX_TEXTO: 500,
  CACHE_DEFAULT_SEG: 600,
  CACHE_MAX_SEG: 21600,
  CACHE_PREFIJO: 'atusHist_v1_',
  KEY_RE: /^[A-Z]{2,5}-[A-Z0-9]{5,20}$/,
};

/** Normaliza y valida la KEY_ATUS. Devuelve '' si no sirve como llave del legado. */
function _atusHistKey_(raw) {
  var k = String(raw || '')
    .trim()
    .toUpperCase();
  if (!ATUS_HIST.KEY_RE.test(k)) return '';
  // Claves seudo-documentales de Call Center: no existen en el legado.
  if (k.indexOf('TEL-') === 0 || k.indexOf('MAIL-') === 0) return '';
  return k;
}

function _atusHistCacheSeg_() {
  var n = Number(getProp('ATUS_HIST_CACHE_SEG') || ATUS_HIST.CACHE_DEFAULT_SEG);
  if (!isFinite(n) || n < 0) n = ATUS_HIST.CACHE_DEFAULT_SEG;
  return Math.min(Math.floor(n), ATUS_HIST.CACHE_MAX_SEG);
}

function _atusHistTexto_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, 'America/El_Salvador', 'yyyy-MM-dd');
  }
  return String(v).trim().substring(0, ATUS_HIST.MAX_TEXTO);
}

/**
 * FECHA_REG → ISO UTC. Acepta Date (celda con formato fecha) o texto
 * `dd/MM/yyyy[ HH:mm[:ss]]` / `yyyy-MM-dd[ HH:mm[:ss]]` en hora de El Salvador (UTC-6, sin horario de verano).
 */
function _atusHistFechaIso_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return isNaN(v.getTime()) ? '' : v.toISOString();
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  var y, mo, d, h, mi, se;
  if (m) {
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
    h = Number(m[4] || 0);
    mi = Number(m[5] || 0);
    se = Number(m[6] || 0);
  } else {
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return '';
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
    h = Number(m[4] || 0);
    mi = Number(m[5] || 0);
    se = Number(m[6] || 0);
  }
  var t = Date.UTC(y, mo - 1, d, h + 6, mi, se);
  if (isNaN(t)) return '';
  return new Date(t).toISOString();
}

function _atusHistColIndex_(headers) {
  function idx(names) {
    for (var i = 0; i < names.length; i++) {
      var at = headers.indexOf(names[i]);
      if (at >= 0) return at;
    }
    return -1;
  }
  return {
    keyAtus: idx(['KEY_ATUS']),
    fechaReg: idx(['FECHA_REG', 'FECHA_REGISTRO', 'FECHA']),
    agenteReg: idx(['AGENTE_REG', 'AGENTE']),
    tipoTramite: idx(['TIPO_TRAMITE', 'TRAMITE', 'SERVICIO']),
    institucion: idx(['INSTITUCION']),
    direccion: idx(['DIRECCION', 'OFICINA']),
    tipoAudiencia: idx(['TIPO_AUDIENCIA']),
    fechaDoc: idx(['FECHA_DOC']),
    refDoc: idx(['REF_DOC']),
    remitente: idx(['REMITENTE']),
    destinatario: idx(['DESTINATARIO']),
    asunto: idx(['ASUNTO']),
    tipoDoc: idx(['TIPO_DOC']),
    comentario: idx(['COMENTARIO']),
    rowId: idx(['ROWID', 'ROW_ID']),
  };
}

function _atusHistFila_(row, col) {
  function val(i) {
    return i >= 0 ? _atusHistTexto_(row[i]) : '';
  }
  return {
    rowId: val(col.rowId),
    fechaReg: col.fechaReg >= 0 ? _atusHistFechaIso_(row[col.fechaReg]) : '',
    fechaRegTexto: val(col.fechaReg),
    agenteReg: val(col.agenteReg).toLowerCase(),
    tipoTramite: val(col.tipoTramite),
    institucion: val(col.institucion),
    direccion: val(col.direccion),
    tipoAudiencia: val(col.tipoAudiencia),
    fechaDoc: val(col.fechaDoc),
    refDoc: val(col.refDoc),
    remitente: val(col.remitente),
    destinatario: val(col.destinatario),
    asunto: val(col.asunto),
    tipoDoc: val(col.tipoDoc),
    comentario: val(col.comentario),
  };
}

/**
 * Núcleo: gestiones del legado para una KEY_ATUS, más recientes primero.
 * @param {string} keyAtusRaw
 * @param {{ sinCache?: boolean }=} opciones
 */
function historialGestionesAtus_(keyAtusRaw, opciones) {
  var opts = opciones || {};
  var key = _atusHistKey_(keyAtusRaw);
  if (!key) {
    return { success: true, configurado: true, gestiones: [], total: 0, truncado: false, omitido: true };
  }

  var sheetId = String(getProp('ATUS_GESTION_SHEET_ID') || ATUS_HIST.DEFAULT_SHEET_ID || '').trim();
  if (!sheetId) {
    return {
      success: false,
      configurado: false,
      message: 'El historial ATUS no está configurado en el Web App SIAC.',
    };
  }

  var cache = null;
  try {
    cache = CacheService.getScriptCache();
  } catch (ignoreCache) {
    cache = null;
  }
  var claveCache = ATUS_HIST.CACHE_PREFIJO + key;
  if (cache && !opts.sinCache) {
    var hit = cache.get(claveCache);
    if (hit) {
      try {
        var previo = JSON.parse(hit);
        previo.cache = true;
        return previo;
      } catch (ignoreParse) {
        // Entrada corrupta: se vuelve a leer.
      }
    }
  }

  var tabName = String(getProp('ATUS_GESTION_SHEET_TAB') || ATUS_HIST.DEFAULT_TAB).trim();
  var sh = SpreadsheetApp.openById(sheetId).getSheetByName(tabName);
  if (!sh) {
    Logger.log('historialGestionesAtus: pestaña de gestiones no encontrada');
    return { success: false, configurado: true, message: 'No se encontró la hoja de gestiones ATUS.' };
  }
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  var salida = { success: true, configurado: true, gestiones: [], total: 0, truncado: false };
  if (lastRow >= 2 && lastCol >= 1) {
    var headers = sh
      .getRange(1, 1, 1, lastCol)
      .getValues()[0]
      .map(function (h) {
        return String(h || '')
          .trim()
          .toUpperCase();
      });
    var col = _atusHistColIndex_(headers);
    if (col.keyAtus < 0) {
      return { success: false, configurado: true, message: 'La hoja de gestiones ATUS no tiene columna KEY_ATUS.' };
    }
    var encontrados = sh
      .getRange(2, col.keyAtus + 1, lastRow - 1, 1)
      .createTextFinder(key)
      .matchCase(false)
      .matchEntireCell(true)
      .findAll();
    var filas = encontrados.map(function (r) {
      return r.getRow();
    });
    filas.sort(function (a, b) {
      return b - a;
    });
    salida.total = filas.length;
    salida.truncado = filas.length > ATUS_HIST.MAX_FILAS;
    filas = filas.slice(0, ATUS_HIST.MAX_FILAS);

    var gestiones = [];
    if (filas.length) {
      var minF = filas[filas.length - 1];
      var maxF = filas[0];
      // Filas cercanas: un solo bloque. Dispersas: fila por fila (sigue sin leer la hoja completa).
      if (maxF - minF + 1 <= ATUS_HIST.MAX_FILAS * 4) {
        var bloque = sh.getRange(minF, 1, maxF - minF + 1, lastCol).getValues();
        filas.forEach(function (f) {
          gestiones.push(_atusHistFila_(bloque[f - minF], col));
        });
      } else {
        filas.forEach(function (f) {
          gestiones.push(_atusHistFila_(sh.getRange(f, 1, 1, lastCol).getValues()[0], col));
        });
      }
    }
    gestiones.sort(function (a, b) {
      return String(b.fechaReg).localeCompare(String(a.fechaReg));
    });
    salida.gestiones = gestiones;
  }

  if (cache) {
    try {
      cache.put(claveCache, JSON.stringify(salida), _atusHistCacheSeg_());
    } catch (ignorePut) {
      // Respuesta mayor a 100 KB: se sirve sin caché.
    }
  }
  salida.cache = false;
  return salida;
}

/** Ejecutar UNA vez en el editor con el ID del Spreadsheet de gestiones del legado. */
function configurarHistorialGestionesAtus(sheetId, tabName) {
  var id = String(sheetId || '').trim();
  if (!id || id.length < 20) {
    return { success: false, message: 'ID de Spreadsheet vacío o inválido.' };
  }
  var props = PropertiesService.getScriptProperties();
  props.setProperty('ATUS_GESTION_SHEET_ID', id);
  if (tabName) props.setProperty('ATUS_GESTION_SHEET_TAB', String(tabName).trim());
  return { success: true, message: 'ATUS_GESTION_SHEET_ID guardada. Ejecute diagnosticoHistorialGestionesAtus().' };
}

/** Diagnóstico: solo conteos y nombres de columnas, nunca contenido de filas. */
function diagnosticoHistorialGestionesAtus() {
  var sheetId = String(getProp('ATUS_GESTION_SHEET_ID') || ATUS_HIST.DEFAULT_SHEET_ID || '').trim();
  if (!sheetId) {
    var r0 = { success: false, configurado: false, message: 'Falta ATUS_GESTION_SHEET_ID' };
    Logger.log(JSON.stringify(r0));
    return r0;
  }
  var tabName = String(getProp('ATUS_GESTION_SHEET_TAB') || ATUS_HIST.DEFAULT_TAB).trim();
  var sh = SpreadsheetApp.openById(sheetId).getSheetByName(tabName);
  if (!sh) {
    var r1 = { success: false, configurado: true, message: 'Pestaña no encontrada: ' + tabName };
    Logger.log(JSON.stringify(r1));
    return r1;
  }
  var lastCol = sh.getLastColumn();
  var headers = lastCol
    ? sh
        .getRange(1, 1, 1, lastCol)
        .getValues()[0]
        .map(function (h) {
          return String(h || '')
            .trim()
            .toUpperCase();
        })
    : [];
  var col = _atusHistColIndex_(headers);
  var faltan = Object.keys(col).filter(function (k) {
    return col[k] < 0;
  });
  var r2 = {
    success: col.keyAtus >= 0,
    configurado: true,
    pestana: tabName,
    filasDatos: Math.max(0, sh.getLastRow() - 1),
    columnasSinMapear: faltan,
    cacheSeg: _atusHistCacheSeg_(),
  };
  Logger.log(JSON.stringify(r2));
  return r2;
}
