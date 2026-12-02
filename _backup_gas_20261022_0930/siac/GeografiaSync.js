/**
 * SIAC — Geografía SV (reforma 2023): hoja GEOGRAFIA + listas DEPARTAMENTO/MUNICIPIO/DISTRITO
 * + Firestore geografia/* (lat/lng para Looker / BI).
 *
 * Datos: GeografiaData.js → siacGeografiaSeedRows_()
 * Menú: SIAC → Cargar geografía SV (distritos) → Firestore
 *
 * Coordenadas: centroides departamentales aproximados (enriquecer con CNR GeoJSON cuando exista).
 */

var GEOGRAFIA_HOJA = 'GEOGRAFIA';
var GEOGRAFIA_HEADERS = [
  'id',
  'tipo',
  'distrito',
  'municipio',
  'departamento',
  'latitud',
  'longitud',
  'activo',
  'label',
  'regionIso',
];

function seedGeografiaSvUi() {
  var res = seedGeografiaSv();
  try {
    var ui = SpreadsheetApp.getUi();
    if (res.success) {
      ui.alert(
        'Geografía SV',
        'Hoja GEOGRAFIA: ' +
          res.geoRows +
          ' filas.\nListas: +' +
          res.listasAdded +
          ' / ~' +
          res.listasUpdated +
          '.\nFirestore geografia: ' +
          (res.geoPublish && res.geoPublish.upserted) +
          '\nListas version=' +
          (res.listasPublish && res.listasPublish.version),
        ui.ButtonSet.OK
      );
    } else {
      ui.alert('Error', res.error || 'Fallo al cargar geografía', ui.ButtonSet.OK);
    }
  } catch (e) {
    Logger.log(JSON.stringify(res));
  }
  return res;
}

/**
 * Reescribe hoja GEOGRAFIA, upsert listas DEPARTAMENTO/MUNICIPIO/DISTRITO,
 * publica geografia/* y listasMaestras.
 */
function seedGeografiaSv() {
  try {
    if (typeof siacGeografiaSeedRows_ !== 'function') {
      return { success: false, error: 'Falta GeografiaData.js (siacGeografiaSeedRows_)' };
    }

    var sheetId = getProp('ID_FILE_LISTAS');
    if (!sheetId) {
      return { success: false, error: 'Falta ID_FILE_LISTAS — syncConfigFromSheet()' };
    }

    var rows = siacGeografiaSeedRows_();
    if (!rows || !rows.length) {
      return { success: false, error: 'siacGeografiaSeedRows_() vacío' };
    }

    var ss = SpreadsheetApp.openById(sheetId);
    var shGeo = ss.getSheetByName(GEOGRAFIA_HOJA);
    if (!shGeo) {
      shGeo = ss.insertSheet(GEOGRAFIA_HOJA);
    } else {
      shGeo.clearContents();
    }

    var matrix = [GEOGRAFIA_HEADERS.slice()];
    for (var i = 0; i < rows.length; i++) {
      var g = rows[i];
      var regionIso =
        g.regionIso ||
        (typeof regionIsoDeDepartamento_ === 'function'
          ? regionIsoDeDepartamento_(g.departamento || '')
          : '');
      matrix.push([
        g.id || '',
        g.tipo || '',
        g.distrito || '',
        g.municipio || '',
        g.departamento || '',
        g.latitud != null ? g.latitud : '',
        g.longitud != null ? g.longitud : '',
        g.activo || 'S',
        g.label || '',
        regionIso || '',
      ]);
    }
    shGeo.getRange(1, 1, matrix.length, GEOGRAFIA_HEADERS.length).setValues(matrix);
    SpreadsheetApp.flush();

    var listasRes = _siacUpsertListasGeografia_(ss, rows);
    if (!listasRes.success) {
      return {
        success: false,
        error: listasRes.error,
        geoRows: rows.length,
      };
    }

    var geoPublish = publicarGeografia();
    if (!geoPublish || !geoPublish.success) {
      return {
        success: false,
        error:
          'GEOGRAFIA en Sheet OK, pero publicar geografia falló: ' +
          ((geoPublish && geoPublish.error) || 'desconocido'),
        geoRows: rows.length,
        listasAdded: listasRes.added,
        listasUpdated: listasRes.updated,
        geoPublish: geoPublish,
      };
    }

    var listasPublish = publicarListasMaestras();
    if (!listasPublish || !listasPublish.success) {
      return {
        success: false,
        error:
          'Geografía publicada, pero listas falló: ' +
          ((listasPublish && listasPublish.error) || 'desconocido'),
        geoRows: rows.length,
        listasAdded: listasRes.added,
        listasUpdated: listasRes.updated,
        geoPublish: geoPublish,
        listasPublish: listasPublish,
      };
    }

    try {
      logAction(
        'AUDIT',
        'seedGeografiaSv',
        'geo=' +
          rows.length +
          ' listas+=' +
          listasRes.added +
          ' ~' +
          listasRes.updated +
          ' version=' +
          listasPublish.version
      );
    } catch (eLog) {}

    return {
      success: true,
      geoRows: rows.length,
      listasAdded: listasRes.added,
      listasUpdated: listasRes.updated,
      geoPublish: geoPublish,
      listasPublish: listasPublish,
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Sheet GEOGRAFIA → Firestore geografia/{id}
 * @returns {{ success: boolean, upserted?: number, error?: string }}
 */
function publicarGeografia() {
  try {
    var sheetId = getProp('ID_FILE_LISTAS');
    if (!sheetId) {
      return { success: false, error: 'Falta ID_FILE_LISTAS' };
    }
    var ss = SpreadsheetApp.openById(sheetId);
    var sh = ss.getSheetByName(GEOGRAFIA_HOJA);
    if (!sh) return { success: false, error: 'Hoja no encontrada: ' + GEOGRAFIA_HOJA };

    var values = sh.getDataRange().getValues();
    if (values.length < 2) {
      return { success: false, error: 'GEOGRAFIA sin filas' };
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim().toLowerCase();
    });
    var col = {
      id: headers.indexOf('id'),
      tipo: headers.indexOf('tipo'),
      distrito: headers.indexOf('distrito'),
      municipio: headers.indexOf('municipio'),
      departamento: headers.indexOf('departamento'),
      latitud: headers.indexOf('latitud'),
      longitud: headers.indexOf('longitud'),
      activo: headers.indexOf('activo'),
      label: headers.indexOf('label'),
      regioniso: headers.indexOf('regioniso'),
    };
    if (col.id < 0 || col.tipo < 0) {
      return { success: false, error: 'Faltan columnas id / tipo en GEOGRAFIA' };
    }

    var writes = [];
    var seen = {};
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var id = String(row[col.id] || '').trim();
      if (!id || seen[id]) continue;
      seen[id] = true;

      var activoRaw = col.activo >= 0 ? String(row[col.activo] || '').trim().toUpperCase() : 'S';
      var activo = activoRaw === 'S' || activoRaw === 'SI' || activoRaw === 'TRUE' || activoRaw === '1';

      var lat =
        col.latitud >= 0 && row[col.latitud] !== '' && row[col.latitud] != null
          ? Number(row[col.latitud])
          : null;
      var lng =
        col.longitud >= 0 && row[col.longitud] !== '' && row[col.longitud] != null
          ? Number(row[col.longitud])
          : null;

      var departamento =
        col.departamento >= 0 ? String(row[col.departamento] || '').trim() : '';
      var regionIso =
        col.regioniso >= 0 ? String(row[col.regioniso] || '').trim().toUpperCase() : '';
      if (!regionIso && typeof regionIsoDeDepartamento_ === 'function') {
        regionIso = regionIsoDeDepartamento_(departamento);
      }

      writes.push({
        collection: 'geografia',
        docId: id.substring(0, 1500),
        data: {
          id: id,
          tipo: col.tipo >= 0 ? String(row[col.tipo] || '').trim().toUpperCase() : '',
          distrito: col.distrito >= 0 ? String(row[col.distrito] || '').trim() : '',
          municipio: col.municipio >= 0 ? String(row[col.municipio] || '').trim() : '',
          departamento: departamento,
          latitud: lat,
          longitud: lng,
          activo: activo,
          label: col.label >= 0 ? String(row[col.label] || '').trim() : '',
          regionIso: regionIso || '',
          publishedAt: new Date().toISOString(),
        },
      });
    }

    if (!writes.length) {
      return { success: false, error: 'No hay filas válidas en GEOGRAFIA' };
    }

    var batch = siacFsBatchSet(writes);
    if (!batch.success) {
      return { success: false, error: 'batchWrite geografia falló' };
    }

    var email = '';
    try {
      email = Session.getActiveUser().getEmail() || '';
    } catch (eMail) {}

    siacFsBatchSet([
      {
        collection: 'geografiaMeta',
        docId: 'config',
        data: {
          publishedAt: new Date().toISOString(),
          publishedBy: email,
          sheetId: sheetId,
          count: writes.length,
          note: 'Publicado desde GAS publicarGeografia — coords aproximadas (centroide depto)',
        },
      },
    ]);

    var out = { success: true, upserted: writes.length };
    Logger.log(JSON.stringify(out));
    return out;
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function _siacUpsertListasGeografia_(ss, geoRows) {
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
      error: 'Faltan columnas codCategoria / codLista / lista en LISTAS_MAESTRAS',
    };
  }

  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var seed = _siacGeoRowsToListas_(geoRows, hoy);
  var indexByKey = {};
  for (var r = 1; r < values.length; r++) {
    var cat = String(values[r][col.codCategoria] || '')
      .trim()
      .toUpperCase();
    var cod = String(values[r][col.codLista] || '')
      .trim()
      .toUpperCase();
    if (!cat || !cod) continue;
    indexByKey[cat + '_' + cod] = r + 1;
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
  return { success: true, added: added, updated: updated };
}

function _siacGeoRowsToListas_(geoRows, hoy) {
  var out = [];
  var ordenDep = 0;
  var ordenMun = 0;
  var ordenDis = 0;

  for (var i = 0; i < geoRows.length; i++) {
    var g = geoRows[i];
    var tipo = String(g.tipo || '').toUpperCase();
    var lat = g.latitud != null ? String(g.latitud) : '';
    var lng = g.longitud != null ? String(g.longitud) : '';

    if (tipo === 'DEPARTAMENTO') {
      ordenDep++;
      var regionIso =
        g.regionIso ||
        (typeof regionIsoDeDepartamento_ === 'function'
          ? regionIsoDeDepartamento_(g.departamento || '')
          : '');
      out.push({
        codCategoria: 'DEPARTAMENTO',
        categoria: 'DEPARTAMENTO',
        codLista: String(g.id || '').replace(/^DEP-/, ''),
        lista: g.departamento || g.label,
        descripcion: g.departamento || '',
        // lat|lng|Region ISO Code (ISO 3166-2:SV)
        valorExtra: lat + '|' + lng + (regionIso ? '|' + regionIso : ''),
        orden: ordenDep,
        activo: 'S',
        fechaAgregado: hoy,
        fechaModificado: hoy,
        usrAgrega: 'sistema',
        usrModifica: 'sistema',
      });
    } else if (tipo === 'MUNICIPIO') {
      ordenMun++;
      out.push({
        codCategoria: 'MUNICIPIO',
        categoria: 'MUNICIPIO',
        codLista: String(g.id || '').replace(/^MUN-/, ''),
        lista: g.municipio || g.label,
        descripcion: g.departamento || '',
        valorExtra: (g.departamento || '') + '|' + lat + '|' + lng,
        orden: ordenMun,
        activo: 'S',
        fechaAgregado: hoy,
        fechaModificado: hoy,
        usrAgrega: 'sistema',
        usrModifica: 'sistema',
      });
    } else if (tipo === 'DISTRITO') {
      ordenDis++;
      out.push({
        codCategoria: 'DISTRITO',
        categoria: 'DISTRITO',
        codLista: String(g.id || '').replace(/^DIS-/, ''),
        lista: g.label || g.distrito,
        descripcion: g.distrito || '',
        valorExtra:
          (g.municipio || '') + '|' + (g.departamento || '') + '|' + lat + '|' + lng,
        orden: ordenDis,
        activo: 'S',
        fechaAgregado: hoy,
        fechaModificado: hoy,
        usrAgrega: 'sistema',
        usrModifica: 'sistema',
      });
    }
  }
  return out;
}
