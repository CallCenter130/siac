/**
 * SIAC — Export turnos del día → Drive 07_EXPORT_BQ (BigQuery fact_turnos_siac)
 * Cruce con ATUS: ciudadano_key_atus (= ciudadanoKeyAtus en Firestore)
 *
 * Requiere: FIREBASE_SA_JSON · ID_FOLDER_EXPORT_BQ (CONFIG / Properties)
 * @see infra/bigquery/README.md
 * @see docs/29-standby-citas-carga-atus-bigquery.md §16.2
 */

/**
 * @param {string=} fechaYmd  YYYY-MM-DD America/El_Salvador; default = hoy
 * @returns {{ ok: boolean, fileId?: string, fileName?: string, rows?: number, message: string }}
 */
function exportFactTurnosSiacDia(fechaYmd) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    return { ok: false, message: 'Otro export de turnos en curso' };
  }
  try {
    return _exportFactTurnosSiacDiaCore_(fechaYmd);
  } finally {
    lock.releaseLock();
  }
}

function _exportFactTurnosSiacDiaCore_(fechaYmd) {
  var fecha =
    fechaYmd ||
    Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var folderId = String(getProp('ID_FOLDER_EXPORT_BQ') || '').trim();
  if (!folderId) {
    return {
      ok: false,
      message: 'Falta ID_FOLDER_EXPORT_BQ — ejecuta bootstrap o syncConfigFromSheet',
    };
  }

  var docs;
  var truncated = false;
  try {
    var queryResult = _siacFsQueryTurnosPorFecha_(fecha);
    docs = queryResult.docs;
    truncated = queryResult.truncated;
  } catch (err) {
    return { ok: false, message: 'Firestore: ' + (err && err.message ? err.message : err) };
  }

  var header = [
    'turno_id',
    'fecha',
    'sede_id',
    'cola_id',
    'servicio_id',
    'codigo',
    'estado',
    'prioridad',
    'requiere_registro',
    'dui_verificado',
    'ciudadano_key_atus',
    'ciudadano_tipo_doc',
    'ciudadano_doc_norm',
    'ciudadano_dui',
    'ciudadano_nombre',
    'cola_destino_id',
    'servicio_destino_id',
    'origen_llegada',
    'tomado_at',
    'llamado_at',
    'inicio_atencion_at',
    'fin_atencion_at',
    'veces_llamado',
    'reencolados',
    'exportado_en',
  ];

  var exportadoEn = new Date().toISOString();
  var rows = [header];

  for (var i = 0; i < docs.length; i++) {
    var t = docs[i];
    rows.push([
      t.turnoId || '',
      t.fecha || fecha,
      t.sedeId || '',
      t.colaId || '',
      t.servicioId || '',
      t.codigo || '',
      t.estado || '',
      t.prioridad === true ? 'true' : 'false',
      t.requiereRegistro === true ? 'true' : 'false',
      t.duiVerificado === true ? 'true' : t.duiVerificado === false ? 'false' : '',
      t.ciudadanoKeyAtus || '',
      t.ciudadanoTipoDoc || '',
      t.ciudadanoDocNorm || '',
      t.ciudadanoDui || '',
      t.ciudadanoNombre || '',
      t.colaDestinoId || '',
      t.servicioDestinoId || '',
      t.origenLlegada || '',
      t.tomadoAt || '',
      t.llamadoAt || '',
      t.inicioAtencionAt || '',
      t.finAtencionAt || '',
      t.vecesLlamado != null ? String(t.vecesLlamado) : '0',
      t.reencolados != null ? String(t.reencolados) : '0',
      exportadoEn,
    ]);
  }

  var fileName = 'siac_fact_turnos_' + fecha + '.csv';
  var csv = _siacBqToCsv(rows);

  var folder;
  try {
    folder = DriveApp.getFolderById(folderId);
  } catch (e) {
    return { ok: false, message: 'No se abrió carpeta EXPORT_BQ: ' + e.message };
  }

  var existing = folder.getFilesByName(fileName);
  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }
  var file = folder.createFile(Utilities.newBlob(csv, 'text/csv', fileName));

  return {
    ok: true,
    fileId: file.getId(),
    fileName: fileName,
    rows: docs.length,
    truncated: truncated,
    message:
      'Export OK: ' +
      docs.length +
      ' turnos → ' +
      fileName +
      (truncated ? ' (ADVERTENCIA: hay más turnos; aumentar paginación)' : ''),
  };
}

function _siacFsQueryTurnosPorFecha_(fecha) {
  var url =
    'https://firestore.googleapis.com/v1/projects/' +
    _siacFsProjectId() +
    '/databases/' +
    _siacFsDatabaseId() +
    '/documents:runQuery';

  var pageSize = 2000;
  var out = [];
  var truncated = false;
  var startAfter = null;

  while (true) {
    var body = {
      structuredQuery: {
        from: [{ collectionId: 'turnos' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'fecha' },
            op: 'EQUAL',
            value: { stringValue: fecha },
          },
        },
        orderBy: [{ field: { fieldPath: 'secuencia' }, direction: 'ASCENDING' }],
        limit: pageSize,
      },
    };
    if (startAfter) {
      body.structuredQuery.startAt = {
        values: [{ stringValue: startAfter }],
        before: false,
      };
    }

    var parsed = _siacFsFetch_(url, { method: 'post', payload: body });
    if (!parsed || !parsed.length) break;

    var pageCount = 0;
    for (var i = 0; i < parsed.length; i++) {
      var item = parsed[i];
      if (!item.document || !item.document.fields) continue;
      pageCount++;
      var data = _siacFsFromFields_(item.document.fields);
      var name = String(item.document.name || '');
      var id = name.split('/').pop();
      if (!data.turnoId) data.turnoId = id;
      out.push(data);
      startAfter = data.codigo || id;
    }

    if (pageCount < pageSize) break;
    if (out.length >= 20000) {
      truncated = true;
      break;
    }
  }

  if (out.length >= 20000) truncated = true;
  return { docs: out, truncated: truncated };
}

function _siacBqToCsv(rows) {
  return rows
    .map(function (cols) {
      return cols
        .map(function (cell) {
          var s = cell === null || cell === undefined ? '' : String(cell);
          if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
          return s;
        })
        .join(',');
    })
    .join('\n');
}
