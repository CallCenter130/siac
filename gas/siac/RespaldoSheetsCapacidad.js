/**
 * SIAC — Capacidad de los respaldos en Google Sheets y rotación automática por dominio.
 *
 * Google Sheets admite como máximo 10 000 000 de celdas por archivo (suma de filas × columnas de
 * todas las hojas, incluidas las vacías). Este módulo:
 *  - mide las celdas usadas de un archivo y el % sobre el límite;
 *  - umbral de rotación/alerta: por dominio en Firestore `ccRespaldoSheetsConfig/umbrales` (lo ajusta ADMIN/ROOT/JEFE_CC en Mantenimiento, 50–90 %),
 *    si no, RESPALDO_SHEETS_UMBRAL_PCT (Script Property) y si no, 85 % por defecto;
 *  - lleva el registro de archivos activos y cerrados por dominio en Script Properties
 *    (RESPALDO_SHEETS_REGISTRO_<DOMINIO>) y lo copia a Firestore `ccRespaldoSheetsEstado/{dominio}`
 *    para que Mantenimiento muestre capacidad y alertas (solo lectura). No envía correos.
 *  - dominios con rotación: TURNOS (fin de día), HIST_GESTIONES, HIST_CASOS, KPI_META, PRODUCTIVIDAD.
 *    GESTIONES_CC (DB_DatosCCSIAC) es un único archivo: solo se mide y se alerta, nunca rota.
 *  - al llegar al umbral crea SIAC_HIST_<DOMINIO>_<año>_parteN en 08_BACKUP (ID_FOLDER_BACKUP),
 *    copia los encabezados, recorta filas/columnas vacías y sigue ahí. No se borra nada.
 */

var RESPALDO_SHEETS_LIMITE_CELDAS = 10000000;
var RESPALDO_SHEETS_UMBRAL_DEFAULT = 85;
var RESPALDO_SHEETS_COL_ESTADO = 'ccRespaldoSheetsEstado';

var RESPALDO_SHEETS_DOMINIOS = {
  TURNOS: { nombre: 'Fin de día · turnos', prefijo: 'SIAC_HIST_TURNOS', propBase: 'ID_FILE_HIST_TURNOS', hoja: 'DATOS', rota: true },
  HIST_GESTIONES: { nombre: 'Histórico · gestiones', prefijo: 'SIAC_HIST_GESTIONES', propBase: 'ID_FILE_HIST_GESTIONES', hoja: 'DATOS', rota: true },
  HIST_CASOS: { nombre: 'Histórico · casos', prefijo: 'SIAC_HIST_CASOS', propBase: 'ID_FILE_HIST_CASOS', hoja: 'DATOS', rota: true },
  KPI_META: { nombre: 'Meta KPI diaria CC', prefijo: 'SIAC_HIST_KPI_META', propBase: '', hoja: 'DATOS', rota: true },
  PRODUCTIVIDAD: { nombre: 'Productividad semanal', prefijo: 'SIAC_HIST_PRODUCTIVIDAD', propBase: 'ID_FILE_PRODUCTIVIDAD_DRIVE', hoja: '', rota: true },
  GESTIONES_CC: { nombre: 'Gestiones Call Center (archivo único)', prefijo: 'DB_DatosCCSIAC', propBase: 'ID_FILE_GESTIONES_CC_DRIVE', hoja: '', rota: false },
};

var _respaldoSheetsUmbralesCache_ = null;

/** Umbrales por dominio desde Firestore (ccRespaldoSheetsConfig/umbrales). */
function respaldoSheetsUmbralesConfig_() {
  if (_respaldoSheetsUmbralesCache_) return _respaldoSheetsUmbralesCache_;
  var cfg = {};
  try {
    var d = kpiOrRespaldoDoc_('ccRespaldoSheetsConfig', 'umbrales');
    if (d && d.umbrales && typeof d.umbrales === 'object') cfg = d.umbrales;
  } catch (e) {
    cfg = {};
  }
  _respaldoSheetsUmbralesCache_ = cfg;
  return cfg;
}

function kpiOrRespaldoDoc_(col, id) {
  var r = siacFsGetDocument(col, id);
  return r && r.success ? r.data : null;
}

/** Umbral (%) del dominio: Firestore → Script Property → 85. Siempre entre 50 y 90. */
function respaldoSheetsUmbralPct_(dominio) {
  var cfg = respaldoSheetsUmbralesConfig_();
  var n = dominio && cfg[dominio] != null ? Number(cfg[dominio]) : NaN;
  if (isFinite(n) && n >= 50 && n <= 90) return n;
  var raw = typeof getProp === 'function' ? getProp('RESPALDO_SHEETS_UMBRAL_PCT') : '';
  var p = Number(raw);
  if (raw && isFinite(p) && p >= 50 && p <= 90) return p;
  return RESPALDO_SHEETS_UMBRAL_DEFAULT;
}

/** Detalle por hoja: filas, columnas, celdas. */
function respaldoSheetsDetalleHojas_(ss) {
  return ss.getSheets().map(function (sh) {
    return {
      hoja: sh.getName(),
      filas: sh.getMaxRows(),
      columnas: sh.getMaxColumns(),
      filasConDatos: sh.getLastRow(),
      celdas: sh.getMaxRows() * sh.getMaxColumns(),
    };
  });
}

/** Archivos del dominio con su capacidad (activo y partes cerradas). */
function respaldoSheetsArchivosDominio_(dominio) {
  var reg = respaldoSheetsRegistroLeer_(dominio);
  var lista = [];
  (reg.cerrados || []).forEach(function (c) {
    lista.push({ id: c.id, parte: c.parte, nombre: c.nombre || '', estado: 'cerrado', activo: false, cerradoEn: c.cerradoEn || '' });
  });
  if (reg.activo) lista.push({ id: reg.activo.id, parte: reg.activo.parte || 1, nombre: reg.activo.nombre || '', estado: 'activo', activo: true });
  var umbral = respaldoSheetsUmbralPct_(dominio);
  lista.forEach(function (a) {
    a.url = 'https://docs.google.com/spreadsheets/d/' + a.id + '/edit';
    try {
      var ss = SpreadsheetApp.openById(a.id);
      var hojas = respaldoSheetsDetalleHojas_(ss);
      a.nombre = a.nombre || ss.getName();
      a.hojas = hojas;
      a.filas = hojas.reduce(function (s, h) { return s + h.filas; }, 0);
      a.columnas = hojas.reduce(function (s, h) { return Math.max(s, h.columnas); }, 0);
      a.celdasUsadas = hojas.reduce(function (s, h) { return s + h.celdas; }, 0);
      a.pctUsado = Math.round((a.celdasUsadas / RESPALDO_SHEETS_LIMITE_CELDAS) * 10000) / 100;
    } catch (e) {
      a.error = String(e && e.message ? e.message : e);
      a.celdasUsadas = 0;
      a.pctUsado = 0;
      a.filas = 0;
      a.columnas = 0;
    }
    a.umbralPct = umbral;
  });
  return lista;
}

/** Mayor corrida esperada (celdas) por dominio, para validar margen del umbral. */
var RESPALDO_SHEETS_MAYOR_CORRIDA = {
  GESTIONES_CC: { filas: 15000, columnas: 43 },
  PRODUCTIVIDAD: { filas: 12000, columnas: 13 },
  TURNOS: { filas: 3000, columnas: 41 },
  HIST_GESTIONES: { filas: 5000, columnas: 27 },
  HIST_CASOS: { filas: 2000, columnas: 16 },
  KPI_META: { filas: 200, columnas: 16 },
};

function respaldoSheetsMayorCorridaCeldas_(dominio) {
  var m = RESPALDO_SHEETS_MAYOR_CORRIDA[dominio] || { filas: 1000, columnas: 20 };
  return m.filas * m.columnas;
}

/** Celdas usadas = suma de filas × columnas (incluye vacías) de todas las hojas. */
function respaldoSheetsCeldasUsadas_(ss) {
  var hojas = ss.getSheets();
  var total = 0;
  for (var i = 0; i < hojas.length; i++) {
    total += hojas[i].getMaxRows() * hojas[i].getMaxColumns();
  }
  return total;
}

function respaldoSheetsCapacidad_(ss, dominio) {
  var usadas = respaldoSheetsCeldasUsadas_(ss);
  var pct = Math.round((usadas / RESPALDO_SHEETS_LIMITE_CELDAS) * 10000) / 100;
  var umbral = respaldoSheetsUmbralPct_(dominio);
  return { celdasUsadas: usadas, limite: RESPALDO_SHEETS_LIMITE_CELDAS, pctUsado: pct, umbralPct: umbral, sobreUmbral: pct >= umbral };
}

/** Recorta filas y columnas vacías al final (deja al menos `margenFilas` filas libres). */
function respaldoSheetsRecortar_(sh, margenFilas) {
  var margen = margenFilas == null ? 50 : margenFilas;
  var lastRow = Math.max(sh.getLastRow(), 1);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var maxRows = sh.getMaxRows();
  var maxCols = sh.getMaxColumns();
  var filasObjetivo = Math.max(lastRow + margen, 2);
  if (maxRows > filasObjetivo) sh.deleteRows(filasObjetivo + 1, maxRows - filasObjetivo);
  if (maxCols > lastCol) sh.deleteColumns(lastCol + 1, maxCols - lastCol);
  return { filas: sh.getMaxRows(), columnas: sh.getMaxColumns() };
}

function respaldoSheetsRegistroLeer_(dominio) {
  var raw = PropertiesService.getScriptProperties().getProperty('RESPALDO_SHEETS_REGISTRO_' + dominio);
  var reg = null;
  try {
    reg = raw ? JSON.parse(raw) : null;
  } catch (e) {
    reg = null;
  }
  if (!reg || !reg.activo) {
    var def = RESPALDO_SHEETS_DOMINIOS[dominio] || {};
    var base = def.propBase ? String(getProp(def.propBase) || '').trim() : '';
    reg = { dominio: dominio, activo: base ? { id: base, parte: 1, nombre: '', original: true } : null, cerrados: [] };
  }
  reg.cerrados = reg.cerrados || [];
  return reg;
}

function respaldoSheetsRegistroGuardar_(dominio, reg) {
  PropertiesService.getScriptProperties().setProperty('RESPALDO_SHEETS_REGISTRO_' + dominio, JSON.stringify(reg));
}

function respaldoSheetsCarpetaBackup_() {
  var id = String(getProp('ID_FOLDER_BACKUP') || '').trim();
  if (id) return DriveApp.getFolderById(id);
  // Sin ID_FOLDER_BACKUP: usar/crear 08_BACKUP bajo la carpeta de históricos si existe.
  var padreId = String(getProp('ID_FOLDER_HISTORICOS') || '').trim();
  var padre = padreId ? DriveApp.getFolderById(padreId).getParents() : null;
  var raiz = padre && padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  var it = raiz.getFoldersByName('08_BACKUP');
  var carpeta = it.hasNext() ? it.next() : raiz.createFolder('08_BACKUP');
  PropertiesService.getScriptProperties().setProperty('ID_FOLDER_BACKUP', carpeta.getId());
  return carpeta;
}

/** Crea un archivo nuevo con los encabezados y lo recorta. */
function respaldoSheetsCrearArchivo_(nombre, hojaNombre, headers) {
  var carpeta = respaldoSheetsCarpetaBackup_();
  var existente = carpeta.getFilesByName(nombre);
  var ss;
  if (existente.hasNext()) {
    ss = SpreadsheetApp.openById(existente.next().getId());
  } else {
    ss = SpreadsheetApp.create(nombre);
    DriveApp.getFileById(ss.getId()).moveTo(carpeta);
  }
  var sh = ss.getSheets()[0];
  if (hojaNombre && sh.getName() !== hojaNombre) sh.setName(hojaNombre);
  if (headers && headers.length) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  respaldoSheetsRecortar_(sh, 50);
  return ss;
}

function respaldoSheetsAnioSv_() {
  return Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy');
}

/**
 * Devuelve el spreadsheet activo del dominio, rotando antes si ya alcanzó el umbral.
 * `headers`: encabezados para el archivo nuevo. `hojaNombre`: hoja de datos.
 */
function respaldoSheetsArchivoActivo_(dominio, headers, hojaNombre) {
  var def = RESPALDO_SHEETS_DOMINIOS[dominio];
  if (!def) throw new Error('Dominio de respaldo desconocido: ' + dominio);
  var reg = respaldoSheetsRegistroLeer_(dominio);
  if (!reg.activo) {
    if (def.propBase) throw new Error('Falta Script Property ' + def.propBase + ' (' + def.nombre + ')');
    var nombre0 = def.prefijo;
    var ss0 = respaldoSheetsCrearArchivo_(nombre0, hojaNombre || def.hoja, headers);
    reg.activo = { id: ss0.getId(), parte: 1, nombre: nombre0, original: true };
    respaldoSheetsRegistroGuardar_(dominio, reg);
    return ss0;
  }
  var ss = SpreadsheetApp.openById(reg.activo.id);
  if (!def.rota) return ss;
  var cap = respaldoSheetsCapacidad_(ss, dominio);
  if (!cap.sobreUmbral) return ss;
  var parte = (reg.activo.parte || 1) + 1;
  var nombre = def.prefijo + '_' + respaldoSheetsAnioSv_() + '_parte' + parte;
  var hoja = hojaNombre || def.hoja;
  var nuevo = respaldoSheetsCrearArchivo_(nombre, hoja, headers);
  reg.cerrados.push({ id: reg.activo.id, parte: reg.activo.parte || 1, nombre: reg.activo.nombre || '', cerradoEn: new Date().toISOString() });
  reg.activo = { id: nuevo.getId(), parte: parte, nombre: nombre, original: false };
  respaldoSheetsRegistroGuardar_(dominio, reg);
  try {
    logAction('AUDIT', 'respaldoSheetsArchivoActivo_', dominio + ' rotó a ' + nombre + ' (' + cap.pctUsado + ' %)');
  } catch (ignore) {}
  return nuevo;
}

/** Todos los archivos del dominio (cerrados + activo), en orden. Para lecturas de históricos rotados. */
function respaldoSheetsIdsLectura_(dominio, fallbackId) {
  var reg = respaldoSheetsRegistroLeer_(dominio);
  var ids = [];
  (reg.cerrados || []).forEach(function (c) { if (c.id && ids.indexOf(c.id) === -1) ids.push(c.id); });
  var activo = reg.activo && reg.activo.id ? reg.activo.id : fallbackId;
  if (activo && ids.indexOf(activo) === -1) ids.push(activo);
  if (!ids.length && fallbackId) ids.push(fallbackId);
  return ids;
}

/** Agrega filas al archivo activo (rotando si hace falta) y recorta sobrantes. */
function respaldoSheetsAppend_(dominio, hojaNombre, headers, rows) {
  var ss = respaldoSheetsArchivoActivo_(dominio, headers, hojaNombre);
  var sh = (hojaNombre && ss.getSheetByName(hojaNombre)) || ss.getSheets()[0];
  if (sh.getLastRow() < 1 && headers && headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  if (rows && rows.length) {
    var inicio = sh.getLastRow() + 1;
    var necesarias = inicio + rows.length - 1 + 10;
    if (sh.getMaxRows() < necesarias) sh.insertRowsAfter(sh.getMaxRows(), necesarias - sh.getMaxRows());
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
    sh.getRange(inicio, 1, rows.length, headers.length).setValues(rows);
    SpreadsheetApp.flush();
  }
  respaldoSheetsRecortar_(sh, 50);
  respaldoSheetsActualizarEstado_(dominio, ss);
  return { id: ss.getId(), filas: rows ? rows.length : 0 };
}

/** Copia el estado del dominio a Firestore ccRespaldoSheetsEstado/{dominio}. */
function respaldoSheetsActualizarEstado_(dominio, ssOpt, alertasExtra) {
  var def = RESPALDO_SHEETS_DOMINIOS[dominio] || { nombre: dominio };
  var reg = respaldoSheetsRegistroLeer_(dominio);
  var alertas = (alertasExtra || []).slice();
  var cap = null;
  var ss = ssOpt;
  try {
    if (!ss && reg.activo) ss = SpreadsheetApp.openById(reg.activo.id);
    if (ss) cap = respaldoSheetsCapacidad_(ss, dominio);
  } catch (e) {
    alertas.push('No se pudo medir el archivo activo: ' + (e && e.message ? e.message : e));
  }
  if (cap && cap.sobreUmbral) {
    alertas.push(
      def.rota
        ? 'El archivo activo llegó al ' + cap.pctUsado + ' % (umbral ' + cap.umbralPct + ' %): se rotará en la próxima escritura.'
        : 'DB_DatosCCSIAC llegó al ' + cap.pctUsado + ' % (umbral ' + cap.umbralPct + ' %). Archivo único: evaluar archivar años cerrados con archivarGestionesCcAniosCerradosManual.'
    );
  }
  var data = {
    dominio: dominio,
    nombre: def.nombre,
    rota: !!def.rota,
    archivoActivoId: reg.activo ? reg.activo.id : '',
    archivoActivoUrl: reg.activo ? 'https://docs.google.com/spreadsheets/d/' + reg.activo.id + '/edit' : '',
    archivoActivoNombre: reg.activo ? reg.activo.nombre || '' : '',
    parte: reg.activo ? reg.activo.parte || 1 : 0,
    archivosCerrados: (reg.cerrados || []).length,
    celdasUsadas: cap ? cap.celdasUsadas : 0,
    limiteCeldas: RESPALDO_SHEETS_LIMITE_CELDAS,
    pctUsado: cap ? cap.pctUsado : 0,
    umbralPct: respaldoSheetsUmbralPct_(dominio),
    hojas: ss ? respaldoSheetsDetalleHojas_(ss) : [],
    archivos: respaldoSheetsArchivosDominio_(dominio),
    mayorCorridaCeldas: respaldoSheetsMayorCorridaCeldas_(dominio),
    alertas: alertas,
    ultimaCorrida: new Date().toISOString(),
  };
  // Historial corto de % usado por corrida (últimas 60).
  var prev = null;
  try { prev = kpiOrRespaldoDoc_(RESPALDO_SHEETS_COL_ESTADO, dominio); } catch (ePrev) { prev = null; }
  var hist = prev && Array.isArray(prev.historialPct) ? prev.historialPct.slice() : [];
  hist.push({ en: data.ultimaCorrida, pct: data.pctUsado, parte: data.parte });
  data.historialPct = hist.slice(-60);
  try {
    siacFsBatchSet([{ collection: RESPALDO_SHEETS_COL_ESTADO, docId: dominio, data: data }]);
  } catch (eFs) {
    try { logAction('ERROR', 'respaldoSheetsActualizarEstado_', String(eFs && eFs.message ? eFs.message : eFs)); } catch (i2) {}
  }
  return data;
}

/** Mide todos los dominios y actualiza Mantenimiento. Archivo: gas/siac/RespaldoSheetsCapacidad.js */
function revisarCapacidadRespaldosSheets() {
  var out = [];
  Object.keys(RESPALDO_SHEETS_DOMINIOS).forEach(function (d) {
    try {
      out.push(respaldoSheetsActualizarEstado_(d));
    } catch (e) {
      out.push({ dominio: d, error: String(e && e.message ? e.message : e) });
    }
  });
  Logger.log(JSON.stringify(out));
  return out;
}

/**
 * Lee la hoja de datos de todas las partes del dominio (cerradas + activa) y devuelve
 * [encabezado].concat(filas). Si no hay registro, lee solo `fallbackId`.
 */
function respaldoSheetsLeerPartes_(dominio, fallbackId, hojaNombre) {
  var ids = respaldoSheetsIdsLectura_(dominio, fallbackId);
  var out = [];
  for (var i = 0; i < ids.length; i++) {
    var ss = SpreadsheetApp.openById(ids[i]);
    var sh = (hojaNombre && ss.getSheetByName(hojaNombre)) || ss.getSheets()[0];
    if (!sh) continue;
    var v = sh.getDataRange().getValues();
    if (!v || !v.length) continue;
    if (!out.length) out = v.slice();
    else out = out.concat(v.slice(1));
  }
  return out;
}
