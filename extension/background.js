/**
 * مدير الحسابات الشامل - Background Service Worker
 * Manages API communication with Flask backend, token storage, and tab messaging
 */

const DEFAULT_SERVER_URL = 'https://password-manager-g47g.onrender.com';

// Initialize default settings on install
chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(['serverUrl', 'autofillEnabled', 'autoSaveEnabled']);
  const updates = {};
  if (!data.serverUrl) updates.serverUrl = DEFAULT_SERVER_URL;
  if (data.autofillEnabled === undefined) updates.autofillEnabled = true;
  if (data.autoSaveEnabled === undefined) updates.autoSaveEnabled = true;
  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }
});

// Helper: Get stored auth token & server URL
async function getConfig() {
  const data = await chrome.storage.local.get(['authToken', 'serverUrl', 'authUser', 'autofillEnabled', 'autoSaveEnabled']);
  return {
    token: data.authToken || '',
    serverUrl: (data.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, ''),
    user: data.authUser || null,
    autofillEnabled: data.autofillEnabled !== false,
    autoSaveEnabled: data.autoSaveEnabled !== false
  };
}

// Generate strong cryptographic password
function generateSecurePassword(length = 16, useSymbols = true, useNumbers = true) {
  let chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (useNumbers) chars += '0123456789';
  if (useSymbols) chars += '!@#$%^&*()_+~`|}{[]:;?><,./-=';

  const randomValues = new Uint32Array(length);
  crypto.getRandomValues(randomValues);
  let res = '';
  for (let i = 0; i < length; i++) {
    res += chars[randomValues[i] % chars.length];
  }
  return res;
}

// Extract base domain
function getDomainFromUrl(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    let host = parsed.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.substring(4);
    return host;
  } catch (e) {
    return url;
  }
}

// Update badge for active tab
async function updateTabBadge(tabId, count) {
  try {
    if (count > 0) {
      await chrome.action.setBadgeText({ tabId, text: count.toString() });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#10B981' }); // Emerald
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch (e) {
    // Tab might be closed
  }
}

// Listen to messages from content.js and popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const action = request.action;

  (async () => {
    try {
      const config = await getConfig();

      // 1. Get status & configuration
      if (action === 'GET_STATUS') {
        let isOnline = false;
        try {
          const resp = await fetch(`${config.serverUrl}/api/extension/status`, {
            method: 'GET',
            headers: config.token ? { 'Authorization': `Bearer ${config.token}` } : {}
          });
          if (resp.ok) {
            const data = await resp.json();
            isOnline = true;
            sendResponse({ success: true, isOnline, user: data.user || config.user, serverUrl: config.serverUrl });
            return;
          }
        } catch (e) {
          isOnline = false;
        }
        sendResponse({ success: true, isOnline, user: config.user, serverUrl: config.serverUrl });
        return;
      }

      // 2. Login to backend
      if (action === 'LOGIN') {
        const { username, password } = request;
        const resp = await fetch(`${config.serverUrl}/api/extension/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await resp.json();
        if (resp.ok && data.success) {
          await chrome.storage.local.set({
            authToken: data.token,
            authUser: data.user
          });
          sendResponse({ success: true, user: data.user, token: data.token });
        } else {
          sendResponse({ success: false, error: data.error || 'فشل تسجيل الدخول' });
        }
        return;
      }

      // 3. Logout
      if (action === 'LOGOUT') {
        await chrome.storage.local.remove(['authToken', 'authUser']);
        sendResponse({ success: true });
        return;
      }

      // 4. Update configuration
      if (action === 'SET_CONFIG') {
        const updates = {};
        if (request.serverUrl !== undefined) updates.serverUrl = request.serverUrl.replace(/\/+$/, '');
        if (request.autofillEnabled !== undefined) updates.autofillEnabled = request.autofillEnabled;
        if (request.autoSaveEnabled !== undefined) updates.autoSaveEnabled = request.autoSaveEnabled;
        await chrome.storage.local.set(updates);
        sendResponse({ success: true });
        return;
      }

      // 5. Get matched accounts for a URL
      if (action === 'GET_MATCHING_ACCOUNTS') {
        const targetUrl = request.url || (sender.tab ? sender.tab.url : '');
        if (!config.token) {
          sendResponse({ success: false, notLoggedIn: true, accounts: [] });
          return;
        }

        const domain = getDomainFromUrl(targetUrl);
        const resp = await fetch(`${config.serverUrl}/api/extension/match?url=${encodeURIComponent(targetUrl)}&domain=${encodeURIComponent(domain)}`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${config.token}` }
        });

        if (resp.status === 401) {
          await chrome.storage.local.remove(['authToken', 'authUser']);
          sendResponse({ success: false, notLoggedIn: true, accounts: [] });
          return;
        }

        if (resp.ok) {
          const data = await resp.json();
          const accounts = data.accounts || [];
          if (sender.tab && sender.tab.id) {
            updateTabBadge(sender.tab.id, accounts.length);
          }
          sendResponse({ success: true, accounts, domain });
        } else {
          sendResponse({ success: false, error: 'تعذر جلب الحسابات', accounts: [] });
        }
        return;
      }

      // 6. Get all accounts (for popup search)
      if (action === 'GET_ALL_ACCOUNTS') {
        if (!config.token) {
          sendResponse({ success: false, notLoggedIn: true, accounts: [] });
          return;
        }

        const query = request.query ? `?q=${encodeURIComponent(request.query)}` : '';
        const resp = await fetch(`${config.serverUrl}/api/extension/accounts${query}`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${config.token}` }
        });

        if (resp.ok) {
          const data = await resp.json();
          sendResponse({ success: true, accounts: data.accounts || [] });
        } else {
          sendResponse({ success: false, error: 'تعذر جلب الحسابات' });
        }
        return;
      }

      // 6b. Reveal single account password on demand (avoids bulk plaintext exposure)
      if (action === 'REVEAL_ACCOUNT_PASSWORD') {
        if (!config.token) {
          sendResponse({ success: false, notLoggedIn: true, error: 'يرجى تسجيل الدخول أولاً' });
          return;
        }
        const resp = await fetch(`${config.serverUrl}/api/accounts/${encodeURIComponent(request.id)}/reveal`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${config.token}` }
        });
        if (resp.status === 401) {
          await chrome.storage.local.remove(['authToken', 'authUser']);
          sendResponse({ success: false, notLoggedIn: true, error: 'انتهت صلاحية الجلسة' });
          return;
        }
        const data = await resp.json();
        if (resp.ok && data.success) {
          sendResponse({ success: true, password: data.password || '' });
        } else {
          sendResponse({ success: false, error: data.error || 'تعذر جلب كلمة المرور' });
        }
        return;
      }

      // 7. Save or update credentials
      if (action === 'SAVE_CREDENTIALS') {
        if (!config.token) {
          sendResponse({ success: false, notLoggedIn: true, error: 'يرجى تسجيل الدخول لحفظ كلمة المرور' });
          return;
        }

        const payload = {
          url: request.url || '',
          app_name: request.appName || getDomainFromUrl(request.url),
          app_username: request.username || '',
          email: request.email || '',
          password: request.password || '',
          account_type: request.accountType || 'موقع'
        };

        const resp = await fetch(`${config.serverUrl}/api/extension/save`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.token}`
          },
          body: JSON.stringify(payload)
        });

        const data = await resp.json();
        if (resp.ok && data.success) {
          sendResponse({ success: true, message: data.message, id: data.id });
        } else {
          sendResponse({ success: false, error: data.error || 'تعذر حفظ الحساب' });
        }
        return;
      }

      // 8. Generate password
      if (action === 'GENERATE_PASSWORD') {
        const pass = generateSecurePassword(request.length || 16, request.symbols !== false, request.numbers !== false);
        sendResponse({ success: true, password: pass });
        return;
      }

      // Unknown action
      sendResponse({ success: false, error: 'إجراء غير معروف' });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  })();

  return true; // Keep channel open for async sendResponse
});
