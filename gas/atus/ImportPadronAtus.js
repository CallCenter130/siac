/**
 * SIAC — Importa el padrón ATUS (solo lectura de la hoja) a Firestore.
 * Proyecto GAS de SIAC, no el del legado.
 * Función: importarPadronAtus
 *
 * dryRun es el modo por defecto. Aplicar: importarPadronAtus({ dryRun: false, ticket: 'SIAC-AAAA-MM-NNNN' }).
 * Contar toda la hoja sin tocar Firestore: importarPadronAtus({ contar: true }).
 * Ventana de simulación: importarPadronAtus({ desde: <fila> }) (el dryRun no mueve el cursor).
 * No escribe la hoja. No elige un KEY_ATUS duplicado: una clave repetida en CUALQUIER parte
 * de la hoja se omite y se reporta (solo números de fila, nunca contenido).
 * La clave debe ser DUI-######### o RES-/DCA-/PAS- + 5 a 20 alfanuméricos, y coincidir con tipo y número.
 * Las altas usan precondición «no existe» y se revisa el estado de cada escritura.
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
    return _importarPadronAtusCore_(dryRun, opts.ticket, opts);
  } finally {
    lock.releaseLock();
  }
}

/** Para el menú y el editor, que no pasan argumentos. Simula una ventana desde el cursor guardado. */
function importarPadronAtusDryRun() {
  return _importarMostrar_(importarPadronAtus({ dryRun: true }));
}

/** Cuenta TODA la hoja (válidas, inválidas, duplicadas) sin leer ni escribir Firestore. */
function importarPadronAtusContar() {
  return _importarMostrar_(importarPadronAtus({ contar: true }));
}

/** Aplica la importación. El ticket sale de la Script Property ATUS_IMPORT_TICKET, no del código. */
function importarPadronAtusAplicar() {
  var ticket = String(getProp('ATUS_IMPORT_TICKET') || '').trim();
  return _importarMostrar_(importarPadronAtus({ dryRun: false, ticket: ticket }));
}

/** El menú descarta el valor devuelto: se deja en el log y en un aviso (solo conteos, sin datos personales). */
function _importarMostrar_(resultado) {
  var texto = JSON.stringify(resultado);
  Logger.log('Importar padrón ATUS: ' + texto);
  try {
    SpreadsheetApp.getUi().alert('Importar padrón ATUS', texto, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Sin interfaz (ejecución desde el editor o un trigger).
  }
  return resultado;
}

function _importarPadronAtusCore_(dryRun, ticket, opts) {
  var o = opts || {};
  var soloContar = o.contar === true;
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
  var guardado = Number(props.getProperty(IMPORT_PADRON_ATUS.CURSOR) || '1');
  var cursor = Number(o.desde || 0) || guardado;
  if (!cursor || cursor < 1) cursor = 1;
  var maxFilas = Number(getProp(IMPORT_PADRON_ATUS.MAX_PROP) || '200');
  if (!maxFilas || maxFilas < 1) maxFilas = 200;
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

  // Una clave repetida en cualquier parte de la hoja es duplicada, no solo dentro de la ventana.
  var repeticiones = {};
  var filasPorClave = [];
  for (var q = 1; q < values.length; q++) {
    var previa = _padronFila_(values[q], col, q + 1);
    filasPorClave[q] = previa;
    if (previa && !previa.invalida) {
      repeticiones[previa.keyAtus] = (repeticiones[previa.keyAtus] || 0) + 1;
    }
  }

  var pendientes = [];
  var fin = cursor;
  var tomados = 0;

  for (var r = cursor; r < values.length && tomados < maxFilas; r++) {
    tomados++;
    fin = r + 1;
    var fila = filasPorClave[r];
    if (!fila) {
      conteo.omitidos++;
      continue;
    }
    if (fila.invalida) {
      conteo.clavesInvalidas++;
      if (conteo.filasInvalidas.length < 50) conteo.filasInvalidas.push(fila.fila);
      continue;
    }
    if (repeticiones[fila.keyAtus] > 1) {
      conteo.duplicados++;
      if (conteo.filasDuplicadas.length < 50) conteo.filasDuplicadas.push(fila.fila);
      continue;
    }
    pendientes.push(fila);
  }
  conteo.cursorHasta = fin;
  conteo.terminado = fin >= values.length;

  if (soloContar) {
    conteo.creados = pendientes.length;
    conteo.success = true;
    return conteo;
  }

  var writes = [];
  var fichasEnLote = {};
  for (var i = 0; i < pendientes.length; i++) {
    var item = pendientes[i];
    var legacy = siacFsGetDocument('ciudadanosLegacy', item.keyAtus);
    var padron = siacFsGetDocument('ciudadanos', item.keyAtus);
    if (!legacy.success || !padron.success) {
      conteo.errores++;
      conteo.cursorHasta = item.fila - 1;
      conteo.terminado = false;
      break;
    }
    if (!legacy.data) {
      writes.push({
        collection: 'ciudadanosLegacy',
        docId: item.keyAtus,
        data: item.legacy,
        precondicion: { exists: false },
      });
    }
    if (padron.data) {
      conteo.conflictos++;
    } else {
      writes.push({
        collection: 'ciudadanos',
        docId: item.keyAtus,
        data: item.ficha,
        precondicion: { exists: false },
      });
      fichasEnLote[item.keyAtus] = true;
      conteo.creados++;
    }
  }

  if (!dryRun && writes.length) {
    var lote = siacFsBatchSetEstricto(writes);
    lote.fallidos.forEach(function (f) {
      // 6 = ALREADY_EXISTS: alguien creó el documento entre la lectura y la escritura.
      if (f.code === 6) {
        if (f.collection === 'ciudadanos' && fichasEnLote[f.docId]) {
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
        clavesInvalidas: conteo.clavesInvalidas,
        filasInvalidas: conteo.filasInvalidas,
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

/**
 * Clave admitida: DUI-######### o RES-/DCA-/PAS- + 5 a 20 alfanuméricos. Función pura.
 * El tipo y el número separados (si vienen) deben coincidir con la clave.
 */
function _padronClaveValida_(key, tipo, docNorm) {
  var m = /^(DUI-\d{9}|(?:RES|DCA|PAS)-[A-Z0-9]{5,20})$/.exec(String(key || ''));
  if (!m) return false;
  var prefijo = key.slice(0, key.indexOf('-') + 1);
  var numero = key.slice(key.indexOf('-') + 1);
  if (tipo && tipo !== prefijo) return false;
  if (docNorm && docNorm !== numero) return false;
  return true;
}

function _padronFila_(row, col, numeroFila) {
  var tipo = col.tipo >= 0 ? String(row[col.tipo] || '').trim().toUpperCase() : '';
  if (tipo && tipo.slice(-1) !== '-') tipo = tipo + '-';
  var docNorm = col.id >= 0 ? String(row[col.id] || '').trim().toUpperCase() : '';
  var key = col.keyAtus >= 0 ? String(row[col.keyAtus] || '').trim().toUpperCase() : '';
  if (!key && tipo && docNorm) key = tipo + docNorm;
  if (!key) return null;
  var nombres = col.nombre >= 0 ? String(row[col.nombre] || '').trim().toUpperCase() : '';
  var apellidos = col.apellido >= 0 ? String(row[col.apellido] || '').trim().toUpperCase() : '';
  if (!nombres || !apellidos) return null;
  if (!_padronClaveValida_(key, tipo, docNorm)) return { invalida: true, fila: numeroFila };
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
