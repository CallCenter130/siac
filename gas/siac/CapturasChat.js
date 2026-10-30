/**
 * SIAC — captura de pantalla → Drive + Google Chat.
 * Entrada HTTP: doPost en WebApi.js, action enviarCapturaPantalla.
 * Guía de operación: gas/siac/CAPTURAS-CHAT.md
 *
 * Enfoque (simple de operar):
 *   1. Verifica el ID token de Firebase (mismo verificarFirebaseIdTokenSiac_ de MarcasSicap.js).
 *   2. Guarda el JPEG (o un PNG heredado) en una carpeta de Drive de la cuenta que ejecuta el script
 *      (asesorialaboral@mtps.gob.sv). El archivo hereda los permisos de la carpeta.
 *   3. Comprueba en Firestore (users/{uid}, base siac) que el perfil tenga un rol
 *      de Call Center: AGENTE_CC, SUPERVISOR_CC, JEFE_CC o CORREO_CC.
 *      No usa los roles que mande el navegador. ROOT y ADMIN no bastan.
 *   4. Publica una tarjeta en el espacio con el webhook de entrada.
 *
 * No se usa el widget de imagen de la tarjeta: Chat descarga esa URL desde sus
 * servidores y un archivo de Drive restringido al dominio no es legible. Hacer el
 * archivo público expondría datos de ciudadanos que salen en la pantalla.
 * La tarjeta lleva el enlace de Drive.
 *
 * Alternativa no usada: Chat API (media.upload) mostraría la imagen dentro del
 * mensaje, pero exige scope chat.messages, reautorizar el script y que la cuenta
 * dueña sea miembro del espacio o haya una app de Chat instalada. El webhook
 * solo necesita la URL en Script Properties.
 *
 * Script Properties (nunca en el repo ni en VITE_*):
 *   CHAT_CAPTURAS_WEBHOOK_URL  — ya configurada en el proyecto. No se lee ni se escribe aquí con un valor fijo.
 *   CAPTURAS_DRIVE_FOLDER_ID   — opcional. Si falta, la primera captura crea
 *     09_CAPTURAS_PANTALLA (bajo ID_FOLDER_ROOT, o en Mi unidad) y guarda el id.
 * Requiere además FIREBASE_WEB_API_KEY (ya usada por las marcas SICAP).
 */

var CAPTURAS_CHAT_TZ_ = 'America/El_Salvador';
/** Tope del binario ya decodificado. El cliente apunta a ~800 KB. */
var CAPTURAS_CHAT_MAX_BYTES_ = Math.floor(2.5 * 1024 * 1024);
/** Tope del base64 (chars), revisado por longitud antes de cualquier copia. */
var CAPTURAS_CHAT_MAX_B64_ = 3500000;
var CAPTURAS_CARPETA_NOMBRE_ = '09_CAPTURAS_PANTALLA';
/** Misma lista que ROLES_CAPTURA_PANTALLA_CC en src/core/auth/roles.ts. */
var ROLES_CAPTURA_CC_ = ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC'];

/**
 * Traza en Script Properties (SIAC_TRAZA_CAPTURAS). La caché sola no sobrevivía
 * a una ejecución que termina en Error. Últimas 15, JSON bajo 9 KB.
 * Sin token, sin webhook y sin base64. CacheService queda de respaldo.
 */
var TRAZA_CAPTURAS_PROP_ = 'SIAC_TRAZA_CAPTURAS';
var TRAZA_CAPTURAS_CACHE_ = 'siacTrazaCapturas';
var TRAZA_CAPTURAS_MAX_ = 15;
var TRAZA_CAPTURAS_MAX_JSON_ = 8000;
var TRAZA_CAPTURAS_TTL_SEG_ = 21600;
var trazaCapturaActual_ = null;

function nuevaTrazaCaptura_(origen) {
  var limpio = String(origen || 'x').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 24);
  return {
    id: String(Date.now()) + '_' + (limpio || 'x'),
    origen: limpio || 'x',
    t0: Date.now(),
    etapas: []
  };
}

function trazaCaptura_() {
  if (!trazaCapturaActual_) trazaCapturaActual_ = nuevaTrazaCaptura_('captura');
  return trazaCapturaActual_;
}

function textoTrazaCaptura_(valor, max) {
  var t = String(valor == null ? '' : valor);
  var n = Number(max) || 80;
  if (t.length > 500) t = t.substring(0, 500);
  t = t.replace(/https?:\/\/chat\.googleapis\.com\S*/gi, '[webhook]');
  t = t.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]');
  t = t.replace(/\b(idToken|token|key|webhook)\s*[:=]\s*\S+/gi, '$1=…');
  t = t.replace(/[A-Za-z0-9+/]{80,}={0,2}/g, '[b64]');
  if (t.length > n) t = t.substring(0, n);
  return t;
}

/** Anota y persiste. Nunca lanza: si la caché falla, la captura sigue. */
function anotarTrazaCaptura_(traza, etapa, extra) {
  try {
    if (!traza || typeof traza !== 'object') return;
    var ahora = Date.now();
    var fila = {
      etapa: String(etapa || '').substring(0, 24),
      t: Utilities.formatDate(new Date(ahora), CAPTURAS_CHAT_TZ_, 'HH:mm:ss'),
      ms: ahora - (Number(traza.t0) || ahora)
    };
    if (extra && typeof extra === 'object' && (extra.message || extra.stack)) {
      fila.error = textoTrazaCaptura_(extra.message || extra, 120);
      if (extra.stack) fila.stack = textoTrazaCaptura_(extra.stack, 160);
    } else if (extra != null && extra !== '') {
      fila.extra = textoTrazaCaptura_(extra, 80);
    }
    if (!traza.etapas) traza.etapas = [];
    traza.etapas.push(fila);
    if (traza.etapas.length > 12) traza.etapas = traza.etapas.slice(traza.etapas.length - 12);
    persistirTrazaCaptura_(traza);
  } catch (ignore) {}
}

function leerListaTrazaPropiedades_() {
  var raw = PropertiesService.getScriptProperties().getProperty(TRAZA_CAPTURAS_PROP_);
  if (!raw) return [];
  var parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function jsonTrazasAcotado_(lista) {
  var copia = (lista || []).slice(-TRAZA_CAPTURAS_MAX_);
  var json = JSON.stringify(copia);
  while (copia.length > 1 && json.length > TRAZA_CAPTURAS_MAX_JSON_) {
    copia.shift();
    json = JSON.stringify(copia);
  }
  if (json.length > TRAZA_CAPTURAS_MAX_JSON_ && copia[0] && copia[0].etapas) {
    for (var i = 0; i < copia[0].etapas.length; i++) {
      if (copia[0].etapas[i]) delete copia[0].etapas[i].stack;
    }
    json = JSON.stringify(copia);
  }
  return json.length > 9000 ? '' : json;
}

function persistirTrazaCaptura_(traza) {
  var lista = [];
  try {
    lista = leerListaTrazaPropiedades_();
  } catch (ignoreLectura) {
    lista = [];
  }
  try {
    var reemplazo = false;
    for (var i = 0; i < lista.length; i++) {
      if (lista[i] && lista[i].id === traza.id) {
        lista[i] = traza;
        reemplazo = true;
        break;
      }
    }
    if (!reemplazo) lista.push(traza);
    lista.sort(function (a, b) {
      return (Number(a && a.t0) || 0) - (Number(b && b.t0) || 0);
    });
    while (lista.length > TRAZA_CAPTURAS_MAX_) lista.shift();
  } catch (ignoreArma) {
    lista = [traza];
  }
  var json = '';
  try {
    json = jsonTrazasAcotado_(lista);
  } catch (ignoreJson) {
    json = '';
  }
  if (!json) return;
  try {
    PropertiesService.getScriptProperties().setProperty(TRAZA_CAPTURAS_PROP_, json);
  } catch (ignoreProp) {}
  try {
    CacheService.getScriptCache().put(TRAZA_CAPTURAS_CACHE_, json, TRAZA_CAPTURAS_TTL_SEG_);
  } catch (ignoreCache) {}
}

function leerTrazasCaptura_() {
  var lista = [];
  try {
    lista = leerListaTrazaPropiedades_();
  } catch (ignoreProp) {
    lista = [];
  }
  if (!lista.length) {
    try {
      var raw = CacheService.getScriptCache().get(TRAZA_CAPTURAS_CACHE_);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) lista = parsed;
      }
    } catch (ignoreCache) {
      lista = [];
    }
  }
  if (!Array.isArray(lista)) return [];
  lista.sort(function (a, b) {
    return (Number(b && b.t0) || 0) - (Number(a && a.t0) || 0);
  });
  return lista;
}

function handleEnviarCapturaPantallaPost_(body) {
  try {
    return enviarCapturaPantallaSiac_(body || {});
  } catch (err) {
    anotarTrazaCaptura_(trazaCaptura_(), 'error', err);
    return {
      success: false,
      message: String(err && err.message ? err.message : err)
    };
  }
}

function handleEnviarCapturaPantallaAutomaticaPost_(body) {
  try {
    return enviarCapturaPantallaAutomaticaSiac_(body || {});
  } catch (err) {
    anotarTrazaCaptura_(trazaCaptura_(), 'error', err);
    return {
      success: false,
      message: String(err && err.message ? err.message : err)
    };
  }
}

/** 6 avisos automáticos por uid cada 10 min. La misma llamada no se publica dos veces. */
var CAPTURA_AUTO_MAX_ = 6;
var CAPTURA_AUTO_VENTANA_SEG_ = 600;
var CAPTURA_AUTO_DEDUPE_SEG_ = 21600;

function claveCacheCaptura_(uid, callKey) {
  var u = String(uid || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 80);
  var c = String(callKey || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 120);
  return { uid: u, call: c };
}

function cupoCapturaAutomaticaSiac_(uid, callKey) {
  var k = claveCacheCaptura_(uid, callKey);
  if (!k.uid) return { ok: false, reason: 'sin_uid' };
  var cache;
  try {
    cache = CacheService.getScriptCache();
  } catch (e) {
    console.log('cupo captura automatica: ' + e);
    return { ok: true, reason: 'sin_cache' };
  }
  var dk = k.call ? 'siacAutCall_' + k.uid + '_' + k.call : '';
  if (dk && cache.get(dk)) return { ok: false, reason: 'duplicada' };
  var nk = 'siacAutN_' + k.uid;
  var n = Number(cache.get(nk) || '0');
  if (!(n >= 0)) n = 0;
  if (n >= CAPTURA_AUTO_MAX_) return { ok: false, reason: 'cupo' };
  cache.put(nk, String(n + 1), CAPTURA_AUTO_VENTANA_SEG_);
  if (dk) cache.put(dk, '1', CAPTURA_AUTO_DEDUPE_SEG_);
  return { ok: true, reason: 'ok' };
}

/**
 * Captura disparada por el escritorio (llamada entrante en pausa o calificando).
 * Misma verificación de ID token y rol CC que la manual. No usa el gesto del agente.
 */
function enviarCapturaPantallaAutomaticaSiac_(body) {
  var traza = trazaCaptura_();
  anotarTrazaCaptura_(traza, 'inicio', 'b64=' + longitudBase64Recibida_(body));
  logCaptura_(true, 'recibida b64=' + longitudBase64Recibida_(body));
  var email;
  var perfil;
  try {
    email = verificarFirebaseIdTokenSiac_(body.idToken);
    logCaptura_(true, 'token ok');
    anotarTrazaCaptura_(traza, 'auth', 'token');
    perfil = perfilCapturaCcSiac_(body.idToken, email);
    logCaptura_(true, 'perfil ok');
    anotarTrazaCaptura_(traza, 'auth', 'rol');
  } catch (errAuth) {
    anotarTrazaCaptura_(traza, 'error', errAuth);
    throw errAuth;
  }
  var claims = siacJwtPayload_(body.idToken);
  var uid = String(claims.sub || '').trim();
  var callKey = textoPlanoChat_(body.callKey || body.callId || body.telefono, 180);
  var cupo = cupoCapturaAutomaticaSiac_(uid, callKey);
  if (!cupo.ok) {
    anotarTrazaCaptura_(traza, 'cupo', cupo.reason);
    return {
      success: false,
      code: cupo.reason,
      message: cupo.reason === 'duplicada' ? 'Esa llamada ya fue avisada.' : 'Cupo de avisos automáticos.'
    };
  }

  var img = decodificarImagenCaptura_(body, true);
  anotarTrazaCaptura_(traza, 'decode ok', 'bytes=' + img.bytes.length + ' ' + img.ext);

  var webhook = String(
    PropertiesService.getScriptProperties().getProperty('CHAT_CAPTURAS_WEBHOOK_URL') || ''
  ).trim();
  if (!webhookCapturasOk_(webhook)) {
    throw new Error(
      'CHAT_CAPTURAS_WEBHOOK_URL no está configurada o no es un webhook de Google Chat. Revísela en las propiedades del script; no la copie al repositorio.'
    );
  }
  var folder = carpetaCapturasSiac_();
  var ahora = new Date();
  var tsIso = marcaTiempoElSalvador_(ahora);
  var stampFile = Utilities.formatDate(ahora, CAPTURAS_CHAT_TZ_, 'yyyyMMdd_HHmmss');
  var nombre = perfil.nombre || textoPlanoChat_(body.nombre, 120);
  if (!nombre) nombre = 'Sin nombre en la ficha';
  var estado = textoPlanoChat_(body.estado, 40);
  var estadoLabel = estado === 'pausa' ? 'Pausa activa' : estado === 'calificando' ? 'Calificando' : estado || '—';
  var tipoPausa = textoPlanoChat_(body.tipoPausa, 40);
  var duracion = textoPlanoChat_(body.duracionEstado, 40) || 'sin marca de inicio';
  var telefono = textoPlanoChat_(body.telefono, 40) || '—';
  var callId = textoPlanoChat_(body.callId, 80) || 'no expuesto';
  var extension = textoPlanoChat_(body.extension, 20) || '—';
  var cola = textoPlanoChat_(body.cola, 80) || 'no expuesta por la planta';
  var ruta = textoPlanoChat_(body.ruta, 200);
  var motivo = textoMotivoChat_(body.motivo || body.comentario, 1500);
  if (!motivo) {
    motivo =
      '⚠️ Llamada entrante en pausa/calificando\nAgente: ' +
      nombre +
      ' (' +
      email +
      ')\nEstado: ' +
      estadoLabel +
      (tipoPausa ? ' (' + tipoPausa + ')' : '') +
      '\nDuración en el estado: ' +
      duracion +
      '\nTeléfono: ' +
      telefono +
      '\nId llamada planta: ' +
      callId +
      '\nExtensión: ' +
      extension +
      '\nCola: ' +
      cola +
      '\nHora: ' +
      tsIso;
  }
  var filename = nombreArchivoCaptura_(email, stampFile, 'automatica', img.ext);
  var blob = Utilities.newBlob(img.bytes, img.mime, filename);
  var file = folder.createFile(blob);
  logCaptura_(true, 'drive ok');
  anotarTrazaCaptura_(traza, 'drive');
  file.setDescription('Captura automática SIAC ' + tsIso + ' ' + email + ' ' + estadoLabel);
  var url = file.getUrl();

  var evidenciaId = textoPlanoChat_(body.callKey, 180);
  var evidencia = {
    uid: uid,
    email: email,
    nombre: nombre,
    roles: perfil.roles,
    estado: estado === 'pausa' ? 'pausa' : 'calificando',
    tipoPausa: tipoPausa || null,
    duracionEstado: duracion,
    telefono: telefono,
    callId: callId,
    extension: extension,
    cola: cola,
    ts: tsIso,
    ruta: ruta || null,
    origenDeteccion: 'bridge_dms',
    capturaEstado: 'pendiente',
    creadoEn: tsIso
  };

  var publicado;
  try {
    publicado = publicarCapturaEnChat_(webhook, {
      email: email,
      nombre: nombre,
      motivo: motivo,
      ruta: ruta,
      roles: perfil.roles,
      modo: 'vista',
      tsIso: tsIso,
      url: url,
      cardId: 'auto' + stampFile,
      titulo: '⚠️ Llamada entrante en pausa/calificando',
      lineas: [
        { label: 'Estado', text: estadoLabel + (tipoPausa ? ' (' + tipoPausa + ')' : '') },
        { label: 'Duración en el estado', text: duracion },
        { label: 'Teléfono', text: telefono },
        { label: 'Id llamada planta', text: callId },
        { label: 'Extensión', text: extension },
        { label: 'Cola', text: cola }
      ]
    });
    evidencia.capturaEstado = 'enviada';
    logCaptura_(true, 'chat ok');
    anotarTrazaCaptura_(traza, 'chat');
  } catch (chatErr) {
    evidencia.capturaEstado = 'error';
    evidencia.capturaDetalle = String(chatErr && chatErr.message ? chatErr.message : chatErr).substring(0, 300);
    anotarTrazaCaptura_(traza, 'error', chatErr);
    guardarEvidenciaLlamadaEstadoSiac_(evidenciaId, evidencia);
    return {
      success: false,
      message:
        'La imagen quedó en Drive, pero no se pudo publicar en Chat: ' +
        String(chatErr && chatErr.message ? chatErr.message : chatErr),
      fileId: file.getId(),
      url: url,
      fileUrl: url,
      ts: tsIso
    };
  }

  guardarEvidenciaLlamadaEstadoSiac_(evidenciaId, evidencia);
  anotarTrazaCaptura_(traza, 'log', 'omitido');
  return {
    success: true,
    ok: true,
    message: 'Aviso automático enviado al espacio de Chat.',
    fileId: file.getId(),
    url: url,
    fileUrl: url,
    ts: tsIso
  };
}

function guardarEvidenciaLlamadaEstadoSiac_(docId, data) {
  var id = String(docId || '').replace(/[^A-Za-z0-9_-]/g, '_').substring(0, 180);
  if (!id || typeof siacFsBatchSet !== 'function') return;
  try {
    siacFsBatchSet([{ collection: 'ccEvidenciaLlamadaEstado', docId: id, data: data }]);
  } catch (err) {
    console.log('evidencia llamada: ' + err);
  }
}

/**
 * Opcional, en el editor: fuerza una carpeta ya existente.
 * No toca CHAT_CAPTURAS_WEBHOOK_URL.
 *   fijarCarpetaCapturasSiac('idDeCarpeta')
 */
function fijarCarpetaCapturasSiac(folderId) {
  var folder = String(folderId || '').trim();
  if (!folder || folder.length < 15) {
    return { success: false, message: 'ID de carpeta Drive vacío o demasiado corto.' };
  }
  try {
    var f = DriveApp.getFolderById(folder);
    if (f.isTrashed()) return { success: false, message: 'La carpeta está en la papelera.' };
    PropertiesService.getScriptProperties().setProperty('CAPTURAS_DRIVE_FOLDER_ID', folder);
    return {
      success: true,
      folderId: folder,
      folderName: f.getName(),
      folderUrl: 'https://drive.google.com/drive/folders/' + folder,
      message: 'CAPTURAS_DRIVE_FOLDER_ID guardado. El webhook no se modificó.'
    };
  } catch (e) {
    return {
      success: false,
      message: 'No se pudo abrir la carpeta. Compártala con la cuenta que ejecuta el script.'
    };
  }
}

/**
 * Crea (o reutiliza) la carpeta y guarda CAPTURAS_DRIVE_FOLDER_ID.
 * La primera captura también la llama si la propiedad no existe.
 * No cambia permisos: comparta la carpeta con quien deba abrir los enlaces.
 */
function crearCarpetaCapturasSiac() {
  try {
    var folder = carpetaCapturasSiac_();
    return {
      success: true,
      folderId: folder.getId(),
      folderName: folder.getName(),
      folderUrl: 'https://drive.google.com/drive/folders/' + folder.getId(),
      message:
        'Carpeta lista en CAPTURAS_DRIVE_FOLDER_ID. Compártala con el espacio (lectura). CHAT_CAPTURAS_WEBHOOK_URL no se toca.'
    };
  } catch (err) {
    return { success: false, message: String(err && err.message ? err.message : err) };
  }
}

/** Carpeta de destino. Si no hay id guardado, la crea y persiste el id. */
function carpetaCapturasSiac_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('Ocupado al preparar la carpeta de capturas. Reintente.');
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var existing = String(props.getProperty('CAPTURAS_DRIVE_FOLDER_ID') || '').trim();
    if (existing) {
      try {
        var actual = DriveApp.getFolderById(existing);
        if (!actual.isTrashed()) return actual;
      } catch (ignoreMissing) {
        /* id viejo o sin acceso: se crea otra y se reemplaza la propiedad */
      }
    }
    var folder = buscarOCrearCarpetaCapturas_();
    props.setProperty('CAPTURAS_DRIVE_FOLDER_ID', folder.getId());
    return folder;
  } finally {
    lock.releaseLock();
  }
}

function raizDriveSiac_() {
  var rootId = '';
  try {
    if (typeof getProp === 'function') rootId = String(getProp('ID_FOLDER_ROOT') || '').trim();
  } catch (ignoreProp) {
    rootId = '';
  }
  if (!rootId) {
    rootId = String(PropertiesService.getScriptProperties().getProperty('ID_FOLDER_ROOT') || '').trim();
  }
  if (!rootId) return null;
  try {
    return DriveApp.getFolderById(rootId);
  } catch (ignoreRoot) {
    return null;
  }
}

function buscarOCrearCarpetaCapturas_() {
  var root = raizDriveSiac_();
  if (root) {
    var hijos = root.getFoldersByName(CAPTURAS_CARPETA_NOMBRE_);
    if (hijos.hasNext()) return hijos.next();
    return root.createFolder(CAPTURAS_CARPETA_NOMBRE_);
  }
  return DriveApp.createFolder(CAPTURAS_CARPETA_NOMBRE_);
}

/** Diagnóstico. No devuelve la URL del webhook. */
function estadoCapturasChatSiac() {
  var props = PropertiesService.getScriptProperties();
  var hook = String(props.getProperty('CHAT_CAPTURAS_WEBHOOK_URL') || '').trim();
  var folder = String(props.getProperty('CAPTURAS_DRIVE_FOLDER_ID') || '').trim();
  var folderOk = false;
  var folderName = '';
  var folderError = '';
  if (folder) {
    try {
      var f = DriveApp.getFolderById(folder);
      folderOk = !f.isTrashed();
      folderName = f.getName();
      if (!folderOk) folderError = 'La carpeta está en la papelera.';
    } catch (e) {
      folderError = String(e && e.message ? e.message : e);
    }
  }
  return {
    webhookConfigured: webhookCapturasOk_(hook),
    folderConfigured: !!folder,
    folderOk: folderOk,
    folderId: folderOk ? folder : '',
    folderName: folderName,
    folderUrl: folderOk ? 'https://drive.google.com/drive/folders/' + folder : '',
    folderError: folderError,
    folderAutoCreate: !folder
  };
}

/**
 * Diagnóstico manual desde el editor de Apps Script: diagCapturasSiac()
 * No recibe argumentos. Escribe en el registro de la ejecución y devuelve un resumen.
 * Publica un mensaje real en el espacio («Prueba de diagnóstico de capturas SIAC»)
 * y deja un PNG 1×1 en la papelera. Nunca escribe la URL del webhook.
 */
function diagCapturasSiac() {
  var resumen = {
    estado: null,
    carpeta: '',
    archivoId: '',
    enPapelera: false,
    chatHttp: null,
    chatRespuesta: '',
    errores: []
  };

  try {
    var estado = estadoCapturasChatSiac();
    resumen.estado = estado;
    console.log('diagCapturasSiac estado: ' + JSON.stringify(estado));
  } catch (errEstado) {
    var msgEstado = detalleDiagCapturas_(errEstado);
    resumen.errores.push('estado: ' + msgEstado);
    console.log('diagCapturasSiac estado error: ' + msgEstado);
  }

  var folder = null;
  try {
    folder = carpetaCapturasSiac_();
    resumen.carpeta = folder.getName();
    console.log('diagCapturasSiac carpeta: ' + folder.getName());
  } catch (errCarpeta) {
    var msgCarpeta = detalleDiagCapturas_(errCarpeta);
    resumen.errores.push('carpeta: ' + msgCarpeta);
    console.log('diagCapturasSiac carpeta error: ' + msgCarpeta);
  }

  try {
    if (!folder) throw new Error('Sin carpeta de capturas.');
    var png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    var stamp = Utilities.formatDate(new Date(), CAPTURAS_CHAT_TZ_, 'yyyyMMdd_HHmmss');
    var blob = Utilities.newBlob(Utilities.base64Decode(png), 'image/png', 'SIAC_diag_' + stamp + '.png');
    var file = folder.createFile(blob);
    resumen.archivoId = file.getId();
    console.log('diagCapturasSiac archivo: ' + file.getId());
    file.setTrashed(true);
    resumen.enPapelera = true;
    console.log('diagCapturasSiac papelera ok');
  } catch (errArchivo) {
    var msgArchivo = detalleDiagCapturas_(errArchivo);
    resumen.errores.push('archivo: ' + msgArchivo);
    console.log('diagCapturasSiac archivo error: ' + msgArchivo);
  }

  try {
    var webhook = String(
      PropertiesService.getScriptProperties().getProperty('CHAT_CAPTURAS_WEBHOOK_URL') || ''
    ).trim();
    if (!webhookCapturasOk_(webhook)) {
      throw new Error('CHAT_CAPTURAS_WEBHOOK_URL no está configurada o no es un webhook de Google Chat.');
    }
    var resp = UrlFetchApp.fetch(webhook, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify({ text: 'Prueba de diagnóstico de capturas SIAC' }),
      muteHttpExceptions: true,
      followRedirects: true
    });
    var code = resp.getResponseCode();
    var corto = detalleDiagCapturas_(resp.getContentText());
    resumen.chatHttp = code;
    resumen.chatRespuesta = corto;
    console.log('diagCapturasSiac chat HTTP ' + code + ' ' + corto);
  } catch (errChat) {
    var msgChat = detalleDiagCapturas_(errChat);
    resumen.errores.push('chat: ' + msgChat);
    console.log('diagCapturasSiac chat error: ' + msgChat);
  }

  console.log('diagCapturasSiac resumen: ' + JSON.stringify(resumen));
  return resumen;
}

/** Texto de diagnóstico sin la URL del webhook (key y token ya los tapa resumirErrorHttp_). */
function detalleDiagCapturas_(textOrErr) {
  var raw = textOrErr && textOrErr.message ? textOrErr.message : textOrErr;
  return resumirErrorHttp_(raw).replace(/https?:\/\/chat\.googleapis\.com\S*/gi, '[webhook]');
}

/** Últimas trazas, la más reciente primero. Lee Script Properties SIAC_TRAZA_CAPTURAS. */
function verTrazaCapturasSiac() {
  var lista = leerTrazasCaptura_();
  if (!lista.length) {
    console.log('verTrazaCapturasSiac: sin trazas en Script Properties (SIAC_TRAZA_CAPTURAS).');
    return [];
  }
  for (var i = 0; i < lista.length; i++) {
    var t = lista[i] || {};
    console.log('--- traza ' + (i + 1) + ' ' + (t.id || '') + ' origen=' + (t.origen || '') + ' ---');
    var etapas = t.etapas || [];
    for (var j = 0; j < etapas.length; j++) {
      var e = etapas[j] || {};
      var linea = (e.t || '') + ' +' + (e.ms != null ? e.ms : '?') + 'ms ' + (e.etapa || '');
      if (e.extra) linea += ' ' + e.extra;
      if (e.error) linea += ' ERROR ' + e.error;
      console.log(linea);
      if (e.stack) console.log(e.stack);
    }
  }
  return lista;
}

/** Borra la traza de Script Properties y el respaldo de CacheService. */
function limpiarTrazaCapturasSiac() {
  var propiedades = false;
  var cache = false;
  try {
    PropertiesService.getScriptProperties().deleteProperty(TRAZA_CAPTURAS_PROP_);
    propiedades = true;
  } catch (errProp) {
    try {
      console.log('limpiarTrazaCapturasSiac propiedades: ' + (errProp && errProp.message ? errProp.message : errProp));
    } catch (ignore) {}
  }
  try {
    CacheService.getScriptCache().remove(TRAZA_CAPTURAS_CACHE_);
    cache = true;
  } catch (errCache) {
    try {
      console.log('limpiarTrazaCapturasSiac cache: ' + (errCache && errCache.message ? errCache.message : errCache));
    } catch (ignore2) {}
  }
  try {
    console.log('limpiarTrazaCapturasSiac propiedades=' + propiedades + ' cache=' + cache);
  } catch (ignore3) {}
  return { propiedades: propiedades, cache: cache };
}

function emailEditorCapturas_() {
  try {
    var usuario = Session.getEffectiveUser();
    var mail = usuario && usuario.getEmail ? usuario.getEmail() : '';
    mail = String(mail || '').trim();
    return mail || 'editor@local';
  } catch (ignore) {
    return 'editor@local';
  }
}

/**
 * Editor. Sin argumentos: camino post-perfil (perfil simulado).
 * probarEnvioCapturaSiac('doPost') llama a doPost con un e falso y el PNG 1×1.
 * El segundo argumento, si viene, es el ID token para pasar la verificación.
 */
function probarEnvioCapturaSiac(modo, idToken) {
  if (modo === 'doPost') return probarEnvioCapturaPorDoPost_(idToken);
  trazaCapturaActual_ = nuevaTrazaCaptura_('probarEnvio');
  var traza = trazaCapturaActual_;
  var png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  var body = {
    imageBase64: png,
    motivo: 'Prueba diagnóstico',
    modo: 'vista',
    ruta: 'editor'
  };
  var email = emailEditorCapturas_();
  var perfil = { nombre: 'Diagnóstico editor', roles: 'Diagnóstico editor' };
  anotarTrazaCaptura_(traza, 'inicio', 'body=' + png.length + ' editor');
  anotarTrazaCaptura_(traza, 'auth', 'token editor');
  anotarTrazaCaptura_(traza, 'auth', 'rol simulado');
  var resultado = null;
  var salidaTexto = '';
  try {
    var img = decodificarImagenCaptura_(body, false);
    anotarTrazaCaptura_(traza, 'decode ok', 'bytes=' + img.bytes.length + ' ' + img.ext);
    resultado = completarCapturaPantallaSiac_({
      email: email,
      perfil: perfil,
      img: img,
      body: body,
      conLog: true
    });
  } catch (err) {
    anotarTrazaCaptura_(traza, 'error', err);
    resultado = {
      success: false,
      message: String(err && err.message ? err.message : err)
    };
  }
  anotarTrazaCaptura_(traza, 'antes de return', resultado && resultado.success ? 'ok' : 'fail');
  try {
    var salida = siacWebJson_(resultado);
    salidaTexto = String(salida.getContent() || '');
    console.log('probarEnvioCapturaSiac salida: ' + salidaTexto);
    anotarTrazaCaptura_(traza, 'respuesta', 'chars=' + salidaTexto.length);
  } catch (errSalida) {
    anotarTrazaCaptura_(traza, 'error', errSalida);
    console.log('probarEnvioCapturaSiac salida error: ' + detalleDiagCapturas_(errSalida));
  }
  return { resultado: resultado, salida: salidaTexto };
}

function pngDiagCaptura_() {
  return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
}

/** Corre el router doPost. El error, si escapa, queda en el registro del editor. */
function probarEnvioCapturaPorDoPost_(idToken) {
  var png = pngDiagCaptura_();
  var body = {
    action: 'enviarCapturaPantalla',
    idToken: String(idToken || ''),
    imageBase64: png,
    motivo: 'Prueba diagnóstico',
    nombre: 'Diagnóstico editor',
    modo: 'vista',
    ruta: 'editor'
  };
  var contents = JSON.stringify(body);
  var fake = {
    postData: { contents: contents, type: 'text/plain', length: contents.length },
    parameter: {}
  };
  try {
    console.log('probarEnvioCapturaSiac doPost bytes=' + contents.length);
  } catch (ignore) {}
  try {
    var salida = doPost(fake);
    var texto = '';
    try {
      texto = String(salida && salida.getContent ? salida.getContent() : '');
    } catch (errContenido) {
      try {
        console.log(
          'probarEnvioCapturaSiac getContent: ' +
            (errContenido && errContenido.message ? errContenido.message : errContenido)
        );
        if (errContenido && errContenido.stack) console.log(errContenido.stack);
      } catch (ignoreContenido) {}
    }
    try {
      console.log('probarEnvioCapturaSiac doPost salida: ' + texto);
    } catch (ignoreSalida) {}
    return { ok: true, salida: texto };
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    var stack = String(err && err.stack ? err.stack : '');
    try {
      console.log('probarEnvioCapturaSiac doPost ERROR: ' + msg);
      if (stack) console.log(stack);
    } catch (ignoreErr) {}
    return { ok: false, message: msg, stack: stack };
  }
}

/**
 * Perfil users/{uid} en Firestore db siac. El uid sale del ID token ya verificado.
 * @returns {{ nombre: string, roles: string }}
 */
function perfilCapturaCcSiac_(idToken, emailVerificado) {
  var claims = siacJwtPayload_(idToken);
  var uid = String(claims.sub || '').trim();
  if (!uid) throw new Error('ID token: sin usuario.');
  if (typeof siacFsGetDocument !== 'function') {
    throw new Error('No se pudo consultar su perfil. Intente de nuevo.');
  }
  var got = siacFsGetDocument('users', uid);
  if (!got || got.success === false) {
    console.log('captura perfil: ' + (got && got.error ? got.error : 'sin respuesta'));
    throw new Error('No se pudo consultar su perfil. Intente de nuevo.');
  }
  var data = got.data;
  if (!data) throw new Error('Solo el personal de Call Center puede enviar capturas.');
  if (data.activo === false) throw new Error('Su usuario no está activo.');
  var mailDoc = String(data.email || '').trim().toLowerCase();
  var mailTok = String(emailVerificado || '').trim().toLowerCase();
  if (mailDoc && mailDoc !== mailTok) {
    throw new Error('El perfil no corresponde a la sesión.');
  }
  var roles = [];
  if (Object.prototype.toString.call(data.roles) === '[object Array]') {
    for (var i = 0; i < data.roles.length; i++) {
      var codigo = String(data.roles[i] || '').trim();
      if (codigo) roles.push(codigo);
    }
  }
  var permitido = false;
  for (var j = 0; j < roles.length; j++) {
    if (ROLES_CAPTURA_CC_.indexOf(roles[j]) !== -1) permitido = true;
  }
  if (!permitido) throw new Error('Solo el personal de Call Center puede enviar capturas.');
  var partes = [];
  if (data.nombres) partes.push(String(data.nombres));
  if (data.apellidos) partes.push(String(data.apellidos));
  var etiquetas = [];
  for (var k = 0; k < roles.length; k++) etiquetas.push(etiquetaRolCaptura_(roles[k]));
  return {
    nombre: textoPlanoChat_(partes.join(' '), 120),
    roles: textoPlanoChat_(etiquetas.join(', '), 200)
  };
}

function etiquetaRolCaptura_(codigo) {
  var map = {
    AGENTE_CC: 'AGENTE CC',
    SUPERVISOR_CC: 'SUPERVISOR CC',
    JEFE_CC: 'JEFE CC',
    CORREO_CC: 'CORREO CC',
    ROOT: 'OWNER',
    ADMIN: 'ADMINISTRADOR',
    ADMIN_SEDE: 'SEDE ADMINISTRADOR',
    SUPERVISOR: 'SUPERVISOR SIAC',
    VENTANILLA: 'AGENTE SIAC',
    AUDITOR: 'AUDITOR',
    ADMIN_COMUNICACION: 'COMUNICACIONES',
    NORMATIVA: 'NORMATIVA',
    CALCULO: 'CALCULO',
    EDITOR_DG: 'EDITOR DIRECCIÓN',
    REVISOR_DG: 'REVISOR DIRECCIÓN',
    COLABORADOR: 'CONTACTO',
    ETICA: 'ETICA'
  };
  var c = String(codigo || '').trim();
  return map[c] || c;
}

function enviarCapturaPantallaSiac_(body) {
  var traza = trazaCaptura_();
  anotarTrazaCaptura_(traza, 'inicio', 'b64=' + longitudBase64Recibida_(body));
  logCaptura_(false, 'recibida b64=' + longitudBase64Recibida_(body));
  var email;
  var perfil;
  var img;
  try {
    email = verificarFirebaseIdTokenSiac_(body.idToken);
    logCaptura_(false, 'token ok');
    anotarTrazaCaptura_(traza, 'auth', 'token');
    perfil = perfilCapturaCcSiac_(body.idToken, email);
    logCaptura_(false, 'perfil ok');
    anotarTrazaCaptura_(traza, 'auth', 'rol');
    img = decodificarImagenCaptura_(body, false);
    anotarTrazaCaptura_(traza, 'decode ok', 'bytes=' + img.bytes.length + ' ' + img.ext);
  } catch (errPrev) {
    anotarTrazaCaptura_(traza, 'error', errPrev);
    throw errPrev;
  }
  return completarCapturaPantallaSiac_({
    email: email,
    perfil: perfil,
    img: img,
    body: body,
    conLog: false
  });
}

/**
 * Camino después del token y del perfil. No verifica el ID token.
 * doPost no llega aquí: solo lo llama enviarCapturaPantallaSiac_ (con token ya
 * comprobado) o probarEnvioCapturaSiac (editor). conLog no se lee del cuerpo HTTP.
 * En el Web App anónimo no se llama logAction: Session.getActiveUser y
 * SpreadsheetApp pueden abortar la ejecución ya con Drive y Chat hechos,
 * y el navegador recibe la página de error de Google sin CORS.
 */
function completarCapturaPantallaSiac_(ctx) {
  var traza = trazaCaptura_();
  var email = String((ctx && ctx.email) || '').trim();
  var perfil = (ctx && ctx.perfil) || {};
  var img = ctx && ctx.img;
  var body = (ctx && ctx.body) || {};
  if (!img || !img.bytes) throw new Error('La captura está vacía.');

  var webhook = String(
    PropertiesService.getScriptProperties().getProperty('CHAT_CAPTURAS_WEBHOOK_URL') || ''
  ).trim();
  if (!webhookCapturasOk_(webhook)) {
    throw new Error(
      'CHAT_CAPTURAS_WEBHOOK_URL no está configurada o no es un webhook de Google Chat. Revísela en las propiedades del script; no la copie al repositorio.'
    );
  }
  var folder = carpetaCapturasSiac_();

  var ahora = new Date();
  var tsIso = marcaTiempoElSalvador_(ahora);
  var stampFile = Utilities.formatDate(ahora, CAPTURAS_CHAT_TZ_, 'yyyyMMdd_HHmmss');
  var nombre = perfil.nombre || textoPlanoChat_(body.nombre, 120);
  if (!nombre) nombre = 'Sin nombre en la ficha';
  var motivo = textoMotivoChat_(body.motivo || body.comentario, 800);
  var ruta = textoPlanoChat_(body.ruta, 200);
  var roles = perfil.roles;
  var modo = String(body.modo || '') === 'pantalla' ? 'pantalla' : 'vista';
  var filename = nombreArchivoCaptura_(email, stampFile, '', img.ext);

  var blob = Utilities.newBlob(img.bytes, img.mime, filename);
  var file = folder.createFile(blob);
  logCaptura_(false, 'drive ok');
  anotarTrazaCaptura_(traza, 'drive');
  file.setDescription('Captura SIAC ' + tsIso + ' ' + email);

  var url = file.getUrl();
  var publicado;
  try {
    publicado = publicarCapturaEnChat_(webhook, {
      email: email,
      nombre: nombre,
      motivo: motivo,
      ruta: ruta,
      roles: roles,
      modo: modo,
      tsIso: tsIso,
      url: url,
      cardId: 'captura' + stampFile
    });
    logCaptura_(false, 'chat ok');
    anotarTrazaCaptura_(traza, 'chat');
  } catch (chatErr) {
    anotarTrazaCaptura_(traza, 'error', chatErr);
    return {
      success: false,
      message:
        'La imagen quedó en Drive, pero no se pudo publicar en Chat: ' +
        String(chatErr && chatErr.message ? chatErr.message : chatErr),
      fileId: file.getId(),
      url: url,
      fileUrl: url,
      ts: tsIso
    };
  }

  if (ctx && ctx.conLog) {
    anotarTrazaCaptura_(traza, 'log', 'antes');
    try {
      if (typeof logAction === 'function') {
        logAction('INFO', 'probarEnvioCapturaSiac', file.getId());
      }
      anotarTrazaCaptura_(traza, 'log', 'sheet');
    } catch (logErr) {
      anotarTrazaCaptura_(traza, 'error', logErr);
      anotarTrazaCaptura_(traza, 'log', 'error');
    }
  } else {
    anotarTrazaCaptura_(traza, 'log', 'omitido');
  }

  return {
    success: true,
    ok: true,
    message: 'Captura enviada al espacio de Chat.',
    fileId: file.getId(),
    url: url,
    fileUrl: url,
    ts: tsIso
  };
}

/**
 * Hora civil de El Salvador. El país no cambia de horario: el offset es -06:00.
 * Se concatena el offset (no se usa Z ni la zona del script) para que Chat lo muestre tal cual.
 */
function marcaTiempoElSalvador_(fecha) {
  var base = Utilities.formatDate(fecha || new Date(), CAPTURAS_CHAT_TZ_, "yyyy-MM-dd'T'HH:mm:ss");
  return base + '-06:00';
}

function publicarCapturaEnChat_(webhook, d) {
  var modoLabel = d.modo === 'pantalla' ? 'Pantalla completa' : 'Vista de la aplicación';
  var donde = modoLabel + (d.ruta ? ' · ' + d.ruta : '');
  var nombre = d.nombre || 'Sin nombre en la ficha';
  var widgets = [
    { decoratedText: { topLabel: 'Nombre', text: nombre } },
    { decoratedText: { topLabel: 'Correo', text: d.email } },
    { decoratedText: { topLabel: 'Fecha y hora (El Salvador)', text: d.tsIso } },
    { decoratedText: { topLabel: 'Vista', text: donde } }
  ];
  if (d.roles) widgets.push({ decoratedText: { topLabel: 'Roles', text: d.roles } });
  if (d.lineas && d.lineas.length) {
    for (var li = 0; li < d.lineas.length; li++) {
      widgets.push({
        decoratedText: {
          topLabel: String(d.lineas[li].label || ''),
          text: String(d.lineas[li].text || '—')
        }
      });
    }
  }
  var sections = [{ widgets: widgets }];
  if (d.motivo) {
    sections.push({
      header: 'Motivo de la captura',
      widgets: [{ textParagraph: { text: motivoHtmlChat_(d.motivo, d.titulo ? 1500 : 800) } }]
    });
  }
  sections.push({
    widgets: [
      {
        buttonList: {
          buttons: [
            {
              text: 'Abrir captura en Drive',
              onClick: { openLink: { url: d.url } }
            }
          ]
        }
      }
    ]
  });

  var titulo = d.titulo || 'Captura de pantalla SIAC';
  var texto = (d.titulo ? d.titulo + '\n' : 'Captura SIAC\n') + 'Nombre: ' + nombre + '\nCorreo: ' + d.email + '\nHora: ' + d.tsIso;
  if (d.motivo) texto += '\nMotivo: ' + d.motivo;
  texto += '\n' + d.url;

  var payload = {
    text: texto,
    cardsV2: [
      {
        cardId: d.cardId || 'captura',
        card: {
          header: {
            title: titulo,
            subtitle: nombre + ' · ' + d.email
          },
          sections: sections
        }
      }
    ]
  };

  var resp = UrlFetchApp.fetch(webhook, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
    followRedirects: true
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Chat respondió HTTP ' + code + '. ' + resumirErrorHttp_(resp.getContentText()));
  }
  var chatName = '';
  try {
    var parsed = JSON.parse(resp.getContentText() || '{}');
    chatName = String(parsed.name || '');
  } catch (ignoreJson) {
    chatName = '';
  }
  return chatName;
}

function webhookCapturasOk_(url) {
  var u = String(url || '').trim();
  if (u.length < 40 || u.length > 2000) return false;
  if (!/^https:\/\/chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages\?/.test(u)) return false;
  if (u.indexOf('key=') === -1 || u.indexOf('token=') === -1) return false;
  return true;
}

function logCaptura_(automatica, etapa) {
  console.log((automatica ? 'captura auto: ' : 'captura: ') + etapa);
}

function longitudBase64Recibida_(body) {
  var raw = body && body.imageBase64 != null ? body.imageBase64 : '';
  return String(raw).length;
}

/**
 * Quita el prefijo data: si viene, y rechaza por longitud o por un prefijo corto.
 * No hace replace ni test sobre el string completo (eso duplicaba varios MB y
 * tumba el proceso antes del catch).
 */
function normalizarBase64Imagen_(raw) {
  var s = String(raw || '').trim();
  var marker = 'base64,';
  var at = s.indexOf(marker);
  if (s.indexOf('data:') === 0 && at !== -1) s = s.substring(at + marker.length);
  if (!s) throw new Error('Falta la imagen.');
  if (s.length > CAPTURAS_CHAT_MAX_B64_) throw new Error('La captura supera el tamaño permitido.');
  var prefijo = s.substring(0, 32);
  if (!/^[A-Za-z0-9+/]+=*$/.test(prefijo)) throw new Error('La imagen no es un base64 válido.');
  if (prefijo.indexOf('/9j/') !== 0 && prefijo.indexOf('iVBORw0KGgo') !== 0) {
    throw new Error('La imagen no es PNG ni JPEG.');
  }
  return s;
}

function byteCaptura_(bytes, i) {
  var v = Number(bytes[i]);
  if (v < 0) v += 256;
  return v;
}

function esPng_(bytes) {
  return (
    byteCaptura_(bytes, 0) === 0x89 &&
    byteCaptura_(bytes, 1) === 0x50 &&
    byteCaptura_(bytes, 2) === 0x4e &&
    byteCaptura_(bytes, 3) === 0x47
  );
}

/** Firma JPEG: FF D8 FF. */
function esJpeg_(bytes) {
  return byteCaptura_(bytes, 0) === 0xff && byteCaptura_(bytes, 1) === 0xd8 && byteCaptura_(bytes, 2) === 0xff;
}

function decodificarImagenCaptura_(body, automatica) {
  var b64 = normalizarBase64Imagen_(body && body.imageBase64);
  var bytes;
  try {
    bytes = Utilities.base64Decode(b64);
  } catch (err) {
    throw new Error('La imagen no es un base64 válido.');
  }
  if (!bytes || bytes.length < 32) throw new Error('La captura está vacía.');
  if (bytes.length > CAPTURAS_CHAT_MAX_BYTES_) {
    throw new Error('La captura supera el tamaño permitido (2.5 MB).');
  }
  var mime = '';
  var ext = '';
  if (esJpeg_(bytes)) {
    mime = 'image/jpeg';
    ext = 'jpg';
  } else if (esPng_(bytes)) {
    mime = 'image/png';
    ext = 'png';
  } else {
    throw new Error('El archivo no es PNG ni JPEG.');
  }
  logCaptura_(automatica, 'imagen ok bytes=' + bytes.length + ' ' + ext);
  return { bytes: bytes, mime: mime, ext: ext };
}

function textoMotivoChat_(s, max) {
  var t = String(s || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  var n = Number(max) || 0;
  if (n > 0 && t.length > n) t = t.substring(0, n);
  return t;
}

function motivoHtmlChat_(s, max) {
  return textoMotivoChat_(s, max || 800)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');
}

function textoPlanoChat_(s, max) {
  var t = String(s || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  var n = Number(max) || 0;
  if (n > 0 && t.length > n) t = t.substring(0, n);
  return t;
}

function resumirErrorHttp_(text) {
  var t = String(text || '')
    .replace(/key=[^&\s"]+/gi, 'key=…')
    .replace(/token=[^&\s"]+/gi, 'token=…');
  t = t.replace(/\s+/g, ' ').trim();
  if (t.length > 180) t = t.substring(0, 180);
  return t;
}

function nombreArchivoCaptura_(email, stampFile, origen, ext) {
  var local = String(email || 'usuario').split('@')[0].replace(/[^a-z0-9._-]/gi, '');
  if (!local) local = 'usuario';
  if (local.length > 40) local = local.substring(0, 40);
  var stamp = String(stampFile || '').replace(/[^0-9_]/g, '');
  var prefijo = origen === 'automatica' ? 'AUTO_' : '';
  var sufijo = ext === 'jpg' ? 'jpg' : 'png';
  return prefijo + 'SIAC_captura_' + stamp + '_' + local + '.' + sufijo;
}
