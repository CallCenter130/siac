/**
 * SIAC — Espejo KEY_ATUS: Sheet ATUS → Firestore atusEspejo/{keyAtus}
 * Sync incremental por hash (solo escribe filas nuevas o modificadas).
 * @see gas/atus/README.md · doc 29 §16
 */

var ESPEJO_ATUS = {
  DEFAULT_TAB: 'dba_DATOS_USUARIO',
  COLLECTION: 'atusEspejo',
  TRIGGER_HANDLER: 'sincronizarEspejoAtus',
};

function sincronizarEspejoAtus() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    return { success: false, error: 'Otra sincronización ATUS en curso' };
  }
  try {
    return _sincronizarEspejoAtusCore_();
  } finally {
    lock.releaseLock();
  }
}

function _sincronizarEspejoAtusCore_() {
  try {
    var sheetId = String(getProp('ATUS_SHEET_ID') || '').trim();
    if (!sheetId) {
      throw new Error('Falta Script Property ATUS_SHEET_ID (Sheet ATUS fuente del espejo KEY_ATUS).');
    }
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

    var hashMap = _espejoAtusLoadHashMap_();
    var ahora = fmtDate();
    var writes = [];
    var seen = {};
    var skipped = 0;
    var unchanged = 0;
    var maxWrites = Number(getProp('ATUS_ESPEJO_MAX_WRITES') || '500');

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var keyAtus = String(row[col.keyAtus] || '')
        .trim()
        .toUpperCase();
      if (!keyAtus || keyAtus.indexOf('/') !== -1) {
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
      var nombreCorto = _nombreCortoAtus_(nombre, apellido);
      if (!nombreCorto) {
        skipped++;
        continue;
      }
      var payloadHash = _espejoAtusRowHash_(nombreCorto);

      if (hashMap[keyAtus] === payloadHash) {
        unchanged++;
        continue;
      }
      hashMap[keyAtus] = payloadHash;

      writes.push({
        collection: ESPEJO_ATUS.COLLECTION,
        docId: keyAtus,
        data: {
          keyAtus: keyAtus,
          registrado: true,
          nombreCorto: nombreCorto,
          actualizadoEn: ahora,
          fuente: 'ATUS_SHEET',
        },
      });
      if (writes.length >= maxWrites) break;
    }

    var result = {
      success: true,
      upserted: 0,
      skipped: skipped,
      unchanged: unchanged,
      capped: writes.length >= maxWrites,
    };
    if (writes.length) {
      var batch = siacFsBatchSet(writes);
      result.upserted = batch.count;
    }
    _espejoAtusSaveHashMap_(hashMap);

    Logger.log(
      'Espejo ATUS: upserted=' +
        result.upserted +
        ' unchanged=' +
        unchanged +
        ' skipped=' +
        skipped
    );
    return result;
  } catch (e) {
    Logger.log('sincronizarEspejoAtus error: ' + e.message);
    return { success: false, error: e.message };
  }
}

function _espejoAtusRowHash_(nombreCorto) {
  return 'corto|' + nombreCorto;
}

function _nombreCortoAtus_(nombres, apellidos) {
  var nombre = String(nombres || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(function (p) {
      return p;
    })[0] || '';
  var apellido = String(apellidos || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(function (p) {
      return p;
    })[0] || '';
  var corto = apellido ? nombre + ' ' + apellido.charAt(0) + '.' : nombre;
  return corto.substring(0, 40);
}

function _espejoAtusLoadHashMap_() {
  var props = PropertiesService.getDocumentProperties();
  var chunks = Number(props.getProperty('ATUS_ESPEJO_HASH_CHUNKS') || '0');
  if (!chunks) return {};
  var out = {};
  for (var i = 0; i < chunks; i++) {
    var raw = props.getProperty('ATUS_ESPEJO_HASH_' + i);
    if (!raw) continue;
    var part = JSON.parse(raw);
    Object.keys(part).forEach(function (k) {
      out[k] = part[k];
    });
  }
  return out;
}

function _espejoAtusSaveHashMap_(map) {
  var keys = Object.keys(map);
  var chunkSize = 1500;
  var chunks = Math.ceil(keys.length / chunkSize) || 1;
  var props = PropertiesService.getDocumentProperties();
  for (var c = 0; c < chunks; c++) {
    var slice = {};
    var start = c * chunkSize;
    var end = Math.min(start + chunkSize, keys.length);
    for (var i = start; i < end; i++) {
      var k = keys[i];
      slice[k] = map[k];
    }
    props.setProperty('ATUS_ESPEJO_HASH_' + c, JSON.stringify(slice));
  }
  props.setProperty('ATUS_ESPEJO_HASH_CHUNKS', String(chunks));
}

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
    return headers.indexOf(name);
  }
  function idxAny(names) {
    for (var i = 0; i < names.length; i++) {
      var at = idx(names[i]);
      if (at >= 0) return at;
    }
    return -1;
  }
  return {
    keyAtus: idx('KEY_ATUS'),
    tipo: idxAny(['TIPO_ID', 'TIPO_IDENTIFICACION']),
    id: idx('ID_USUARIO'),
    nombre: idxAny(['NOMBRE', 'NOMBRE_USUARIO']),
    apellido: idxAny(['APELLIDO', 'APELLIDO_USUARIO']),
  };
}
