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

/** 1 a 40 caracteres; letra o dígito, luego letra, dígito, guion o guion bajo. */
function sedePushValida_(sede) {
  var s = String(sede == null ? '' : sede).trim();
  if (!s || s.length > 40) return false;
  var i;
  for (i = 0; i < s.length; i++) {
    var n = s.charCodeAt(i);
    var alnum = (n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 97 && n <= 122);
    if (alnum) continue;
    if (i > 0 && (s.charAt(i) === '-' || s.charAt(i) === '_')) continue;
    return false;
  }
  return true;
}

function sedesPushNormalizar_(sedeIds) {
  var vistos = {};
  var out = [];
  var i;
  for (i = 0; i < (sedeIds || []).length; i++) {
    var sede = String(sedeIds[i] || '').trim();
    if (!sedePushValida_(sede) || vistos[sede]) continue;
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

/** Dominio leído de la configuración. Vacío o con espacios: no pasa nadie. */
function emailEnDominioConfigurado_(email, dominio) {
  var base = String(dominio == null ? '' : dominio)
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
  if (!base || base.indexOf(' ') !== -1 || base.indexOf('@') !== -1) return false;
  var limpio = String(email || '').trim().toLowerCase();
  var sufijo = '@' + base;
  if (!limpio || limpio.indexOf(' ') !== -1) return false;
  return limpio.length > sufijo.length && limpio.indexOf(sufijo) === limpio.length - sufijo.length;
}

/** Entero ≥ 1. Sin versión guardada, el cuadre publica 1. */
function versionParaCuadre_(rolesVersion, versionRegistrada) {
  var a = Number(rolesVersion);
  var b = Number(versionRegistrada);
  if (!isFinite(a) || a < 0) a = 0;
  if (!isFinite(b) || b < 0) b = 0;
  var max = a > b ? a : b;
  var publicada = Math.floor(max);
  if (publicada < 1) return 1;
  return publicada;
}

/** El cambio real siguiente es estrictamente mayor que la versión ya publicada. */
function versionSiguienteCambio_(base) {
  var n = Number(base);
  if (!isFinite(n) || n < 0) n = 0;
  var siguiente = Math.floor(n) + 1;
  if (siguiente < 1) return 1;
  return siguiente;
}

/**
 * Escribe la versión publicada solo si sube la guardada.
 * registroConocido false: no se pudo leer rolesVersiones, no se escribe.
 */
function versionesAPersistir_(rolesVersion, versionRegistrada, registroConocido) {
  var conocida = registroConocido !== false;
  var user = Number(rolesVersion);
  var reg = Number(versionRegistrada);
  if (!isFinite(user) || user < 0) user = 0;
  if (!isFinite(reg) || reg < 0) reg = 0;
  var publicada = versionParaCuadre_(user, conocida ? reg : user);
  return {
    version: publicada,
    escribirUsuario: conocida && user < publicada,
    escribirRegistro: conocida && reg < publicada,
  };
}

/** Solo el conteo. No incluye correos. */
function motivoExcluidosCuadre_(cantidad) {
  var n = Number(cantidad || 0);
  if (!isFinite(n) || n < 0) n = 0;
  return 'excluidos=' + String(Math.floor(n));
}

/** Rechaza menos de 32 caracteres y la clave igual a SICAP_SERVICE_TOKEN. */
function tokenPushAceptable_(token, tokenServicio) {
  var v = String(token || '').trim();
  if (v.length < 32) return false;
  var servicio = String(tokenServicio || '').trim();
  if (servicio && v === servicio) return false;
  return true;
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
  if (codigo === 'ROL_NO_PERMITIDO' || codigo === 'SOLICITUD_INVALIDA' || codigo === 'SEDE_INVALIDA') {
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

/** Orden de la línea completa, no solo del correo. */
function ordenarPorLineaCanonica_(usuarios) {
  return (usuarios || []).slice().sort(function (a, b) {
    return compararCodigo_(lineaCanonicaPush_(a), lineaCanonicaPush_(b));
  });
}

/** Líneas ordenadas por la línea completa, unidas con salto, sin salto final. */
function listaCanonicaPush_(usuarios) {
  var filas = ordenarPorLineaCanonica_(usuarios);
  var lineas = [];
  var i;
  for (i = 0; i < filas.length; i++) lineas.push(lineaCanonicaPush_(filas[i]));
  return lineas.join('\n');
}

/**
 * Quita vacíos y otros dominios, deja un correo (versión mayor) y ordena por la línea.
 * excluidos es un conteo: vacíos y dominio distinto. No devuelve esos correos.
 */
function prepararUsuariosCuadre_(usuarios, dominio) {
  var lista = usuarios || [];
  var porCorreo = {};
  var excluidos = 0;
  var i;
  for (i = 0; i < lista.length; i++) {
    var u = lista[i] || {};
    var email = String(u.email || '').trim().toLowerCase();
    if (!emailEnDominioConfigurado_(email, dominio)) {
      excluidos++;
      continue;
    }
    var guardada = Number(u.rolesVersionGuardada != null ? u.rolesVersionGuardada : u.version);
    var registrada = Number(u.versionRegistrada != null ? u.versionRegistrada : guardada);
    if (!isFinite(guardada) || guardada < 0) guardada = 0;
    if (!isFinite(registrada) || registrada < 0) registrada = 0;
    var conocida = u.registroConocido !== false;
    var item = {
      email: email,
      roles: rolesPushNormalizar_(u.roles),
      sedeIds: sedesPushNormalizar_(u.sedeIds),
      activo: u.activo !== false && u.activo !== 'false',
      version: versionParaCuadre_(guardada, conocida ? registrada : guardada),
      rolesVersionGuardada: guardada,
      versionRegistrada: registrada,
      registroConocido: conocida,
      registroExiste: u.registroExiste !== false,
      docId: String(u.docId || ''),
      docName: String(u.docName || ''),
    };
    var previo = porCorreo[email];
    if (!previo || item.version > previo.version) {
      porCorreo[email] = item;
      continue;
    }
    if (item.version === previo.version && compararCodigo_(lineaCanonicaPush_(item), lineaCanonicaPush_(previo)) > 0) {
      porCorreo[email] = item;
    }
  }
  var filas = [];
  for (var correo in porCorreo) {
    if (Object.prototype.hasOwnProperty.call(porCorreo, correo)) filas.push(porCorreo[correo]);
  }
  return { usuarios: ordenarPorLineaCanonica_(filas), excluidos: excluidos };
}

/** Bloques de 500. La lista se ordena una vez, por la línea completa, y después se corta. */
function bloquesDeCuadre_(items, meta) {
  var lista = ordenarPorLineaCanonica_(items);
  var info = meta || {};
  var tam = 500;
  var total = lista.length;
  var n = total === 0 ? 1 : Math.ceil(total / tam);
  var out = [];
  var i;
  for (i = 0; i < n; i++) {
    var slice = lista.slice(i * tam, i * tam + tam);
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

/** Reencola la versión y el contenido actuales. No incrementa la versión. */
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

var CODIGOS_CUADRE_SIN_REINTENTO_ = {
  FIRMA_INVALIDA: true,
  SEDE_INVALIDA: true,
  SOLICITUD_INVALIDA: true,
  RECEPTOR_DESACTIVADO: true,
};

/**
 * ERROR_INTERNO y fallo de red: reenvía el cuadre, como máximo dos veces, con espera creciente.
 * hash_ok falso: también reenvía el cuadre; al terminar, reenvía las discrepancias y alerta.
 * FIRMA_INVALIDA, SEDE_INVALIDA, SOLICITUD_INVALIDA y RECEPTOR_DESACTIVADO no se reintentan: alertan al momento.
 * La alerta no exige intento >= 2.
 */
function decidirReintentoCuadre_(respuesta, intento, aleatorio) {
  var reintentos = Number(intento || 0);
  if (!isFinite(reintentos) || reintentos < 0) reintentos = 0;
  var r = respuesta || {};
  var sinJson = !respuesta || r.jsonOk === false;
  var codigo = sinJson ? 'ERROR_INTERNO' : String(r.codigo || 'ERROR_INTERNO');
  var hashOk = r.hash_ok === true;
  var sinReintento = CODIGOS_CUADRE_SIN_REINTENTO_[codigo] === true;
  var errorReintentable = sinJson || codigo === 'ERROR_INTERNO';
  var hashFallo = !sinReintento && !errorReintentable && r.hash_ok === false && codigo === 'OK';
  var reenviar = !sinReintento && reintentos < 2 && (errorReintentable || hashFallo);
  var esperaMin = reenviar ? esperaCrecienteMin_(reintentos + 1, aleatorio == null ? 0.5 : aleatorio) : 0;
  var exito = !sinJson && codigo === 'OK' && hashOk;
  return {
    reenviar: reenviar,
    alertar: !reenviar && !exito,
    reenviarDiscrepancias: !reenviar && !sinJson && codigo === 'OK' && (hashOk || r.hash_ok === false),
    esperaMin: esperaMin,
    esperaMs: Math.round(esperaMin * 60 * 1000),
    codigo: codigo,
  };
}

/** hash_ok falso, ERROR_INTERNO o red: como máximo 2 reenvíos del cuadre completo. */
function debeReenviarCuadre_(respuesta, reintentos) {
  return decidirReintentoCuadre_(respuesta, reintentos, 0.5).reenviar;
}

function textoAlertaPush_(eventId, codigo) {
  return 'SIAC push ' + String(codigo || '') + ' eventId=' + String(eventId || '');
}

var SicapRolesPushLib = {
  ROLES_PUSH_BLANCOS_: ROLES_PUSH_BLANCOS_,
  ROLES_PUSH_PROHIBIDOS_: ROLES_PUSH_PROHIBIDOS_,
  rolesPushNormalizar_: rolesPushNormalizar_,
  sedePushValida_: sedePushValida_,
  sedesPushNormalizar_: sedesPushNormalizar_,
  emailPushDominioOk_: emailPushDominioOk_,
  emailEnDominioConfigurado_: emailEnDominioConfigurado_,
  versionParaCuadre_: versionParaCuadre_,
  versionSiguienteCambio_: versionSiguienteCambio_,
  versionesAPersistir_: versionesAPersistir_,
  motivoExcluidosCuadre_: motivoExcluidosCuadre_,
  tokenPushAceptable_: tokenPushAceptable_,
  cuerpoRolesPush_: cuerpoRolesPush_,
  canonicaPush_: canonicaPush_,
  hmacHexDesdeBytes_: hmacHexDesdeBytes_,
  pushActivo_: pushActivo_,
  esperaCrecienteMin_: esperaCrecienteMin_,
  decidirResultadoPush_: decidirResultadoPush_,
  coalescerPorVersion_: coalescerPorVersion_,
  bajaPendienteVencida_: bajaPendienteVencida_,
  compararCodigo_: compararCodigo_,
  ordenarPorLineaCanonica_: ordenarPorLineaCanonica_,
  listaCanonicaPush_: listaCanonicaPush_,
  prepararUsuariosCuadre_: prepararUsuariosCuadre_,
  bloquesDeCuadre_: bloquesDeCuadre_,
  planReenvioDiscrepancia_: planReenvioDiscrepancia_,
  decidirReintentoCuadre_: decidirReintentoCuadre_,
  debeReenviarCuadre_: debeReenviarCuadre_,
  textoAlertaPush_: textoAlertaPush_,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SicapRolesPushLib;
}
