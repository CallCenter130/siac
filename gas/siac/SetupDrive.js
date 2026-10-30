/**
 * SIAC — Creación idempotente de carpetas y Spreadsheets en Drive
 * Doc: 18-infraestructura-siac.md · F0.0
 *
 * USO (editor GAS → ejecutar una vez como dueño del script):
 *   1. Asegurar scope Drive (no solo readonly) — ver appsscript.json
 *   2. Si ID_FOLDER_ROOT no está configurado aún: configurarSiacDriveRootId('<id de carpeta>')
 *   3. Ejecutar: bootstrapSiacDriveInfrastructure()
 *   4. Revisar el resultado en el log / valor de retorno
 *   5. Ejecutar: syncConfigFromSheet()
 *
 * Seguro re-ejecutar: no duplica carpetas/archivos si ya existen con el mismo nombre.
 */

var SIAC_DRIVE = {
  FOLDERS: [
    '01_CONFIG',
    '02_LISTAS',
    '03_HISTORICOS',
    '04_LOGS',
    '05_EVIDENCIAS',
    '06_IDENTIDAD',
    '07_EXPORT_BQ',
    '08_BACKUP',
  ],
  EVIDENCIA_SUB: ['NC_AC', 'CANAL_ETICO', 'MANUALES_CAPTURAS'],
  IDENTIDAD_SUB: ['assets'],
  BACKUP_SUB: ['snapshots'],
};

/**
 * ID de la carpeta raíz Drive de SIAC, SOLO desde Script Properties
 * (sin valor por defecto en el código).
 * @throws {Error} si falta ID_FOLDER_ROOT.
 */
function _siacDriveRootId_() {
  var id = String(getProp('ID_FOLDER_ROOT') || '').trim();
  if (!id) {
    throw new Error(
      'Falta Script Property ID_FOLDER_ROOT (carpeta raíz Drive de SIAC). ' +
        'Cree o localice la carpeta en Drive y guarde su ID con configurarSiacDriveRootId(id).'
    );
  }
  return id;
}

/** Ejecutar UNA vez en el editor, antes de bootstrapSiacDriveInfrastructure en un entorno nuevo. */
function configurarSiacDriveRootId(folderId) {
  var val = String(folderId || '').trim();
  if (val.length < 20) {
    return { success: false, message: 'ID de carpeta vacío o demasiado corto.' };
  }
  PropertiesService.getScriptProperties().setProperty('ID_FOLDER_ROOT', val);
  return { success: true, message: 'ID_FOLDER_ROOT guardado.', preview: val.slice(0, 6) + '…' + val.slice(-4) };
}

/**
 * Entrada principal F0.0 — crea estructura Drive + libros + semillas + Properties.
 * @returns {{ success: boolean, created?: object, error?: string }}
 */
function bootstrapSiacDriveInfrastructure() {
  try {
    var rootId = _siacDriveRootId_();

    var root = DriveApp.getFolderById(rootId);
    var folders = {};
    SIAC_DRIVE.FOLDERS.forEach(function (name) {
      folders[name] = _siacGetOrCreateFolder(root, name);
    });

    SIAC_DRIVE.EVIDENCIA_SUB.forEach(function (n) {
      _siacGetOrCreateFolder(folders['05_EVIDENCIAS'], n);
    });
    SIAC_DRIVE.IDENTIDAD_SUB.forEach(function (n) {
      _siacGetOrCreateFolder(folders['06_IDENTIDAD'], n);
    });
    SIAC_DRIVE.BACKUP_SUB.forEach(function (n) {
      _siacGetOrCreateFolder(folders['08_BACKUP'], n);
    });

    var configSs = _siacGetOrCreateSpreadsheet(folders['01_CONFIG'], 'SIAC_CONFIG');
    var listasSs = _siacGetOrCreateSpreadsheet(folders['02_LISTAS'], 'SIAC_LISTAS_MAESTRAS');
    var logsSs = _siacGetOrCreateSpreadsheet(folders['04_LOGS'], 'SIAC_LOGS');
    var histTurnosSs = _siacGetOrCreateSpreadsheet(folders['03_HISTORICOS'], 'SIAC_HIST_TURNOS');
    var histGestionesSs = _siacGetOrCreateSpreadsheet(folders['03_HISTORICOS'], 'SIAC_HIST_GESTIONES');
    var histCasosSs = _siacGetOrCreateSpreadsheet(folders['03_HISTORICOS'], 'SIAC_HIST_CASOS');

    _siacSeedConfigSheet(configSs, {
      ID_FOLDER_ROOT: rootId,
      ID_FILE_CONFIGURACION: configSs.getId(),
      ID_FILE_LISTAS: listasSs.getId(),
      ID_FILE_LOG: logsSs.getId(),
      ID_FILE_HIST_TURNOS: histTurnosSs.getId(),
      ID_FILE_HIST_GESTIONES: histGestionesSs.getId(),
      ID_FILE_HIST_CASOS: histCasosSs.getId(),
      ID_FOLDER_EVIDENCIAS: folders['05_EVIDENCIAS'].getId(),
      ID_FOLDER_IDENTIDAD: folders['06_IDENTIDAD'].getId(),
      ID_FOLDER_CONFIG: folders['01_CONFIG'].getId(),
      ID_FOLDER_LISTAS: folders['02_LISTAS'].getId(),
      ID_FOLDER_HISTORICOS: folders['03_HISTORICOS'].getId(),
      ID_FOLDER_LOGS: folders['04_LOGS'].getId(),
      ID_FOLDER_EXPORT_BQ: folders['07_EXPORT_BQ'].getId(),
      ID_FOLDER_BACKUP: folders['08_BACKUP'].getId(),
    });

    _siacSeedListasSheet(listasSs);
    _siacSeedLogsSheet(logsSs);
    _siacSeedHistSheet(histTurnosSs, 'DATOS');
    _siacSeedHistSheet(histGestionesSs, 'DATOS');
    _siacSeedHistSheet(histCasosSs, 'DATOS');

    PropertiesService.getScriptProperties().setProperty(
      'ID_FILE_CONFIGURACION',
      configSs.getId()
    );

    var sync = syncConfigFromSheet();
    if (!sync.success) {
      return {
        success: false,
        error: 'Estructura creada pero sync falló: ' + sync.error,
        created: _siacSnapshotIds(configSs, listasSs, logsSs, histTurnosSs, histGestionesSs, histCasosSs, folders),
      };
    }

    try {
      logAction('AUDIT', 'bootstrapSiacDriveInfrastructure', 'Infra Drive SIAC creada/verificada');
    } catch (eLog) {}

    var out = {
      success: true,
      message: 'Infraestructura SIAC lista. IDs en TBL_CONFIGURACION y Script Properties.',
      created: _siacSnapshotIds(configSs, listasSs, logsSs, histTurnosSs, histGestionesSs, histCasosSs, folders),
      syncCount: sync.count,
    };
    Logger.log(JSON.stringify(out, null, 2));
    return out;
  } catch (e) {
    var fail = {
      success: false,
      error: e.message,
      stack: e.stack || '',
    };
    Logger.log(JSON.stringify(fail, null, 2));
    return fail;
  }
}

/** Solo carpetas (sin Spreadsheets). */
function ensureSiacDriveFolders() {
  try {
    var rootId = _siacDriveRootId_();
    var root = DriveApp.getFolderById(rootId);
    var map = {};
    SIAC_DRIVE.FOLDERS.forEach(function (name) {
      var f = _siacGetOrCreateFolder(root, name);
      map[name] = f.getId();
    });
    return { success: true, folders: map };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Informe de IDs en Script Properties + lo que hay realmente en Drive.
 * Si Properties salen vacíos pero Drive tiene archivos, hay que re-ejecutar
 * bootstrapSiacDriveInfrastructure() (no solo este reporte).
 */
function reportSiacDriveIds() {
  var keys = [
    'ID_FOLDER_ROOT',
    'ID_FILE_CONFIGURACION',
    'ID_FILE_LISTAS',
    'ID_FILE_LOG',
    'ID_FILE_HIST_TURNOS',
    'ID_FILE_HIST_GESTIONES',
    'ID_FILE_HIST_CASOS',
    'ID_FOLDER_EVIDENCIAS',
    'ID_FOLDER_IDENTIDAD',
  ];
  var props = {};
  keys.forEach(function (k) {
    props[k] = getProp(k) || '';
  });

  var onDrive = {};
  try {
    var rootId = String(props.ID_FOLDER_ROOT || '').trim();
    if (!rootId) throw new Error('Falta Script Property ID_FOLDER_ROOT.');
    var root = DriveApp.getFolderById(rootId);
    SIAC_DRIVE.FOLDERS.forEach(function (name) {
      var it = root.getFoldersByName(name);
      if (!it.hasNext()) {
        onDrive[name] = { folderId: '', files: [] };
        return;
      }
      var folder = it.next();
      var files = [];
      var fit = folder.getFiles();
      while (fit.hasNext()) {
        var f = fit.next();
        files.push({ name: f.getName(), id: f.getId(), mime: f.getMimeType() });
      }
      onDrive[name] = { folderId: folder.getId(), files: files };
    });
  } catch (e) {
    onDrive = { error: e.message };
  }

  var out = {
    success: true,
    hint:
      'Properties vacíos = bootstrap no completó. Ejecuta bootstrapSiacDriveInfrastructure (no solo report).',
    properties: props,
    onDrive: onDrive,
  };
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}

/* ─── helpers privados ───────────────────────────────────────── */

function _siacGetOrCreateFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function _siacGetOrCreateSpreadsheet(parentFolder, fileName) {
  var it = parentFolder.getFilesByName(fileName);
  while (it.hasNext()) {
    var f = it.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      return SpreadsheetApp.openById(f.getId());
    }
  }
  // SpreadsheetApp.create nace en Mi unidad; moveTo (no addFile/removeFile, deprecados).
  var ss = SpreadsheetApp.create(fileName);
  DriveApp.getFileById(ss.getId()).moveTo(parentFolder);
  return ss;
}

function _siacEnsureSheet(ss, name) {
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  var def = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getName() !== name) {
    try {
      ss.deleteSheet(def);
    } catch (e) {}
  }
  return sh;
}

function _siacSeedConfigSheet(ss, ids) {
  var sh = _siacEnsureSheet(ss, 'TBL_CONFIGURACION');
  var rows = [
    ['CLAVE', 'VALOR', 'DESCRIPCION'],
    ['SYSTEM_NAME', 'SIAC', 'Nombre oficial del sistema'],
    ['ALLOWED_DOMAIN', 'mtps.gob.sv', 'Dominio Google permitido'],
    ['APP_VERSION', '0.1.0', 'Versión de aplicación'],
    ['SYSTEM_STATUS', 'OPERATIVO', 'OPERATIVO o MANTENIMIENTO'],
    ['MAINTENANCE_MESSAGE', 'El sistema se encuentra en mantenimiento. Intente más tarde.', 'Mensaje de bloqueo'],
    ['ID_FOLDER_ROOT', ids.ID_FOLDER_ROOT, 'Carpeta Drive contenedor SIAC'],
    ['ID_FILE_CONFIGURACION', ids.ID_FILE_CONFIGURACION, 'ID SIAC_CONFIG'],
    ['TBL_CONFIGURACION', 'TBL_CONFIGURACION', 'Nombre hoja configuración'],
    ['ID_FILE_LISTAS', ids.ID_FILE_LISTAS, 'ID SIAC_LISTAS_MAESTRAS'],
    ['ID_FILE_LOG', ids.ID_FILE_LOG, 'ID SIAC_LOGS'],
    ['ID_FILE_HIST_TURNOS', ids.ID_FILE_HIST_TURNOS, 'ID histórico turnos'],
    ['ID_FILE_HIST_GESTIONES', ids.ID_FILE_HIST_GESTIONES, 'ID histórico gestiones'],
    ['ID_FILE_HIST_CASOS', ids.ID_FILE_HIST_CASOS || '', 'ID histórico casos'],
    [
      'ID_FILE_CALCULO_LIQUIDACION',
      ids.ID_FILE_CALCULO_LIQUIDACION ||
        (typeof getProp === 'function' && getProp('ID_FILE_CALCULO_LIQUIDACION')) ||
        '',
      'Historial liquidaciones Call Center (hoja Base) — asegurarCalculoLiquidacionSheet()',
    ],
    [
      'ID_FILE_HIST_LOG_AGENTE',
      ids.ID_FILE_HIST_LOG_AGENTE || getProp('ID_FILE_HIST_LOG_AGENTE') || '',
      'Histórico llamadas agentes CC (hoja Log_Agente) — configurar con asegurarEstructuraLogAgente()',
    ],
    ['TBL_LOG_AGENTE_HOJA', 'Log_Agente', 'Nombre hoja histórico agentes CC'],
    ['ID_FOLDER_EVIDENCIAS', ids.ID_FOLDER_EVIDENCIAS, 'Subcarpeta 05_EVIDENCIAS'],
    ['ID_FOLDER_IDENTIDAD', ids.ID_FOLDER_IDENTIDAD, 'Subcarpeta 06_IDENTIDAD'],
    ['ID_FOLDER_CONFIG', ids.ID_FOLDER_CONFIG || '', '01_CONFIG'],
    ['ID_FOLDER_LISTAS', ids.ID_FOLDER_LISTAS || '', '02_LISTAS'],
    ['ID_FOLDER_HISTORICOS', ids.ID_FOLDER_HISTORICOS || '', '03_HISTORICOS'],
    ['ID_FOLDER_LOGS', ids.ID_FOLDER_LOGS || '', '04_LOGS'],
    ['ID_FOLDER_EXPORT_BQ', ids.ID_FOLDER_EXPORT_BQ || '', '07_EXPORT_BQ'],
    ['ID_FOLDER_BACKUP', ids.ID_FOLDER_BACKUP || '', '08_BACKUP'],
    ['FIREBASE_PROJECT_ID', 'mtpssv', 'Project ID Firebase SIAC'],
    ['FIRESTORE_DB_ID', 'siac', 'Named database Firestore'],
    ['HOSTING_URL', 'https://siac-mtps.web.app', 'URL Hosting'],
    ['GAS_DEPLOYMENT_ID', (typeof getProp === 'function' && getProp('GAS_DEPLOYMENT_ID')) || '', 'ID implementación GAS (Script Properties; vacío en el código)'],
    ['GAS_WEBAPP_URL', '', 'URL /exec tras deploy'],
    ['CITAS_LOOKUP_ENABLED', 'N', 'S=buscar cita en SIAC_CITAS_DIA; N=siempre espontáneo'],
    ['CITAS_FUERA_VENTANA_POLITICA', 'ESPONTANEO', 'ESPONTANEO|CITA si DUI tiene cita fuera ±10 min'],
    ['ID_FILE_CITAS_DIA', '', 'ID Spreadsheet SIAC_CITAS_DIA (cargar cuando DTIC entregue)'],
    ['TIME_CACHE_TTL', '3600', 'TTL caché segundos'],
    ['DB_LAST_UPDATE', '', 'Sello sync (auto)'],
    ['LAST_SYNC_TS', '', 'Fecha última sync (auto)'],
  ];

  if (sh.getLastRow() <= 1) {
    sh.clear();
    sh.getRange(1, 1, rows.length, 3).setValues(rows);
  } else {
    // Actualizar solo claves de IDs si ya hay datos
    var data = sh.getDataRange().getValues();
    var byKey = {};
    for (var i = 1; i < data.length; i++) {
      byKey[String(data[i][0]).trim()] = i + 1;
    }
    Object.keys(ids).forEach(function (k) {
      if (!ids[k]) return;
      if (byKey[k]) {
        sh.getRange(byKey[k], 2).setValue(ids[k]);
      } else {
        sh.appendRow([k, ids[k], '']);
      }
    });
  }
  SpreadsheetApp.flush();
}

function _siacSeedListasSheet(ss) {
  var sh = _siacEnsureSheet(ss, 'LISTAS_MAESTRAS');
  if (sh.getLastRow() > 1) return;

  var header = [
    'codCategoria', 'categoria', 'codLista', 'lista', 'descripcion', 'valorExtra',
    'orden', 'activo', 'sedeId', 'fechaAgregado', 'fechaModificado', 'usrAgrega', 'usrModifica',
  ];
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var seed = [
    ['TIPOS_DOC', 'Tipos de documento', 'DUI', 'DUI', 'Documento Único de Identidad', '{"mascara":"########-#"}', 1, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['TIPOS_DOC', 'Tipos de documento', 'PAS', 'Pasaporte', 'Pasaporte', '', 2, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['TIPOS_DOC', 'Tipos de documento', 'RES', 'Residencia', 'Carné de residencia', '', 3, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['TIPOS_DOC', 'Tipos de documento', 'DCA', 'Documento C.A.', 'Documento Centroamérica', '', 4, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['CANALES', 'Canales de atención', 'PRESENCIAL', 'Presencial', 'Atención en sede', '', 1, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['CANALES', 'Canales de atención', 'LLAMADA', 'Llamada entrante', 'Call Center', '', 2, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['CANALES', 'Canales de atención', 'EMAIL', 'Correo electrónico', 'Buzón institucional', '', 3, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['ESTADOS_TURNO', 'Estados de turno', 'ESPERA', 'En espera', '', '', 1, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['ESTADOS_TURNO', 'Estados de turno', 'LLAMADO', 'Llamado', '', '', 2, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['ESTADOS_TURNO', 'Estados de turno', 'ATENDIENDO', 'Atendiendo', '', '', 3, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['ESTADOS_TURNO', 'Estados de turno', 'FINALIZADO', 'Finalizado', '', '', 4, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['PLACEHOLDERS', 'Placeholders UI', 'kiosco.dui.hint', 'Acerque su DUI al lector o digite el número', 'Hint kiosco', '', 1, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['PLACEHOLDERS', 'Placeholders UI', 'kiosco.dui.placeholder', '00000000-0', 'Placeholder input DUI', '', 2, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['TICKET_PIE', 'Pie de ticket', 'canal.email', 'antisoborno@mtps.gob.sv', 'Canal denuncia email', '', 1, 'S', '', hoy, hoy, 'sistema', 'sistema'],
    ['TICKET_PIE', 'Pie de ticket', 'msg.integridad', 'Promovemos la integridad y la tolerancia cero al soborno.', 'Mensaje pie ticket', '', 2, 'S', '', hoy, hoy, 'sistema', 'sistema'],
  ];
  sh.clear();
  // getRange(row, col, numRows, numColumns) — no endRow
  sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(2, 1, seed.length, header.length).setValues(seed);
  SpreadsheetApp.flush();
}

function _siacSeedLogsSheet(ss) {
  var sh = _siacEnsureSheet(ss, 'TBL_LOG_HISTORICO');
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, 6).setValues([['timestamp', 'email', 'tipo', 'funcion', 'detalle', 'sedeId']]);
  }
  var audit = _siacEnsureSheet(ss, 'TBL_AUDIT_ADMIN');
  if (audit.getLastRow() < 1) {
    audit.getRange(1, 1, 1, 7).setValues([['timestamp', 'email', 'tipo', 'funcion', 'detalle', 'clave', 'sedeId']]);
  }
  SpreadsheetApp.flush();
}

function _siacSeedHistSheet(ss, sheetName) {
  var sh = _siacEnsureSheet(ss, sheetName || 'DATOS');
  if (sh.getLastRow() < 1) {
    // Cabecera alineada a gas/siac/FinDeDia.js (F05.12)
    sh.getRange(1, 1, 1, 27).setValues([
      [
        'fechaArchivo',
        'turno_id',
        'fecha',
        'sede_id',
        'cola_id',
        'servicio_id',
        'codigo',
        'estado',
        'prioridad',
        'requiere_registro',
        'dui_verificado',
        'ciudadano_key_atus',
        'ciudadano_tipo_doc',
        'ciudadano_doc_norm',
        'ciudadano_dui',
        'ciudadano_nombre',
        'cola_destino_id',
        'servicio_destino_id',
        'origen_llegada',
        'tomado_at',
        'llamado_at',
        'inicio_atencion_at',
        'fin_atencion_at',
        'veces_llamado',
        'reencolados',
        'origen_device_code',
        'archivado_en',
      ],
    ]);
  }
  SpreadsheetApp.flush();
}

function _siacSnapshotIds(configSs, listasSs, logsSs, histT, histG, histC, folders) {
  return {
    ID_FILE_CONFIGURACION: configSs.getId(),
    ID_FILE_LISTAS: listasSs.getId(),
    ID_FILE_LOG: logsSs.getId(),
    ID_FILE_HIST_TURNOS: histT.getId(),
    ID_FILE_HIST_GESTIONES: histG.getId(),
    ID_FILE_HIST_CASOS: histC.getId(),
    ID_FOLDER_CONFIG: folders['01_CONFIG'].getId(),
    ID_FOLDER_LISTAS: folders['02_LISTAS'].getId(),
    ID_FOLDER_HISTORICOS: folders['03_HISTORICOS'].getId(),
    ID_FOLDER_LOGS: folders['04_LOGS'].getId(),
    ID_FOLDER_EVIDENCIAS: folders['05_EVIDENCIAS'].getId(),
    ID_FOLDER_IDENTIDAD: folders['06_IDENTIDAD'].getId(),
    urlConfig: configSs.getUrl(),
    urlListas: listasSs.getUrl(),
    urlLogs: logsSs.getUrl(),
  };
}
