/**
 * Cola de roles hacia SICAP y cuadre diario. No envía si el interruptor está apagado.
 * Los triggers se instalan desde el editor; este archivo no los ejecuta.
 * // SIAC-SEG-2026-001
 */

function configurarSicapRolesPushUrl(url) {
  var v = String(url || '').trim();
  if (v.indexOf('https://') !== 0) return { success: false, message: 'URL https requerida.' };
  PropertiesService.getScriptProperties().setProperty('SIAC_ROLES_PUSH_URL', v);
  return { success: true, message: 'SIAC_ROLES_PUSH_URL guardada.' };
}

function configurarSicapRolesPushToken(token) {
  var props = PropertiesService.getScriptProperties();
  var anterior = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  if (anterior) props.setProperty('SIAC_ROLES_PUSH_TOKEN_ANTERIOR', anterior);
  props.setProperty('SIAC_ROLES_PUSH_TOKEN', String(token || '').trim());
  return { success: true, message: 'Token de push guardado.' };
}

function configurarSicapRolesPushActivo(activo) {
  PropertiesService.getScriptProperties().setProperty(
    'SIAC_ROLES_PUSH_ACTIVO',
    activo ? 'true' : 'false'
  );
  return { success: true, message: 'SIAC_ROLES_PUSH_ACTIVO=' + (activo ? 'true' : 'false') };
}

function instalarTriggerSicapOutbox() {
  return siacInstalarReloj_('procesarSicapOutbox', 5);
}

function instalarTriggerCuadreRolesSicap() {
  var existentes = ScriptApp.getProjectTriggers();
  var i;
  for (i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === 'cuadreRolesSicapDiario') {
      ScriptApp.deleteTrigger(existentes[i]);
    }
  }
  ScriptApp.newTrigger('cuadreRolesSicapDiario').timeBased().atHour(2).everyDays(1).inTimezone('America/El_Salvador').create();
  return { success: true, message: 'Trigger cuadre 02:00 America/El_Salvador.' };
}

function siacInstalarReloj_(handler, minutos) {
  var existentes = ScriptApp.getProjectTriggers();
  var i;
  for (i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === handler) ScriptApp.deleteTrigger(existentes[i]);
  }
  ScriptApp.newTrigger(handler).timeBased().everyMinutes(minutos).create();
  return { success: true, message: 'Trigger ' + handler + ' cada ' + minutos + ' min.' };
}

function siacBackoffMinutos_(intentos, aleatorio) {
  var exp = Math.pow(2, Number(intentos) || 0);
  var base = exp > 60 ? 60 : exp;
  var factor = 1 + ((Number(aleatorio) || 0) - 0.5) * 0.4;
  if (factor < 0.8) factor = 0.8;
  if (factor > 1.2) factor = 1.2;
  return base * factor;
}

function siacCoalescerPorVersion_(eventos) {
  var mejor = {};
  var i;
  for (i = 0; i < eventos.length; i++) {
    var ev = eventos[i];
    var email = String(ev.email || '');
    if (!mejor[email] || Number(ev.version || 0) >= Number(mejor[email].version || 0)) {
      mejor[email] = ev;
    }
  }
  var enviar = [];
  var superados = [];
  for (i = 0; i < eventos.length; i++) {
    if (eventos[i].eventId && mejor[eventos[i].email] && mejor[eventos[i].email].eventId === eventos[i].eventId) {
      enviar.push(eventos[i]);
    } else {
      superados.push(eventos[i]);
    }
  }
  return { enviar: enviar, superados: superados };
}

function siacListaCanonicaRoles_(usuarios) {
  var filas = (usuarios || []).slice().sort(function (a, b) {
    return String(a.email).localeCompare(String(b.email));
  });
  return filas
    .map(function (u) {
      var roles = (u.roles || []).slice().sort().join(',');
      var sedes = (u.sedeIds || []).slice().sort().join(',');
      return [u.email, roles, sedes, u.activo !== false ? '1' : '0', String(u.version || 0)].join('|');
    })
    .join('\n');
}

function siacHashLista_(lista) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, lista, Utilities.Charset.UTF_8);
  return bytes
    .map(function (b) {
      var v = (b + 256) % 256;
      var h = v.toString(16);
      return h.length === 1 ? '0' + h : h;
    })
    .join('');
}

function siacFirmaRolesPush_(ts, eventId, payload, token) {
  var msg = String(ts) + '.' + String(eventId) + '.' + JSON.stringify(payload);
  var raw = Utilities.computeHmacSha256Signature(msg, token);
  return raw
    .map(function (b) {
      var v = (b + 256) % 256;
      var h = v.toString(16);
      return h.length === 1 ? '0' + h : h;
    })
    .join('');
}

function procesarSicapOutbox() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) return { ok: true, tomados: 0 };
  var inicio = Date.now();
  try {
    var activo = PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_PUSH_ACTIVO') === 'true';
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
                value: { timestampValue: new Date().toISOString() },
              },
            },
          ],
        },
      },
      limit: 50,
    });
    var eventos = siacFilasQuery_(consulta);
    var grupos = siacCoalescerPorVersion_(eventos);
    var i;
    for (i = 0; i < grupos.superados.length; i++) {
      siacMarcarOutbox_(grupos.superados[i], 'SUPERADO', '');
    }
    if (!activo) return { ok: true, tomados: eventos.length, enviados: 0 };
    for (i = 0; i < grupos.enviar.length; i++) {
      if (Date.now() - inicio > 4.5 * 60 * 1000) break;
      siacEnviarEventoRoles_(grupos.enviar[i]);
    }
    return { ok: true, tomados: eventos.length };
  } finally {
    lock.releaseLock();
  }
}

function siacEnviarEventoRoles_(ev) {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('SIAC_ROLES_PUSH_URL') || '';
  var token = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  if (!url || !token) {
    siacReintentarOutbox_(ev, 'sin url o token');
    return;
  }
  var ts = String(Date.now());
  var firma = siacFirmaRolesPush_(ts, ev.eventId, ev.payload, token);
  try {
    var resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        tipo: 'ROLES',
        eventId: ev.eventId,
        ts: ts,
        payload: ev.payload,
        firma: firma,
      }),
    });
    if (resp.getResponseCode() >= 300) {
      siacReintentarOutbox_(ev, 'http ' + resp.getResponseCode());
      return;
    }
    siacMarcarOutbox_(ev, 'ENVIADO', '');
  } catch (err) {
    siacReintentarOutbox_(ev, String(err && err.message ? err.message : err));
  }
}

function siacReintentarOutbox_(ev, error) {
  var intentos = Number(ev.intentos || 0) + 1;
  if (intentos >= 12) {
    siacMarcarOutbox_(ev, 'FALLIDO', error);
    siacFsCommitAuditado_('sicapOutbox', ev.eventId, null, {
      actorEmail: 'system@siac',
      motivo: 'push FALLIDO',
      ticket: 'SIAC-SEG-2026-001',
      origen: 'gas',
    });
    try {
      var aviso = PropertiesService.getScriptProperties().getProperty('SIAC_ROLES_PUSH_AVISO') || '';
      if (aviso) MailApp.sendEmail(aviso, 'SIAC push de roles FALLIDO', ev.email || ev.eventId);
    } catch (ignore) {}
    return;
  }
  var espera = siacBackoffMinutos_(intentos, Math.random());
  var cuando = new Date(Date.now() + espera * 60 * 1000).toISOString();
  siacFsCommit_([
    {
      name: _siacFsDocName_('sicapOutbox', ev.eventId),
      fields: { intentos: intentos, proximoIntentoAt: cuando, ultimoError: String(error).slice(0, 300), estado: 'PENDIENTE' },
      updateMask: ['intentos', 'proximoIntentoAt', 'ultimoError', 'estado'],
    },
  ]);
}

function siacMarcarOutbox_(ev, estado, error) {
  siacFsCommit_([
    {
      name: _siacFsDocName_('sicapOutbox', ev.eventId),
      fields: {
        estado: estado,
        ultimoError: String(error || '').slice(0, 300),
        enviadoAt: estado === 'ENVIADO' ? new Date().toISOString() : '',
      },
      updateMask: ['estado', 'ultimoError', 'enviadoAt'],
    },
  ]);
}

function siacFilasQuery_(respuesta) {
  var filas = Array.isArray(respuesta) ? respuesta : [];
  var out = [];
  var i;
  for (i = 0; i < filas.length; i++) {
    var doc = filas[i] && filas[i].document;
    if (!doc || !doc.fields || !doc.name) continue;
    var data = _siacFsFromFields_(doc.fields);
    var partes = String(doc.name).split('/');
    data.eventId = data.eventId || partes[partes.length - 1];
    out.push(data);
  }
  return out;
}

function cuadreRolesSicapDiario() {
  var roles = ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC', 'AUDITOR'];
  var pagina = '';
  var usuarios = [];
  var guard = 0;
  while (guard < 20) {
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
      limit: 300,
    };
    if (pagina) consulta.startAt = { values: [{ referenceValue: pagina }], before: false };
    var filas = siacFsRunQuery_(consulta);
    var docs = Array.isArray(filas) ? filas : [];
    if (!docs.length) break;
    var i;
    var ultimo = '';
    for (i = 0; i < docs.length; i++) {
      var doc = docs[i] && docs[i].document;
      if (!doc || !doc.fields) continue;
      var data = _siacFsFromFields_(doc.fields);
      usuarios.push({
        email: String(data.email || '').toLowerCase(),
        roles: siacRolesPushDe_(data.roles),
        sedeIds: data.sedeIds || [],
        activo: data.activo !== false,
        version: Number(data.rolesVersion || 0),
      });
      ultimo = doc.name;
    }
    if (docs.length < 300 || !ultimo) break;
    pagina = ultimo;
  }
  var lista = siacListaCanonicaRoles_(usuarios);
  var hash = siacHashLista_(lista);
  var bloques = [];
  var tam = 500;
  var n;
  for (n = 0; n < usuarios.length || n === 0; n += tam) {
    bloques.push(usuarios.slice(n, n + tam));
    if (!usuarios.length) break;
  }
  var discrepancias = [];
  for (n = 0; n < bloques.length; n++) {
    var resp = siacEnviarCuadre_(lista, hash, usuarios.length, n + 1, bloques.length, bloques[n]);
    if (resp && resp.discrepancias && resp.discrepancias.length) {
      discrepancias = discrepancias.concat(resp.discrepancias);
    }
  }
  var d;
  for (d = 0; d < discrepancias.length; d++) {
    siacReencolarEmail_(String(discrepancias[d] || '').toLowerCase(), usuarios);
  }
  siacFsCommitAuditado_('auditLog', 'cuadre__' + Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyyMMdd') + '__1', {
    coleccion: 'cuadre',
    docId: Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd'),
    rev: 1,
    accion: 'cuadre',
    origen: 'gas',
    actorEmail: 'system@siac',
    actorUid: 'gas',
    motivo: 'cuadre diario',
    ticket: 'SIAC-SEG-2026-001',
  }, {
    actorEmail: 'system@siac',
    motivo: 'cuadre diario',
    ticket: 'SIAC-SEG-2026-001',
    origen: 'gas',
  });
  return { ok: true, total: usuarios.length, hash: hash, discrepancias: discrepancias.length };
}

function siacEnviarCuadre_(lista, hash, total, bloque, totalBloques, items) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SIAC_ROLES_PUSH_ACTIVO') !== 'true') return { discrepancias: [] };
  var url = props.getProperty('SIAC_ROLES_PUSH_URL') || '';
  var token = props.getProperty('SIAC_ROLES_PUSH_TOKEN') || '';
  if (!url || !token) return { discrepancias: [] };
  var ts = String(Date.now());
  var eventId = 'cuadre-' + bloque;
  var payload = { fecha: ts, total: total, hash: hash, bloque: bloque, totalBloques: totalBloques, items: items };
  var firma = siacFirmaRolesPush_(ts, eventId, payload, token);
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({ tipo: 'CUADRE', eventId: eventId, ts: ts, payload: payload, firma: firma, lista: lista }),
  });
  if (resp.getResponseCode() >= 300) return { discrepancias: [] };
  try {
    return JSON.parse(resp.getContentText() || '{}');
  } catch (ignore) {
    return { discrepancias: [] };
  }
}

function siacReencolarEmail_(email, usuarios) {
  var i;
  for (i = 0; i < usuarios.length; i++) {
    if (usuarios[i].email !== email) continue;
    var eventId = Utilities.getUuid();
    siacFsCommit_([
      {
        name: _siacFsDocName_('sicapOutbox', eventId),
        fields: {
          eventId: eventId,
          email: email,
          version: usuarios[i].version,
          payload: usuarios[i],
          estado: 'PENDIENTE',
          intentos: 0,
          proximoIntentoAt: new Date().toISOString(),
          ultimoError: 'cuadre',
          creadoAt: new Date().toISOString(),
          enviadoAt: '',
        },
      },
    ]);
  }
}
