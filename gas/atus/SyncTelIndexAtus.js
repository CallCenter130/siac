/**
 * SIAC — Índice telefónico ATUS: Sheet → Firestore atusTelIndex/{telNorm}
 * Busca por TEL_USUARIO / TELEFONO_USUARIO (no KEY TEL-).
 * @see docs/32 · F2.2c · gas/atus/README.md
 */

var TEL_INDEX_ATUS = {
  DEFAULT_TAB: 'dba_DATOS_USUARIO',
  COLLECTION: 'atusTelIndex',
  MAX_CANDIDATOS: 20,
  TRIGGER_HANDLER: 'sincronizarTelIndexAtus',
};

/** Normaliza teléfono SV: solo dígitos, últimos 8 (mín. 7). */
function _telIndexNorm_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.slice(-8);
}

function sincronizarTelIndexAtus() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    return { success: false, error: 'Otra sincronización índice tel en curso' };
  }
  try {
    return _sincronizarTelIndexAtusCore_();
  } finally {
    lock.releaseLock();
  }
}

function _sincronizarTelIndexAtusCore_() {
  try {
    var sheetId = String(getProp('ATUS_SHEET_ID') || '').trim();
    if (!sheetId) {
      throw new Error('Falta Script Property ATUS_SHEET_ID (Sheet ATUS fuente del índice telefónico).');
    }
    var tabName = getProp('ATUS_SHEET_TAB') || TEL_INDEX_ATUS.DEFAULT_TAB;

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
    var col = _telIndexColIndex_(headers);
    if (col.keyAtus < 0) {
      return { success: false, error: 'Falta columna KEY_ATUS en fila 1' };
    }
    if (col.tel1 < 0 && col.tel2 < 0) {
      return {
        success: false,
        error: 'Faltan columnas TEL_USUARIO y/o TELEFONO_USUARIO',
      };
    }

    var byTel = {};
    var skipped = 0;
    var linked = 0;

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var keyAtus = String(row[col.keyAtus] || '')
        .trim()
        .toUpperCase();
      if (!keyAtus || keyAtus.indexOf('/') !== -1) {
        skipped++;
        continue;
      }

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
      var nombreCompleto = (nombre + ' ' + apellido).trim() || nombre;

      var tels = {};
      if (col.tel1 >= 0) {
        var n1 = _telIndexNorm_(row[col.tel1]);
        if (n1) tels[n1] = true;
      }
      if (col.tel2 >= 0) {
        var n2 = _telIndexNorm_(row[col.tel2]);
        if (n2) tels[n2] = true;
      }

      var telKeys = Object.keys(tels);
      if (!telKeys.length) continue;

      var cand = {
        keyAtus: keyAtus,
        tipoDoc: tipoDoc,
        docNorm: docNorm,
        nombre: nombreCompleto,
        fuente: 'ATUS_SHEET',
      };

      for (var t = 0; t < telKeys.length; t++) {
        var tel = telKeys[t];
        if (!byTel[tel]) byTel[tel] = {};
        byTel[tel][keyAtus] = cand;
        linked++;
      }
    }

    var ahora = fmtDate();
    var maxWrites = Number(getProp('ATUS_TEL_INDEX_MAX_WRITES') || '2000');
    var writes = [];
    var telIds = Object.keys(byTel);

    for (var i = 0; i < telIds.length; i++) {
      if (writes.length >= maxWrites) break;
      var telNorm = telIds[i];
      var mapCands = byTel[telNorm];
      var keys = Object.keys(mapCands);
      var candidatos = [];
      for (var c = 0; c < keys.length && candidatos.length < TEL_INDEX_ATUS.MAX_CANDIDATOS; c++) {
        candidatos.push(mapCands[keys[c]]);
      }
      writes.push({
        collection: TEL_INDEX_ATUS.COLLECTION,
        docId: telNorm,
        data: {
          telefono: telNorm,
          candidatos: candidatos,
          actualizadoEn: ahora,
          fuente: 'ATUS_SHEET',
        },
      });
    }

    var result = {
      success: true,
      telefonosIndexados: writes.length,
      vinculos: linked,
      skipped: skipped,
      capped: writes.length >= maxWrites && telIds.length > maxWrites,
    };
    if (writes.length) {
      var batch = siacFsBatchSet(writes);
      result.upserted = batch.count;
    } else {
      result.upserted = 0;
    }

    Logger.log(
      'TelIndex ATUS: telefonos=' +
        result.telefonosIndexados +
        ' vinculos=' +
        linked +
        ' upserted=' +
        result.upserted
    );
    return result;
  } catch (e) {
    Logger.log('sincronizarTelIndexAtus error: ' + e.message);
    return { success: false, error: e.message };
  }
}

function instalarTriggerTelIndexAtus() {
  var handlers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < handlers.length; i++) {
    if (handlers[i].getHandlerFunction() === TEL_INDEX_ATUS.TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(handlers[i]);
    }
  }
  ScriptApp.newTrigger(TEL_INDEX_ATUS.TRIGGER_HANDLER)
    .timeBased()
    .atHour(3)
    .everyDays(1)
    .inTimezone('America/El_Salvador')
    .create();
  return { success: true, message: 'Trigger diario 03:00 índice tel ATUS instalado' };
}

function _telIndexColIndex_(headers) {
  function idx(name) {
    return headers.indexOf(name);
  }
  return {
    keyAtus: idx('KEY_ATUS'),
    tipo: idx('TIPO_IDENTIFICACION'),
    id: idx('ID_USUARIO'),
    nombre: idx('NOMBRE_USUARIO'),
    apellido: idx('APELLIDO_USUARIO'),
    tel1: idx('TEL_USUARIO'),
    tel2: idx('TELEFONO_USUARIO'),
  };
}
