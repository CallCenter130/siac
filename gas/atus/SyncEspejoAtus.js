/**
 * SIAC — Espejo KEY_ATUS: Sheet ATUS → Firestore atusEspejo/{keyAtus}
 * Ubicación repo: gas/atus/ (deploy clasp → proyecto SIAC, NO “ATUS Sistema”)
 * Doc 29 §16 · kiosco identifica sin abrir ATUS Web App ni BigQuery.
 *
 * Requisitos Script Properties:
 *   ATUS_SHEET_ID     — Spreadsheet ATUS (default conocido si falta)
 *   ATUS_SHEET_TAB    — pestaña (default dba_DATOS_USUARIO)
 *   FIREBASE_SA_JSON  — SA con write a DB `siac` (igual que ListasSync)
 *   FIREBASE_PROJECT_ID / FIRESTORE_DB_ID — opcionales (defaults mtpssv / siac)
 *
 * Menú: SIAC → Sincronizar espejo ATUS → Firestore
 * Trigger: instalarTriggerEspejoAtus() → diario 03:00 America/El_Salvador
 */

var ESPEJO_ATUS = {
  DEFAULT_SHEET_ID: '1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0',
  DEFAULT_TAB: 'dba_DATOS_USUARIO',
  COLLECTION: 'atusEspejo',
  TRIGGER_HANDLER: 'sincronizarEspejoAtus',
};

/**
 * Entrada menú / trigger: lee Sheet y upserta atusEspejo.
 * @returns {{ success: boolean, upserted?: number, skipped?: number, error?: string }}
 */
function sincronizarEspejoAtus() {
  try {
    var sheetId = getProp('ATUS_SHEET_ID') || ESPEJO_ATUS.DEFAULT_SHEET_ID;
    var tabName = getProp('ATUS_SHEET_TAB') || ESPEJO_ATUS.DEFAULT_TAB;

    var ss = SpreadsheetApp.openById(sheetId);
    var sh = ss.getSheetByName(tabName);
    if (!sh) {
      return { success: false, error: 'Hoja no encontrada: ' + tabName };
    }

    var values = sh.getDataRange().getValues();
    if (values.length < 2) {
      return { success: false, error: 'Hoja sin filas de datos: ' + tabName };
    }

    var headers = values[0].map(function (h) {
      return String(h || '')
        .trim()
        .toUpperCase();
    });
    var col = _espejoAtusColIndex_(headers);
    if (col.keyAtus < 0) {
      return { success: false, error: 'Falta columna KEY_ATUS en fila 1' };
    }

    var ahora = fmtDate();
    var writes = [];
    var seen = {};
    var skipped = 0;

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var keyAtus = String(row[col.keyAtus] || '')
        .trim()
        .toUpperCase();
      if (!keyAtus) {
        skipped++;
        continue;
      }
      // Firestore docId: sin / 
      if (keyAtus.indexOf('/') !== -1) {
        skipped++;
        continue;
      }
      if (seen[keyAtus]) continue;
      seen[keyAtus] = true;

      var tipoDoc =
        col.tipo >= 0
          ? String(row[col.tipo] || '')
              .trim()
              .toUpperCase()
          : '';
      var docNorm = col.id >= 0 ? String(row[col.id] || '').trim() : '';
      var nombre =
        col.nombre >= 0
          ? String(row[col.nombre] || '')
              .trim()
              .toUpperCase()
          : '';
      var apellido =
        col.apellido >= 0
          ? String(row[col.apellido] || '')
              .trim()
              .toUpperCase()
          : '';
      var nombreCompleto = (nombre + ' ' + apellido).trim();

      writes.push({
        collection: ESPEJO_ATUS.COLLECTION,
        docId: keyAtus,
        data: {
          keyAtus: keyAtus,
          tipoDoc: tipoDoc,
          docNorm: docNorm,
          nombre: nombreCompleto || nombre,
          actualizadoEn: ahora,
          fuente: 'ATUS_SHEET',
        },
      });
    }

    if (!writes.length) {
      return { success: false, error: 'Ninguna fila con KEY_ATUS válida', skipped: skipped };
    }

    var result = siacFsBatchSet(writes);
    Logger.log(
      'Espejo ATUS: upserted=' + result.count + ' skipped=' + skipped + ' sheet=' + sheetId
    );
    return { success: true, upserted: result.count, skipped: skipped };
  } catch (e) {
    Logger.log('sincronizarEspejoAtus error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Instala (o reinicia) trigger diario 03:00 America/El_Salvador.
 * Ejecutar una vez desde el editor GAS.
 */
function instalarTriggerEspejoAtus() {
  var handlers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < handlers.length; i++) {
    if (handlers[i].getHandlerFunction() === ESPEJO_ATUS.TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(handlers[i]);
    }
  }
  ScriptApp.newTrigger(ESPEJO_ATUS.TRIGGER_HANDLER)
    .timeBased()
    .atHour(3)
    .everyDays(1)
    .inTimezone('America/El_Salvador')
    .create();
  return { success: true, message: 'Trigger diario 03:00 America/El_Salvador instalado' };
}

function _espejoAtusColIndex_(headers) {
  function idx(name) {
    var i = headers.indexOf(name);
    return i;
  }
  return {
    keyAtus: idx('KEY_ATUS'),
    tipo: idx('TIPO_IDENTIFICACION'),
    id: idx('ID_USUARIO'),
    nombre: idx('NOMBRE_USUARIO'),
    apellido: idx('APELLIDO_USUARIO'),
  };
}
