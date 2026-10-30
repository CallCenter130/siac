/**
 * Historial de liquidaciones Call Center (Sección Cálculo).
 * Spreadsheet: ID_FILE_CALCULO_LIQUIDACION · hojas Base y Consolidado.
 * Registro: cualquier identidad SIAC autenticada.
 * Listado / reporte: solo OWNER (ROOT).
 */

var CALCULO_LIQ_HEADERS_ = [
  'No.',
  'Actividad',
  'Empresa',
  'Genero',
  'Nombre',
  'Fecha de Ingreso',
  'Ultimo dia de trabajo',
  'Salario',
  'Monto Total',
  'Fecha de Calculo',
  'Solicitud',
  'DUI',
  'Decreto',
  'Agente',
  'Dias Servicio',
  'Indemnizacion',
  'Vacaciones',
  'Aguinaldo',
];

function calculoLiqSpreadsheetId_() {
  return String(
    (typeof getProp === 'function' && getProp('ID_FILE_CALCULO_LIQUIDACION')) || '',
  ).trim();
}

function calculoLiqAbrirSs_() {
  var id = calculoLiqSpreadsheetId_();
  if (!id) {
    throw new Error(
      'Falta ID_FILE_CALCULO_LIQUIDACION. Ejecute asegurarCalculoLiquidacionSheet() como OWNER.',
    );
  }
  return SpreadsheetApp.openById(id);
}

function calculoLiqEnsureBase_(ss) {
  var sh = ss.getSheetByName('Base');
  if (!sh) {
    sh = ss.insertSheet('Base');
  }
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, CALCULO_LIQ_HEADERS_.length).setValues([CALCULO_LIQ_HEADERS_]);
  } else {
    var first = String(sh.getRange(1, 1).getValue() || '').trim();
    if (first !== 'No.') {
      sh.insertRowBefore(1);
      sh.getRange(1, 1, 1, CALCULO_LIQ_HEADERS_.length).setValues([CALCULO_LIQ_HEADERS_]);
    }
  }
  return sh;
}

function calculoLiqEnsureConsolidado_(ss) {
  var sh = ss.getSheetByName('Consolidado');
  if (!sh) sh = ss.insertSheet('Consolidado');
  return sh;
}

/**
 * Crea (o reutiliza) el Spreadsheet de liquidaciones bajo 03_HISTORICOS y guarda el ID.
 * Ejecutar una vez desde el editor GAS como OWNER.
 */
function asegurarCalculoLiquidacionSheet() {
  var existente = calculoLiqSpreadsheetId_();
  if (existente) {
    try {
      var ss0 = SpreadsheetApp.openById(existente);
      calculoLiqEnsureBase_(ss0);
      calculoLiqEnsureConsolidado_(ss0);
      return { success: true, id: existente, created: false };
    } catch (ignoreOpen) {
      /* recrear abajo */
    }
  }
  var folderId = String(
    (typeof getProp === 'function' && (getProp('ID_FOLDER_HISTORICOS') || getProp('ID_FOLDER_ROOT'))) ||
      '',
  ).trim();
  var parent = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  var name = 'SIAC_CALCULO_LIQUIDACION';
  var it = parent.getFilesByName(name);
  var ss;
  while (it.hasNext()) {
    var f = it.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      ss = SpreadsheetApp.openById(f.getId());
      break;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(name);
    DriveApp.getFileById(ss.getId()).moveTo(parent);
  }
  calculoLiqEnsureBase_(ss);
  calculoLiqEnsureConsolidado_(ss);
  var id = ss.getId();
  if (typeof saveConfigProperty === 'function') {
    saveConfigProperty(
      'ID_FILE_CALCULO_LIQUIDACION',
      id,
      'Historial liquidaciones Call Center (hoja Base)',
    );
  } else {
    PropertiesService.getScriptProperties().setProperty('ID_FILE_CALCULO_LIQUIDACION', id);
  }
  return { success: true, id: id, created: true };
}

function calculoLiqEsOwner_(email) {
  var mail = String(email || '')
    .trim()
    .toLowerCase();
  var uid = '';
  try {
    var ident = typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
    if (ident && ident.email) mail = String(ident.email).toLowerCase();
    if (ident && ident.uid) uid = String(ident.uid);
  } catch (ignoreIdent) {}
  if (!mail) return false;
  if (uid && typeof siacPerfilRolCache_ === 'function') {
    try {
      var perfil = siacPerfilRolCache_(uid);
      var roles = (perfil && perfil.roles) || [];
      if (roles.indexOf('ROOT') !== -1) return true;
    } catch (ignorePerfil) {}
  }
  if (typeof getProp === 'function') {
    var owners = String(getProp('SIAC_OWNER_EMAILS') || getProp('OWNER_EMAILS') || '')
      .toLowerCase()
      .split(/[,;\s]+/)
      .filter(Boolean);
    if (owners.indexOf(mail) >= 0) return true;
  }
  return false;
}

function handleRegistrarCalculoLiquidacion_(body) {
  var b = body && typeof body === 'object' ? body : {};
  var ss = calculoLiqAbrirSs_();
  var sh = calculoLiqEnsureBase_(ss);
  var last = sh.getLastRow();
  var no = last <= 1 ? 1 : last;
  var fecha = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd HH:mm');
  var row = [
    no,
    String(b.actividad || ''),
    String(b.empresa || ''),
    String(b.genero || ''),
    String(b.nombre || ''),
    String(b.ingreso || ''),
    String(b.salida || ''),
    Number(b.salario) || 0,
    Number(b.montoTotal) || 0,
    fecha,
    String(b.motivo || ''),
    String(b.dui || ''),
    String(b.decreto || ''),
    String(b.agente || ''),
    Number(b.diasServicio) || 0,
    Number(b.indemnizacion) || 0,
    Number(b.vacaciones) || 0,
    Number(b.aguinaldo) || 0,
  ];
  sh.appendRow(row);
  SpreadsheetApp.flush();
  return { success: true, no: no };
}

function calculoLiqFilasBase_() {
  var ss = calculoLiqAbrirSs_();
  var sh = calculoLiqEnsureBase_(ss);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last, CALCULO_LIQ_HEADERS_.length).getValues();
  var filas = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!String(r[4] || '').trim() && !String(r[2] || '').trim()) continue;
    filas.push({
      no: Number(r[0]) || i + 1,
      actividad: String(r[1] || ''),
      empresa: String(r[2] || ''),
      genero: String(r[3] || ''),
      nombre: String(r[4] || ''),
      ingreso: String(r[5] || ''),
      salida: String(r[6] || ''),
      salario: Number(r[7]) || 0,
      montoTotal: Number(r[8]) || 0,
      fechaCalculo: String(r[9] || ''),
      motivo: String(r[10] || ''),
      dui: String(r[11] || ''),
      decreto: String(r[12] || ''),
      agente: String(r[13] || ''),
      diasServicio: Number(r[14]) || 0,
      indemnizacion: Number(r[15]) || 0,
      vacaciones: Number(r[16]) || 0,
      aguinaldo: Number(r[17]) || 0,
    });
  }
  return filas;
}

function calculoLiqFiltra_(filas, q, desde, hasta) {
  var qq = String(q || '')
    .trim()
    .toLowerCase();
  var d0 = String(desde || '').trim();
  var d1 = String(hasta || '').trim();
  return filas.filter(function (f) {
    if (qq) {
      var blob = (
        f.nombre +
        ' ' +
        f.empresa +
        ' ' +
        f.dui +
        ' ' +
        f.motivo +
        ' ' +
        f.decreto +
        ' ' +
        f.actividad
      ).toLowerCase();
      if (blob.indexOf(qq) < 0) return false;
    }
    var fc = String(f.fechaCalculo || '').slice(0, 10);
    if (d0 && fc && fc < d0) return false;
    if (d1 && fc && fc > d1) return false;
    return true;
  });
}

function handleListarCalculosLiquidacion_(body, email) {
  if (!calculoLiqEsOwner_(email)) {
    return { success: false, message: 'Solo OWNER puede consultar el historial de liquidaciones.' };
  }
  var b = body && typeof body === 'object' ? body : {};
  var filas = calculoLiqFiltra_(calculoLiqFilasBase_(), b.q, b.desde, b.hasta);
  return { success: true, filas: filas };
}

function handleReporteCalculosLiquidacion_(body, email) {
  if (!calculoLiqEsOwner_(email)) {
    return { success: false, message: 'Solo OWNER puede generar el consolidado.' };
  }
  var b = body && typeof body === 'object' ? body : {};
  var filas = calculoLiqFiltra_(calculoLiqFilasBase_(), '', b.desde, b.hasta);
  var map = {};
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    var sector = String(f.actividad || 'Sin sector').trim() || 'Sin sector';
    if (!map[sector]) {
      map[sector] = {
        sector: sector,
        hombres: 0,
        montoHombres: 0,
        mujeres: 0,
        montoMujeres: 0,
      };
    }
    var g = String(f.genero || '').toLowerCase();
    if (g.indexOf('fem') >= 0) {
      map[sector].mujeres += 1;
      map[sector].montoMujeres += Number(f.montoTotal) || 0;
    } else {
      map[sector].hombres += 1;
      map[sector].montoHombres += Number(f.montoTotal) || 0;
    }
  }
  var out = Object.keys(map)
    .sort()
    .map(function (k) {
      return map[k];
    });
  try {
    var ss = calculoLiqAbrirSs_();
    var sh = calculoLiqEnsureConsolidado_(ss);
    sh.clear();
    sh.getRange(1, 1, 1, 5).setValues([['SECTOR', 'HOMBRES', 'MONTO H', 'MUJERES', 'MONTO M']]);
    if (out.length) {
      var rows = out.map(function (r) {
        return [r.sector, r.hombres, r.montoHombres, r.mujeres, r.montoMujeres];
      });
      sh.getRange(2, 1, rows.length + 1, 5).setValues(rows);
    }
    SpreadsheetApp.flush();
  } catch (ignoreWrite) {
    /* el reporte en JSON basta */
  }
  return { success: true, filas: out };
}
