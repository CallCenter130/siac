/**
 * Content script — corre en agente.php / index.php del DMS.
 * IP LAN de planta, ver configuración local.
 * Lee ANI + Call ID + extensión del DOM y notifica al background
 * (sin tocar código del servidor DMS)
 *
 * v1.5.0 — ya NO lee el estado del agente (pausa / disponible): las pausas se
 * registran directamente en SIAC. Solo ANI (CALL_EVENT) + heartbeat.
 * Los snapshots de desempeño viven en background.js y content-crm.js.
 */
(function () {
  var BRIDGE_VER = '1.5.0';

  var ultimoTel = '';
  var ultimoCodigo = '';
  var ultimaExt = '';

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

      if (!d.telefono || d.telefono.length < 7) {
        if (ultimoTel) {
          ultimoTel = '';
          ultimoCodigo = '';
          ultimaExt = '';
          chrome.runtime.sendMessage({
            type: 'CALL_EVENT',
            payload: { evento: 'FIN', extension: d.extension, origen: 'EXTENSION_DMS' },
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
        payload: {
          tipo: 'MTPS_CALL',
          evento: 'INICIO',
          telefono: d.telefono,
          callId: d.callId,
          extension: d.extension,
          tipoNumero: d.tipoNumero,
          origen: 'EXTENSION_DMS',
        },
      });
    });
  }

  console.info('[MTPS Bridge ' + BRIDGE_VER + '] ANI activo (sin lectura de pausa: las pausas se registran en SIAC)');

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
