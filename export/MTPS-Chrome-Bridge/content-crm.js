/**
 * Content script — SIAC / CRM
 * v1.4.1 — snapshots desempeño planta (1.4.0) + estado de agente (pausa)
 */
(function () {
  if (window.__MTPS_BRIDGE_CRM__) return;
  window.__MTPS_BRIDGE_CRM__ = true;

  document.documentElement.setAttribute('data-mtps-bridge', '1');

  function pathEsCallcenter() {
    try {
      var p =
        String(location.pathname || '') +
        String(location.search || '') +
        String(location.hash || '');
      return /\/callcenter(\/|$|\?|#)/i.test(p);
    } catch (e) {
      return false;
    }
  }

  var lastSplitAsk = 0;
  function pedirPestanaPlanta(force) {
    if (!pathEsCallcenter()) return;
    var now = Date.now();
    if (!force && now - lastSplitAsk < 8000) return;
    lastSplitAsk = now;
    try {
      chrome.runtime.sendMessage(
        { type: 'ENSURE_SPLIT_DESKTOP', force: !!force },
        function () {
          void chrome.runtime.lastError;
        }
      );
    } catch (e) {
      /* sin extensión */
    }
  }

  function mostrarHintVistaDividida(msg) {
    try {
      var id = 'mtps-bridge-split-hint';
      var prev = document.getElementById(id);
      if (prev) prev.remove();
      var el = document.createElement('div');
      el.id = id;
      el.setAttribute('role', 'status');
      el.style.cssText =
        'position:fixed;z-index:2147483646;right:12px;bottom:12px;max-width:360px;' +
        'padding:12px 14px;border-radius:8px;background:#1a3a6b;color:#fff;' +
        'font:13px/1.4 system-ui,Segoe UI,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);';
      el.textContent = msg || '';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Entendido';
      btn.style.cssText =
        'display:block;margin-top:8px;padding:4px 10px;border:0;border-radius:4px;' +
        'background:#fff;color:#1a3a6b;font-weight:600;cursor:pointer;';
      btn.onclick = function () {
        el.remove();
      };
      el.appendChild(btn);
      document.documentElement.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.remove();
      }, 14000);
    } catch (e) {
      /* ignore */
    }
  }

  function publicarEstado() {
    try {
      chrome.runtime.sendMessage({ type: 'GET_STATUS' }, function (r) {
        if (chrome.runtime.lastError) return;
        var payload = {
          tipo: 'MTPS_BRIDGE_STATUS',
          extension: true,
          dmsTab: !!(r && r.dmsTabOpen),
          enabled: r ? r.enabled !== false : true,
          autoSplit: r ? r.autoSplitCallcenter !== false : true,
          version: '1.4.1',
        };
        window.postMessage(payload, '*');
        try {
          window.top.postMessage(payload, '*');
        } catch (e) {
          /* cross-origin */
        }
      });
    } catch (e) {
      /* sin extensión */
    }
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (msg.type === 'INJECT_CALL' && msg.payload) {
      window.postMessage(msg.payload, '*');
      sendResponse({ ok: true });
    }
    if (msg.type === 'INJECT_AGENT_STATE' && msg.payload) {
      window.postMessage(msg.payload, '*');
      try {
        window.top.postMessage(msg.payload, '*');
      } catch (e) {
        /* cross-origin */
      }
      sendResponse({ ok: true });
    }
    if (msg.type === 'INJECT_DESEMPENO' && msg.payload) {
      window.postMessage(msg.payload, '*');
      try {
        window.top.postMessage(msg.payload, '*');
      } catch (e) {
        /* ignore */
      }
      sendResponse({ ok: true });
    }
    if (msg.type === 'SHOW_SPLIT_HINT') {
      mostrarHintVistaDividida(msg.message);
      sendResponse({ ok: true });
    }
    return true;
  });

  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.tipo === 'MTPS_BRIDGE_PING') publicarEstado();
    if (d.tipo === 'MTPS_BRIDGE_SPLIT_REQUEST') {
      lastSplitAsk = 0;
      try {
        chrome.runtime.sendMessage(
          {
            type: 'ENSURE_SPLIT_DESKTOP',
            force: true,
            url: d.url ? String(d.url) : null,
          },
          function () {
            void chrome.runtime.lastError;
          }
        );
      } catch (e) {
        /* ignore */
      }
    }
    if (d.tipo === 'MTPS_REQUEST_DESEMPENO') {
      try {
        chrome.runtime.sendMessage(
          {
            type: 'FETCH_DESEMPENO',
            requestId: d.requestId || null,
            url: d.url ? String(d.url) : null,
          },
          function (r) {
            void chrome.runtime.lastError;
            if (r && r.tipo === 'MTPS_DESEMPENO_RESULT') {
              window.postMessage(r, '*');
            }
          }
        );
      } catch (e) {
        window.postMessage(
          {
            tipo: 'MTPS_DESEMPENO_RESULT',
            ok: false,
            requestId: d.requestId || null,
            error: 'Extensión no disponible',
          },
          '*'
        );
      }
    }
  });

  function patchHistory(fnName) {
    var orig = history[fnName];
    if (typeof orig !== 'function') return;
    history[fnName] = function () {
      var ret = orig.apply(this, arguments);
      setTimeout(function () {
        pedirPestanaPlanta(false);
      }, 80);
      return ret;
    };
  }
  try {
    patchHistory('pushState');
    patchHistory('replaceState');
  } catch (e) {
    /* ignore */
  }
  window.addEventListener('popstate', function () {
    pedirPestanaPlanta(false);
  });

  window.dispatchEvent(new CustomEvent('mtps-bridge-ready', { detail: { version: '1.4.1' } }));
  publicarEstado();
  setInterval(publicarEstado, 2000);
  setTimeout(function () {
    pedirPestanaPlanta(false);
  }, 400);
})();
