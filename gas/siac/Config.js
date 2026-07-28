/**
 * SIAC — Config híbrida Script Properties ↔ Sheet (patrón SIGEP)
 * Proyecto GAS: 16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou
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
      return { success: false, error: 'Falta Script Property ID_FILE_CONFIGURACION' };
    }
    const sheetName = getProp('TBL_CONFIGURACION') || 'TBL_CONFIGURACION';
    const ss = SpreadsheetApp.openById(masterId);
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return { success: false, error: 'Hoja no encontrada: ' + sheetName };

    const data = sheet.getDataRange().getValues();
    const propsToSet = {};
    for (let i = 1; i < data.length; i++) {
      const clave = String(data[i][0] || '').trim();
      const valor = String(data[i][1] || '').trim();
      if (clave) propsToSet[clave] = valor;
    }
    propsToSet.ID_FILE_CONFIGURACION = masterId;
    propsToSet.TBL_CONFIGURACION = sheetName;
    propsToSet.DB_LAST_UPDATE = String(Date.now());
    propsToSet.LAST_SYNC_TS = fmtDate();

    PropertiesService.getScriptProperties().setProperties(propsToSet, false);
    return { success: true, count: Object.keys(propsToSet).length };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/** Guarda una clave en Properties y en la hoja CONFIG. */
function saveConfigProperty(key, value, description) {
  try {
    const k = String(key || '').trim();
    if (!k) return { success: false, error: 'Clave vacía' };
    const v = value == null ? '' : String(value);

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

/** Append log — no debe romper el flujo llamador. */
function logAction(tipo, funcion, detalle, sedeId) {
  try {
    let email = '';
    try {
      email = Session.getActiveUser().getEmail();
    } catch (ex) {}
    const logId = getProp('ID_FILE_LOG');
    if (!logId) {
      console.log('[SIAC LOG]', tipo, funcion, detalle);
      return;
    }
    const sheet = SpreadsheetApp.openById(logId).getSheetByName('TBL_LOG_HISTORICO');
    if (!sheet) return;
    sheet.appendRow([
      fmtDate(),
      email,
      tipo || 'INFO',
      funcion || '',
      detalle || '',
      sedeId || '',
    ]);
  } catch (e) {
    console.log('[SIAC LOG ERROR] ' + e.message);
  }
}

/** Diagnóstico rápido para ROOT. */
function getConfigForAdmin() {
  const props = PropertiesService.getScriptProperties().getProperties();
  return {
    success: true,
    scriptProperties: props,
    masterId: props.ID_FILE_CONFIGURACION || null,
  };
}
