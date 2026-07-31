/**
 * SIAC — Publicar LISTAS_MAESTRAS (Sheet) → Firestore listasMaestras/* + listasMeta
 * Doc: 15 · F0.4
 *
 * Requisitos:
 *  - ID_FILE_LISTAS en Properties (sync CONFIG)
 *  - FIREBASE_SA_JSON en Script Properties (JSON SA con Firebase Admin / Datastore)
 *    o el usuario ejecutor con rol Datastore + scope datastore
 */

var LISTAS_HOJA = 'LISTAS_MAESTRAS';

/**
 * Entrada menú / editor: lee Sheet y publica a DB `siac`.
 * @returns {{ success: boolean, version?: number, upserted?: number, error?: string }}
 */
function publicarListasMaestras() {
  try {
    var sheetId = getProp('ID_FILE_LISTAS');
    if (!sheetId) {
      return { success: false, error: 'Falta ID_FILE_LISTAS — ejecuta syncConfigFromSheet()' };
    }

    var ss = SpreadsheetApp.openById(sheetId);
    var sh = ss.getSheetByName(LISTAS_HOJA);
    if (!sh) return { success: false, error: 'Hoja no encontrada: ' + LISTAS_HOJA };

    var values = sh.getDataRange().getValues();
    if (values.length < 2) {
      return { success: false, error: 'LISTAS_MAESTRAS sin filas de datos' };
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim();
    });
    var col = _siacListasColIndex_(headers);
    if (col.codCategoria < 0 || col.codLista < 0) {
      return {
        success: false,
        error: 'Faltan columnas codCategoria / codLista en la fila 1',
      };
    }

    var writes = [];
    var seen = {};
    var duplicates = [];

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var codCategoria = String(row[col.codCategoria] || '').trim();
      var codLista = String(row[col.codLista] || '').trim();
      if (!codCategoria || !codLista) continue;

      var docId = _siacListasDocId_(codCategoria, codLista);
      if (seen[docId]) {
        duplicates.push(docId);
        continue;
      }
      seen[docId] = true;

      var activoRaw = col.activo >= 0 ? String(row[col.activo] || '').trim().toUpperCase() : 'S';
      var activo = activoRaw === 'S' || activoRaw === 'SI' || activoRaw === 'TRUE' || activoRaw === '1';

      var orden = 0;
      if (col.orden >= 0 && row[col.orden] !== '' && row[col.orden] != null) {
        orden = Number(row[col.orden]) || 0;
      }

      writes.push({
        collection: 'listasMaestras',
        docId: docId,
        data: {
          codCategoria: codCategoria,
          categoria: col.categoria >= 0 ? String(row[col.categoria] || '') : '',
          codLista: codLista,
          lista: col.lista >= 0 ? String(row[col.lista] || '') : '',
          descripcion: col.descripcion >= 0 ? String(row[col.descripcion] || '') : '',
          valorExtra: col.valorExtra >= 0 ? String(row[col.valorExtra] || '') : '',
          direccionVinculada:
            col.direccionVinculada >= 0
              ? String(row[col.direccionVinculada] || '')
                  .trim()
                  .toUpperCase()
              : '',
          unidadId: col.unidadId >= 0 ? String(row[col.unidadId] || '').trim() : '',
          orden: orden,
          activo: activo,
          sedeId: col.sedeId >= 0 ? String(row[col.sedeId] || '') : '',
          fechaAgregado: col.fechaAgregado >= 0 ? String(row[col.fechaAgregado] || '') : '',
          fechaModificado: col.fechaModificado >= 0 ? String(row[col.fechaModificado] || '') : '',
          usrAgrega: col.usrAgrega >= 0 ? String(row[col.usrAgrega] || '') : '',
          usrModifica: col.usrModifica >= 0 ? String(row[col.usrModifica] || '') : '',
          publishedAt: new Date().toISOString(),
        },
      });
    }

    if (!writes.length) {
      return { success: false, error: 'No hay filas válidas para publicar' };
    }

    var metaGet = siacFsGetDocument('listasMeta', 'config');
    if (!metaGet.success) {
      return { success: false, error: 'No se pudo leer listasMeta: ' + metaGet.error };
    }
    var prevVersion =
      metaGet.data && typeof metaGet.data.version === 'number' ? metaGet.data.version : 0;
    var nextVersion = prevVersion + 1;

    var batch = siacFsBatchSet(writes);
    if (!batch.success) {
      return { success: false, error: 'batchWrite falló' };
    }

    var email = '';
    try {
      email = Session.getActiveUser().getEmail() || '';
    } catch (eMail) {}

    var metaWrite = siacFsBatchSet([
      {
        collection: 'listasMeta',
        docId: 'config',
        data: {
          version: nextVersion,
          publishedAt: new Date().toISOString(),
          publishedBy: email,
          sheetId: sheetId,
          count: writes.length,
          note: 'Publicado desde GAS publicarListasMaestras',
        },
      },
    ]);
    if (!metaWrite.success) {
      return { success: false, error: 'listasMeta no actualizado tras publicar docs' };
    }

    try {
      logAction(
        'AUDIT',
        'publicarListasMaestras',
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

function _siacListasColIndex_(headers) {
  function find(name) {
    return headers.indexOf(name);
  }
  return {
    codCategoria: find('codCategoria'),
    categoria: find('categoria'),
    codLista: find('codLista'),
    lista: find('lista'),
    descripcion: find('descripcion'),
    valorExtra: find('valorExtra'),
    direccionVinculada: find('direccionVinculada'),
    unidadId: find('unidadId'),
    orden: find('orden'),
    activo: find('activo'),
    sedeId: find('sedeId'),
    fechaAgregado: find('fechaAgregado'),
    fechaModificado: find('fechaModificado'),
    usrAgrega: find('usrAgrega'),
    usrModifica: find('usrModifica'),
  };
}

/** Doc ID seguro para Firestore */
function _siacListasDocId_(codCategoria, codLista) {
  return String(codCategoria + '_' + codLista)
    .replace(/\//g, '-')
    .replace(/\s+/g, '_')
    .substring(0, 1500);
}
