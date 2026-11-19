/**
 * SIAC — Importa las gestiones/bitácora del ATUS legado a Firestore (`gestiones`).
 * Proyecto GAS de SIAC (rootDir: gas), no el del legado.
 * Función: importarGestionesAtus
 *
 * dryRun es el modo por defecto.
 * Aplicar: importarGestionesAtus({ dryRun: false, ticket: 'SIAC-AAAA-MM-NNNN' }).
 * Contar toda la hoja sin tocar Firestore: importarGestionesAtus({ contar: true }).
 * Simulación desde fila: importarGestionesAtus({ desde: <fila> }).
 *
 * Seguridad:
 * - No escribe en la hoja de cálculo fuente (solo lectura).
 * - Idempotente: cada documento usa ID determinista `ATUS_` + rowId.
 * - Las altas usan precondición «no existe» ({ exists: false }).
 * - Si un documento ya existe se cuenta como conflicto y no se duplica.
 * - Requiere Script Lock para evitar ejecuciones concurrentes.
 * - No incluye datos personales en alertas ni bitácoras de importación.
 */

var IMPORT_GESTIONES_ATUS = {
  DEFAULT_TAB: 'Gestion',
  CURSOR: 'ATUS_GESTIONES_IMPORT_CURSOR',
  MAX_PROP: 'ATUS_GESTIONES_IMPORT_MAX_FILAS',
  DEFAULT_MAX: 200,
};

function importarGestionesAtus(opciones) {
  var opts = opciones || {};
  var dryRun = opts.dryRun !== false;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(120 * 1000)) {
    return { success: false, error: 'Otra importación de gestiones ATUS en curso' };
  }
  try {
    return _importarGestionesAtusCore_(dryRun, opts.ticket, opts);
  } finally {
    lock.releaseLock();
  }
}

/** Para el menú y editor sin argumentos: simula la siguiente ventana desde el cursor. */
function importarGestionesAtusDryRun() {
  return _importarGestionesMostrar_(importarGestionesAtus({ dryRun: true }));
}

/** Cuenta TODA la hoja (válidas, inválidas, duplicadas) sin leer ni escribir Firestore. */
function importarGestionesAtusContar() {
  return _importarGestionesMostrar_(importarGestionesAtus({ contar: true }));
}

/** Aplica la importación leyendo el ticket de la Script Property ATUS_IMPORT_TICKET. */
function importarGestionesAtusAplicar() {
  var ticket = String(getProp('ATUS_IMPORT_TICKET') || '').trim();
  return _importarGestionesMostrar_(importarGestionesAtus({ dryRun: false, ticket: ticket }));
}

function _importarGestionesMostrar_(resultado) {
  var texto = JSON.stringify(resultado);
  Logger.log('Importar gestiones ATUS: ' + texto);
  try {
    SpreadsheetApp.getUi().alert('Importar gestiones ATUS', texto, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Sin interfaz (ejecución desde editor o trigger)
  }
  return resultado;
}

function _importarGestionesAtusCore_(dryRun, ticket, opts) {
  var o = opts || {};
  var soloContar = o.contar === true;
  if (!dryRun && !_ticketSiacOk_(ticket)) {
    return { success: false, error: 'Aplicar exige ticket SIAC-AAAA-MM-NNNN' };
  }

  // Permite ID de hoja específico para gestiones o el compartido de ATUS
  var sheetId = String(getProp('ATUS_GESTION_SHEET_ID') || getProp('DBA_GESTION_ID') || getProp('ATUS_SHEET_ID') || '').trim();
  if (!sheetId) return { success: false, error: 'Falta Script Property ATUS_GESTION_SHEET_ID o ATUS_SHEET_ID' };

  var tabName = getProp('ATUS_GESTION_TAB') || IMPORT_GESTIONES_ATUS.DEFAULT_TAB;
  var ss = SpreadsheetApp.openById(sheetId);
  var sh = ss.getSheetByName(tabName);
  if (!sh) return { success: false, error: 'Hoja no encontrada: ' + tabName };

  var values = sh.getDataRange().getValues();
  if (values.length < 2) return { success: false, error: 'Hoja sin filas de datos' };

  var headers = values[0].map(function (h) {
    return String(h || '')
      .trim()
      .toUpperCase();
  });
  var col = _gestionesColIndex_(headers);
  if (col.keyAtus < 0) {
    return { success: false, error: 'Falta columna KEY_ATUS en fila 1' };
  }

  var props = PropertiesService.getScriptProperties();
  var guardado = Number(props.getProperty(IMPORT_GESTIONES_ATUS.CURSOR) || '1');
  var cursor = Number(o.desde || 0) || guardado;
  if (!cursor || cursor < 1) cursor = 1;
  var maxFilas = Number(getProp(IMPORT_GESTIONES_ATUS.MAX_PROP) || IMPORT_GESTIONES_ATUS.DEFAULT_MAX);
  if (!maxFilas || maxFilas < 1) maxFilas = IMPORT_GESTIONES_ATUS.DEFAULT_MAX;

  if (soloContar) {
    cursor = 1;
    maxFilas = values.length;
  }

  var conteo = {
    dryRun: dryRun,
    contar: soloContar,
    cursorDesde: cursor,
    cursorHasta: cursor,
    filasEnHoja: values.length - 1,
    creados: 0,
    omitidos: 0,
    clavesInvalidas: 0,
    filasInvalidas: [],
    conflictos: 0,
    duplicados: 0,
    filasDuplicadas: [],
    errores: 0,
    terminado: false,
  };

  // Pre-indexar filas por ROWID para detectar duplicados en la hoja
  var repeticionesRowId = {};
  var filasMapeadas = [];
  for (var q = 1; q < values.length; q++) {
    var itemPre = _gestionFila_(values[q], col, q + 1);
    filasMapeadas[q] = itemPre;
    if (itemPre && itemPre.docId) {
      repeticionesRowId[itemPre.docId] = (repeticionesRowId[itemPre.docId] || 0) + 1;
    }
  }

  var pendientes = [];
  var fin = cursor;
  var tomados = 0;

  for (var r = cursor; r < values.length && tomados < maxFilas; r++) {
    tomados++;
    fin = r + 1;
    var f = filasMapeadas[r];
    if (!f) {
      conteo.omitidos++;
      continue;
    }
    if (f.invalida) {
      conteo.clavesInvalidas++;
      if (conteo.filasInvalidas.length < 50) conteo.filasInvalidas.push(f.fila);
      continue;
    }
    if (repeticionesRowId[f.docId] > 1) {
      conteo.duplicados++;
      if (conteo.filasDuplicadas.length < 50) conteo.filasDuplicadas.push(f.fila);
      continue;
    }
    pendientes.push(f);
  }
  conteo.cursorHasta = fin;
  conteo.terminado = fin >= values.length;

  if (soloContar) {
    conteo.creados = pendientes.length;
    conteo.success = true;
    return conteo;
  }

  var writes = [];
  var idsEnLote = {};

  for (var i = 0; i < pendientes.length; i++) {
    var p = pendientes[i];
    var existente = siacFsGetDocument('gestiones', p.docId);
    if (!existente.success) {
      conteo.errores++;
      conteo.cursorHasta = p.fila - 1;
      conteo.terminado = false;
      break;
    }
    if (existente.data) {
      conteo.conflictos++;
    } else {
      writes.push({
        collection: 'gestiones',
        docId: p.docId,
        data: p.data,
        precondicion: { exists: false },
      });
      idsEnLote[p.docId] = true;
      conteo.creados++;
    }
  }

  if (!dryRun && writes.length) {
    var lote = siacFsBatchSetEstricto(writes);
    lote.fallidos.forEach(function (fl) {
      if (fl.code === 6) { // ALREADY_EXISTS
        if (idsEnLote[fl.docId]) {
          conteo.creados--;
          conteo.conflictos++;
        }
        return;
      }
      conteo.errores++;
    });
    if (conteo.errores > 0) conteo.terminado = false;
  }

  if (!dryRun && conteo.errores === 0) {
    props.setProperty(IMPORT_GESTIONES_ATUS.CURSOR, String(conteo.cursorHasta));
  }

  var runId = 'IMP_GES_' + Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyyMMddHHmmss');
  siacFsBatchSet([
    {
      collection: 'importRuns',
      docId: runId,
      data: {
        runId: runId,
        tipo: 'gestionesAtus',
        dryRun: dryRun,
        ticket: ticket || '',
        conteo: conteo,
        creadoEn: fmtDate(),
      },
    },
  ]);

  conteo.success = conteo.errores === 0;
  return conteo;
}

function _gestionesColIndex_(headers) {
  function idx(nombre) {
    return headers.indexOf(nombre);
  }
  return {
    keyAtus: idx('KEY_ATUS'),
    fechaReg: idx('FECHA_REG'),
    agenteReg: idx('AGENTE_REG'),
    tipoTramite: idx('TIPO_TRAMITE'),
    institucion: idx('INSTITUCION'),
    direccion: idx('DIRECCION'),
    tipoAudiencia: idx('TIPO_AUDIENCIA'),
    fechaDoc: idx('FECHA_DOC'),
    refDoc: idx('REF_DOC'),
    remitenteDoc: idx('REMITENTE_DOC'),
    destinatarioDoc: idx('DESTINATARIO_DOC'),
    asuntoDoc: idx('ASUNTO_DOC'),
    tipoDoc: idx('TIPO_DOC'),
    comentario: idx('COMENTARIO'),
    rowId: idx('ROWID'),
  };
}

function _normalizarTramiteCod_(nombre) {
  var s = String(nombre || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || 'GESTION_GENERAL';
}

function _isoFechaGestion_(fechaVal) {
  if (fechaVal instanceof Date && !isNaN(fechaVal.getTime())) {
    return Utilities.formatDate(fechaVal, 'UTC', "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'");
  }
  var s = String(fechaVal || '').trim();
  if (!s) return fmtDate();
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return d.toISOString();
  }
  return fmtDate();
}

function _gestionFila_(row, col, numeroFila) {
  var key = col.keyAtus >= 0 ? String(row[col.keyAtus] || '').trim().toUpperCase() : '';
  if (!key) return null;
  if (!_padronClaveValida_(key)) {
    return { invalida: true, fila: numeroFila };
  }

  var rawRowId = col.rowId >= 0 ? String(row[col.rowId] || '').trim() : '';
  if (!rawRowId) {
    rawRowId = 'ROW_' + numeroFila;
  }
  var docId = 'ATUS_' + rawRowId;

  var fechaIso = col.fechaReg >= 0 ? _isoFechaGestion_(row[col.fechaReg]) : fmtDate();
  var agente = col.agenteReg >= 0 ? String(row[col.agenteReg] || '').trim().toLowerCase() : '';
  if (!agente) agente = 'callcenter@mtps.gob.sv';

  var tramiteNombre = col.tipoTramite >= 0 ? String(row[col.tipoTramite] || '').trim().toUpperCase() : '';
  if (!tramiteNombre) tramiteNombre = 'GESTION GENERAL';
  var tramiteCod = _normalizarTramiteCod_(tramiteNombre);

  var proviene = col.institucion >= 0 ? String(row[col.institucion] || '').trim() : '';
  var oficinaNombre = col.direccion >= 0 ? String(row[col.direccion] || '').trim() : '';
  var tipoAudiencia = col.tipoAudiencia >= 0 ? String(row[col.tipoAudiencia] || '').trim() : '';

  var data = {
    keyAtus: key,
    tramiteCod: tramiteCod,
    tramiteNombre: tramiteNombre,
    agenteEmail: agente,
    registradoEn: fechaIso,
    legacyRowId: rawRowId,
    origen: 'ATUS',
    fuente: 'ATUS_LEGACY',
    canal: 'ATUS',
  };

  if (proviene) data.proviene = proviene;
  if (oficinaNombre) data.oficinaNombre = oficinaNombre;
  if (tipoAudiencia) {
    data.tipoAudienciaNombre = tipoAudiencia;
    data.tipoAudienciaCod = _normalizarTramiteCod_(tipoAudiencia);
  }

  if (col.fechaDoc >= 0 && row[col.fechaDoc]) data.fechaDocumento = String(row[col.fechaDoc]).trim();
  if (col.refDoc >= 0 && row[col.refDoc]) data.referenciaDocumento = String(row[col.refDoc]).trim();
  if (col.remitenteDoc >= 0 && row[col.remitenteDoc]) data.remitente = String(row[col.remitenteDoc]).trim();
  if (col.destinatarioDoc >= 0 && row[col.destinatarioDoc]) data.destinatario = String(row[col.destinatarioDoc]).trim();
  if (col.asuntoDoc >= 0 && row[col.asuntoDoc]) data.asunto = String(row[col.asuntoDoc]).trim();
  if (col.tipoDoc >= 0 && row[col.tipoDoc]) data.tipoCorrespondenciaNombre = String(row[col.tipoDoc]).trim();

  var comentario = col.comentario >= 0 ? String(row[col.comentario] || '').trim() : '';
  if (comentario) data.comentario = comentario;

  return {
    keyAtus: key,
    docId: docId,
    fila: numeroFila,
    data: data,
  };
}
