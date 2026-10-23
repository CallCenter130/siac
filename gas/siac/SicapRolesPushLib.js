/**
 * Lógica pura del push de roles hacia SICAP. Sin servicios de Apps Script.
 * // SIAC-2026-10-0001
 */

var ROLES_PUSH_BLANCOS_ = ['AGENTE_CC', 'AUDITOR', 'CORREO_CC', 'JEFE_CC', 'SUPERVISOR_CC'];
var ROLES_PUSH_PROHIBIDOS_ = ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'];

function rolesPushNormalizar_(roles) {
  var vistos = {};
  var out = [];
  var i;
  for (i = 0; i < (roles || []).length; i++) {
    var rol = String(roles[i] || '');
    if (ROLES_PUSH_BLANCOS_.indexOf(rol) === -1) continue;
    if (vistos[rol]) continue;
    vistos[rol] = true;
    out.push(rol);
  }
  out.sort();
  return out;
}

function sedesPushNormalizar_(sedeIds) {
  var vistos = {};
  var out = [];
  var i;
  for (i = 0; i < (sedeIds || []).length; i++) {
    var sede = String(sedeIds[i] || '').trim();
    if (!sede || vistos[sede]) continue;
    vistos[sede] = true;
    out.push(sede);
  }
  out.sort();
  return out;
}

function emailPushDominioOk_(email) {
  var limpio = String(email || '').trim().toLowerCase();
  var sufijo = '@mtps.gob.sv';
  if (!limpio || limpio.indexOf(' ') !== -1) return false;
  return limpio.length > sufijo.length && limpio.indexOf(sufijo) === limpio.length - sufijo.length;
}

/** Claves en orden fijo: email, roles, sedeIds, activo, version y, si viene, ticket. */
function cuerpoRolesPush_(payload) {
  var p = payload || {};
  var obj = {
    email: String(p.email || '').trim().toLowerCase(),
    roles: rolesPushNormalizar_(p.roles),
    sedeIds: sedesPushNormalizar_(p.sedeIds),
    activo: p.activo !== false && p.activo !== 'false',
    version: Number(p.version || 0),
  };
  if (p.ticket) obj.ticket = String(p.ticket);
  return JSON.stringify(obj);
}

function canonicaPush_(action, ts, eventId, cuerpo) {
  return String(action) + '.' + String(ts) + '.' + String(eventId) + '.' + String(cuerpo);
}

/** Bytes con signo: el hex usa el octeto bajo. // SIAC-2026-10-0001 */
function hmacHexDesdeBytes_(bytes) {
  var out = '';
  var i;
  var lista = bytes || [];
  for (i = 0; i < lista.length; i++) {
    var h = (lista[i] & 0xff).toString(16);
    out += h.length === 1 ? '0' + h : h;
  }
  return out;
}

function pushActivo_(valor) {
  return String(valor || '') === 'true';
}

function esperaCrecienteMin_(intentos, aleatorio) {
  var exp = Math.pow(2, Number(intentos) || 0);
  var base = exp > 60 ? 60 : exp;
  var r = aleatorio == null ? 0.5 : Number(aleatorio);
  var factor = 1 + (r - 0.5) * 0.4;
  if (factor < 0.8) factor = 0.8;
  if (factor > 1.2) factor = 1.2;
  return base * factor;
}

/**
 * Tabla de reintentos. jsonOk false (respuesta que no es JSON) es ERROR_INTERNO.
 * Cada reintento pide un ts nuevo; el eventId no se toca aquí.
 */
function decidirResultadoPush_(entrada) {
  var crudo = entrada || {};
  var codigo = crudo.jsonOk === false ? 'ERROR_INTERNO' : String(crudo.codigo || 'ERROR_INTERNO');
  var intentos = Number(crudo.intentos || 0);
  var intentosFirma = Number(crudo.intentosFirma || 0);
  var aleatorio = crudo.aleatorio == null ? 0.5 : crudo.aleatorio;
  var out = {
    codigo: codigo,
    ok: false,
    reintentar: false,
    estado: 'PENDIENTE',
    alerta: false,
    nota: '',
    nuevoTs: false,
    intentos: intentos,
    intentosFirma: intentosFirma,
    esperaMin: 0,
    tsRacha: 0,
  };
  if (codigo === 'OK' || codigo === 'DUPLICADO') {
    out.ok = true;
    out.estado = 'ENVIADO';
    return out;
  }
  if (codigo === 'VERSION_ANTIGUA') {
    out.ok = true;
    out.estado = 'SUPERADO';
    return out;
  }
  if (codigo === 'USUARIO_NO_ENCONTRADO') {
    out.estado = 'ENVIADO';
    out.nota = 'USUARIO_NO_ENCONTRADO';
    return out;
  }
  if (codigo === 'ROL_NO_PERMITIDO' || codigo === 'SOLICITUD_INVALIDA') {
    out.estado = 'FALLIDO';
    out.alerta = true;
    return out;
  }
  if (codigo === 'FIRMA_INVALIDA') {
    out.intentosFirma = intentosFirma + 1;
    out.nuevoTs = true;
    if (out.intentosFirma >= 3) {
      out.estado = 'FALLIDO';
      out.alerta = true;
      return out;
    }
    out.reintentar = true;
    out.esperaMin = esperaCrecienteMin_(out.intentosFirma, aleatorio);
    return out;
  }
  out.intentos = intentos + 1;
  out.nuevoTs = true;
  if (codigo === 'TS_FUERA_DE_VENTANA') {
    out.tsRacha = Number(crudo.tsSeguidos || 0) + 1;
    if (out.tsRacha >= 3) out.alerta = true;
  }
  if (out.intentos >= 12) {
    out.estado = 'FALLIDO';
    out.alerta = true;
    out.reintentar = false;
    return out;
  }
  out.reintentar = true;
  out.esperaMin = esperaCrecienteMin_(out.intentos, aleatorio);
  return out;
}

function coalescerPorVersion_(eventos) {
  var mejor = {};
  var lista = eventos || [];
  var i;
  for (i = 0; i < lista.length; i++) {
    var ev = lista[i];
    var email = String(ev.email || '');
    if (!mejor[email] || Number(ev.version || 0) >= Number(mejor[email].version || 0)) mejor[email] = ev;
  }
  var enviar = [];
  var superados = [];
  for (i = 0; i < lista.length; i++) {
    var correo = String(lista[i].email || '');
    if (mejor[correo] && mejor[correo].eventId === lista[i].eventId) enviar.push(lista[i]);
    else superados.push(lista[i]);
  }
  return { enviar: enviar, superados: superados };
}

function bajaPendienteVencida_(ev, ahoraMs) {
  if (!ev || !ev.esBaja) return false;
  if (ev.estado === 'ENVIADO' || ev.estado === 'SUPERADO' || ev.estado === 'FALLIDO') return false;
  var creado = Date.parse(ev.creadoAt || '');
  if (!creado) return false;
  return Number(ahoraMs) - creado >= 15 * 60 * 1000;
}

function lineaCanonicaPush_(u) {
  var roles = rolesPushNormalizar_(u.roles);
  var sedes = sedesPushNormalizar_(u.sedeIds);
  var activo = u.activo !== false && u.activo !== 'false';
  return [
    String(u.email || '').trim().toLowerCase(),
    roles.join(','),
    sedes.join(','),
    activo ? 'true' : 'false',
    String(Number(u.version || 0)),
  ].join('|');
}

/** Orden por unidades de código, igual en el motor y en Apps Script. */
function compararCodigo_(a, b) {
  var x = String(a);
  var y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Líneas ordenadas por correo, unidas con salto, sin salto final. */
function listaCanonicaPush_(usuarios) {
  var filas = (usuarios || []).slice().sort(function (a, b) {
    return compararCodigo_(a.email, b.email);
  });
  var lineas = [];
  var i;
  for (i = 0; i < filas.length; i++) lineas.push(lineaCanonicaPush_(filas[i]));
  return lineas.join('\n');
}

/** Bloques de 500. La carga inicial añade dryRun y ticket antes de items. */
function bloquesDeCuadre_(items, meta) {
  var lista = items || [];
  var info = meta || {};
  var tam = 500;
  var total = lista.length;
  var n = total === 0 ? 1 : Math.ceil(total / tam);
  var out = [];
  var i;
  for (i = 0; i < n; i++) {
    var slice = lista.slice(i * tam, i * tam + tam).sort(function (a, b) {
      return compararCodigo_(a.email, b.email);
    });
    var cuerpo = {
      fecha: String(info.fecha || ''),
      cuadreId: String(info.cuadreId || ''),
      bloque: i + 1,
      totalBloques: n,
      total: total,
      hash: String(info.hash || ''),
    };
    if (info.accion === 'rolesCargaInicialSiac') {
      cuerpo.dryRun = info.dryRun !== false;
      cuerpo.ticket = String(info.ticket || '');
    }
    var normalizados = [];
    var j;
    for (j = 0; j < slice.length; j++) {
      var u = slice[j];
      normalizados.push({
        email: String(u.email || '').trim().toLowerCase(),
        roles: rolesPushNormalizar_(u.roles),
        sedeIds: sedesPushNormalizar_(u.sedeIds),
        activo: u.activo !== false && u.activo !== 'false',
        version: Number(u.version || 0),
      });
    }
    cuerpo.items = normalizados;
    out.push(JSON.stringify(cuerpo));
  }
  return out;
}

/** Reencola la versión actual. No la incrementa. */
function planReenvioDiscrepancia_(usuario, eventId) {
  var u = usuario || {};
  return {
    eventId: String(eventId || '').toLowerCase(),
    action: 'rolesCambioSiac',
    version: Number(u.version || 0),
    incrementaVersion: false,
    cuerpo: cuerpoRolesPush_(u),
  };
}

/** hash_ok falso o ERROR_INTERNO: como máximo 2 reenvíos del cuadre completo. */
function debeReenviarCuadre_(respuesta, reintentos) {
  if (Number(reintentos || 0) >= 2) return false;
  if (!respuesta || respuesta.jsonOk === false) return true;
  if (respuesta.codigo === 'ERROR_INTERNO') return true;
  if (respuesta.hash_ok === false) return true;
  return false;
}

function textoAlertaPush_(eventId, codigo) {
  return 'SIAC push ' + String(codigo || '') + ' eventId=' + String(eventId || '');
}

var SicapRolesPushLib = {
  ROLES_PUSH_BLANCOS_: ROLES_PUSH_BLANCOS_,
  ROLES_PUSH_PROHIBIDOS_: ROLES_PUSH_PROHIBIDOS_,
  rolesPushNormalizar_: rolesPushNormalizar_,
  sedesPushNormalizar_: sedesPushNormalizar_,
  emailPushDominioOk_: emailPushDominioOk_,
  cuerpoRolesPush_: cuerpoRolesPush_,
  canonicaPush_: canonicaPush_,
  hmacHexDesdeBytes_: hmacHexDesdeBytes_,
  pushActivo_: pushActivo_,
  esperaCrecienteMin_: esperaCrecienteMin_,
  decidirResultadoPush_: decidirResultadoPush_,
  coalescerPorVersion_: coalescerPorVersion_,
  bajaPendienteVencida_: bajaPendienteVencida_,
  compararCodigo_: compararCodigo_,
  listaCanonicaPush_: listaCanonicaPush_,
  bloquesDeCuadre_: bloquesDeCuadre_,
  planReenvioDiscrepancia_: planReenvioDiscrepancia_,
  debeReenviarCuadre_: debeReenviarCuadre_,
  textoAlertaPush_: textoAlertaPush_,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SicapRolesPushLib;
}
