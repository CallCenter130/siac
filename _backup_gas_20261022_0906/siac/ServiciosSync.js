/**
 * SIAC — Publicar hoja SERVICIOS (Sheet) → Firestore servicios/* (F1.2 · doc 23 §8)
 *
 * Libro: mismo ID_FILE_LISTAS (SIAC_LISTAS_MAESTRAS) o, si existe, ID_FILE_ORG.
 * Hoja: SERVICIOS
 *
 * Columnas (fila 1):
 *   servicioId | unidadId | nombre | descripcion | tramiteCod | activo | orden
 *
 * `tramiteCod` = LIST_TRAM.codLista (puente bitácora ATUS). Vacío = solo STT.
 */
var SERVICIOS_HOJA = 'SERVICIOS';

/**
 * @returns {{ success: boolean, version?: number, upserted?: number, error?: string }}
 */
function publicarServicios() {
  try {
    var sheetId = getProp('ID_FILE_ORG') || getProp('ID_FILE_LISTAS');
    if (!sheetId) {
      return {
        success: false,
        error: 'Falta ID_FILE_ORG o ID_FILE_LISTAS — ejecuta syncConfigFromSheet()',
      };
    }

    var ss = SpreadsheetApp.openById(sheetId);
    var sh = ss.getSheetByName(SERVICIOS_HOJA);
    if (!sh) {
      return {
        success: false,
        error:
          'Hoja no encontrada: SERVICIOS. Creala en el libro de listas/org con columnas servicioId, unidadId, nombre, tramiteCod, activo',
      };
    }

    var values = sh.getDataRange().getValues();
    if (values.length < 2) {
      return { success: false, error: 'SERVICIOS sin filas de datos' };
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim();
    });
    var col = _siacServiciosColIndex_(headers);
    if (col.servicioId < 0 || col.unidadId < 0 || col.nombre < 0) {
      return {
        success: false,
        error: 'Faltan columnas servicioId / unidadId / nombre en la fila 1',
      };
    }

    var writes = [];
    var seen = {};
    var duplicates = [];

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var servicioId = String(row[col.servicioId] || '')
        .trim()
        .toUpperCase();
      var unidadId = String(row[col.unidadId] || '').trim();
      var nombre = String(row[col.nombre] || '').trim();
      if (!servicioId || !unidadId || !nombre) continue;

      if (seen[servicioId]) {
        duplicates.push(servicioId);
        continue;
      }
      seen[servicioId] = true;

      var activoRaw = col.activo >= 0 ? String(row[col.activo] || '').trim().toUpperCase() : 'S';
      var activo = activoRaw === 'S' || activoRaw === 'SI' || activoRaw === 'TRUE' || activoRaw === '1';

      var tramiteCod =
        col.tramiteCod >= 0
          ? String(row[col.tramiteCod] || '')
              .trim()
              .toUpperCase()
          : '';

      writes.push({
        collection: 'servicios',
        docId: servicioId,
        data: {
          servicioId: servicioId,
          unidadId: unidadId,
          nombre: nombre,
          descripcion: col.descripcion >= 0 ? String(row[col.descripcion] || '') : '',
          tramiteCod: tramiteCod,
          activo: activo,
          updatedAt: new Date().toISOString(),
          publishedAt: new Date().toISOString(),
        },
      });
    }

    if (!writes.length) {
      return { success: false, error: 'No hay filas válidas en SERVICIOS' };
    }

    var metaGet = siacFsGetDocument('catalogMeta', 'servicios');
    var prevVersion = 0;
    if (metaGet.success && metaGet.data && typeof metaGet.data.version === 'number') {
      prevVersion = metaGet.data.version;
    }
    var nextVersion = prevVersion + 1;

    var batch = siacFsBatchSet(writes);
    if (!batch.success) {
      return { success: false, error: 'batchWrite servicios falló' };
    }

    var email = '';
    try {
      email = Session.getActiveUser().getEmail() || '';
    } catch (eMail) {}

    var metaWrite = siacFsBatchSet([
      {
        collection: 'catalogMeta',
        docId: 'servicios',
        data: {
          version: nextVersion,
          publishedAt: new Date().toISOString(),
          publishedBy: email,
          sheetId: sheetId,
          count: writes.length,
          note: 'Publicado desde GAS publicarServicios (F1.2)',
        },
      },
    ]);
    if (!metaWrite.success) {
      return { success: false, error: 'catalogMeta/servicios no actualizado' };
    }

    try {
      logAction(
        'AUDIT',
        'publicarServicios',
        'version=' + nextVersion + ' docs=' + writes.length + ' dup=' + duplicates.length
      );
    } catch (eLog) {}

    var out = {
      success: true,
      version: nextVersion,
      upserted: writes.length,
      duplicatesSkipped: duplicates.length,
      duplicates: duplicates.slice(0, 20),
    };
    Logger.log(JSON.stringify(out, null, 2));
    return out;
  } catch (e) {
    var fail = { success: false, error: e.message };
    Logger.log(JSON.stringify(fail, null, 2));
    return fail;
  }
}

function _siacServiciosColIndex_(headers) {
  function find(name) {
    var i = headers.indexOf(name);
    if (i >= 0) return i;
    // Alias doc 14 histórico
    if (name === 'servicioId') return headers.indexOf('ID');
    if (name === 'nombre') return headers.indexOf('NOMBRE');
    if (name === 'activo') return headers.indexOf('ACTIVO');
    return -1;
  }
  return {
    servicioId: find('servicioId'),
    unidadId: find('unidadId'),
    nombre: find('nombre'),
    descripcion: find('descripcion'),
    tramiteCod: find('tramiteCod'),
    activo: find('activo'),
    orden: find('orden'),
  };
}
