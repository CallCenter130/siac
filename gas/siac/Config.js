/**
 * SIAC — Config híbrida Script Properties ↔ Sheet (patrón SIGEP)
 * Proyecto GAS: scriptId en .clasp.json local (no versionado).
 * Repo: gas/siac/Config.js
 *
 * Bootstrap recomendado (integridad):
 *   1. Copiar Config.js + SetupDrive.js + appsscript.json al proyecto GAS
 *   2. Ejecutar bootstrapSiacDriveInfrastructure()  ← crea carpetas y Sheets
 *   3. syncConfigFromSheet() queda invocado al final del bootstrap
 *
 * Alternativa manual (solo si no usa SetupDrive):
 *   PropertiesService.getScriptProperties()
 *     .setProperty('ID_FILE_CONFIGURACION', '<ID_DE_SIAC_CONFIG>');
 *   syncConfigFromSheet();
 */

function getProp(key) {
  // Los secretos viven en el libro de secretos tras la migración (SecretosSiac.js).
  if (typeof siacEsSecreto_ === 'function' && siacEsSecreto_(key)) return siacGetSecret_(key) || null;
  return PropertiesService.getScriptProperties().getProperty(key);
}

function fmtDate(d) {
  const x = d || new Date();
  return Utilities.formatDate(x, 'America/El_Salvador', 'yyyy-MM-dd HH:mm:ss');
}

/**
 * Lee TBL_CONFIGURACION (cols A=clave, B=valor) y carga Script Properties.
 * Requiere ROOT/ADMIN cuando haya Auth; en bootstrap puede ejecutarse como owner del script.
 */
function syncConfigFromSheet() {
  try {
    const masterId = getProp('ID_FILE_CONFIGURACION');
    if (!masterId) {
      const resultado = { success: false, error: 'Falta Script Property ID_FILE_CONFIGURACION' };
      Logger.log('syncConfigFromSheet: ' + JSON.stringify(resultado));
      return resultado;
    }
    const sheetName = getProp('TBL_CONFIGURACION') || 'TBL_CONFIGURACION';
    const ss = SpreadsheetApp.openById(masterId);
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      const resultado = { success: false, error: 'Hoja no encontrada: ' + sheetName };
      Logger.log('syncConfigFromSheet: ' + JSON.stringify(resultado));
      return resultado;
    }

    const data = sheet.getDataRange().getValues();
    const propsToSet = {};
    for (let i = 1; i < data.length; i++) {
      const clave = String(data[i][0] || '').trim();
      const valor = String(data[i][1] || '').trim();
      // Nunca copiar secretos desde la hoja CONFIG a Script Properties.
      if (clave && typeof siacEsSecreto_ === 'function' && (siacEsSecreto_(clave) || clave === 'FIREBASE_SA_JSON')) continue;
      if (clave) propsToSet[clave] = valor;
    }
    propsToSet.ID_FILE_CONFIGURACION = masterId;
    propsToSet.TBL_CONFIGURACION = sheetName;
    propsToSet.DB_LAST_UPDATE = String(Date.now());
    propsToSet.LAST_SYNC_TS = fmtDate();

    PropertiesService.getScriptProperties().setProperties(propsToSet, false);
    // Solo success/count: nunca los valores de las propiedades sincronizadas.
    const resultado = { success: true, count: Object.keys(propsToSet).length };
    Logger.log('syncConfigFromSheet: ' + JSON.stringify(resultado));
    return resultado;
  } catch (e) {
    const resultado = { success: false, error: e.message };
    Logger.log('syncConfigFromSheet: ' + JSON.stringify(resultado));
    return resultado;
  }
}

/** Guarda una clave en Properties y en la hoja CONFIG. */
function saveConfigProperty(key, value, description) {
  try {
    const k = String(key || '').trim();
    if (!k) return { success: false, error: 'Clave vacía' };
    const v = value == null ? '' : String(value);

    if (typeof siacEsSecreto_ === 'function' && siacEsSecreto_(k)) {
      // Secretos: al libro de secretos (o Script Properties antes de migrar); nunca a la hoja CONFIG.
      siacSetSecret_(k, v);
      return { success: true };
    }
    if (k === 'FIREBASE_SA_JSON') {
      return { success: false, error: 'FIREBASE_SA_JSON ya no se usa: Firestore usa el token OAuth de la cuenta ejecutora.' };
    }

    PropertiesService.getScriptProperties().setProperty(k, v);

    const masterId = getProp('ID_FILE_CONFIGURACION');
    const sheetName = getProp('TBL_CONFIGURACION') || 'TBL_CONFIGURACION';
    const sheet = SpreadsheetApp.openById(masterId).getSheetByName(sheetName);
    const data = sheet.getDataRange().getValues();
    let found = false;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === k) {
        sheet.getRange(i + 1, 2).setValue(v);
        if (description) sheet.getRange(i + 1, 3).setValue(description);
        found = true;
        break;
      }
    }
    if (!found) sheet.appendRow([k, v, description || '']);

    const agora = String(Date.now());
    PropertiesService.getScriptProperties().setProperty('DB_LAST_UPDATE', agora);
    SpreadsheetApp.flush();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * True mientras corre doPost. logAction no abre la hoja en ese tramo:
 * SpreadsheetApp.openById de un archivo sin permiso anota el error y, aun
 * dentro de try/catch, el runtime igual termina la ejecución.
 */
var siacDoPostActivo_ = false;

/** Append log. Nunca relanza: un fallo de hoja no puede tumbar al llamador. */
function logAction(tipo, funcion, detalle, sedeId) {
  try {
    registrarLogAction_(tipo, funcion, detalle, sedeId);
  } catch (e) {
    try {
      console.log('[SIAC LOG ERROR] ' + (e && e.message ? e.message : e));
    } catch (ignore) {}
  }
}

function registrarLogAction_(tipo, funcion, detalle, sedeId) {
  if (typeof siacDoPostActivo_ !== 'undefined' && siacDoPostActivo_) {
    try {
      console.log('[SIAC LOG] omitido en doPost ' + String(funcion || '') + ' ' + String(tipo || ''));
    } catch (ignorePost) {}
    return;
  }
  var email = '';
  try {
    email = Session.getActiveUser().getEmail();
  } catch (exUsuario) {
    email = '';
  }
  var logId = '';
  try {
    logId = String(getProp('ID_FILE_LOG') || '');
  } catch (exProp) {
    logId = '';
  }
  if (!logId) {
    try {
      console.log('[SIAC LOG]', tipo, funcion, detalle);
    } catch (ignoreVacio) {}
    return;
  }
  // Si Drive no ve el archivo, no llamar a SpreadsheetApp: ese permiso se escapa del catch.
  try {
    DriveApp.getFileById(logId).getName();
  } catch (sinAcceso) {
    try {
      console.log('[SIAC LOG ERROR] ' + (sinAcceso && sinAcceso.message ? sinAcceso.message : sinAcceso));
    } catch (ignoreDrive) {}
    return;
  }
  try {
    var sheet = SpreadsheetApp.openById(logId).getSheetByName('TBL_LOG_HISTORICO');
    if (!sheet) return;
    sheet.appendRow([
      fmtDate(),
      email,
      tipo || 'INFO',
      funcion || '',
      detalle || '',
      sedeId || '',
    ]);
  } catch (sheetErr) {
    try {
      console.log('[SIAC LOG ERROR] ' + (sheetErr && sheetErr.message ? sheetErr.message : sheetErr));
    } catch (ignoreHoja) {}
  }
}

/** Diagnóstico rápido para ROOT. */
function getConfigForAdmin() {
  const props = PropertiesService.getScriptProperties().getProperties();
  // Nunca devolver valores de secretos.
  Object.keys(props).forEach(function (k) {
    if (k === 'FIREBASE_SA_JSON' || (typeof siacEsSecreto_ === 'function' && siacEsSecreto_(k))) {
      props[k] = props[k] ? '[oculto]' : '';
    }
  });
  return {
    success: true,
    scriptProperties: props,
    masterId: props.ID_FILE_CONFIGURACION || null,
  };
}
