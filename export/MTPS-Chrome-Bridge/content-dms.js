/**
 * Content script — corre en agente.php / index.php del DMS.
 * IP LAN de planta, ver configuración local.
 * Lee ANI + Call ID + extensión del DOM y notifica al background
 * (sin tocar código del servidor DMS)
 *
 * v1.4.1 — también lee la etiqueta de estado del agente (pausa / disponible).
 * Los snapshots de desempeño (1.4.0) viven en background.js y content-crm.js.
 * Si la consola dice que no encontró la etiqueta, ajuste SOLO `ESTADO_AGENTE_CFG`.
 * El HTML real de agente.php no está en el repo: los selectores son los que
 * esta extensión ya usaba para el ANI, más una lista de respaldo.
 */
(function () {
  var BRIDGE_VER = '1.4.1';

  /**
   * Dónde leer pausa / disponible / tipo de pausa.
   * El primer valor de cada categoría gana. No hace falta tocar el resto del archivo.
   *
   * Orden de lectura:
   * 1. Filas con etiqueta + valor (los mismos selectores del ANI).
   * 2. Si no hubo fila de estado, `valorDirecto` (ids/clases de respaldo).
   *
   * Se ignoran etiquetas que hablen de la llamada o del número
   * («estado de la llamada» no es el estado del agente) y valores de más de 80 caracteres.
   * «Tipo de número» no es tipo de pausa: solo entran las etiquetas de `etiquetasTipoPausa`.
   */
  var ESTADO_AGENTE_CFG = {
    filas: ['.row-data-client', 'tr', '.form-group', '.row'],
    etiqueta: '.col-label-field, label, th, .label, .col-label',
    valor: '.col-data-field, input, select, .value, td:last-child, .col-data',
    valorDirecto: [
      '#valEstado',
      '#estadoAgente',
      '#estado',
      '#status',
      '#valPausa',
      'select[name="estado"]',
      'select[name="pausa"]',
      '.estado-agente',
      '.agent-status',
      '.status-agent',
    ],
    etiquetasEstado: [
      'estado',
      'estado agente',
      'estado del agente',
      'status',
      'disponibilidad',
      'disponibilidad agente',
    ],
    etiquetasTipoPausa: [
      'tipo de pausa',
      'tipo pausa',
      'motivo pausa',
      'motivo de pausa',
      'pausa',
    ],
    etiquetasDesde: ['en pausa desde', 'pausa desde', 'inicio pausa', 'hora pausa'],
    /** Subcadenas (normalizadas) que cuentan como pausa solo para marcar «desde cuándo» y retener el texto. Quién decide la evidencia es SIAC. */
    frasesPausa: [
      'pausa',
      'pause',
      'paused',
      'pausad',
      'break',
      'aux',
      'no disponible',
      'aliment',
      'capacit',
      'medic',
      'sanit',
      'mision',
    ],
    frasesDisponible: ['disponible', 'available', 'libre', 'ready'],
    frasesCalificando: ['calific', 'acw', 'wrap', 'tipific', 'post-llamada', 'post llamada'],
    /** Si la etiqueta pasa a una de estas durante la llamada, se sigue enviando la pausa anterior. */
    frasesFaseLlamada: [
      'llamada',
      'ring',
      'ocupad',
      'atend',
      'talk',
      'convers',
      'on call',
      'in call',
      'conectado',
      'en linea',
      'busy',
      'timbr',
    ],
  };

  var ultimoTel = '';
  var ultimoCodigo = '';
  var ultimaExt = '';
  var pausaVistoEn = 0;
  var pausaRetenida = null;
  var firmaEstado = '';
  var ultimoLogEstado = 0;
  var ultimoEnvioEstado = 0;
  var avisoSinEtiqueta = false;
  var ultimoSnap = null;

  function normTel(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length > 8) d = d.slice(-8);
    return d;
  }

  function normKey(lbl) {
    return String(lbl || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  }

  function textoDe(el) {
    if (!el) return '';
    var v = '';
    if (String(el.tagName || '').toUpperCase() === 'SELECT') {
      var opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
      v = opt ? opt.textContent || opt.value || '' : el.value || '';
    } else if (el.value != null && String(el.value).trim()) {
      v = el.value;
    } else {
      v = el.textContent || '';
    }
    return String(v || '').replace(/\s+/g, ' ').trim();
  }

  function contieneFrase(texto, frase) {
    if (!texto || !frase) return false;
    if (frase.length <= 3) {
      return new RegExp('(^| )' + frase + '( |$)').test(texto);
    }
    return texto.indexOf(frase) >= 0;
  }

  function contieneAlguna(texto, frases) {
    for (var i = 0; i < frases.length; i++) {
      if (contieneFrase(texto, frases[i])) return true;
    }
    return false;
  }

  function coincideEtiqueta(k, lista) {
    for (var i = 0; i < lista.length; i++) {
      var e = lista[i];
      if (k === e || k.indexOf(e + ' ') === 0 || k.indexOf(e + ':') === 0) return true;
    }
    return false;
  }

  function valorUtil(v) {
    var t = String(v || '').replace(/\s+/g, ' ').trim();
    if (!t || t === '-' || t === '—' || t === '–') return '';
    if (t.length > 80) return '';
    return t;
  }

  function leerEstadoAgente() {
    var estado = '';
    var tipoPausa = '';
    var estadoDesde = '';
    var via = '';
    var crudo = '';
    var selFilas = ESTADO_AGENTE_CFG.filas.join(',');
    var filas = document.querySelectorAll(selFilas);
    for (var r = 0; r < filas.length; r++) {
      var row = filas[r];
      var lbl = textoDe(row.querySelector(ESTADO_AGENTE_CFG.etiqueta));
      if (!lbl || lbl.length > 80) continue;
      var k = normKey(lbl).slice(0, 60);
      if (!k) continue;
      if (k.indexOf('llamada') >= 0 || k.indexOf('numero') >= 0) continue;
      var valEl = row.querySelector(ESTADO_AGENTE_CFG.valor);
      var val = valorUtil(textoDe(valEl));
      if (!val || normKey(val) === k) continue;
      if (!estado && coincideEtiqueta(k, ESTADO_AGENTE_CFG.etiquetasEstado)) {
        estado = val;
        via = 'etiqueta:' + k;
        crudo = lbl + '=' + val;
      } else if (!tipoPausa && coincideEtiqueta(k, ESTADO_AGENTE_CFG.etiquetasTipoPausa)) {
        tipoPausa = val;
        if (!via) via = 'etiqueta:' + k;
        if (!crudo) crudo = lbl + '=' + val;
      } else if (!estadoDesde && coincideEtiqueta(k, ESTADO_AGENTE_CFG.etiquetasDesde)) {
        estadoDesde = val;
      }
      if (estado && tipoPausa && estadoDesde) break;
    }

    if (!estado) {
      var directos = ESTADO_AGENTE_CFG.valorDirecto;
      for (var i = 0; i < directos.length; i++) {
        var el = document.querySelector(directos[i]);
        var v = valorUtil(textoDe(el));
        if (!v) continue;
        estado = v;
        via = directos[i];
        crudo = v;
        break;
      }
    }

    return {
      estadoAgente: estado,
      tipoPausa: tipoPausa,
      estadoDesde: estadoDesde,
      via: via,
      crudo: crudo,
      encontro: !!(estado || tipoPausa || estadoDesde),
    };
  }

  function payloadEstado(snap, extension) {
    var p = {
      tipo: 'MTPS_AGENT_STATE',
      evento: 'ESTADO',
      estadoAgente: snap.estadoAgente || '',
      origen: 'EXTENSION_DMS',
    };
    if (snap.tipoPausa) p.tipoPausa = snap.tipoPausa;
    if (snap.estadoDesde) p.estadoDesde = snap.estadoDesde;
    if (snap.estadoDesdeMs) p.estadoDesdeMs = snap.estadoDesdeMs;
    if (extension) p.extension = extension;
    return p;
  }

  function camposEnLlamada(snap) {
    var extra = {};
    if (!snap) return extra;
    if (snap.estadoAgente) extra.estadoAgente = snap.estadoAgente;
    if (snap.tipoPausa) extra.tipoPausa = snap.tipoPausa;
    if (snap.estadoDesde) extra.estadoDesde = snap.estadoDesde;
    if (snap.estadoDesdeMs) extra.estadoDesdeMs = snap.estadoDesdeMs;
    return extra;
  }

  /**
   * Publica el estado aunque no haya llamada.
   * Si la etiqueta pasa a «en llamada» y antes había pausa, sigue enviando esa pausa
   * hasta ver Disponible o Calificando: la pantalla de la llamada no debe borrar la pausa.
   */
  function actualizarEstado(extension) {
    var lectura = leerEstadoAgente();
    var ahora = Date.now();
    if (!lectura.encontro) {
      if (!avisoSinEtiqueta) {
        avisoSinEtiqueta = true;
        console.info(
          '[MTPS Bridge ' + BRIDGE_VER + '] estado agente: no encontré etiqueta. Ajuste ESTADO_AGENTE_CFG al inicio de content-dms.js',
          ESTADO_AGENTE_CFG
        );
      }
      return ultimoSnap;
    }
    avisoSinEtiqueta = false;

    var vivo = lectura.estadoAgente;
    var tipo = lectura.tipoPausa;
    var vivoN = normKey(vivo);
    var tipoN = normKey(tipo);
    var vivoEsPausa = contieneAlguna(vivoN, ESTADO_AGENTE_CFG.frasesPausa);
    var tipoEsPausa = contieneAlguna(tipoN, ESTADO_AGENTE_CFG.frasesPausa);
    var retenido = false;
    var reportar = vivo;
    var tipoReportar = tipo;
    var desdeReportar = lectura.estadoDesde;

    if (vivoEsPausa || tipoEsPausa) {
      if (!pausaVistoEn) pausaVistoEn = ahora;
      if (!vivoEsPausa) reportar = tipo || (pausaRetenida && pausaRetenida.estadoAgente) || 'Pausa';
      if (!tipo && pausaRetenida && pausaRetenida.tipoPausa) tipo = pausaRetenida.tipoPausa;
      tipoReportar = tipo;
      pausaRetenida = {
        estadoAgente: reportar,
        tipoPausa: tipo,
        estadoDesde: lectura.estadoDesde || (pausaRetenida && pausaRetenida.estadoDesde) || '',
      };
    } else if (
      contieneAlguna(vivoN, ESTADO_AGENTE_CFG.frasesDisponible) ||
      contieneAlguna(vivoN, ESTADO_AGENTE_CFG.frasesCalificando)
    ) {
      pausaVistoEn = 0;
      pausaRetenida = null;
    } else if ((!vivo || contieneAlguna(vivoN, ESTADO_AGENTE_CFG.frasesFaseLlamada)) && pausaRetenida) {
      reportar = pausaRetenida.estadoAgente;
      tipoReportar = tipo || pausaRetenida.tipoPausa;
      desdeReportar = lectura.estadoDesde || pausaRetenida.estadoDesde;
      retenido = true;
    } else if (vivo) {
      pausaVistoEn = 0;
      pausaRetenida = null;
    }

    var snap = {
      estadoAgente: reportar || '',
      tipoPausa: tipoReportar || '',
      estadoDesde: desdeReportar || '',
      estadoDesdeMs: pausaVistoEn || 0,
      via: lectura.via,
      crudo: lectura.crudo,
      leido: vivo,
      retenido: retenido,
    };

    var firma = [snap.estadoAgente, snap.tipoPausa, snap.estadoDesde, retenido ? '1' : '0', snap.via].join('|');
    var cambio = firma !== firmaEstado;
    if (cambio) firmaEstado = firma;
    if (cambio || ahora - ultimoLogEstado > 30000) {
      ultimoLogEstado = ahora;
      console.info('[MTPS Bridge ' + BRIDGE_VER + '] estado agente', {
        estadoAgente: snap.estadoAgente,
        tipoPausa: snap.tipoPausa || null,
        estadoDesde: snap.estadoDesde || null,
        estadoDesdeMs: snap.estadoDesdeMs || null,
        via: snap.via,
        crudo: snap.crudo,
        leido: snap.leido || null,
        retenido: snap.retenido,
      });
    }

    var debeEnviar = cambio || !ultimoEnvioEstado || ahora - ultimoEnvioEstado > 8000;
    if (debeEnviar && (snap.estadoAgente || snap.tipoPausa)) {
      ultimoEnvioEstado = ahora;
      chrome.runtime.sendMessage({
        type: 'AGENT_STATE',
        payload: payloadEstado(snap, extension),
      });
    }
    ultimoSnap = snap;
    return snap;
  }

  function leerExtensionesDom() {
    var ext = '';
    var extEl =
      document.getElementById('valExtension') ||
      document.querySelector("input[name='valExtension'], #extension, input[name='extension'], #ext");
    if (extEl) {
      ext = String(extEl.value || extEl.textContent || '').trim();
    }
    if (!ext) {
      document.querySelectorAll('.row-data-client, tr, .form-group').forEach(function (row) {
        var lbl = (row.querySelector('.col-label-field, label, th, .label') || row).textContent || '';
        var k = normKey(lbl).slice(0, 40);
        if (k.indexOf('extension') < 0 && k !== 'ext' && k.indexOf('ext.') !== 0) return;
        var valEl = row.querySelector('.col-data-field, input, .value, td:last-child');
        var val = valEl
          ? String(valEl.value || valEl.textContent || '').trim()
          : '';
        if (val && /\d{3,6}/.test(val)) {
          var m = val.match(/(\d{3,6})/);
          if (m) ext = m[1];
        }
      });
    }
    return ext;
  }

  function leerAni() {
    var numero = '';
    var codigo = '';
    var tipo = '';

    document.querySelectorAll('.row-data-client').forEach(function (row) {
      var lbl = (row.querySelector('.col-label-field') || {}).textContent || '';
      var val = (row.querySelector('.col-data-field') || {}).textContent || '';
      var k = normKey(lbl);
      var v = String(val || '').trim();
      if (!v || v === '-') return;

      // Numero / Número / numero de origen
      if (
        !numero &&
        (k === 'numero' ||
          (k.indexOf('numero') === 0 && k.indexOf('tipo') < 0) ||
          k.indexOf('ani') === 0 ||
          k.indexOf('caller') === 0)
      ) {
        numero = v;
      }
      // Codigo / Código / Call ID / ID llamada
      if (
        !codigo &&
        (k === 'codigo' ||
          k.indexOf('codigo') === 0 ||
          k.indexOf('call id') >= 0 ||
          k.indexOf('callid') >= 0 ||
          k === 'id' ||
          k.indexOf('id llamada') >= 0 ||
          k.indexOf('clave') === 0)
      ) {
        codigo = v;
      }
      if (!tipo && k.indexOf('pausa') < 0 && (k.indexOf('tipo') >= 0 || k.indexOf('type') >= 0)) {
        tipo = v;
      }
    });

    // Pantalla "Datos de llamada" (post-atención): filas label/value genéricas
    if (!numero) {
      document.querySelectorAll('tr, .form-group, .row, label').forEach(function (el) {
        var t = (el.textContent || '').trim();
        var kn = normKey(t);
        if (kn.indexOf('numero') !== 0 && kn.indexOf('numero:') !== 0) return;
        var m = t.match(/(\+?\d[\d\s-]{6,}\d)/);
        if (m) numero = m[1].trim();
      });
    }
    if (!codigo) {
      document.querySelectorAll('tr, .form-group, .row, label, .row-data-client').forEach(function (el) {
        if (codigo) return;
        var lblEl = el.querySelector('.col-label-field, label, th') || el;
        var kn = normKey(lblEl.textContent || '');
        if (
          kn.indexOf('codigo') < 0 &&
          kn.indexOf('call id') < 0 &&
          kn.indexOf('callid') < 0 &&
          kn.indexOf('id llamada') < 0
        ) {
          return;
        }
        var valEl = el.querySelector('.col-data-field, input, td:last-child, .value');
        var v = valEl ? String(valEl.value || valEl.textContent || '').trim() : '';
        if (v && v !== '-' && v.length >= 2) codigo = v;
      });
    }
    if (!numero) {
      var ans = document.querySelector("input[name='ans'], #ans, input[name='numero'], #numero");
      if (ans && ans.value) numero = ans.value.trim();
    }
    if (!codigo) {
      var codEl = document.querySelector(
        "#txtCodigo, input[name='codigo'], #codigo, input[name='callId'], #callId"
      );
      if (codEl && (codEl.value || codEl.textContent)) {
        codigo = String(codEl.value || codEl.textContent).trim();
      }
    }

    var ext = leerExtensionesDom();
    return {
      telefono: normTel(numero),
      callId: codigo,
      tipoNumero: tipo,
      extension: ext || '',
    };
  }

  function notificar() {
    chrome.storage.local.get(['enabled', 'dmsExtensionDefault'], function (cfg) {
      if (cfg.enabled === false) return;

      var d = leerAni();
      var extDefault = String(cfg.dmsExtensionDefault || '3801').trim() || '3801';
      if (!d.extension) d.extension = extDefault;
      var snap = actualizarEstado(d.extension);
      var extra = camposEnLlamada(snap);

      if (!d.telefono || d.telefono.length < 7) {
        if (ultimoTel) {
          ultimoTel = '';
          ultimoCodigo = '';
          ultimaExt = '';
          chrome.runtime.sendMessage({
            type: 'CALL_EVENT',
            payload: Object.assign(
              { evento: 'FIN', extension: d.extension, origen: 'EXTENSION_DMS' },
              extra
            ),
          });
        }
        return;
      }

      // Reenviar si cambió tel, callId o extensión (p. ej. código llega 1–2 s después del ANI)
      if (
        d.telefono === ultimoTel &&
        (d.callId || '') === ultimoCodigo &&
        (d.extension || '') === ultimaExt
      ) {
        return;
      }
      ultimoTel = d.telefono;
      ultimoCodigo = d.callId || '';
      ultimaExt = d.extension || '';

      chrome.runtime.sendMessage({
        type: 'CALL_EVENT',
        payload: Object.assign(
          {
            tipo: 'MTPS_CALL',
            evento: 'INICIO',
            telefono: d.telefono,
            callId: d.callId,
            extension: d.extension,
            tipoNumero: d.tipoNumero,
            origen: 'EXTENSION_DMS',
          },
          extra
        ),
      });
    });
  }

  var target =
    document.getElementById('content-client-data') ||
    document.querySelector('.content-client-data, #datos-llamada, .datos-llamada');
  if (target) {
    new MutationObserver(notificar).observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }
  setInterval(notificar, 1500);
  setInterval(function () {
    chrome.runtime.sendMessage({ type: 'DMS_HEARTBEAT' });
  }, 4000);
  chrome.runtime.sendMessage({ type: 'DMS_HEARTBEAT' });
})();
