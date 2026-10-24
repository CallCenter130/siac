const DEFAULT_WEBHOOK =
  'https://script.google.com/a/macros/mtps.gob.sv/s/AKfycbwPC8cwDN1HCt3ITvw8qhomLNKdpZhw7bICX84WlyZ13twMOZRUQ4XxN-rhLLcxD589/exec';

const enabledEl = document.getElementById('enabled');
const autoSplitEl = document.getElementById('autoSplitCallcenter');
const preferHttpsEl = document.getElementById('preferHttpsPlanta');
const dmsUrlEl = document.getElementById('dmsAgenteUrl');
const useWebhookEl = document.getElementById('useWebhook');
const urlEl = document.getElementById('webhookUrl');
const saveBtn = document.getElementById('save');
const splitBtn = document.getElementById('splitNow');
const statusEl = document.getElementById('status');
const webhookBlock = document.getElementById('webhookBlock');

function syncWebhookUi() {
  webhookBlock.classList.toggle('hidden', !useWebhookEl.checked);
}

chrome.storage.local.get(
  [
    'enabled',
    'useWebhook',
    'webhookUrl',
    'siacPreferred',
    'autoSplitCallcenter',
    'preferHttpsPlanta',
    'dmsAgenteUrl',
  ],
  (r) => {
    enabledEl.checked = r.enabled !== false;
    autoSplitEl.checked = r.autoSplitCallcenter !== false;
    preferHttpsEl.checked = r.preferHttpsPlanta === true;
    dmsUrlEl.value = r.dmsAgenteUrl || '';
    useWebhookEl.checked = r.useWebhook === true;
    urlEl.value = r.webhookUrl || DEFAULT_WEBHOOK;
    syncWebhookUi();
  }
);

useWebhookEl.addEventListener('change', syncWebhookUi);

saveBtn.addEventListener('click', () => {
  chrome.storage.local.set(
    {
      enabled: enabledEl.checked,
      autoSplitCallcenter: autoSplitEl.checked,
      preferHttpsPlanta: preferHttpsEl.checked,
      dmsAgenteUrl: dmsUrlEl.value.trim(),
      useWebhook: useWebhookEl.checked,
      webhookUrl: urlEl.value.trim() || DEFAULT_WEBHOOK,
      siacPreferred: true,
    },
    () => {
      const proto = preferHttpsEl.checked ? 'HTTPS' : 'HTTP';
      statusEl.textContent = `Guardado · planta ${proto}`;
      setTimeout(() => {
        statusEl.textContent = 'Monitoreando DMS. IP LAN de planta, ver configuración local.';
      }, 2200);
    }
  );
});

splitBtn.addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      statusEl.textContent = 'No hay pestaña activa';
      return;
    }
    const override = dmsUrlEl.value.trim() || null;
    chrome.runtime.sendMessage(
      { type: 'ENSURE_SPLIT_DESKTOP', tabId: tab.id, force: true, url: override },
      (r) => {
        if (chrome.runtime.lastError) {
          statusEl.textContent = chrome.runtime.lastError.message;
          return;
        }
        if (r && r.ok) {
          statusEl.textContent = r.alreadySplit
            ? 'Ya está en vista dividida'
            : `Pestaña planta · ${r.dmsUrl || 'OK'}`;
        } else {
          statusEl.textContent =
            (r && (r.skipped || r.error)) || 'No se pudo abrir (¿está en /callcenter?)';
        }
      }
    );
  });
});
