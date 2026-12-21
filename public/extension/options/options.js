/**
 * Options page script
 */
document.addEventListener('DOMContentLoaded', async () => {
  const optServerUrl = document.getElementById('optServerUrl');
  const optAutofill = document.getElementById('optAutofill');
  const optAutoSave = document.getElementById('optAutoSave');
  const optSaveBtn = document.getElementById('optSaveBtn');
  const optStatus = document.getElementById('optStatus');

  const DEFAULT_SERVER_URL = 'https://password-manager-g47g.onrender.com';

  function isLocalhostUrl(urlStr) {
    try {
      const parsed = new URL(urlStr);
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  }

  function showStatus(text, isWarning) {
    optStatus.textContent = text;
    optStatus.className = `status-msg ${isWarning ? 'status-warn' : 'status-success'}`;
    optStatus.style.display = 'block';
    setTimeout(() => {
      optStatus.style.display = 'none';
    }, 3500);
  }

  const data = await chrome.storage.local.get(['serverUrl', 'autofillEnabled', 'autoSaveEnabled']);
  optServerUrl.value = data.serverUrl || DEFAULT_SERVER_URL;
  optAutofill.checked = data.autofillEnabled !== false;
  optAutoSave.checked = data.autoSaveEnabled !== false;

  optSaveBtn.addEventListener('click', async () => {
    const rawUrl = optServerUrl.value.trim().replace(/\/+$/, '') || DEFAULT_SERVER_URL;
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      showStatus('يرجى إدخال رابط خادم صحيح يبدأ بـ https:// أو http://localhost', true);
      return;
    }

    if (parsed.protocol !== 'https:' && !isLocalhostUrl(rawUrl)) {
      showStatus('تنبيه أمني: يُفضّل استخدام HTTPS للخوادم الخارجية لحماية بيانات الاعتماد أثناء النقل.', true);
    } else {
      showStatus('تم حفظ الإعدادات بنجاح! ✓', false);
    }

    await chrome.storage.local.set({
      serverUrl: parsed.origin,
      autofillEnabled: optAutofill.checked,
      autoSaveEnabled: optAutoSave.checked,
    });
  });
});
