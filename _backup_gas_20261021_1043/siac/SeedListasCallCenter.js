/**
 * SIAC — Sembrar listas Call Center (inspección) en Sheet LISTAS_MAESTRAS
 * y publicar a Firestore. Flujo operativo (sin npm seed / Google Cloud CLI).
 *
 * Menú: SIAC → Cargar listas Call Center (inspección) → Firestore
 */

function seedListasCallCenterInspeccionUi() {
  var res = seedListasCallCenterInspeccion();
  try {
    var ui = SpreadsheetApp.getUi();
    if (res.success) {
      ui.alert(
        'Listas Call Center',
        'Sheet: +' +
          res.added +
          ' / ~' +
          res.updated +
          ' filas.\nFirestore: version=' +
          (res.publish && res.publish.version) +
          ' docs=' +
          (res.publish && res.publish.upserted),
        ui.ButtonSet.OK
      );
    } else {
      ui.alert('Error', res.error || 'Fallo al cargar listas CC', ui.ButtonSet.OK);
    }
  } catch (e) {
    Logger.log(JSON.stringify(res));
  }
  return res;
}

/**
 * Upsert filas CC en LISTAS_MAESTRAS + publicarListasMaestras().
 * @returns {{ success: boolean, added?: number, updated?: number, publish?: object, error?: string }}
 */
function seedListasCallCenterInspeccion() {
  try {
    var sheetId = getProp('ID_FILE_LISTAS');
    if (!sheetId) {
      return { success: false, error: 'Falta ID_FILE_LISTAS — syncConfigFromSheet()' };
    }

    var ss = SpreadsheetApp.openById(sheetId);
    var sh = ss.getSheetByName(LISTAS_HOJA);
    if (!sh) return { success: false, error: 'Hoja no encontrada: ' + LISTAS_HOJA };

    var values = sh.getDataRange().getValues();
    if (!values.length) {
      return { success: false, error: 'LISTAS_MAESTRAS vacía — falta encabezado' };
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim();
    });
    var col = _siacListasColIndex_(headers);
    if (col.codCategoria < 0 || col.codLista < 0 || col.lista < 0) {
      return {
        success: false,
        error: 'Faltan columnas codCategoria / codLista / lista en fila 1',
      };
    }

    var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
    var seed = _siacSeedRowsCallCenterInspeccion_(hoy);
    var indexByKey = {};
    for (var r = 1; r < values.length; r++) {
      var cat = String(values[r][col.codCategoria] || '').trim().toUpperCase();
      var cod = String(values[r][col.codLista] || '').trim().toUpperCase();
      if (!cat || !cod) continue;
      indexByKey[cat + '_' + cod] = r + 1; // 1-based sheet row
    }

    var added = 0;
    var updated = 0;
    var numCols = headers.length;

    for (var i = 0; i < seed.length; i++) {
      var item = seed[i];
      var key = String(item.codCategoria).toUpperCase() + '_' + String(item.codLista).toUpperCase();
      var rowArr = _siacBuildListasRow_(headers, col, item, hoy);
      while (rowArr.length < numCols) rowArr.push('');
      if (rowArr.length > numCols) rowArr = rowArr.slice(0, numCols);

      if (indexByKey[key]) {
        sh.getRange(indexByKey[key], 1, 1, numCols).setValues([rowArr]);
        updated++;
      } else {
        var newRow = sh.getLastRow() + 1;
        sh.getRange(newRow, 1, 1, numCols).setValues([rowArr]);
        indexByKey[key] = newRow;
        added++;
      }
    }

    SpreadsheetApp.flush();

    var publish = publicarListasMaestras();
    if (!publish || !publish.success) {
      return {
        success: false,
        error: 'Sheet actualizado, pero publicar falló: ' + ((publish && publish.error) || 'desconocido'),
        added: added,
        updated: updated,
        publish: publish,
      };
    }

    try {
      logAction(
        'AUDIT',
        'seedListasCallCenterInspeccion',
        'added=' + added + ' updated=' + updated + ' version=' + publish.version
      );
    } catch (eLog) {}

    return { success: true, added: added, updated: updated, publish: publish };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function _siacSeedRowsCallCenterInspeccion_(hoy) {
  return [
    { codCategoria: 'PERSONERIA', categoria: 'PERSONERIA', codLista: 'NATURAL', lista: 'NATURAL', orden: 1 },
    { codCategoria: 'PERSONERIA', categoria: 'PERSONERIA', codLista: 'JURIDICA', lista: 'JURÍDICA', orden: 2 },
    { codCategoria: 'LUGARDENUNCIA', categoria: 'LUGAR DENUNCIADO', codLista: 'CASA_MATRIZ', lista: 'CASA MATRIZ', orden: 1 },
    { codCategoria: 'LUGARDENUNCIA', categoria: 'LUGAR DENUNCIADO', codLista: 'SUCURSAL', lista: 'SUCURSAL', orden: 2 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'AGROPECUARIO', lista: 'AGROPECUARIO', orden: 1 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'INDUSTRIA', lista: 'INDUSTRIA', orden: 2 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'COMERCIO', lista: 'COMERCIO', orden: 3 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'SERVICIOS', lista: 'SERVICIOS', orden: 4 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'CONSTRUCCION', lista: 'CONSTRUCCION', orden: 5 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'TRANSPORTE', lista: 'TRANSPORTE', orden: 6 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'FINANCIERO', lista: 'FINANCIERO', orden: 7 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'EDUCACION', lista: 'EDUCACION', orden: 8 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'SALUD', lista: 'SALUD', orden: 9 },
    { codCategoria: 'SECTORECONOMICO', categoria: 'SECTOR ECONOMICO', codLista: 'OTRO', lista: 'OTRO', orden: 10 },
    { codCategoria: 'CLASIFICACIONEMP', categoria: 'CLASIFICACION EMPRESA', codLista: 'EMPRENDIMIENTO', lista: 'Emprendimiento', orden: 1 },
    {
      codCategoria: 'CLASIFICACIONEMP',
      categoria: 'CLASIFICACION EMPRESA',
      codLista: 'MICRO',
      lista: 'Microempresa: Hasta 10 trabajadores',
      descripcion: 'Hasta 10 trabajadores',
      orden: 2,
    },
    {
      codCategoria: 'CLASIFICACIONEMP',
      categoria: 'CLASIFICACION EMPRESA',
      codLista: 'PEQUENA',
      lista: 'Pequeña empresa: Entre 11 y 49 trabajadores',
      descripcion: 'Entre 11 y 49 trabajadores',
      orden: 3,
    },
    {
      codCategoria: 'CLASIFICACIONEMP',
      categoria: 'CLASIFICACION EMPRESA',
      codLista: 'MEDIANA',
      lista: 'Mediana empresa: Entre 50 y 249 trabajadores',
      descripcion: 'Entre 50 y 249 trabajadores',
      orden: 4,
    },
    {
      codCategoria: 'CLASIFICACIONEMP',
      categoria: 'CLASIFICACION EMPRESA',
      codLista: 'GRAN',
      lista: 'Gran empresa: 250 o más trabajadores',
      descripcion: '250 o más trabajadores',
      orden: 5,
    },
  ].map(function (x) {
    x.fechaAgregado = hoy;
    x.fechaModificado = hoy;
    x.usrAgrega = 'sistema';
    x.usrModifica = 'sistema';
    x.activo = 'S';
    return x;
  });
}

function _siacBuildListasRow_(headers, col, item, hoy) {
  var row = [];
  for (var c = 0; c < headers.length; c++) {
    row.push('');
  }
  function set(idx, val) {
    if (idx >= 0) row[idx] = val;
  }
  set(col.codCategoria, item.codCategoria);
  set(col.categoria, item.categoria || item.codCategoria);
  set(col.codLista, item.codLista);
  set(col.lista, item.lista);
  set(col.descripcion, item.descripcion || '');
  set(col.valorExtra, item.valorExtra || '');
  set(col.direccionVinculada, item.direccionVinculada || '');
  set(col.unidadId, item.unidadId || '');
  set(col.orden, item.orden != null ? item.orden : 0);
  set(col.activo, item.activo || 'S');
  set(col.sedeId, item.sedeId || '');
  set(col.fechaAgregado, item.fechaAgregado || hoy);
  set(col.fechaModificado, item.fechaModificado || hoy);
  set(col.usrAgrega, item.usrAgrega || 'sistema');
  set(col.usrModifica, item.usrModifica || 'sistema');
  return row;
}
