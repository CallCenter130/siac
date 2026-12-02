/**
 * SIAC — Histórico de llamadas de agentes Call Center (cold store).
 * Spreadsheet: ID_FILE_HIST_LOG_AGENTE (default debajo) · hoja Log_Agente
 *
 * Runtime del día: Firestore ccLlamadasDia (fase UI).
 * Cold: append aquí al fin de día / menú preparar estructura.
 *
 * Menú: SIAC → Preparar estructura Log_Agente (histórico CC)
 */

/** Spreadsheet facilitado por operación (histórico agentes CC). */
var SIAC_LOG_AGENTE_SS_ID_DEFAULT = '1Yn7jRMP8rn1FyPiIwT9HIZ_bLuxpeCaMNHIvmjklQUM';
var SIAC_LOG_AGENTE_HOJA = 'Log_Agente';

/**
 * Columnas Log_Agente — una fila por llamada (ciclo INICIO→FIN del bridge o simulación).
 * estado_llamada: CONTESTADA | NO_CONTESTADA | ABANDONADA | DESCARTADA | DESCONOCIDO
 * direccion: ENTRANTE | SALIENTE | DESCONOCIDO
 * registrada: S si hay gestion_id
 */
var LOG_AGENTE_HEADERS = [
  'fechaArchivo',
  'log_id',
  'fecha',
  'agente_email',
  'extension',
  'telefono',
  'call_id',
  'direccion',
  'started_at',
  'ended_at',
  'duracion_seg',
  'estado_llamada',
  'registrada',
  'gestion_id',
  'key_atus',
  'canal',
  'tipo_servicio',
  'origen_evento',
  'notas',
  'archivado_en',
];

function asegurarEstructuraLogAgenteUi() {
  var res = asegurarEstructuraLogAgente();
  try {
    var ui = SpreadsheetApp.getUi();
    if (res.success) {
      ui.alert(
        'Log_Agente',
        'Estructura OK.\nSheet: ' +
          res.spreadsheetId +
          '\nHoja: ' +
          res.sheetName +
          '\nColumnas: ' +
          res.columns +
          '\nConfig: ID_FILE_HIST_LOG_AGENTE + TBL_LOG_AGENTE_HOJA',
        ui.ButtonSet.OK
      );
    } else {
      ui.alert('Error', res.error || 'Fallo', ui.ButtonSet.OK);
    }
  } catch (e) {
    Logger.log(JSON.stringify(res));
  }
  return res;
}

/**
 * Crea/renombra hoja Log_Agente, escribe encabezados, congela fila 1,
 * registra IDs en Script Properties y TBL_CONFIGURACION.
 * @returns {{ success: boolean, spreadsheetId?: string, sheetName?: string, columns?: number, error?: string }}
 */
function asegurarEstructuraLogAgente() {
  try {
    var ssId =
      String(getProp('ID_FILE_HIST_LOG_AGENTE') || '').trim() || SIAC_LOG_AGENTE_SS_ID_DEFAULT;
    var ss = SpreadsheetApp.openById(ssId);
    var sh = ss.getSheetByName(SIAC_LOG_AGENTE_HOJA);
    if (!sh) {
      sh = ss.insertSheet(SIAC_LOG_AGENTE_HOJA);
    }

    var lastCol = Math.max(sh.getLastColumn(), LOG_AGENTE_HEADERS.length);
    var existing = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    var hasHeader =
      String(existing[0] || '').trim() === 'fechaArchivo' &&
      String(existing[1] || '').trim() === 'log_id';

    if (!hasHeader) {
      if (sh.getLastRow() > 0 && String(existing[0] || '').trim() !== '') {
        sh.insertRowBefore(1);
      }
      sh.getRange(1, 1, 1, LOG_AGENTE_HEADERS.length).setValues([LOG_AGENTE_HEADERS]);
    } else if (existing.length < LOG_AGENTE_HEADERS.length) {
      sh.getRange(1, 1, 1, LOG_AGENTE_HEADERS.length).setValues([LOG_AGENTE_HEADERS]);
    }

    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, LOG_AGENTE_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#e8eef5');
    try {
      sh.autoResizeColumns(1, LOG_AGENTE_HEADERS.length);
    } catch (eResize) {}

    // Nota operativa en hoja _META (no pisa Log_Agente)
    var meta = ss.getSheetByName('_META');
    if (!meta) meta = ss.insertSheet('_META');
    meta.clearContents();
    meta.getRange(1, 1, 6, 2).setValues([
      ['clave', 'valor'],
      ['proposito', 'Histórico cold de llamadas agentes Call Center SIAC'],
      ['hoja_datos', SIAC_LOG_AGENTE_HOJA],
      ['runtime', 'Firestore ccLlamadasDia (día vivo); append aquí al archivar'],
      ['estado_llamada', 'CONTESTADA|NO_CONTESTADA|ABANDONADA|DESCARTADA|DESCONOCIDO (aprox. sin CDR planta)'],
      ['actualizado', new Date().toISOString()],
    ]);

    try {
      saveConfigProperty(
        'ID_FILE_HIST_LOG_AGENTE',
        ssId,
        'Histórico llamadas agentes CC (Log_Agente)'
      );
      saveConfigProperty('TBL_LOG_AGENTE_HOJA', SIAC_LOG_AGENTE_HOJA, 'Hoja Log_Agente');
    } catch (eCfg) {
      PropertiesService.getScriptProperties().setProperty('ID_FILE_HIST_LOG_AGENTE', ssId);
      PropertiesService.getScriptProperties().setProperty('TBL_LOG_AGENTE_HOJA', SIAC_LOG_AGENTE_HOJA);
    }

    try {
      logAction('AUDIT', 'asegurarEstructuraLogAgente', 'cols=' + LOG_AGENTE_HEADERS.length + ' id=' + ssId);
    } catch (eLog) {}

    return {
      success: true,
      spreadsheetId: ssId,
      sheetName: SIAC_LOG_AGENTE_HOJA,
      columns: LOG_AGENTE_HEADERS.length,
    };
  } catch (e) {
    return {
      success: false,
      error:
        e.message +
        ' — Comparta el Sheet como Editor con la cuenta del script GAS (callcenter@mtps.gob.sv).',
    };
  }
}

/**
 * Append filas ya normalizadas (array de arrays alineado a LOG_AGENTE_HEADERS).
 * @param {Array<Array<*>>} rows
 * @returns {{ success: boolean, appended?: number, error?: string }}
 */
function appendLogAgenteRows(rows) {
  try {
    if (!rows || !rows.length) return { success: true, appended: 0 };
    var ssId =
      String(getProp('ID_FILE_HIST_LOG_AGENTE') || '').trim() || SIAC_LOG_AGENTE_SS_ID_DEFAULT;
    var hoja = String(getProp('TBL_LOG_AGENTE_HOJA') || SIAC_LOG_AGENTE_HOJA).trim();
    var sh = SpreadsheetApp.openById(ssId).getSheetByName(hoja);
    if (!sh) {
      var prep = asegurarEstructuraLogAgente();
      if (!prep.success) return { success: false, error: prep.error };
      sh = SpreadsheetApp.openById(ssId).getSheetByName(hoja);
    }
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, rows.length, LOG_AGENTE_HEADERS.length).setValues(rows);
    return { success: true, appended: rows.length };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
