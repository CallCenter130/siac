/**
 * Rol por acción de la Web App. No consulta roles en tiempo real para SICAP.
 * // SIAC-2026-10-0001
 */

var SIAC_ROLES_POR_ACCION_JSON_ =
'{"marcarPrimerAcceso":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","ADMIN_COMUNICACION","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC","NORMATIVA","CALCULO","EDITOR_DG","REVISOR_DG","COLABORADOR","ETICA"],"marcarCierreSesion":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","ADMIN_COMUNICACION","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC","NORMATIVA","CALCULO","EDITOR_DG","REVISOR_DG","COLABORADOR","ETICA"],"lookupPhone":["ROOT","ADMIN","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC"],"notifyGestion":["ROOT","ADMIN","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC"],"notifyAcceso":["ROOT","ADMIN","ADMIN_SEDE"],"historialAtus":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","AGENTE_CC","SUPERVISOR_CC","JEFE_CC"],"productividadHist":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"eficienciaCcMes":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"plantaSemanalCc":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"syncSolicitudInspeccion":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"readSolicitudInspeccion":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"appendSolicitudInspeccionDia":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","JEFE_CC","SUPERVISOR_CC"],"enviarCapturaPantalla":["AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC"],"enviarCapturaPantallaAutomatica":["AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC"],"pingBuzones":["ROOT","ADMIN","CORREO_CC","SUPERVISOR_CC","JEFE_CC"],"listCorreos":["ROOT","ADMIN","CORREO_CC","SUPERVISOR_CC","JEFE_CC"],"syncCorreos":["ROOT","ADMIN","CORREO_CC","SUPERVISOR_CC","JEFE_CC"],"detalleCorreo":["ROOT","ADMIN","CORREO_CC","SUPERVISOR_CC","JEFE_CC"],"cerrarCorreo":["ROOT","ADMIN","CORREO_CC","SUPERVISOR_CC","JEFE_CC"],"gestionarAccesoUsuario":["ROOT","ADMIN","ADMIN_SEDE"],"registrarCalculoLiquidacion":["ROOT","ADMIN","CALCULO"],"listarCalculosLiquidacion":["ROOT"],"reporteCalculosLiquidacion":["ROOT"],"secretosSiac":["ROOT"],"ping":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","ADMIN_COMUNICACION","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC","NORMATIVA","CALCULO","EDITOR_DG","REVISOR_DG","COLABORADOR","ETICA"]}';

var SIAC_ROLES_POR_ACCION_ = JSON.parse(SIAC_ROLES_POR_ACCION_JSON_);

function exigirRolSiac_(e, action) {
  var mode = typeof siacAuthMode_ === 'function' ? siacAuthMode_() : 'dual';
  if (mode === 'legacy') throw new Error('No autorizado');
  siacExigirRolPorAccion_(e, action);
}

/**
 * ID token de Firebase verificado + usuario activo en users/{uid} con un rol permitido
 * para la acción. No depende de SIAC_AUTH_MODE (la Web API del navegador ya no tiene
 * token compartido: esta es la única puerta).
 * @throws {Error} 'No autorizado'
 */
function siacExigirRolPorAccion_(e, action) {
  var params = (e && e.parameter) || {};
  var idToken = String(params.idToken || '').trim();
  var act = String(action || '');
  if (!idToken) throw new Error('No autorizado');
  var emailToken = '';
  try {
    emailToken = verificarFirebaseIdTokenSiac_(idToken);
  } catch (ignoreToken) {
    throw new Error('No autorizado');
  }
  var ident = typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
  var uid = ident && ident.uid ? String(ident.uid) : '';
  emailToken = ident && ident.email ? String(ident.email).toLowerCase() : String(emailToken || '').toLowerCase();
  if (!uid || !emailToken) throw new Error('No autorizado');
  var perfil = siacPerfilRolCache_(uid);
  if (!perfil) throw new Error('No autorizado');
  if (perfil.activo === false) throw new Error('No autorizado');
  if (String(perfil.email || '').toLowerCase() !== emailToken) throw new Error('No autorizado');
  var permitidos = SIAC_ROLES_POR_ACCION_[act] || [];
  var roles = perfil.roles || [];
  var i;
  for (i = 0; i < roles.length; i++) {
    if (permitidos.indexOf(String(roles[i])) !== -1) return;
  }
  throw new Error('No autorizado');
}

function siacPerfilRolCache_(uid) {
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
  } catch (ignore) {
    cache = null;
  }
  var clave = 'siacRol_' + uid;
  if (cache) {
    var hit = cache.get(clave);
    if (hit) {
      try {
        return JSON.parse(hit);
      } catch (ignoreParse) {}
    }
  }
  var doc = siacFsGetDocument('users', uid);
  if (!doc || !doc.success || !doc.data) return null;
  var perfil = {
    email: doc.data.email || '',
    activo: doc.data.activo !== false,
    roles: doc.data.roles || [],
    sedeIds: doc.data.sedeIds || [],
  };
  if (cache) {
    try {
      cache.put(clave, JSON.stringify(perfil), 60);
    } catch (ignorePut) {}
  }
  return perfil;
}

function siacOlvidarRol_(uid) {
  if (!uid) return;
  try {
    CacheService.getScriptCache().remove('siacRol_' + uid);
  } catch (ignore) {}
}

/**
 * No está enrutada en WebApi. SICAP recibe roles por push.
 * Respuesta uniforme y límite aparte del de la consulta de negocio.
 */
function consultaRolesSicap_(input) {
  var dato = input || {};
  var email = String(dato.email || '').trim().toLowerCase();
  if (!email || email.indexOf('@') === -1) return { ok: false, codigo: 'NO_AUTORIZADO' };
  var permitidos = ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC', 'AUDITOR'];
  var roles = [];
  var crudos = dato.roles || [];
  var i;
  for (i = 0; i < crudos.length; i++) {
    if (permitidos.indexOf(String(crudos[i])) !== -1) roles.push(String(crudos[i]));
  }
  var limite = Number(dato.limite || 30);
  var usados = Number(dato.usados || 0);
  if (usados >= limite) return { ok: false, codigo: 'LIMITE' };
  return { ok: true, roles: roles, consumido: usados + 1 };
}
