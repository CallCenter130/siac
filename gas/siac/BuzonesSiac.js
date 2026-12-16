/**
 * Buzones Gmail — nativo SIAC (plantilla lógica del CRM CallCenter, sin depender de ese proyecto).
 * Web App SIAC debe ejecutarse como asesorialaboral@mtps.gob.sv (executeAs USER_DEPLOYING).
 *
 * Properties:
 *   GMAIL_CUENTA_BUZONES (default asesorialaboral@mtps.gob.sv)
 *   ID token de Firebase + rol por acción (exigirAccesoApiSiac_); sin token compartido
 *
 * Cuota Gmail (evitar agotar Workspace ~50k ops/día):
 *   - listCorreos: CacheService 90 s (0 Gmail si hay caché)
 *   - syncCorreos: cooldown 120 s entre lecturas reales a Gmail
 *   - tope 50 hilos; sin getLabels() por hilo (búsquedas tipadas)
 *
 * API (WebApi doGet):
 *   page=api&action=pingBuzones|listCorreos|syncCorreos|detalleCorreo
 */

var SIAC_BUZONES_DEFAULT_CUENTA_ = 'asesorialaboral@mtps.gob.sv';
var SIAC_BUZONES_CACHE_SEC_ = 90;
var SIAC_BUZONES_SYNC_COOLDOWN_MS_ = 120000;
var SIAC_BUZONES_MAX_HILOS_ = 50;

var SIAC_BUZONES_DEFS_ = [
  {
    badge: 'asesoria',
    buzon: 'asesorialaboral@mtps.gob.sv',
    labels: ['Asesoría Laboral', 'Asesoria Laboral']
  },
  {
    badge: 'sugerencias',
    buzon: 'buzon.sugerencias@mtps.gob.sv',
    labels: ['Buzón Sugerencias', 'Buzon Sugerencias', '[Buzón de Sugerencias]']
  }
];

function siacGmailCuentaBuzones_() {
  return String(
    PropertiesService.getScriptProperties().getProperty('GMAIL_CUENTA_BUZONES') ||
      SIAC_BUZONES_DEFAULT_CUENTA_
  )
    .trim()
    .toLowerCase();
}

function siacGmailServicioOk_() {
  try {
    var eff = Session.getEffectiveUser() && Session.getEffectiveUser().getEmail();
    return String(eff || '')
      .trim()
      .toLowerCase() === siacGmailCuentaBuzones_();
  } catch (e) {
    return false;
  }
}

/** Correo del agente = identidad verificada del ID token (no un parámetro del cliente). */
function siacBuzonesAgenteVerificado_() {
  var ident = typeof siacIdentidadVerificada_ === 'function' ? siacIdentidadVerificada_() : null;
  var email = String((ident && ident.email) || '')
    .toLowerCase()
    .trim();
  if (!email || !/@mtps\.gob\.sv$/i.test(email)) throw new Error('No autorizado');
  return email;
}

function siacParseEmailFrom_(fromHeader) {
  var s = String(fromHeader || '');
  var m = s.match(/<([^>]+)>/);
  if (m) return String(m[1]).trim().toLowerCase();
  if (s.indexOf('@') >= 0) return s.trim().toLowerCase();
  return '';
}

function siacParseNombreFrom_(fromHeader) {
  var s = String(fromHeader || '').trim();
  var m = s.match(/^"?([^"<]+)"?\s*</);
  if (m) return String(m[1]).trim();
  return '';
}

function siacFormatFecha_(d) {
  if (!d) return '';
  try {
    return Utilities.formatDate(d, 'America/El_Salvador', 'yyyy-MM-dd HH:mm');
  } catch (e) {
    return String(d);
  }
}

/** Listado liviano: 1 mensaje (último), sin getLabels. */
function siacMapThreadLite_(thread, def) {
  var msgs = thread.getMessages();
  var msg = msgs.length ? msgs[msgs.length - 1] : null;
  if (!msg) return null;
  var from = msg.getFrom();
  var body = String(msg.getPlainBody() || '');
  return {
    id: thread.getId(),
    threadId: thread.getId(),
    gmailOnly: true,
    buzon: def.buzon,
    buzonBadge: def.badge,
    de: from,
    deRaw: from,
    emailRemitente: siacParseEmailFrom_(from),
    nombreRemitente: siacParseNombreFrom_(from),
    faltaEmailRemitente: !siacParseEmailFrom_(from),
    asunto: String(msg.getSubject() || thread.getFirstMessageSubject() || ''),
    resumen: body.substring(0, 200),
    cuerpo: body.substring(0, 800),
    fecha: siacFormatFecha_(msg.getDate() || thread.getLastMessageDate()),
    fechaTs: (msg.getDate() || thread.getLastMessageDate() || new Date()).getTime(),
    estado: 'RECIBIDO',
    keyCiudadano: '',
    rowIdGestion: '',
    respuestaEnviada: '',
    agenteAsignado: ''
  };
}

function siacUserLabelNames_() {
  try {
    var raw = CacheService.getScriptCache().get('siac_buz_labels');
    if (raw) return JSON.parse(raw);
  } catch (e0) {
    /* ignore */
  }
  var names = [];
  try {
    names = GmailApp.getUserLabels().map(function (l) {
      return l.getName();
    });
    CacheService.getScriptCache().put('siac_buz_labels', JSON.stringify(names), 3600);
  } catch (e) {
    Logger.log('siacUserLabelNames_: ' + e.message);
  }
  return names;
}

function siacResolverDefs_() {
  var out = [];
  var userLabels = siacUserLabelNames_();

  SIAC_BUZONES_DEFS_.forEach(function (def) {
    var found = [];
    def.labels.forEach(function (want) {
      if (
        userLabels.some(function (n) {
          return n.toLowerCase() === String(want).toLowerCase();
        })
      ) {
        found.push(want);
      }
    });
    if (!found.length) {
      userLabels.forEach(function (n) {
        var low = n.toLowerCase();
        if (def.badge === 'sugerencias' && /sugerencia|buz[oó]n.*suger/i.test(low)) found.push(n);
        if (def.badge === 'asesoria' && /asesor[ií]a/i.test(low)) found.push(n);
      });
    }
    out.push({
      badge: def.badge,
      buzon: def.buzon,
      labels: found.length ? found : def.labels.slice()
    });
  });
  return out;
}

function siacCacheKey_(filtro) {
  return 'siac_buz_' + String(filtro || 'general');
}

function siacLeerCache_(filtro) {
  try {
    var raw = CacheService.getScriptCache().get(siacCacheKey_(filtro));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function siacGuardarCache_(filtro, payload) {
  try {
    CacheService.getScriptCache().put(
      siacCacheKey_(filtro),
      JSON.stringify(payload),
      SIAC_BUZONES_CACHE_SEC_
    );
  } catch (e) {
    Logger.log('siacGuardarCache_: ' + e.message);
  }
}

function siacInvalidarCachesBuzones_() {
  try {
    var c = CacheService.getScriptCache();
    c.remove(siacCacheKey_('general'));
    c.remove(siacCacheKey_('asesoria'));
    c.remove(siacCacheKey_('sugerencias'));
    c.remove(siacCacheKey_('todos'));
  } catch (e) {
    /* ignore */
  }
}

function siacBuscarPorEtiqueta_(def, max, intoItems, seen) {
  def.labels.forEach(function (labelName) {
    if (intoItems.length >= max) return;
    var q =
      'is:unread in:inbox label:"' +
      String(labelName).replace(/"/g, '') +
      '" -category:promotions -category:social';
    var threads;
    try {
      threads = GmailApp.search(q, 0, max);
    } catch (e) {
      Logger.log('siacBuscarPorEtiqueta_ ' + labelName + ': ' + e.message);
      return;
    }
    threads.forEach(function (thread) {
      if (intoItems.length >= max) return;
      var tid = thread.getId();
      if (seen[tid]) return;
      seen[tid] = true;
      var mapped = siacMapThreadLite_(thread, def);
      if (mapped) intoItems.push(mapped);
    });
  });
}

/**
 * Máx. ~3 búsquedas Gmail + 1 getMessages por hilo (tope 50).
 * Sin getLabels() por hilo (eso multiplicaba la cuota en el CRM).
 */
/**
 * Total real de pendientes (sin el tope de hilos), con lecturas baratas de contadores de Gmail:
 *  - general / todos: no leídos de la bandeja de entrada;
 *  - asesoria / sugerencias: no leídos de las etiquetas del buzón.
 * Devuelve null si no se puede calcular (el front usa entonces `total`).
 */
function siacTotalRealPendientes_(filtro) {
  var f = String(filtro || 'general');
  try {
    if (f === 'general' || f === 'todos') {
      return GmailApp.getInboxUnreadCount();
    }
    var total = 0;
    var defs = siacResolverDefs_();
    var encontrado = false;
    defs.forEach(function (def) {
      if (f !== def.badge) return;
      def.labels.forEach(function (labelName) {
        try {
          var lab = GmailApp.getUserLabelByName(labelName);
          if (lab) {
            total += lab.getUnreadCount();
            encontrado = true;
          }
        } catch (e2) {
          Logger.log('siacTotalRealPendientes_ ' + labelName + ': ' + e2.message);
        }
      });
    });
    return encontrado ? total : null;
  } catch (e) {
    Logger.log('siacTotalRealPendientes_: ' + e.message);
    return null;
  }
}

function siacBuscarPendientes_(filtro, limite) {
  var max = Math.min(Number(limite) || SIAC_BUZONES_MAX_HILOS_, SIAC_BUZONES_MAX_HILOS_);
  var defs = siacResolverDefs_();
  var items = [];
  var seen = {};
  var counts = { asesoria: 0, sugerencias: 0 };
  var f = String(filtro || 'general');

  try {
    if (f === 'general' || f === 'todos') {
      defs.forEach(function (def) {
        siacBuscarPorEtiqueta_(def, max, items, seen);
      });
      if (items.length < max) {
        var threadsGen = GmailApp.search(
          'is:unread in:inbox -category:promotions -category:social',
          0,
          max
        );
        threadsGen.forEach(function (thread) {
          if (items.length >= max) return;
          var tid = thread.getId();
          if (seen[tid]) return;
          seen[tid] = true;
          var mapped = siacMapThreadLite_(thread, {
            badge: 'general',
            buzon: siacGmailCuentaBuzones_(),
            labels: []
          });
          if (mapped) items.push(mapped);
        });
      }
    } else {
      defs.forEach(function (def) {
        if (f !== def.badge) return;
        siacBuscarPorEtiqueta_(def, max, items, seen);
      });
    }
  } catch (e) {
    Logger.log('siacBuscarPendientes_: ' + e.message);
    return {
      success: false,
      message: String(e.message || e),
      data: [],
      total: 0,
      asesoria: 0,
      sugerencias: 0,
      gmailCuenta: siacGmailCuentaBuzones_(),
      gmailOk: siacGmailServicioOk_(),
      fromCache: false
    };
  }

  items.forEach(function (it) {
    if (it.buzonBadge === 'asesoria') counts.asesoria++;
    if (it.buzonBadge === 'sugerencias') counts.sugerencias++;
  });

  items.sort(function (a, b) {
    return (b.fechaTs || 0) - (a.fechaTs || 0);
  });

  var totalReal = siacTotalRealPendientes_(f);
  if (totalReal !== null && totalReal < items.length) totalReal = items.length;

  return {
    success: true,
    data: items.slice(0, max),
    total: items.length,
    totalReal: totalReal === null ? items.length : totalReal,
    asesoria: counts.asesoria,
    sugerencias: counts.sugerencias,
    gmailCuenta: siacGmailCuentaBuzones_(),
    gmailOk: siacGmailServicioOk_(),
    fromCache: false
  };
}

function siacListCorreos_(filtro, limite) {
  if (!siacGmailServicioOk_()) {
    return {
      success: false,
      message:
        'Gmail SIAC no ejecuta como ' +
        siacGmailCuentaBuzones_() +
        '. Redesplegar Web App GAS SIAC como esa cuenta (executeAs USER_DEPLOYING).',
      data: [],
      total: 0,
      asesoria: 0,
      sugerencias: 0,
      gmailCuenta: siacGmailCuentaBuzones_(),
      gmailOk: false,
      fromCache: false
    };
  }

  var f = filtro || 'general';
  var cached = siacLeerCache_(f);
  if (cached && cached.success) {
    cached.fromCache = true;
    cached.message = cached.message || 'Caché (' + SIAC_BUZONES_CACHE_SEC_ + ' s) — sin Gmail';
    return cached;
  }

  var fresh = siacBuscarPendientes_(f, limite);
  if (fresh.success) siacGuardarCache_(f, fresh);
  return fresh;
}

function siacSyncCorreos_(filtro, limite) {
  if (!siacGmailServicioOk_()) {
    return siacListCorreos_(filtro, limite);
  }

  var props = PropertiesService.getScriptProperties();
  var last = Number(props.getProperty('SIAC_BUZONES_LAST_SYNC_MS') || '0') || 0;
  var ahora = Date.now();
  var espera = SIAC_BUZONES_SYNC_COOLDOWN_MS_ - (ahora - last);
  if (last && espera > 0) {
    var cached = siacLeerCache_(filtro || 'general') || siacListCorreos_(filtro, limite);
    cached.message =
      'Sync en espera ' + Math.ceil(espera / 1000) + ' s (protege cuota Gmail). Mostrando caché.';
    cached.fromCache = true;
    cached.omitido = true;
    return cached;
  }

  siacInvalidarCachesBuzones_();
  props.setProperty('SIAC_BUZONES_LAST_SYNC_MS', String(ahora));
  var out = siacBuscarPendientes_(filtro || 'general', limite);
  if (out.success) {
    siacGuardarCache_(filtro || 'general', out);
    out.message =
      'Actualizado desde Gmail (próximo sync en ' + SIAC_BUZONES_SYNC_COOLDOWN_MS_ / 1000 + ' s)';
  }
  return out;
}

function siacIdHiloOk_(id) {
  return /^[a-f0-9]{8,40}$/i.test(String(id || '').trim());
}

function siacDetalleCorreo_(threadId, agenteEmail) {
  if (!siacIdHiloOk_(threadId)) return { success: false, message: 'Identificador de hilo inválido' };
  if (!siacGmailServicioOk_()) {
    return {
      success: false,
      message: 'Gmail no configurado como ' + siacGmailCuentaBuzones_()
    };
  }
  try {
    var thread = GmailApp.getThreadById(String(threadId));
    if (!thread) return { success: false, message: 'Hilo no encontrado' };
    var msgs = thread.getMessages();
    var parts = [];
    var maxMsg = Math.min(msgs.length, 5);
    for (var i = Math.max(0, msgs.length - maxMsg); i < msgs.length; i++) {
      var m = msgs[i];
      parts.push(
        '--- ' +
          siacFormatFecha_(m.getDate()) +
          ' · ' +
          m.getFrom() +
          ' ---\n' +
          String(m.getPlainBody() || '').substring(0, 3000)
      );
    }
    var last = msgs.length ? msgs[msgs.length - 1] : null;
    var from = last ? last.getFrom() : '';
    var def = { badge: 'general', buzon: siacGmailCuentaBuzones_() };
    var subj = String((last && last.getSubject()) || thread.getFirstMessageSubject() || '').toLowerCase();
    if (/sugerencia|queja/.test(subj)) def = SIAC_BUZONES_DEFS_[1];
    else if (/asesor/.test(subj)) def = SIAC_BUZONES_DEFS_[0];

    var data = {
      id: thread.getId(),
      threadId: thread.getId(),
      buzon: def.buzon,
      buzonBadge: def.badge,
      de: from,
      emailRemitente: siacParseEmailFrom_(from),
      nombreRemitente: siacParseNombreFrom_(from),
      asunto: last ? String(last.getSubject() || '') : '',
      resumen: last ? String(last.getPlainBody() || '').substring(0, 200) : '',
      cuerpo: parts.join('\n\n').substring(0, 12000),
      fecha: last ? siacFormatFecha_(last.getDate()) : '',
      estado: 'EN_PROCESO',
      agenteAsignado: String(agenteEmail || '').toLowerCase()
    };
    return { success: true, data: data };
  } catch (e) {
    return { success: false, message: String(e.message || e) };
  }
}

function siacBoolParam_(v, defaultVal) {
  var s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s) return defaultVal;
  return s === '1' || s === 'true' || s === 'si' || s === 'yes';
}

function siacEmailValido_(raw) {
  var s = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return '';
  return s;
}

function siacEsDireccionBuzon_(email) {
  var e = siacEmailValido_(email);
  if (!e) return true;
  if (e === siacGmailCuentaBuzones_()) return true;
  var i;
  for (i = 0; i < SIAC_BUZONES_DEFS_.length; i++) {
    if (e === String(SIAC_BUZONES_DEFS_[i].buzon || '').trim().toLowerCase()) return true;
  }
  return false;
}

function siacHeaderUtf8_(text) {
  var t = String(text || '');
  if (/^[\u0000-\u007F]*$/.test(t)) return t;
  return '=?UTF-8?B?' + Utilities.base64Encode(Utilities.newBlob(t).getBytes()) + '?=';
}

/** Correo del ciudadano dentro de un reenvío, cuando el De del mensaje es el propio buzón. */
function siacRemitenteEnReenvio_(body) {
  var text = String(body || '');
  var bloque = text.match(
    /(?:Forwarded message|Mensaje reenviado|Mensaje original|Original Message)[\s\S]{0,600}/i
  );
  if (!bloque) return '';
  var m = bloque[0].match(/(?:From|De)\s*:\s*(?:.*<([^>]+)>|([^\s,;<]+@[^\s,;<]+))/i);
  var raw = m ? m[1] || m[2] || '' : '';
  var email = siacEmailValido_(raw);
  if (email && !siacEsDireccionBuzon_(email)) return email;
  return '';
}

/** Remitente real. Nunca el buzón: un Reply-To de grupo devolvería el correo a asesoría. */
function siacDestinatarioRespuesta_(thread, paraExplicito) {
  var explicito = siacEmailValido_(paraExplicito);
  if (explicito && !siacEsDireccionBuzon_(explicito)) return explicito;
  var msgs = thread.getMessages();
  var i;
  for (i = 0; i < msgs.length; i++) {
    var replyTo = '';
    try {
      replyTo = siacEmailValido_(msgs[i].getReplyTo());
    } catch (ignoreReply) {
      replyTo = '';
    }
    var from = siacEmailValido_(siacParseEmailFrom_(msgs[i].getFrom()));
    if (replyTo && !siacEsDireccionBuzon_(replyTo)) return replyTo;
    if (from && !siacEsDireccionBuzon_(from)) return from;
  }
  for (i = 0; i < msgs.length; i++) {
    var citado = '';
    try {
      citado = siacRemitenteEnReenvio_(msgs[i].getPlainBody());
    } catch (ignoreBody) {
      citado = '';
    }
    if (citado) return citado;
  }
  return '';
}

/** Copia al buzón que envía, para que el rastro quede en la bandeja y no solo en Enviados. */
function siacCopiaBuzon_(para) {
  var cc = siacEmailValido_(siacGmailCuentaBuzones_());
  if (!cc || cc === siacEmailValido_(para)) return '';
  return cc;
}

function siacMensajeCitado_(thread, para) {
  var msgs = thread.getMessages();
  var wanted = siacEmailValido_(para);
  var i;
  for (i = 0; i < msgs.length; i++) {
    var from = siacEmailValido_(siacParseEmailFrom_(msgs[i].getFrom()));
    var replyTo = '';
    try {
      replyTo = siacEmailValido_(msgs[i].getReplyTo());
    } catch (ignoreReply) {
      replyTo = '';
    }
    if (wanted && (from === wanted || replyTo === wanted)) return msgs[i];
  }
  return msgs.length ? msgs[0] : null;
}

/**
 * Para = remitente. Cc = asesoría, para que el envío se vea en el buzón.
 * El mensaje sigue en el mismo hilo.
 */
function siacEnviarRespuestaEnHilo_(thread, to, cuerpo) {
  var citado = siacMensajeCitado_(thread, to);
  if (!citado) throw new Error('Hilo sin mensajes');
  var subject = String(citado.getSubject() || thread.getFirstMessageSubject() || 'Consulta MTPS');
  if (!/^re:/i.test(subject)) subject = 'Re: ' + subject;
  var messageId = '';
  var references = '';
  try {
    messageId = String(citado.getHeader('Message-ID') || citado.getHeader('Message-Id') || '').trim();
    references = String(citado.getHeader('References') || '').trim();
  } catch (ignoreHdr) {
    messageId = '';
    references = '';
  }
  if (messageId) references = references ? references + ' ' + messageId : messageId;
  var cc = siacCopiaBuzon_(to);
  var bodyB64 = Utilities.base64Encode(Utilities.newBlob(cuerpo).getBytes());
  var headers = [
    'To: ' + to,
    'Subject: ' + siacHeaderUtf8_(subject),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64'
  ];
  if (cc) headers.splice(1, 0, 'Cc: ' + cc);
  if (messageId) headers.push('In-Reply-To: ' + messageId);
  if (references) headers.push('References: ' + references);
  var raw = headers.join('\r\n') + '\r\n\r\n' + bodyB64;
  var encoded = Utilities.base64EncodeWebSafe(Utilities.newBlob(raw).getBytes()).replace(/=+$/, '');
  var res = UrlFetchApp.fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ raw: encoded, threadId: thread.getId() }),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var parsed = {};
  try {
    parsed = JSON.parse(res.getContentText() || '{}');
  } catch (ignoreJson) {
    parsed = {};
  }
  if (code < 200 || code >= 300) {
    var apiMsg = parsed.error && parsed.error.message ? parsed.error.message : res.getContentText();
    throw new Error(String(apiMsg || code));
  }
  return {
    messageId: String(parsed.id || ''),
    threadId: String(parsed.threadId || thread.getId()),
    cc: cc
  };
}

/**
 * Cierra hilo en Gmail:
 * - responder: Para = remitente. Cc = asesoría, para dejar el rastro en el buzón.
 * - marcarLeido: markRead siempre por defecto
 */
function siacCerrarCorreo_(opts) {
  var threadId = String((opts && opts.threadId) || '').trim();
  var responder = siacBoolParam_((opts && opts.responder) || '', false);
  var marcarLeido = siacBoolParam_(
    (opts && opts.marcarLeido) || '',
    true
  );
  var respuesta = String((opts && opts.respuesta) || '').trim();
  var desde = siacGmailCuentaBuzones_();

  if (!siacIdHiloOk_(threadId)) {
    return { success: false, message: 'Identificador de hilo inválido' };
  }
  if (respuesta.length > 4000) {
    return { success: false, message: 'La respuesta supera el largo permitido' };
  }
  if (!siacGmailServicioOk_()) {
    return {
      success: false,
      message: 'Gmail no configurado como ' + desde
    };
  }

  try {
    var thread = GmailApp.getThreadById(String(threadId));
    if (!thread) return { success: false, message: 'Hilo Gmail no encontrado' };

    var replied = false;
    var para = '';
    var copia = '';
    var enviado = null;
    var via = '';
    if (responder) {
      if (!respuesta) {
        return { success: false, message: 'Sin respuesta para enviar al remitente' };
      }
      para = siacDestinatarioRespuesta_(thread, opts && opts.para);
      if (!para) {
        return { success: false, message: 'No hay correo del remitente para enviar la respuesta' };
      }
      var footer =
        '\n\n—\nMinisterio de Trabajo y Previsión Social\nCall Center 130';
      var cuerpo = respuesta + footer;
      copia = siacCopiaBuzon_(para);
      try {
        enviado = siacEnviarRespuestaEnHilo_(thread, para, cuerpo);
        via = 'hilo';
        if (enviado && enviado.cc) copia = enviado.cc;
      } catch (sendErr) {
        var citado = siacMensajeCitado_(thread, para);
        var subject = citado ? String(citado.getSubject() || '') : '';
        if (!/^re:/i.test(subject)) subject = subject ? 'Re: ' + subject : 'Respuesta MTPS';
        var mailOpts = { name: 'MTPS - Atención al Usuario' };
        if (copia) mailOpts.cc = copia;
        GmailApp.sendEmail(para, subject, cuerpo, mailOpts);
        via = 'enviados';
      }
      replied = true;
    }

    if (marcarLeido) {
      thread.markRead();
    }

    siacInvalidarCachesBuzones_();

    return {
      success: true,
      replied: replied,
      markedRead: marcarLeido,
      threadId: threadId,
      to: para,
      cc: copia,
      from: desde,
      messageId: enviado && enviado.messageId ? enviado.messageId : '',
      via: via,
      message: replied
        ? 'Respuesta enviada a ' +
          para +
          ' desde ' +
          desde +
          (copia ? ' con copia a ' + copia : '') +
          ' (queda en Enviados y en el buzón)'
        : marcarLeido
          ? 'Hilo marcado leído'
          : 'Sin acción Gmail'
    };
  } catch (e) {
    return { success: false, message: String(e.message || e) };
  }
}

/** Router JSONP — llamado desde WebApi.js */
function handleSiacBuzonesApi_(e) {
  var action = e && e.parameter && e.parameter.action;
  if (
    action !== 'pingBuzones' &&
    action !== 'listCorreos' &&
    action !== 'syncCorreos' &&
    action !== 'detalleCorreo' &&
    action !== 'cerrarCorreo'
  ) {
    return null;
  }

  if (action === 'pingBuzones') {
    try {
      exigirAccesoApiSiac_(e, 'pingBuzones');
    } catch (authErr) {
      return { success: false, message: 'No autorizado' };
    }
    return {
      success: true,
      app: 'SIAC-Buzones',
      gmailCuenta: siacGmailCuentaBuzones_(),
      gmailOk: siacGmailServicioOk_(),
      cacheSec: SIAC_BUZONES_CACHE_SEC_,
      syncCooldownSec: SIAC_BUZONES_SYNC_COOLDOWN_MS_ / 1000
    };
  }

  try {
    exigirAccesoApiSiac_(e, action);
    var agente = siacBuzonesAgenteVerificado_();
    var filtro = String(e.parameter.filtro || e.parameter.filtroBuzon || 'general')
      .trim()
      .toLowerCase();
    if (filtro !== 'general' && filtro !== 'asesoria' && filtro !== 'sugerencias') {
      return { success: false, message: 'Filtro no permitido' };
    }
    var limite = Number(e.parameter.limite || SIAC_BUZONES_MAX_HILOS_);
    if (!isFinite(limite) || limite < 1) limite = SIAC_BUZONES_MAX_HILOS_;
    limite = Math.min(Math.floor(limite), SIAC_BUZONES_MAX_HILOS_);
    if (action === 'listCorreos') return siacListCorreos_(filtro, limite);
    if (action === 'syncCorreos') return siacSyncCorreos_(filtro, limite);
    if (action === 'detalleCorreo') {
      return siacDetalleCorreo_(e.parameter.id || e.parameter.correoId, agente);
    }
    if (action === 'cerrarCorreo') {
      return siacCerrarCorreo_({
        threadId: e.parameter.threadId || e.parameter.emailThreadId || e.parameter.id || '',
        responder: e.parameter.responder,
        marcarLeido: e.parameter.marcarLeido,
        respuesta: e.parameter.respuesta || '',
        para: e.parameter.para || e.parameter.emailRemitente || '',
      });
    }
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    if (
      msg.indexOf('Token API SIAC') !== -1 ||
      msg.indexOf('API SIAC no configurada') !== -1 ||
      msg === 'No autorizado'
    ) {
      return { success: false, message: 'No autorizado', data: [] };
    }
    return { success: false, message: msg, data: [] };
  }
  return { success: false, message: 'No autorizado', data: [] };
}
