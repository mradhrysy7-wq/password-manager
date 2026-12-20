/**
 * Options page script
 */
document.addEventListener('DOMContentLoaded', async () => {
  const optServerUrl = document.getElementById('optServerUrl');
  const optAutofill = document.getElementById('optAutofill');
  const optAutoSave = document.getElementById('optAutoSave');
  const optSaveBtn = document.getElementById('optSaveBtn');
  const optStatus = document.getElementById('optStatus');

  const data = await chrome.storage.local.get(['serverUrl', 'autofillEnabled', 'autoSaveEnabled']);
  optServerUrl.value = data.serverUrl || 'http://localhost:5000';
  optAutofill.checked = data.autofillEnabled !== false;
  optAutoSave.checked = data.autoSaveEnabled !== false;

  optSaveBtn.addEventListener('click', async () => {
    const serverUrl = optServerUrl.value.trim() || 'http://localhost:5000';
    const autofillEnabled = optAutofill.checked;
    const autoSaveEnabled = optAutoSave.checked;

    await chrome.storage.local.set({
      serverUrl,
      autofillEnabled,
      autoSaveEnabled
    });

    optStatus.style.display = 'block';
    setTimeout(() => {
      optStatus.style.display = 'none';
    }, 2500);
  });
});
