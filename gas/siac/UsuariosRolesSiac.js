/**
 * Asignación de acceso. Identidad obligatoria aunque el modo sea dual.
 * Respuesta uniforme. // SIAC-2026-10-0001
 */

var SIAC_MATRIZ_ASIGNACION_JSON_ =
  '{"ROOT":["ROOT","ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","ADMIN_COMUNICACION","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC","NORMATIVA","EDITOR_DG","REVISOR_DG","COLABORADOR","ETICA"],"ADMIN":["ADMIN","ADMIN_SEDE","SUPERVISOR","VENTANILLA","AUDITOR","ADMIN_COMUNICACION","AGENTE_CC","SUPERVISOR_CC","JEFE_CC","CORREO_CC","NORMATIVA","EDITOR_DG","REVISOR_DG","COLABORADOR","ETICA"],"ADMIN_SEDE":["SUPERVISOR","VENTANILLA"]}';

var SIAC_MOTIVOS_ACCESO_ = [
  'alta',
  'cambio de rol',
  'cambio de sede',
  'activacion',
  'desactivacion',
  'baja',
  'completar ficha',
];

function gestionarAccesoUsuarioSiac_(body) {
  try {
    return siacGestionarAcceso_(body || {});
  } catch (err) {
    try {
      console.log('gestionarAccesoUsuario ' + String(err && err.message ? err.message : err));
    } catch (ignore) {}
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
}

function respuestaAccesoUsuarioSiac_(obj) {
  var src = obj && typeof obj === 'object' ? obj : {};
  if (src.ok === true) {
    return { ok: true, rev: src.rev, rolesVersion: src.rolesVersion };
  }
  return { ok: false, codigo: src.codigo ? String(src.codigo) : 'NO_AUTORIZADO' };
}

function siacSalirAcceso_(tx, codigo) {
  if (typeof siacFsRollback_ === 'function') siacFsRollback_(tx);
  return { ok: false, codigo: codigo };
}

function siacGestionarAcceso_(body) {
  var ticket = String(body.ticket || '').trim();
  var motivo = String(body.motivo || '').trim();
  if (!ticketSiacValido_(ticket) || SIAC_MOTIVOS_ACCESO_.indexOf(motivo) === -1) {
    return { ok: false, codigo: 'DATOS' };
  }
  if (typeof siacAuthMode_ === 'function' && siacAuthMode_() === 'legacy') {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  var idToken = String(body.idToken || '').trim();
  if (!idToken) return { ok: false, codigo: 'NO_AUTORIZADO' };
  var actorEmail = '';
  try {
    actorEmail = verificarFirebaseIdTokenSiac_(idToken);
  } catch (ignoreToken) {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  var ident = typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
  var actorUid = ident && ident.uid ? String(ident.uid) : '';
  actorEmail = ident && ident.email ? String(ident.email).toLowerCase() : String(actorEmail || '').toLowerCase();
  if (!actorUid || !actorEmail) return { ok: false, codigo: 'NO_AUTORIZADO' };
  var tx = siacFsBeginTransaction_();
  if (!tx) return { ok: false, codigo: 'NO_AUTORIZADO' };
  try {
    var actorDoc = siacFsGetEnTransaccion_('users', actorUid, tx);
    var actor = actorDoc && actorDoc.data ? actorDoc.data : null;
    if (!actor || actor.activo === false) return siacSalirAcceso_(tx, 'NO_AUTORIZADO');
    if (String(actor.email || '').toLowerCase() !== actorEmail) return siacSalirAcceso_(tx, 'NO_AUTORIZADO');
    if (!actor.uid) actor.uid = actorUid;
    var operacion = String(body.operacion || '');
    var destino = siacPrepararAcceso_(operacion, body, actor, tx);
    if (!destino.ok) return siacSalirAcceso_(tx, destino.codigo || 'NO_AUTORIZADO');
    var extras = [];
    if (destino.versionWrite) extras.push(destino.versionWrite);
    if (destino.outbox) extras.push(destino.outbox);
    var revInfo = siacFsCommitAuditado_(destino.coleccion, destino.docId, destino.data, {
      actorUid: actorUid,
      actorEmail: actorEmail,
      motivo: motivo,
      ticket: ticket,
      origen: 'gas',
      transaction: tx,
      extra: extras,
    });
    if (typeof siacOlvidarRol_ === 'function') {
      siacOlvidarRol_(actorUid);
      if (destino.coleccion === 'users') siacOlvidarRol_(destino.docId);
    }
    return {
      ok: true,
      rev: revInfo.rev,
      rolesVersion: Number(destino.data && destino.data.rolesVersion) || 0,
    };
  } catch (errTx) {
    siacSalirAcceso_(tx, 'NO_AUTORIZADO');
    throw errTx;
  }
}

function siacRolesAsignablesGas_(actorRoles) {
  var matriz = JSON.parse(SIAC_MATRIZ_ASIGNACION_JSON_);
  var roles = actorRoles || [];
  if (roles.indexOf('ROOT') !== -1) return matriz.ROOT;
  if (roles.indexOf('ADMIN') !== -1) return matriz.ADMIN;
  if (roles.indexOf('ADMIN_SEDE') !== -1) return matriz.ADMIN_SEDE;
  return [];
}

function siacLeerDocTx_(coleccion, docId, tx) {
  return siacFsGetEnTransaccion_(coleccion, docId, tx);
}

function siacLeerVersion_(email, tx, candidatos) {
  var id = String(email || '').trim().toLowerCase();
  var doc = id ? siacLeerDocTx_('rolesVersiones', id, tx) : { data: null };
  var max = doc && doc.data ? Number(doc.data.version || 0) : 0;
  var lista = candidatos || [];
  var i;
  for (i = 0; i < lista.length; i++) {
    var n = Number(lista[i] || 0);
    if (n > max) max = n;
  }
  var version = max + 1;
  if (version < 1) version = 1;
  if (!id) return { version: version, write: null };
  return {
    version: version,
    write: {
      name: _siacFsDocName_('rolesVersiones', id),
      fields: { email: id, version: version },
      updateMask: ['email', 'version'],
      currentDocument: doc && doc.updateTime ? { updateTime: doc.updateTime } : { exists: false },
    },
  };
}

function siacPrepararAcceso_(operacion, body, actor, tx) {
  var asignables = siacRolesAsignablesGas_(actor.roles || []);
  if (!asignables.length && operacion !== 'completarFichaSede') {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  if (operacion === 'completarFichaSede') {
    return siacCompletarFicha_(body, actor, tx);
  }
  if (operacion === 'invitar' || operacion === 'editarInvitacion') {
    return siacGuardarInvitacion_(body, actor, asignables, operacion === 'editarInvitacion', tx);
  }
  if (operacion === 'eliminarInvitacion') {
    var emailInv = String(body.email || '').trim().toLowerCase();
    if (!emailInv) return { ok: false, codigo: 'DATOS' };
    var prevInv = siacLeerDocTx_('userInvites', emailInv, tx);
    if (prevInv && prevInv.data && !siacPuedeTocarUsuario_(actor, prevInv.data, asignables)) {
      return { ok: false, codigo: 'NO_AUTORIZADO' };
    }
    var bajaInv = siacBajaConVersion_(prevInv && prevInv.data ? prevInv.data : null, body.ticket, tx);
    return {
      ok: true,
      coleccion: 'userInvites',
      docId: emailInv,
      data: null,
      outbox: bajaInv.outbox,
      versionWrite: bajaInv.versionWrite,
    };
  }
  if (operacion === 'eliminarUsuario') {
    if ((actor.roles || []).indexOf('ROOT') === -1) return { ok: false, codigo: 'NO_AUTORIZADO' };
    var uidBaja = String(body.uid || '').trim();
    if (!uidBaja) return { ok: false, codigo: 'DATOS' };
    var prevUser = siacLeerDocTx_('users', uidBaja, tx);
    var bajaUser = siacBajaConVersion_(prevUser && prevUser.data ? prevUser.data : null, body.ticket, tx);
    return {
      ok: true,
      coleccion: 'users',
      docId: uidBaja,
      data: null,
      outbox: bajaUser.outbox,
      versionWrite: bajaUser.versionWrite,
    };
  }
  var uid = String(body.uid || '').trim();
  if (!uid) return { ok: false, codigo: 'DATOS' };
  var actual = siacLeerDocTx_('users', uid, tx);
  if (!actual || !actual.data) return { ok: false, codigo: 'NO_AUTORIZADO' };
  if (!siacPuedeTocarUsuario_(actor, actual.data, asignables)) {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  var siguiente = {};
  var k;
  for (k in actual.data) {
    if (Object.prototype.hasOwnProperty.call(actual.data, k)) siguiente[k] = actual.data[k];
  }
  if (operacion === 'activar') siguiente.activo = true;
  else if (operacion === 'desactivar') siguiente.activo = false;
  else if (operacion === 'actualizarAcceso') {
    var roles = body.roles || actual.data.roles || [];
    if (!siacRolesDentro_(roles, asignables)) return { ok: false, codigo: 'NO_AUTORIZADO' };
    if (!siacSedesDentro_(actor, body.sedeIds || [])) return { ok: false, codigo: 'NO_AUTORIZADO' };
    siguiente.roles = roles;
    siguiente.sedeIds = body.sedeIds || [];
    siguiente.unidadIds = body.unidadIds || [];
    siguiente.colaIds = body.colaIds || [];
    if (body.activo === false) siguiente.activo = false;
    if (body.activo === true) siguiente.activo = true;
  } else {
    return { ok: false, codigo: 'DATOS' };
  }
  var invUser = siacLeerDocTx_('userInvites', String(actual.data.email || '').toLowerCase(), tx);
  var verUser = siacLeerVersion_(actual.data.email, tx, [
    actual.data.rolesVersion,
    invUser && invUser.data ? invUser.data.rolesVersion : 0,
  ]);
  siguiente.rolesVersion = verUser.version;
  return {
    ok: true,
    coleccion: 'users',
    docId: uid,
    data: siguiente,
    versionWrite: verUser.write,
    outbox: siacOutboxSiCambia_(actual.data, siguiente, body.ticket),
  };
}

function siacGuardarInvitacion_(body, actor, asignables, editar, tx) {
  var email = String(body.email || '').trim().toLowerCase();
  if (!emailPushDominioOk_(email)) return { ok: false, codigo: 'DATOS' };
  var roles = body.roles || [];
  if (!roles.length || !siacRolesDentro_(roles, asignables)) return { ok: false, codigo: 'NO_AUTORIZADO' };
  if (!siacSedesDentro_(actor, body.sedeIds || [])) return { ok: false, codigo: 'NO_AUTORIZADO' };
  var prev = siacLeerDocTx_('userInvites', email, tx);
  if (prev && prev.data && !siacPuedeTocarUsuario_(actor, prev.data, asignables)) {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  if (editar && (!prev || !prev.data)) return { ok: false, codigo: 'DATOS' };
  var verInv = siacLeerVersion_(email, tx, [prev && prev.data ? prev.data.rolesVersion : 0]);
  var version = verInv.version;
  return {
    ok: true,
    coleccion: 'userInvites',
    docId: email,
    data: {
      email: email,
      roles: roles,
      sedeIds: body.sedeIds || [],
      unidadIds: body.unidadIds || [],
      colaIds: body.colaIds || [],
      activo: body.activo !== false,
      status: 'pending',
      rolesVersion: version,
      createdBy: String(actor.email || '').toLowerCase(),
    },
    versionWrite: verInv.write,
    outbox: siacOutboxSiCambia_(
      prev && prev.data ? prev.data : { email: email, roles: [], sedeIds: [], activo: false },
      {
        email: email,
        roles: roles,
        sedeIds: body.sedeIds || [],
        activo: body.activo !== false,
        rolesVersion: version,
      },
      body.ticket
    ),
  };
}

function siacCompletarFicha_(body, actor, tx) {
  var sedeIds = actor.sedeIds || [];
  var unidadIds = actor.unidadIds || [];
  if (sedeIds.length || unidadIds.length) return { ok: false, codigo: 'NO_AUTORIZADO' };
  var sede = String(body.sedeFichaId || '').trim();
  var unidad = String(body.direccionId || '').trim();
  if (!sede || !unidad) return { ok: false, codigo: 'DATOS' };
  var siguiente = {};
  var k;
  for (k in actor) {
    if (Object.prototype.hasOwnProperty.call(actor, k)) siguiente[k] = actor[k];
  }
  siguiente.sedeIds = [sede];
  siguiente.unidadIds = [unidad];
  siguiente.nombres = String(body.nombres || actor.nombres || '');
  siguiente.apellidos = String(body.apellidos || actor.apellidos || '');
  var verFicha = siacLeerVersion_(actor.email, tx, [actor.rolesVersion]);
  siguiente.rolesVersion = verFicha.version;
  return {
    ok: true,
    coleccion: 'users',
    docId: String(actor.uid || ''),
    data: siguiente,
    versionWrite: verFicha.write,
    outbox: siacOutboxSiCambia_(actor, siguiente, body.ticket),
  };
}

function siacBajaConVersion_(antes, ticket, tx) {
  if (!antes) return { outbox: null, versionWrite: null };
  var ver = siacLeerVersion_(antes.email, tx, [antes.rolesVersion]);
  var despues = {};
  var k;
  for (k in antes) {
    if (Object.prototype.hasOwnProperty.call(antes, k)) despues[k] = antes[k];
  }
  despues.activo = false;
  despues.roles = [];
  despues.rolesVersion = ver.version;
  return {
    outbox: siacOutboxSiCambia_(antes, despues, ticket),
    versionWrite: ver.write,
  };
}

function siacPuedeTocarUsuario_(actor, objetivo, asignables) {
  var rolesObjetivo = objetivo.roles || [];
  if (rolesObjetivo.indexOf('ROOT') !== -1 && (actor.roles || []).indexOf('ROOT') === -1) return false;
  if ((actor.roles || []).indexOf('ADMIN_SEDE') !== -1 && (actor.roles || []).indexOf('ROOT') === -1 && (actor.roles || []).indexOf('ADMIN') === -1) {
    if (!siacRolesDentro_(rolesObjetivo, asignables)) return false;
    if (!siacSedesDentro_(actor, objetivo.sedeIds || [])) return false;
  }
  return true;
}

function siacRolesDentro_(roles, asignables) {
  var i;
  for (i = 0; i < roles.length; i++) {
    if (asignables.indexOf(String(roles[i])) === -1) return false;
  }
  return roles.length > 0;
}

function siacSedesDentro_(actor, sedeIds) {
  var roles = actor.roles || [];
  if (roles.indexOf('ROOT') !== -1 || roles.indexOf('ADMIN') !== -1) return true;
  var propias = actor.sedeIds || [];
  if (!sedeIds.length) return false;
  var i;
  for (i = 0; i < sedeIds.length; i++) {
    if (propias.indexOf(String(sedeIds[i])) === -1) return false;
  }
  return true;
}

function siacRolesPushDe_(roles) {
  return rolesPushNormalizar_(roles);
}

function siacBajaOutbox_(antes, ticket) {
  if (!antes) return null;
  var despues = {};
  var k;
  for (k in antes) {
    if (Object.prototype.hasOwnProperty.call(antes, k)) despues[k] = antes[k];
  }
  despues.activo = false;
  despues.roles = [];
  despues.rolesVersion = Number(antes.rolesVersion || 0) + 1;
  return siacOutboxSiCambia_(antes, despues, ticket);
}

function siacOutboxSiCambia_(antes, despues, ticket) {
  var previo = antes || {};
  var nuevo = despues || {};
  var rolesAntes = rolesPushNormalizar_(previo.roles);
  var rolesDespues = rolesPushNormalizar_(nuevo.roles);
  var sedesAntes = sedesPushNormalizar_(previo.sedeIds).join(',');
  var sedesDespues = sedesPushNormalizar_(nuevo.sedeIds).join(',');
  var activoAntes = previo.activo !== false;
  var activoDespues = nuevo.activo !== false;
  if (rolesAntes.join(',') === rolesDespues.join(',') && sedesAntes === sedesDespues && activoAntes === activoDespues) {
    return null;
  }
  if (!rolesAntes.length && !rolesDespues.length) return null;
  var email = String(nuevo.email || previo.email || '').trim().toLowerCase();
  if (!emailPushDominioOk_(email)) return null;
  var version = Number(nuevo.rolesVersion || 0);
  if (version < 1) return null;
  var t = String(ticket || '').trim();
  if (t && !ticketSiacValido_(t)) return null;
  var eventId = String(Utilities.getUuid() || '').toLowerCase();
  var cuerpo = cuerpoRolesPush_({
    email: email,
    roles: rolesDespues,
    sedeIds: sedesPushNormalizar_(nuevo.sedeIds),
    activo: activoDespues,
    version: version,
    ticket: t || undefined,
  });
  return {
    name: _siacFsDocName_('sicapOutbox', eventId),
    fields: {
      eventId: eventId,
      action: 'rolesCambioSiac',
      email: email,
      version: version,
      cuerpo: cuerpo,
      ticket: t,
      estado: 'PENDIENTE',
      intentos: 0,
      intentosFirma: 0,
      proximoIntentoAt: new Date().toISOString(),
      ultimoCodigo: '',
      ultimoError: '',
      nota: '',
      creadoAt: new Date().toISOString(),
      enviadoAt: '',
      esBaja: activoDespues === false || rolesDespues.length === 0,
      tsRacha: 0,
    },
    currentDocument: { exists: false },
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    respuestaAccesoUsuarioSiac_: respuestaAccesoUsuarioSiac_,
    siacPuedeTocarUsuario_: siacPuedeTocarUsuario_,
  };
}
