/**
 * Cola de roles hacia SICAP, cuadre y carga inicial.
 * Los triggers y la carga inicial se lanzan desde el editor; este archivo no los ejecuta.
 * // SIAC-2026-10-0001
 */

function configurarSicapRolesPushUrl(url) {
  var v = String(url || '').trim();
  if (v.indexOf('https://') !== 0 || v.length < 12 || v.length > 300 || v.indexOf(' ') !== -1) {
    return { success: false, message: 'URL https requerida.' };
  }
  PropertiesService.getScriptProperties().setProperty('SICAP_ROLES_PUSH_URL', v);
  return { success: true, message: 'URL de push guardada.' };
}

function configurarSiacRolesPushToken(token) {
  var v = String(token || '').trim();
  var props = PropertiesService.getScriptProperties();
  var servicio = '';
  try {
    servicio = props.getProperty('SICAP_SERVICE_TOKEN') || '';
  } catch (eServicio) {
    return { success: false, message: 'Token de push no aceptado.' };
  }
  if (!tokenPushAceptable_(v, servicio)) {
    return { success: false, message: v.length < 32 ? 'Token demasiado corto.' : 'Token de push no aceptado.' };
  }
  var anterior = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  if (anterior) props.setProperty('SIAC_ROLES_PUSH_TOKEN_ANTERIOR', anterior);
  props.setProperty('SIAC_ROLES_PUSH_TOKEN', v);
  return { success: true, message: 'Token de push guardado.' };
}

function configurarSicapRolesPushActivo(activo) {
  PropertiesService.getScriptProperties().setProperty('SIAC_ROLES_PUSH_ACTIVO', activo ? 'true' : 'false');
  return { success: true, message: 'Interruptor de push actualizado.' };
}

function siacCuentaPushAutorizada_() {
  var esperada = String(PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_CUENTA_ESPERADA') || '')
    .trim()
    .toLowerCase();
  var actual = '';
  try {
    actual = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  } catch (e) {
    actual = '';
  }
  return Boolean(esperada) && actual === esperada;
}

function instalarTriggerSicapOutbox() {
  if (!siacCuentaPushAutorizada_()) {
    return { success: false, message: 'La cuenta no está autorizada para instalar el trigger.' };
  }
  return siacInstalarReloj_('procesarSicapOutbox', 5);
}

function instalarTriggerCuadreRolesSicap() {
  if (!siacCuentaPushAutorizada_()) {
    return { success: false, message: 'La cuenta no está autorizada para instalar el trigger.' };
  }
  var existentes = ScriptApp.getProjectTriggers();
  var i;
  for (i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === 'cuadreRolesSicapDiario') ScriptApp.deleteTrigger(existentes[i]);
  }
  ScriptApp.newTrigger('cuadreRolesSicapDiario')
    .timeBased()
    .atHour(2)
    .everyDays(1)
    .inTimezone('America/El_Salvador')
    .create();
  return { success: true, message: 'Trigger de cuadre instalado.' };
}

function siacInstalarReloj_(handler, minutos) {
  var existentes = ScriptApp.getProjectTriggers();
  var i;
  for (i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === handler) ScriptApp.deleteTrigger(existentes[i]);
  }
  ScriptApp.newTrigger(handler).timeBased().everyMinutes(minutos).create();
  return { success: true, message: 'Trigger instalado.' };
}

function siacHmacHex_(canonica, clave) {
  var bytes = Utilities.computeHmacSha256Signature(canonica, clave, Utilities.Charset.UTF_8);
  return bytes
    .map(function (b) {
      var h = (b & 0xff).toString(16);
      return h.length === 1 ? '0' + h : h;
    })
    .join('');
}

/** SHA-256 del texto recibido. El cuadre le pasa la lista canónica en claro, sin sal. */
function siacSha256Hex_(texto) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
  return hmacHexDesdeBytes_(bytes);
}

function siacErrorCorto_(texto) {
  return String(texto || '')
    .replace(/https?:\/\/\S+/g, '[url]')
    .slice(0, 200);
}

function siacReclamarLease_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) return false;
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('siacOutboxLease')) return false;
    cache.put('siacOutboxLease', '1', 330);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function siacSoltarLease_() {
  try {
    CacheService.getScriptCache().remove('siacOutboxLease');
  } catch (ignoreLease) {}
}

function procesarSicapOutbox() {
  if (!siacReclamarLease_()) return { ok: true, tomados: 0 };
  var inicio = Date.now();
  try {
    try {
      siacAlertarBajas15_();
    } catch (ignoreAlerta) {}
    var props = PropertiesService.getScriptProperties();
    if (!pushActivo_(props.getProperty('SIAC_ROLES_PUSH_ACTIVO'))) {
      var pendientes = siacContarPendientes_();
      siacResumenPushApagado_(pendientes);
      return { ok: true, enviados: 0, pendientes: pendientes };
    }
    var eventos = siacPendientesOutbox_();
    var grupos = coalescerPorVersion_(eventos);
    var i;
    for (i = 0; i < grupos.superados.length; i++) {
      siacMarcarSuperado_(grupos.superados[i]);
    }
    var enviados = 0;
    for (i = 0; i < grupos.enviar.length; i++) {
      if (Date.now() - inicio > 4.5 * 60 * 1000) break;
      siacEnviarEventoRoles_(grupos.enviar[i]);
      enviados++;
    }
    return { ok: true, tomados: eventos.length, enviados: enviados };
  } finally {
    siacSoltarLease_();
  }
}

function siacAlertarBajas15_() {
  var limite = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  var consulta = siacFsRunQuery_({
    from: [{ collectionId: 'sicapOutbox' }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: 'esBaja' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'estado' },
              op: 'EQUAL',
              value: { stringValue: 'PENDIENTE' },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'creadoAt' },
              op: 'LESS_THAN_OR_EQUAL',
              value: { stringValue: limite },
            },
          },
        ],
      },
    },
    orderBy: [{ field: { fieldPath: 'creadoAt' }, direction: 'ASCENDING' }],
    limit: 20,
  });
  var filas = siacFilasQuery_(consulta);
  var i;
  for (i = 0; i < filas.length; i++) {
    var ev = filas[i];
    if (!ev || ev.nota === 'ALERTA_15' || !ev.eventId) continue;
    siacAlertar_(ev.eventId, 'ALERTA_BAJA');
    siacFsPatchDocument('sicapOutbox', ev.eventId, { nota: 'ALERTA_15' });
  }
}

function siacPendientesOutbox_() {
  var ahora = new Date().toISOString();
  var consulta = siacFsRunQuery_({
    from: [{ collectionId: 'sicapOutbox' }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: 'estado' },
              op: 'EQUAL',
              value: { stringValue: 'PENDIENTE' },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'proximoIntentoAt' },
              op: 'LESS_THAN_OR_EQUAL',
              value: { stringValue: ahora },
            },
          },
        ],
      },
    },
    orderBy: [{ field: { fieldPath: 'proximoIntentoAt' }, direction: 'ASCENDING' }],
    limit: 50,
  });
  return siacFilasQuery_(consulta);
}

function siacContarPendientes_() {
  var consulta = siacFsRunQuery_({
    from: [{ collectionId: 'sicapOutbox' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'estado' },
        op: 'EQUAL',
        value: { stringValue: 'PENDIENTE' },
      },
    },
    limit: 500,
  });
  return siacFilasQuery_(consulta).length;
}

function siacResumenPushApagado_(pendientes) {
  var props = PropertiesService.getScriptProperties();
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  if (props.getProperty('SIAC_ROLES_PUSH_RESUMEN') === hoy) return;
  props.setProperty('SIAC_ROLES_PUSH_RESUMEN', hoy);
  siacAuditAccion_('push_roles', 'resumen-' + hoy, 'push apagado: ' + pendientes + ' pendientes', '');
}

function siacEnviarEventoRoles_(ev) {
  var props = PropertiesService.getScriptProperties();
  var clave = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  var url = props.getProperty('SICAP_ROLES_PUSH_URL') || '';
  if (!url || clave.length < 32) {
    siacAuditAccion_('push_roles', ev.eventId, 'CONFIG_INCOMPLETA', '');
    siacAplicarEsperaConfig_(ev);
    return;
  }
  if (bajaPendienteVencida_(ev, Date.now()) && ev.nota !== 'ALERTA_15') {
    siacAlertar_(ev.eventId, 'ALERTA_BAJA');
    ev.nota = 'ALERTA_15';
  }
  var sobre = {
    action: String(ev.action || 'rolesCambioSiac'),
    eventId: String(ev.eventId || '').toLowerCase(),
    ts: Date.now(),
    cuerpo: String(ev.cuerpo || ''),
    firma: '',
  };
  var resp = siacEnviarSobre_(sobre);
  var decision = decidirResultadoPush_({
    jsonOk: resp.jsonOk,
    codigo: resp.codigo,
    intentos: ev.intentos,
    intentosFirma: ev.intentosFirma,
    aleatorio: Math.random(),
    tsSeguidos: ev.ultimoCodigo === 'TS_FUERA_DE_VENTANA' ? Number(ev.tsRacha || 0) : 0,
  });
  if (ev.nota === 'ALERTA_15' && !decision.nota) decision.nota = 'ALERTA_15';
  siacAplicarDecision_(ev, decision);
  if (decision.alerta) siacAlertar_(ev.eventId, decision.codigo);
}

function siacEnviarSobre_(sobre) {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('SICAP_ROLES_PUSH_URL') || '';
  var clave = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  if (!url || clave.length < 32) return { jsonOk: false, codigo: 'CONFIG_INCOMPLETA' };
  var canonica = canonicaPush_(sobre.action, sobre.ts, sobre.eventId, sobre.cuerpo);
  sobre.firma = siacHmacHex_(canonica, clave);
  try {
    var resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'text/plain',
      payload: JSON.stringify(sobre),
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      followRedirects: true,
      muteHttpExceptions: true,
    });
    var texto = '';
    try {
      texto = resp.getContentText() || '';
    } catch (eTexto) {
      texto = '';
    }
    var json;
    try {
      json = JSON.parse(texto);
    } catch (eJson) {
      return { jsonOk: false, codigo: 'ERROR_INTERNO' };
    }
    if (!json || typeof json.codigo !== 'string') return { jsonOk: false, codigo: 'ERROR_INTERNO' };
    return { jsonOk: true, codigo: json.codigo, cuerpo: json };
  } catch (err) {
    return { jsonOk: false, codigo: 'ERROR_INTERNO' };
  }
}

function siacAplicarEsperaConfig_(ev) {
  var cuando = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  siacFsCommit_([
    {
      name: _siacFsDocName_('sicapOutbox', ev.eventId),
      fields: {
        estado: 'PENDIENTE',
        proximoIntentoAt: cuando,
        ultimoCodigo: 'CONFIG_INCOMPLETA',
        ultimoError: 'CONFIG_INCOMPLETA',
      },
      updateMask: ['estado', 'proximoIntentoAt', 'ultimoCodigo', 'ultimoError'],
    },
  ]);
}

function siacAplicarDecision_(ev, decision) {
  var campos = {
    estado: decision.reintentar ? 'PENDIENTE' : decision.estado,
    intentos: decision.intentos,
    intentosFirma: decision.intentosFirma,
    ultimoCodigo: String(decision.codigo || '').slice(0, 80),
    ultimoError: siacErrorCorto_(decision.codigo || ''),
    nota: decision.nota || '',
    tsRacha: Number(decision.tsRacha || 0),
  };
  if (decision.reintentar) {
    campos.proximoIntentoAt = new Date(Date.now() + decision.esperaMin * 60 * 1000).toISOString();
  }
  if (campos.estado === 'ENVIADO' || campos.estado === 'SUPERADO') {
    campos.enviadoAt = new Date().toISOString();
  }
  siacFsCommit_([
    {
      name: _siacFsDocName_('sicapOutbox', ev.eventId),
      fields: campos,
      updateMask: Object.keys(campos),
    },
  ]);
  siacAuditAccion_('push_roles', ev.eventId, decision.codigo, ev.ticket || '');
}

function siacMarcarSuperado_(ev) {
  siacFsCommit_([
    {
      name: _siacFsDocName_('sicapOutbox', ev.eventId),
      fields: {
        estado: 'SUPERADO',
        ultimoCodigo: 'SUPERADO',
        enviadoAt: new Date().toISOString(),
      },
      updateMask: ['estado', 'ultimoCodigo', 'enviadoAt'],
    },
  ]);
  siacAuditAccion_('push_roles', ev.eventId, 'SUPERADO', ev.ticket || '');
}

function siacAlertar_(eventId, codigo) {
  var destino = PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_ALERTA_EMAIL') || '';
  var texto = textoAlertaPush_(eventId, codigo);
  try {
    if (destino) MailApp.sendEmail(destino, 'SIAC push de roles', texto);
  } catch (eMail) {}
  siacAuditAccion_('push_roles', eventId, String(codigo || ''), '');
}

function siacAuditAccion_(accion, docId, motivo, ticket) {
  var limpio = String(docId || 'x').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  var id = 'sicapOutbox__' + limpio + '__' + String(Date.now());
  siacFsCommit_([
    {
      name: _siacFsDocName_('auditLog', id),
      fields: {
        actorUid: 'gas',
        actorEmail: 'system@siac',
        coleccion: 'sicapOutbox',
        docId: String(docId || ''),
        rev: 1,
        accion: String(accion || 'push_roles'),
        antes: null,
        despues: null,
        motivo: String(motivo || '').slice(0, 200),
        ticket: String(ticket || ''),
        origen: 'gas',
        codigo: String(motivo || '').slice(0, 80),
      },
      transforms: ['ts'],
    },
  ]);
}

function siacFilasQuery_(respuesta) {
  var filas = Array.isArray(respuesta) ? respuesta : [];
  var out = [];
  var i;
  for (i = 0; i < filas.length; i++) {
    var doc = filas[i] && filas[i].document;
    if (!doc || !doc.fields) continue;
    var data = _siacFsFromFields_(doc.fields);
    data._name = doc.name || '';
    if (!data.eventId && doc.name) {
      var partes = String(doc.name).split('/');
      data.eventId = partes[partes.length - 1];
    }
    out.push(data);
  }
  return out;
}

function cuadreRolesSicapDiario() {
  if (!pushActivo_(PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_PUSH_ACTIVO'))) {
    return { ok: true, enviado: false };
  }
  siacCerrarReintentoCuadre_();
  return siacEjecutarCuadre_('rolesCuadreSiac', '', false, 0);
}

function cargaInicialRolesSicap(ticket, dryRun) {
  if (!siacCuentaPushAutorizada_()) {
    return { ok: false, codigo: 'NO_AUTORIZADO' };
  }
  var t = String(ticket || '').trim();
  if (!ticketSiacValido_(t)) return { ok: false, codigo: 'DATOS' };
  var esDry = dryRun === false ? false : true;
  if (!pushActivo_(PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_PUSH_ACTIVO'))) {
    return { ok: false, codigo: 'APAGADO' };
  }
  return siacEjecutarCuadre_('rolesCargaInicialSiac', t, esDry);
}

function siacEjecutarCuadre_(accion, ticket, dryRun, intentoInicial) {
  var inicio = Date.now();
  var intento = Number(intentoInicial || 0);
  if (!isFinite(intento) || intento < 0) intento = 0;
  var usuarios = siacUsuariosCuadre_({ alertarSedes: intento === 0 });
  if (!usuarios) return { ok: false, codigo: 'CONFIG_INCOMPLETA' };
  if (accion === 'rolesCargaInicialSiac') {
    return siacEnviarCuadre_(accion, ticket, dryRun, usuarios, inicio);
  }
  var ultimo = siacEnviarCuadre_(accion, ticket, dryRun, usuarios, inicio);
  var decision = decidirReintentoCuadre_(ultimo, intento, Math.random());
  if (decision.reenviar) {
    siacGuardarReintentoCuadre_({
      accion: accion,
      ticket: ticket || '',
      dryRun: dryRun === true,
      intento: intento + 1,
      fase: 'cuadre',
    });
    siacProgramarReintentoCuadre_(decision.esperaMs);
    return ultimo;
  }
  siacCerrarReintentoCuadre_();
  if (decision.reenviarDiscrepancias) {
    siacReencolarDiscrepancias_(ultimo.discrepancias || [], usuarios, ticket, inicio);
  }
  if (decision.alertar) siacAlertar_('cuadre', decision.codigo || ultimo.codigo || 'ERROR_INTERNO');
  return ultimo;
}

function siacGuardarReintentoCuadre_(estado) {
  var fase = String(estado.fase || 'cuadre');
  if (fase !== 'discrepancias') fase = 'cuadre';
  var limpio = {
    accion: String(estado.accion || 'rolesCuadreSiac'),
    ticket: String(estado.ticket || ''),
    dryRun: estado.dryRun === true,
    intento: Number(estado.intento || 0),
    fase: fase,
  };
  PropertiesService.getScriptProperties().setProperty('SIAC_ROLES_CUADRE_REINTENTO', JSON.stringify(limpio));
}

function siacLeerReintentoCuadre_() {
  var crudo = '';
  try {
    crudo = PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_CUADRE_REINTENTO') || '';
  } catch (eLeer) {
    crudo = '';
  }
  if (!crudo) return null;
  try {
    var estado = JSON.parse(crudo);
    if (!estado || !estado.accion) return null;
    return estado;
  } catch (eJson) {
    return null;
  }
}

function siacOlvidarReintentoCuadre_() {
  var props = PropertiesService.getScriptProperties();
  try {
    if (props.deleteProperty) props.deleteProperty('SIAC_ROLES_CUADRE_REINTENTO');
    else props.setProperty('SIAC_ROLES_CUADRE_REINTENTO', '');
  } catch (eBorrar) {
    try {
      props.setProperty('SIAC_ROLES_CUADRE_REINTENTO', '');
    } catch (eVacio) {}
  }
}

function siacBorrarTriggersHandler_(handler) {
  var existentes = [];
  try {
    existentes = ScriptApp.getProjectTriggers();
  } catch (eTrig) {
    return;
  }
  var i;
  for (i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === handler) {
      try {
        ScriptApp.deleteTrigger(existentes[i]);
      } catch (eDel) {}
    }
  }
}

function siacProgramarReintentoCuadre_(esperaMs) {
  var plan = decisionProgramacionCuadre_({ reenviar: true, esperaMs: esperaMs });
  siacBorrarTriggersHandler_(plan.handler);
  ScriptApp.newTrigger(plan.handler).timeBased().after(plan.esperaMs).create();
}

function siacCerrarReintentoCuadre_() {
  siacOlvidarReintentoCuadre_();
  siacBorrarReanudarCuadre_();
}

/** Borra el activador público y el que apuntaba a la función privada. */
function siacBorrarReanudarCuadre_() {
  siacBorrarTriggersHandler_('siacReanudarCuadre');
  siacBorrarTriggersHandler_('siacReanudarCuadre_');
}

/** Activador público. Apps Script no dispara una función que termina en guion bajo. */
function siacReanudarCuadre() {
  return siacReanudarCuadre_();
}

/** Activador de una sola vez. Se borra al correr y, si falta otro intento, se vuelve a crear. */
function siacReanudarCuadre_() {
  var estado = siacLeerReintentoCuadre_();
  siacBorrarReanudarCuadre_();
  if (!estado) return { ok: false, codigo: 'SIN_REINTENTO' };
  if (estado.fase === 'discrepancias') return siacContinuarDiscrepancias_();
  return siacEjecutarCuadre_(estado.accion, estado.ticket || '', estado.dryRun === true, estado.intento);
}

function siacDominioPermitido_() {
  var crudo = '';
  try {
    if (typeof getProp === 'function') crudo = getProp('ALLOWED_DOMAIN') || '';
  } catch (eProp) {
    crudo = '';
  }
  if (!crudo) {
    try {
      crudo = PropertiesService.getScriptProperties().getProperty('ALLOWED_DOMAIN') || '';
    } catch (ePs) {
      crudo = '';
    }
  }
  return String(crudo)
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
}

function siacVersionRegistrada_(email) {
  try {
    var doc = siacFsGetDocument('rolesVersiones', email);
    if (!doc || doc.success === false) return null;
    if (!doc.data) return { version: 0, existe: false };
    var n = Number(doc.data.version || 0);
    if (!isFinite(n) || n < 0) n = 0;
    return { version: n, existe: true };
  } catch (eVer) {
    return null;
  }
}

function siacPersistirVersionesCuadre_(usuarios) {
  var writes = [];
  var i;
  for (i = 0; i < (usuarios || []).length; i++) {
    var u = usuarios[i];
    var plan = versionesAPersistir_(u.rolesVersionGuardada, u.versionRegistrada, u.registroConocido);
    if (plan.escribirUsuario && u.docName) {
      writes.push({
        name: u.docName,
        fields: { rolesVersion: plan.version },
        updateMask: ['rolesVersion'],
      });
    }
    if (plan.escribirRegistro && u.email) {
      var writeReg = {
        name: _siacFsDocName_('rolesVersiones', u.email),
        fields: { email: u.email, version: plan.version },
        updateMask: ['email', 'version'],
      };
      if (u.registroExiste === false) writeReg.currentDocument = { exists: false };
      writes.push(writeReg);
    }
  }
  var paso = LOTE_COMMIT_CUADRE_;
  for (i = 0; i < writes.length; i += paso) siacFsCommit_(writes.slice(i, i + paso));
}

function siacUsuariosCuadre_(opciones) {
  var alertarSedes = !opciones || opciones.alertarSedes !== false;
  var dominio = siacDominioPermitido_();
  if (!dominio) {
    siacAuditAccion_('cuadre', 'config', 'dominio ausente', '');
    siacAlertar_('cuadre', 'CONFIG_INCOMPLETA');
    return null;
  }
  var roles = ['AGENTE_CC', 'CORREO_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'AUDITOR'];
  var cursor = '';
  var usuarios = [];
  var guard = 0;
  while (guard < 40) {
    guard++;
    var consulta = {
      from: [{ collectionId: 'users' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'roles' },
          op: 'ARRAY_CONTAINS_ANY',
          value: {
            arrayValue: {
              values: roles.map(function (r) {
                return { stringValue: r };
              }),
            },
          },
        },
      },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: 300,
    };
    if (cursor) consulta.startAt = { values: [{ referenceValue: cursor }], before: false };
    var docs = siacFilasQuery_(siacFsRunQuery_(consulta));
    if (!docs.length) break;
    var i;
    for (i = 0; i < docs.length; i++) {
      var data = docs[i];
      var email = String(data.email || '').trim().toLowerCase();
      var guardada = Number(data.rolesVersion || 0);
      if (!isFinite(guardada) || guardada < 0) guardada = 0;
      var registrada = guardada;
      var registroConocido = true;
      var registroExiste = true;
      if (emailEnDominioConfigurado_(email, dominio) && !(guardada >= 1)) {
        var leida = siacVersionRegistrada_(email);
        if (leida == null) registroConocido = false;
        else {
          registrada = leida.version;
          registroExiste = leida.existe === true;
        }
      }
      var partes = String(data._name || '').split('/');
      usuarios.push({
        email: email,
        roles: data.roles,
        sedeIds: data.sedeIds,
        activo: data.activo !== false,
        version: guardada,
        rolesVersionGuardada: guardada,
        versionRegistrada: registrada,
        registroConocido: registroConocido,
        registroExiste: registroExiste,
        docId: partes[partes.length - 1] || '',
        docName: data._name || '',
      });
    }
    if (docs.length < 300) break;
    cursor = docs[docs.length - 1]._name || '';
    if (!cursor) break;
  }
  var preparado = prepararUsuariosCuadre_(usuarios, dominio);
  if (preparado.excluidos > 0) {
    siacAuditAccion_('cuadre', 'excluidos', preparado.motivo || motivoExcluidosCuadre_(preparado.excluidos), '');
  }
  if (alertarSedes && preparado.sede > 0) {
    siacAlertar_(
      'cuadre',
      'SEDE_INVALIDA n=' + String(preparado.sede) + ' hash=' + siacSha256Hex_(preparado.textoHashSede || '')
    );
  }
  if (!preparado.usuarios.length && preparado.excluidos - preparado.sede > 0) {
    siacAlertar_('cuadre', 'CONFIG_INCOMPLETA');
    return null;
  }
  siacPersistirVersionesCuadre_(preparado.usuarios);
  return preparado.usuarios;
}

function siacEnviarCuadre_(accion, ticket, dryRun, usuarios, inicioMs) {
  var inicio = Number(inicioMs || Date.now());
  var fecha = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var cuadreId = Utilities.getUuid().toLowerCase();
  var lista = listaCanonicaPush_(usuarios);
  var hash = siacSha256Hex_(lista);
  var cuerpos = bloquesDeCuadre_(usuarios, {
    fecha: fecha,
    cuadreId: cuadreId,
    hash: hash,
    accion: accion,
    ticket: ticket,
    dryRun: dryRun,
  });
  var i;
  var ultimo = { jsonOk: false, codigo: 'ERROR_INTERNO', hash_ok: false };
  var corto = false;
  for (i = 0; i < cuerpos.length; i++) {
    if (presupuestoCuadreAgotado_(inicio, Date.now())) {
      siacAlertar_('cuadre', 'PRESUPUESTO n=' + String(i) + ' hash=' + hash);
      ultimo = { jsonOk: true, codigo: 'PRESUPUESTO', hash_ok: false, cuerpo: {} };
      corto = true;
      break;
    }
    var sobre = {
      action: accion,
      eventId: Utilities.getUuid().toLowerCase(),
      ts: Date.now(),
      cuerpo: cuerpos[i],
      firma: '',
    };
    ultimo = siacEnviarSobre_(sobre);
    if (!ultimo.jsonOk || ultimo.codigo !== 'OK') break;
  }
  var cuerpo = ultimo && ultimo.cuerpo ? ultimo.cuerpo : {};
  if (accion === 'rolesCargaInicialSiac') {
    siacAuditAccion_(
      'carga_inicial',
      cuadreId,
      'dryRun=' + (dryRun ? 'true' : 'false') + ' total=' + usuarios.length + ' bloques=' + cuerpos.length,
      ticket
    );
    return {
      ok: ultimo.jsonOk === true && ultimo.codigo === 'OK',
      codigo: ultimo.codigo,
      jsonOk: ultimo.jsonOk,
      cuadreId: cuadreId,
      total: usuarios.length,
    };
  }
  var hashOk = cuerpo.hash_ok === true;
  var discrepancias = Array.isArray(cuerpo.discrepancias) ? cuerpo.discrepancias : [];
  var motivo =
    'total=' +
    usuarios.length +
    ' bloques=' +
    cuerpos.length +
    ' hash_ok=' +
    (hashOk ? 'true' : 'false') +
    ' discrepancias=' +
    discrepancias.length +
    (corto ? ' presupuesto=1' : '');
  siacAuditAccion_('cuadre', cuadreId, motivo, '');
  return {
    ok: ultimo.jsonOk === true && ultimo.codigo === 'OK',
    codigo: ultimo.codigo,
    jsonOk: ultimo.jsonOk,
    hash_ok: hashOk,
    discrepancias: discrepancias,
    cuadreId: cuadreId,
    total: usuarios.length,
  };
}

function siacNombreColaDiscrepancias_() {
  return _siacFsDocName_('sicapOutboxCola', 'discrepancias');
}

function siacWritesDiscrepancias_(emails, usuarios, ticket) {
  var porCorreo = {};
  var writes = [];
  var i;
  var ahora = new Date().toISOString();
  var listaUsuarios = usuarios || [];
  var listaEmails = emails || [];
  for (i = 0; i < listaUsuarios.length; i++) porCorreo[listaUsuarios[i].email] = listaUsuarios[i];
  for (i = 0; i < listaEmails.length; i++) {
    var usuario = porCorreo[String(listaEmails[i] || '').trim().toLowerCase()];
    if (!usuario) continue;
    var eventId = String(Utilities.getUuid() || '').toLowerCase();
    var plan = planReenvioDiscrepancia_(usuario, eventId);
    if (!plan.cuerpo) continue;
    var cuerpoUsuario = usuario;
    if (ticket && ticketSiacValido_(ticket)) {
      cuerpoUsuario = {
        email: usuario.email,
        roles: usuario.roles,
        sedeIds: usuario.sedeIds,
        activo: usuario.activo,
        version: usuario.version,
        ticket: ticket,
      };
      plan = planReenvioDiscrepancia_(cuerpoUsuario, plan.eventId);
      if (!plan.cuerpo) continue;
    }
    writes.push({
      name: _siacFsDocName_('sicapOutbox', plan.eventId),
      fields: {
        eventId: plan.eventId,
        action: 'rolesCambioSiac',
        email: cuerpoUsuario.email,
        version: plan.version,
        cuerpo: plan.cuerpo,
        ticket: ticket || '',
        estado: 'PENDIENTE',
        intentos: 0,
        intentosFirma: 0,
        proximoIntentoAt: ahora,
        ultimoCodigo: '',
        ultimoError: '',
        nota: 'discrepancia',
        creadoAt: ahora,
        enviadoAt: '',
        esBaja: cuerpoUsuario.activo === false || !(cuerpoUsuario.roles || []).length,
        tsRacha: 0,
      },
    });
  }
  return writes;
}

/** Lotes de 400 dentro del presupuesto. Lo que no entra queda en Firestore, sin correos en properties. */
function siacCommitirDiscrepancias_(writes, inicioMs, ticket) {
  var lista = writes || [];
  var inicio = Number(inicioMs);
  if (!isFinite(inicio)) inicio = Date.now();
  var paso = LOTE_COMMIT_CUADRE_;
  var i = 0;
  for (; i < lista.length; i += paso) {
    if (presupuestoCuadreAgotado_(inicio, Date.now())) {
      siacDejarDiscrepanciasPendientes_(lista.slice(i), ticket);
      return { completo: false, desde: i, pendientes: lista.length - i };
    }
    siacFsCommit_(lista.slice(i, i + paso));
  }
  return { completo: true, desde: lista.length, pendientes: 0 };
}

function siacDejarDiscrepanciasPendientes_(writes, ticket) {
  siacFsCommit_([
    {
      name: siacNombreColaDiscrepancias_(),
      fields: {
        n: writes.length,
        pendiente: JSON.stringify(writes),
      },
    },
  ]);
  siacGuardarReintentoCuadre_({
    accion: 'discrepancias',
    ticket: ticket || '',
    dryRun: false,
    intento: 0,
    fase: 'discrepancias',
  });
  siacProgramarReintentoCuadre_(60000);
}

function siacBorrarColaDiscrepancias_() {
  try {
    siacFsCommit_([{ delete: siacNombreColaDiscrepancias_() }]);
  } catch (eBorrarCola) {}
}

function siacContinuarDiscrepancias_() {
  var crudo = '';
  try {
    var doc = siacFsGetDocument('sicapOutboxCola', 'discrepancias');
    if (doc && doc.data && doc.data.pendiente) crudo = String(doc.data.pendiente);
  } catch (eLeerCola) {
    siacProgramarReintentoCuadre_(60000);
    return { completo: false, codigo: 'ERROR_INTERNO' };
  }
  var writes = [];
  try {
    writes = JSON.parse(crudo);
  } catch (eJsonCola) {
    writes = [];
  }
  if (!Array.isArray(writes)) writes = [];
  var estado = siacLeerReintentoCuadre_() || {};
  var resultado = siacCommitirDiscrepancias_(writes, Date.now(), estado.ticket || '');
  if (resultado.completo) {
    siacBorrarColaDiscrepancias_();
    siacCerrarReintentoCuadre_();
  }
  return resultado;
}

function siacReencolarDiscrepancias_(emails, usuarios, ticket, inicioMs) {
  var writes = siacWritesDiscrepancias_(emails, usuarios, ticket);
  var inicio = inicioMs == null ? Date.now() : inicioMs;
  return siacCommitirDiscrepancias_(writes, inicio, ticket);
}

/** ENVIADO y SUPERADO de más de 35 días. No borra. // SIAC-2026-10-0001 */
function exportarSicapOutboxAntiguo_() {
  var corte = Date.now() - 35 * 24 * 60 * 60 * 1000;
  var filas = siacFilasQuery_(
    siacFsRunQuery_({
      from: [{ collectionId: 'sicapOutbox' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'estado' },
          op: 'IN',
          value: { arrayValue: { values: [{ stringValue: 'ENVIADO' }, { stringValue: 'SUPERADO' }] } },
        },
      },
      limit: 200,
    })
  );
  var viejos = [];
  var i;
  for (i = 0; i < filas.length; i++) {
    var marca = Date.parse(filas[i].enviadoAt || filas[i].creadoAt || '');
    if (marca && marca < corte) viejos.push(filas[i]);
  }
  var fileId = '';
  try {
    fileId = String(getProp('ID_FILE_HIST_OUTBOX') || '').trim();
  } catch (eProp) {
    fileId = '';
  }
  if (!fileId || !viejos.length) return { ok: true, filas: viejos.length, exportado: false };
  var libro = SpreadsheetApp.openById(fileId);
  var hoja = libro.getSheets()[0];
  var valores = viejos.map(function (f) {
    return [f.eventId || '', f.email || '', f.version || '', f.estado || '', f.creadoAt || '', f.enviadoAt || '', f.ultimoCodigo || ''];
  });
  if (valores.length) hoja.getRange(hoja.getLastRow() + 1, 1, valores.length, 7).setValues(valores);
  return { ok: true, filas: viejos.length, exportado: true };
}
