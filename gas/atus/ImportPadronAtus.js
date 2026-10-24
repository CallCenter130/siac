/**
 * SIAC — Importa el padrón ATUS (solo lectura de la hoja) a Firestore.
 * Proyecto GAS de SIAC, no el del legado.
 * Función: importarPadronAtus
 *
 * dryRun es el modo por defecto. Aplicar: importarPadronAtus({ dryRun: false, ticket: 'SIAC-AAAA-MM-NNNN' }).
 * No escribe la hoja. No elige un KEY_ATUS duplicado.
 * La importación histórica de gestiones queda para después del lunes (id ATUS_ + ROWID).
 */

var IMPORT_PADRON_ATUS = {
  DEFAULT_TAB: 'dba_DATOS_USUARIO',
  CURSOR: 'ATUS_IMPORT_CURSOR',
  MAX_PROP: 'ATUS_IMPORT_MAX_FILAS',
};

function importarPadronAtus(opciones) {
  var opts = opciones || {};
  var dryRun = opts.dryRun !== false;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(120 * 1000)) {
    return { success: false, error: 'Otra importación ATUS en curso' };
  }
  try {
    return _importarPadronAtusCore_(dryRun, opts.ticket);
  } finally {
    lock.releaseLock();
  }
}

function _importarPadronAtusCore_(dryRun, ticket) {
  if (!dryRun && !_ticketSiacOk_(ticket)) {
    return { success: false, error: 'Aplicar exige ticket SIAC-AAAA-MM-NNNN' };
  }
  var sheetId = String(getProp('ATUS_SHEET_ID') || '').trim();
  if (!sheetId) return { success: false, error: 'Falta Script Property ATUS_SHEET_ID' };
  var tabName = getProp('ATUS_SHEET_TAB') || IMPORT_PADRON_ATUS.DEFAULT_TAB;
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
  var col = _padronColIndex_(headers);
  if (col.keyAtus < 0 && (col.tipo < 0 || col.id < 0)) {
    return { success: false, error: 'Falta KEY_ATUS o tipo + número' };
  }

  var props = PropertiesService.getScriptProperties();
  var cursor = Number(props.getProperty(IMPORT_PADRON_ATUS.CURSOR) || '1');
  if (!cursor || cursor < 1) cursor = 1;
  var maxFilas = Number(getProp(IMPORT_PADRON_ATUS.MAX_PROP) || '200');
  if (!maxFilas || maxFilas < 1) maxFilas = 200;

  var conteo = {
    dryRun: dryRun,
    cursorDesde: cursor,
    cursorHasta: cursor,
    creados: 0,
    omitidos: 0,
    conflictos: 0,
    duplicados: 0,
    filasDuplicadas: [],
    errores: 0,
  };
  var vistos = {};
  var pendientes = [];
  var fin = cursor;
  var tomados = 0;

  for (var r = cursor; r < values.length && tomados < maxFilas; r++) {
    tomados++;
    fin = r + 1;
    var fila = _padronFila_(values[r], col, r + 1);
    if (!fila) {
      conteo.omitidos++;
      continue;
    }
    if (vistos[fila.keyAtus]) {
      conteo.duplicados++;
      if (conteo.filasDuplicadas.length < 50) conteo.filasDuplicadas.push(fila.fila);
      pendientes = pendientes.filter(function (p) {
        return p.keyAtus !== fila.keyAtus;
      });
      continue;
    }
    vistos[fila.keyAtus] = fila.fila;
    pendientes.push(fila);
  }
  conteo.cursorHasta = fin;

  var writes = [];
  for (var i = 0; i < pendientes.length; i++) {
    var item = pendientes[i];
    if (vistos[item.keyAtus] !== item.fila) {
      conteo.duplicados++;
      continue;
    }
    var legacy = siacFsGetDocument('ciudadanosLegacy', item.keyAtus);
    var padron = siacFsGetDocument('ciudadanos', item.keyAtus);
    if (!legacy.success || !padron.success) {
      conteo.errores++;
      conteo.cursorHasta = item.fila - 1;
      break;
    }
    if (!legacy.data) {
      writes.push({
        collection: 'ciudadanosLegacy',
        docId: item.keyAtus,
        data: item.legacy,
      });
    }
    if (padron.data) {
      conteo.conflictos++;
    } else {
      writes.push({ collection: 'ciudadanos', docId: item.keyAtus, data: item.ficha });
      conteo.creados++;
    }
  }

  if (!dryRun && writes.length) siacFsBatchSet(writes);
  if (!dryRun && conteo.errores === 0) {
    props.setProperty(IMPORT_PADRON_ATUS.CURSOR, String(conteo.cursorHasta));
  }

  var runId = 'IMP_' + Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyyMMddHHmmss');
  siacFsBatchSet([
    {
      collection: 'importRuns',
      docId: runId,
      data: {
        runId: runId,
        dryRun: dryRun,
        creados: conteo.creados,
        omitidos: conteo.omitidos,
        conflictos: conteo.conflictos,
        duplicados: conteo.duplicados,
        filasDuplicadas: conteo.filasDuplicadas,
        errores: conteo.errores,
        cursorDesde: conteo.cursorDesde,
        cursorHasta: conteo.cursorHasta,
        ticket: dryRun ? '' : String(ticket),
        origen: 'GAS',
        generadoEn: fmtDate(),
      },
    },
  ]);
  conteo.runId = runId;
  conteo.success = conteo.errores === 0;
  return conteo;
}

function _padronFila_(row, col, numeroFila) {
  var tipo = col.tipo >= 0 ? String(row[col.tipo] || '').trim().toUpperCase() : '';
  if (tipo && tipo.slice(-1) !== '-') tipo = tipo + '-';
  var docNorm = col.id >= 0 ? String(row[col.id] || '').trim().toUpperCase() : '';
  var key = col.keyAtus >= 0 ? String(row[col.keyAtus] || '').trim().toUpperCase() : '';
  if (!key && tipo && docNorm) key = tipo + docNorm;
  if (!key || key.indexOf('/') !== -1) return null;
  var nombres = col.nombre >= 0 ? String(row[col.nombre] || '').trim().toUpperCase() : '';
  var apellidos = col.apellido >= 0 ? String(row[col.apellido] || '').trim().toUpperCase() : '';
  if (!nombres || !apellidos) return null;
  var sexo = _padronMapaSexo_(col.sexo >= 0 ? row[col.sexo] : '');
  var caracteristica = _padronMapaCaracteristica_(col.caracteristica >= 0 ? row[col.caracteristica] : '');
  var paisId = col.pais >= 0 ? String(row[col.pais] || '').trim().toUpperCase() : '';
  var ahora = fmtDate();
  var ficha = {
    keyAtus: key,
    tipoDoc: tipo || key.slice(0, 4),
    docNorm: docNorm,
    nombres: nombres,
    apellidos: apellidos,
    nombreCompleto: (nombres + ' ' + apellidos).trim(),
    origen: 'ATUS_LEGACY',
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
  };
  if (sexo) ficha.sexo = sexo;
  if (caracteristica) ficha.caracteristica = caracteristica;
  if (paisId) ficha.paisId = paisId;
  return {
    keyAtus: key,
    fila: numeroFila,
    ficha: ficha,
    legacy: {
      keyAtus: key,
      tipoDoc: ficha.tipoDoc,
      docNorm: docNorm,
      nombres: nombres,
      apellidos: apellidos,
      sexo: sexo || '',
      caracteristica: caracteristica || '',
      paisId: paisId || '',
      fila: numeroFila,
      importadoEn: ahora,
    },
  };
}

function _padronMapaSexo_(raw) {
  var v = String(raw || '')
    .trim()
    .toUpperCase();
  if (v === 'MASCULINO' || v === 'H' || v === 'HOMBRE') return 'H';
  if (v === 'FEMENINO' || v === 'MUJER') return 'M';
  return '';
}

function _padronMapaCaracteristica_(raw) {
  var v = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  var mapa = {
    NINGUNA: 'NINGUNA',
    DISC: 'DISC',
    DISCAPACIDAD: 'DISC',
    MEMB: 'MEMB',
    EMBARAZO: 'MEMB',
    MLACT: 'MLACT',
    LACTANTE: 'MLACT',
    'MADRE LACTANTE': 'MLACT',
    AMAY: 'AMAY',
    'ADULTO MAYOR': 'AMAY',
    ECRON: 'ECRON',
    'ENFERMEDAD CRONICA': 'ECRON',
    SINDI: 'SINDI',
    SINDICALISTA: 'SINDI',
    ADOLE: 'ADOLE',
    ADOLESCENTE: 'ADOLE',
    LGBTQI: 'LGBTQI',
    LGBTQ: 'LGBTQI',
  };
  return mapa[v] || '';
}

function _padronColIndex_(headers) {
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
    pais: idx('PAIS_ID'),
    nombre: idxAny(['NOMBRE', 'NOMBRE_USUARIO']),
    apellido: idxAny(['APELLIDO', 'APELLIDO_USUARIO']),
    sexo: idx('SEXO'),
    caracteristica: idx('CARACTERISTICA'),
  };
}

function _ticketSiacOk_(ticket) {
  return /^SIAC-[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{4}$/.test(String(ticket || '').trim());
}
