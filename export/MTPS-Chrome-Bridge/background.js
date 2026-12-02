/**
 * Puente DMS ↔ SIAC
 * v1.4.1 — snapshots desempeño cmstat (1.4.0) + estado de agente (pausa) hacia SIAC.
 */
const DEFAULT_WEBHOOK =
  'https://script.google.com/a/macros/mtps.gob.sv/s/AKfycbwPC8cwDN1HCt3ITvw8qhomLNKdpZhw7bICX84WlyZ13twMOZRUQ4XxN-rhLLcxD589/exec';

const CRM_TAB_URLS = [
  'https://script.google.com/*',
  'https://*.googleusercontent.com/*',
  'https://siac-mtps.web.app/*',
  'https://*.web.app/*',
  'https://*.firebaseapp.com/*',
  'https://*.run.app/*',
  'https://*.mtps.gob.sv/*',
  'http://localhost:3000/*',
  'http://127.0.0.1:3000/*',
  'http://localhost:5173/*',
  'http://127.0.0.1:5173/*',
];

const DMS_TAB_URLS = [
  'http://172.16.0.1/*',
  'https://172.16.0.1/*',
  'http://172.16.8.1/*',
  'https://172.16.8.1/*',
];

const DMS_PATH_DEFAULT = '/CallCenterV2/agente.php';
const DMS_HOST_DEFAULT = '172.16.0.1';
const DESEMPENO_URL_DEFAULT =
  'http://172.16.0.1/awapp/cmstat_in/vistadashdesempeno_optimize.php?fieldsval=CallCenter&tipo=acumulado&getRep=Monitorear';

const SPLIT_COOLDOWN_MS = 20000;
const splitCooldownByTab = new Map();

/** URL pedida por SIAC en el último ENSURE_SPLIT (opcional). */
let pendingDmsUrl = null;

let dmsLastHeartbeat = 0;

function parseDesempenoHtml(html) {
  if (!html || typeof html !== 'string') return null;
  const ths = [];
  const re = /<th[^>]*>([\s\S]*?)<\/th>/gi;
  let m;
  while ((m = re.exec(html))) {
    ths.push(String(m[1]).replace(/<[^>]+>/g, '').trim());
  }
  if (ths.length < 9) return null;
  function num(raw) {
    const n = Number(String(raw).replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  const rangoM = html.match(/Datos desde las\s+([^<]+)/i);
  return {
    metricas: {
      totalLlamadas: num(ths[0]),
      contestadas: num(ths[1]),
      noContestadas: num(ths[2]),
      agentesConectados: num(ths[3]),
      tmoSeg: num(ths[4]),
      llamadasEspera: num(ths[5]),
      accesibilidadPct: num(ths[6]),
      ocupacionPct: num(ths[7]),
      nivelServicioPct: num(ths[8]),
    },
    rangoDatos: rangoM ? String(rangoM[1]).replace(/\s+/g, ' ').trim() : undefined,
  };
}

async function fetchDesempenoHtml(url) {
  const target = String(url || DESEMPENO_URL_DEFAULT).trim() || DESEMPENO_URL_DEFAULT;
  const safe = forzarHttpLan(target);
  const res = await fetch(safe, { cache: 'no-store', credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const html = await res.text();
  const parsed = parseDesempenoHtml(html);
  if (!parsed) throw new Error('HTML cmstat sin métricas esperadas');
  return { html, metricas: parsed.metricas, rangoDatos: parsed.rangoDatos, url: safe };
}

async function injectDesempenoResult(payload) {
  const crmTabs = await chrome.tabs.query({ url: CRM_TAB_URLS });
  crmTabs.forEach((tab) => {
    chrome.tabs
      .sendMessage(tab.id, { type: 'INJECT_DESEMPENO', payload })
      .catch(() => {});
  });
}

function esHostLanPlanta(hostname) {
  const h = String(hostname || '');
  return (
    h === '172.16.0.1' ||
    h === '172.16.8.1' ||
    /^172\.16\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h)
  );
}

/** Edge/Chrome HTTPS-First sube a https://172… y rompe (sin cert). Bajamos a http. */
function forzarHttpLan(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && esHostLanPlanta(u.hostname)) {
      u.protocol = 'http:';
      return u.href;
    }
  } catch {
    /* ignore */
  }
  return url;
}

/** Preferir agente.php (index.php no alimenta ANI igual). */
function preferirAgentePhp(url) {
  try {
    const u = new URL(url);
    if (!esHostLanPlanta(u.hostname)) return url;
    if (/index\.php$/i.test(u.pathname) || /\/CallCenterV2\/?$/i.test(u.pathname)) {
      u.pathname = DMS_PATH_DEFAULT;
      return u.href;
    }
  } catch {
    /* ignore */
  }
  return url;
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.local.set({
      enabled: true,
      webhookUrl: DEFAULT_WEBHOOK,
      useWebhook: false,
      siacPreferred: true,
      autoSplitCallcenter: true,
      preferHttpsPlanta: false,
      dmsAgenteUrl: '',
    });
  } else if (details.reason === 'update') {
    chrome.storage.local.get(
      ['autoSplitCallcenter', 'preferHttpsPlanta', 'dmsAgenteUrl'],
      (r) => {
        const patch = {};
        if (typeof r.autoSplitCallcenter === 'undefined') patch.autoSplitCallcenter = true;
        if (typeof r.preferHttpsPlanta === 'undefined') patch.preferHttpsPlanta = false;
        if (typeof r.dmsAgenteUrl === 'undefined') patch.dmsAgenteUrl = '';
        if (Object.keys(patch).length) chrome.storage.local.set(patch);
      }
    );
  }
});

/**
 * Resuelve URL de planta. Default HTTP.
 * Si preferHttpsPlanta no está activo, fuerza http:// en IPs LAN (evita «No es seguro»).
 */
async function resolveDmsAgenteUrl(overrideUrl) {
  const cfg = await chrome.storage.local.get(['preferHttpsPlanta', 'dmsAgenteUrl']);
  const preferHttps = cfg.preferHttpsPlanta === true;

  let raw = String(overrideUrl || pendingDmsUrl || '').trim();
  if (!/^https?:\/\//i.test(raw)) {
    const saved = String(cfg.dmsAgenteUrl || '').trim();
    if (/^https?:\/\//i.test(saved)) {
      raw = saved;
    } else {
      const scheme = preferHttps ? 'https' : 'http';
      raw = `${scheme}://${DMS_HOST_DEFAULT}${DMS_PATH_DEFAULT}`;
    }
  }

  raw = preferirAgentePhp(raw);
  if (!preferHttps) raw = forzarHttpLan(raw);
  return raw;
}

/** Si HTTPS-First cambió la pestaña a https, volver a http (hasta 2 intentos). */
function vigilarUpgradeHttps(tabId, desiredHttpUrl) {
  if (!desiredHttpUrl.startsWith('http://')) return;
  let intentos = 0;
  function onUpdated(id, info, tab) {
    if (id !== tabId || !tab || !tab.url) return;
    if (!/^https:\/\/(172\.16\.|10\.|192\.168\.)/i.test(tab.url)) {
      if (info.status === 'complete' && tab.url.startsWith('http://')) {
        chrome.tabs.onUpdated.removeListener(onUpdated);
      }
      return;
    }
    intentos += 1;
    if (intentos > 2) {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      return;
    }
    chrome.tabs.update(tabId, { url: desiredHttpUrl }).catch(() => {});
  }
  chrome.tabs.onUpdated.addListener(onUpdated);
  setTimeout(() => chrome.tabs.onUpdated.removeListener(onUpdated), 8000);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'CALL_EVENT') {
    handleCallEvent(msg.payload);
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'AGENT_STATE') {
    handleAgentState(msg.payload);
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'DMS_HEARTBEAT') {
    dmsLastHeartbeat = Date.now();
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'GET_STATUS') {
    chrome.storage.local.get(
      ['enabled', 'autoSplitCallcenter', 'preferHttpsPlanta', 'dmsAgenteUrl'],
      (cfg) => {
        chrome.tabs.query({ url: DMS_TAB_URLS }, (tabs) => {
          const porHeartbeat = Date.now() - dmsLastHeartbeat < 15000;
          sendResponse({
            dmsTabOpen: tabs.length > 0 || porHeartbeat,
            dmsTabs: tabs.length,
            enabled: cfg.enabled !== false,
            autoSplitCallcenter: cfg.autoSplitCallcenter !== false,
            preferHttpsPlanta: cfg.preferHttpsPlanta === true,
            dmsAgenteUrl: cfg.dmsAgenteUrl || '',
          });
        });
      }
    );
    return true;
  }
  if (msg.type === 'ENSURE_SPLIT_DESKTOP') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    const force = !!msg.force;
    if (msg.url) pendingDmsUrl = String(msg.url).trim();
    ensurePlantaTabMismaVentana(tabId, force, msg.url)
      .then((r) => sendResponse(r || { ok: true }))
      .catch((e) =>
        sendResponse({ ok: false, error: String(e && e.message ? e.message : e) })
      );
    return true;
  }
  if (msg.type === 'FETCH_DESEMPENO') {
    const requestId = msg.requestId || null;
    fetchDesempenoHtml(msg.url)
      .then((r) => {
        const payload = {
          tipo: 'MTPS_DESEMPENO_RESULT',
          ok: true,
          requestId,
          html: r.html,
          metricas: r.metricas,
          rangoDatos: r.rangoDatos,
          url: r.url,
        };
        injectDesempenoResult(payload);
        sendResponse(payload);
      })
      .catch((e) => {
        const payload = {
          tipo: 'MTPS_DESEMPENO_RESULT',
          ok: false,
          requestId,
          error: String(e && e.message ? e.message : e),
        };
        injectDesempenoResult(payload);
        sendResponse(payload);
      });
    return true;
  }
  return false;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab || !tab.url) return;
  if (!esUrlSiacCallcenter(tab.url)) return;
  ensurePlantaTabMismaVentana(tabId, false, null).catch(() => {});
});

function esUrlSiacCallcenter(url) {
  try {
    const u = new URL(url);
    const hostOk =
      u.hostname === 'siac-mtps.web.app' ||
      u.hostname.endsWith('.web.app') ||
      u.hostname.endsWith('.firebaseapp.com') ||
      u.hostname.endsWith('.run.app') ||
      u.hostname.endsWith('.mtps.gob.sv') ||
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1';
    if (!hostOk) return false;
    return /\/(callcenter|supervision)(\/|$|\?|#)/i.test(u.pathname + u.search + u.hash);
  } catch {
    return false;
  }
}

async function ensurePlantaTabMismaVentana(siacTabId, force, overrideUrl) {
  if (!siacTabId) return { ok: false, error: 'sin tabId' };

  const cfg = await chrome.storage.local.get([
    'enabled',
    'autoSplitCallcenter',
    'preferHttpsPlanta',
  ]);
  if (cfg.enabled === false) return { ok: false, skipped: 'bridge_off' };
  if (!force && cfg.autoSplitCallcenter === false) {
    return { ok: false, skipped: 'autosplit_off' };
  }

  const siac = await chrome.tabs.get(siacTabId);
  if (!siac || !siac.url || !esUrlSiacCallcenter(siac.url)) {
    return { ok: false, skipped: 'not_callcenter' };
  }

  const now = Date.now();
  const last = splitCooldownByTab.get(siacTabId) || 0;
  if (!force && now - last < SPLIT_COOLDOWN_MS) {
    return { ok: true, skipped: 'cooldown' };
  }
  splitCooldownByTab.set(siacTabId, now);

  const dmsUrl = await resolveDmsAgenteUrl(overrideUrl);

  if (typeof siac.splitViewId === 'number' && siac.splitViewId > -1) {
    const dmsAllFix = await chrome.tabs.query({ url: DMS_TAB_URLS });
    for (const t of dmsAllFix) {
      if (t.url && t.url.startsWith('https://') && cfg.preferHttpsPlanta !== true) {
        try {
          await chrome.tabs.update(t.id, { url: dmsUrl });
          vigilarUpgradeHttps(t.id, dmsUrl);
        } catch {
          /* ignore */
        }
      }
    }
    await hintVistaDividida(siacTabId, true, dmsUrl);
    return { ok: true, alreadySplit: true, splitViewId: siac.splitViewId, dmsUrl };
  }

  const targetIndex = (siac.index ?? 0) + 1;
  const windowId = siac.windowId;

  const dmsAll = await chrome.tabs.query({ url: DMS_TAB_URLS });
  let dmsTab = dmsAll.find((t) => t.windowId === windowId) || dmsAll[0] || null;

  if (dmsTab) {
    if (dmsTab.windowId !== windowId || dmsTab.index !== targetIndex) {
      try {
        await chrome.tabs.move(dmsTab.id, { windowId, index: targetIndex });
      } catch {
        /* ignore */
      }
    }
    try {
      await chrome.tabs.update(dmsTab.id, { url: dmsUrl });
    } catch {
      /* ignore */
    }
  } else {
    dmsTab = await chrome.tabs.create({
      url: dmsUrl,
      windowId,
      index: targetIndex,
      active: false,
    });
  }

  if (dmsTab && dmsTab.id && dmsUrl.startsWith('http://')) {
    vigilarUpgradeHttps(dmsTab.id, dmsUrl);
  }

  await chrome.tabs.update(siacTabId, { active: true });
  await hintVistaDividida(siacTabId, false, dmsUrl);

  return {
    ok: true,
    mode: 'same_window_tab',
    dmsUrl,
    dmsTabId: dmsTab && dmsTab.id,
  };
}

async function hintVistaDividida(siacTabId, alreadySplit, dmsUrl) {
  try {
    await chrome.action.setBadgeText({
      text: alreadySplit ? 'OK' : '÷',
      tabId: siacTabId,
    });
    await chrome.action.setBadgeBackgroundColor({
      color: alreadySplit ? '#2e7d32' : '#1a3a6b',
      tabId: siacTabId,
    });
    await chrome.action.setTitle({
      title: alreadySplit
        ? 'MTPS Bridge · vista dividida activa'
        : 'MTPS Bridge · pestaña planta (HTTP). Use Vista dividida en la barra.',
      tabId: siacTabId,
    });
  } catch {
    /* ignore */
  }
  try {
    await chrome.tabs.sendMessage(siacTabId, {
      type: 'SHOW_SPLIT_HINT',
      alreadySplit: !!alreadySplit,
      message: alreadySplit
        ? 'Vista dividida activa. Si ve «No es seguro», la URL debe ser http:// (no https).'
        : `Planta en HTTP: ${dmsUrl || '…'}. Use «Abrir pestaña en vista dividida». Inicie sesión en DMS.`,
    });
  } catch {
    /* ignore */
  }
}

/** Estado de pausa: solo a pestañas SIAC. No se publica en el webhook del CRM legado. */
async function handleAgentState(payload) {
  const cfg = await chrome.storage.local.get(['enabled']);
  if (cfg.enabled === false || !payload) return;

  const crmTabs = await chrome.tabs.query({ url: CRM_TAB_URLS });
  crmTabs.forEach((tab) => {
    chrome.tabs
      .sendMessage(tab.id, {
        type: 'INJECT_AGENT_STATE',
        payload: payload,
      })
      .catch(() => {});
  });
}

async function handleCallEvent(payload) {
  const cfg = await chrome.storage.local.get(['enabled', 'webhookUrl', 'useWebhook']);
  if (cfg.enabled === false) return;

  const webhookUrl = cfg.webhookUrl || DEFAULT_WEBHOOK;

  if (cfg.useWebhook === true && webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {
      console.warn('[MTPS Bridge] Webhook:', e);
    }
  }

  const crmTabs = await chrome.tabs.query({ url: CRM_TAB_URLS });

  crmTabs.forEach((tab) => {
    chrome.tabs
      .sendMessage(tab.id, {
        type: 'INJECT_CALL',
        payload: payload,
      })
      .catch(() => {});
  });
}
