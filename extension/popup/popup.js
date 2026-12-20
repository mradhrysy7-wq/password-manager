/**
 * مدير الحسابات الشامل - Popup Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  const popStatusDot = document.querySelector('.status-dot');
  const popStatusLabel = document.getElementById('popStatusLabel');
  const popLoginView = document.getElementById('popLoginView');
  const popMainView = document.getElementById('popMainView');
  const popLoginForm = document.getElementById('popLoginForm');
  const popLoginError = document.getElementById('popLoginError');
  const popLoginBtn = document.getElementById('popLoginBtn');
  const currentServerHint = document.getElementById('currentServerHint');
  const popUserAction = document.getElementById('popUserAction');

  const popCurrentDomain = document.getElementById('popCurrentDomain');
  const popMatchContent = document.getElementById('popMatchContent');
  const popVaultList = document.getElementById('popVaultList');
  const popSearchInput = document.getElementById('popSearchInput');

  // Generator Elements
  const popGenResult = document.getElementById('popGenResult');
  const popGenRange = document.getElementById('popGenRange');
  const popGenLenLabel = document.getElementById('popGenLenLabel');
  const popOptUpper = document.getElementById('popOptUpper');
  const popOptLower = document.getElementById('popOptLower');
  const popOptNums = document.getElementById('popOptNums');
  const popOptSymbols = document.getElementById('popOptSymbols');
  const popRegenBtn = document.getElementById('popRegenBtn');
  const popCopyGenBtn = document.getElementById('popCopyGenBtn');

  // Settings Elements
  const popServerUrlInput = document.getElementById('popServerUrlInput');
  const popToggleAutofill = document.getElementById('popToggleAutofill');
  const popToggleAutoSave = document.getElementById('popToggleAutoSave');
  const popSaveSettingsBtn = document.getElementById('popSaveSettingsBtn');
  const popLogoutBtn = document.getElementById('popLogoutBtn');

  // Toast
  const popToast = document.getElementById('popToast');

  let allAccounts = [];
  let currentActiveTab = null;

  function showToast(msg) {
    popToast.textContent = msg;
    popToast.classList.remove('hidden');
    setTimeout(() => {
      popToast.classList.add('hidden');
    }, 2400);
  }

  function getDomain(url) {
    if (!url) return '';
    try {
      const parsed = new URL(url);
      let host = parsed.hostname.toLowerCase();
      if (host.startsWith('www.')) host = host.substring(4);
      return host;
    } catch {
      return '';
    }
  }

  // Get active tab
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  currentActiveTab = tabs && tabs[0] ? tabs[0] : null;
  const currentDomain = currentActiveTab ? getDomain(currentActiveTab.url) : '';
  if (popCurrentDomain) {
    popCurrentDomain.textContent = currentDomain || 'غير محدد';
  }

  // Check server status & auth
  chrome.runtime.sendMessage({ action: 'GET_STATUS' }, (resp) => {
    if (resp && resp.isOnline) {
      popStatusDot.className = 'status-dot online';
      popStatusLabel.textContent = 'الخادم متصل ✓';
    } else {
      popStatusDot.className = 'status-dot offline';
      popStatusLabel.textContent = 'الخادم غير متصل';
    }

    if (resp && resp.serverUrl) {
      currentServerHint.textContent = resp.serverUrl;
      popServerUrlInput.value = resp.serverUrl;
    }

    if (resp && resp.user) {
      showAuthenticatedView(resp.user);
    } else {
      showLoginView();
    }
  });

  // Tab switching
  document.querySelectorAll('.pop-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.pop-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      tabBtn.classList.add('active');
      const targetId = tabBtn.dataset.tab;
      const targetPane = document.getElementById(targetId);
      if (targetPane) targetPane.classList.add('active');
    });
  });

  // Show Login View
  function showLoginView() {
    popLoginView.classList.remove('hidden');
    popMainView.classList.add('hidden');
    popUserAction.innerHTML = '';
  }

  // Show Authenticated View
  function showAuthenticatedView(user) {
    popLoginView.classList.add('hidden');
    popMainView.classList.remove('hidden');
    popUserAction.innerHTML = `
      <span style="font-size:11px;font-weight:700;color:#38BDF8;background:rgba(56,189,248,0.15);padding:3px 8px;border-radius:12px;">
        👤 ${user.username || 'مستخدم'}
      </span>
    `;

    loadMatchedAccounts();
    loadVaultAccounts();
  }

  // Login form handler
  popLoginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    popLoginError.classList.add('hidden');
    popLoginBtn.disabled = true;
    popLoginBtn.textContent = 'جاري التحقق... ⏳';

    const username = document.getElementById('popUsername').value.trim();
    const password = document.getElementById('popPassword').value;

    chrome.runtime.sendMessage({ action: 'LOGIN', username, password }, (resp) => {
      popLoginBtn.disabled = false;
      popLoginBtn.textContent = 'تسجيل الدخول 🚀';

      if (resp && resp.success) {
        showToast('تم تسجيل الدخول بنجاح! 👋');
        showAuthenticatedView(resp.user);
      } else {
        popLoginError.textContent = resp?.error || 'بيانات الدخول غير صحيحة';
        popLoginError.classList.remove('hidden');
      }
    });
  });

  // Load matched accounts for active tab
  function loadMatchedAccounts() {
    if (!currentActiveTab || !currentActiveTab.url) {
      popMatchContent.innerHTML = '<div style="font-size:11px;color:#A3B5BC;">صفحة غير قابلة للتعبئة.</div>';
      return;
    }

    chrome.runtime.sendMessage({ action: 'GET_MATCHING_ACCOUNTS', url: currentActiveTab.url }, (resp) => {
      if (!resp || resp.notLoggedIn) return;

      const accounts = resp.accounts || [];
      if (accounts.length === 0) {
        popMatchContent.innerHTML = `
          <div style="font-size:11px;color:#82949E;padding:6px 0;">
            لا توجد حسابات مسجلة لهذا الموقع حتى الآن. يمكنك حفظه فور تسجيل الدخول.
          </div>
        `;
        return;
      }

      popMatchContent.innerHTML = '';
      accounts.forEach(acc => {
        const card = document.createElement('div');
        card.className = 'match-card';
        card.innerHTML = `
          <div>
            <div class="match-user-name">${acc.app_name}</div>
            <div class="match-user-sub">${acc.app_username || acc.email}</div>
          </div>
          <button class="btn-fill-now" id="btnFill_${acc.id}">تعبئة الآن ⚡</button>
        `;

        card.querySelector(`#btnFill_${acc.id}`).addEventListener('click', () => {
          autofillCredentialsInTab(acc);
        });

        popMatchContent.appendChild(card);
      });
    });
  }

  // Autofill credentials in the active tab
  function autofillCredentialsInTab(acc) {
    if (!currentActiveTab || !currentActiveTab.id) return;

    chrome.scripting.executeScript({
      target: { tabId: currentActiveTab.id },
      func: (username, password) => {
        function setVal(inp, val) {
          const valueSetter = Object.getOwnPropertyDescriptor(inp, 'value')?.set;
          const prototype = Object.getPrototypeOf(inp);
          const protoSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
          if (protoSetter && valueSetter !== protoSetter) {
            protoSetter.call(inp, val);
          } else if (valueSetter) {
            valueSetter.call(inp, val);
          } else {
            inp.value = val;
          }
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const pwd = document.querySelector('input[type="password"]');
        if (pwd) {
          setVal(pwd, password);

          // Find associated username
          const form = pwd.form;
          let userInp = null;
          if (form) {
            userInp = form.querySelector('input[type="text"], input[type="email"], input[autocomplete="username"]');
          } else {
            userInp = document.querySelector('input[type="text"], input[type="email"]');
          }

          if (userInp && username) {
            setVal(userInp, username);
          }
          return true;
        }
        return false;
      },
      args: [acc.app_username || acc.email, acc.password]
    }, (results) => {
      if (results && results[0] && results[0].result) {
        showToast('تمت التعبئة في الصفحة بنجاح! ⚡');
      } else {
        showToast('لم يتم العثور على حقل كلمة مرور في هذه الصفحة');
      }
    });
  }

  // Load vault accounts
  function loadVaultAccounts() {
    chrome.runtime.sendMessage({ action: 'GET_ALL_ACCOUNTS' }, (resp) => {
      if (!resp || resp.notLoggedIn) return;

      allAccounts = resp.accounts || [];
      renderVaultList(allAccounts);
    });
  }

  function renderVaultList(accounts) {
    popVaultList.innerHTML = '';
    if (accounts.length === 0) {
      popVaultList.innerHTML = '<div class="pop-loading">لا توجد حسابات محفوظة بعد.</div>';
      return;
    }

    accounts.forEach(acc => {
      const item = document.createElement('div');
      item.className = 'vault-item';
      item.innerHTML = `
        <div class="vault-item-info">
          <div class="vault-item-title">${acc.app_name}</div>
          <div class="vault-item-sub">${acc.app_username || acc.email || 'بدون بريد'}</div>
        </div>
        <div class="vault-actions">
          <button class="vault-btn-icon" title="نسخ اسم المستخدم" id="copyUser_${acc.id}">👤</button>
          <button class="vault-btn-icon" title="نسخ كلمة المرور" id="copyPass_${acc.id}">🔑</button>
          <button class="vault-btn-icon" title="تعبئة في الصفحة" id="fillAcc_${acc.id}">⚡</button>
        </div>
      `;

      item.querySelector(`#copyUser_${acc.id}`).addEventListener('click', () => {
        navigator.clipboard.writeText(acc.app_username || acc.email || '');
        showToast('تم نسخ اسم المستخدم! 📋');
      });

      item.querySelector(`#copyPass_${acc.id}`).addEventListener('click', () => {
        navigator.clipboard.writeText(acc.password || '');
        showToast('تم نسخ كلمة المرور! 🔑');
      });

      item.querySelector(`#fillAcc_${acc.id}`).addEventListener('click', () => {
        autofillCredentialsInTab(acc);
      });

      popVaultList.appendChild(item);
    });
  }

  // Search vault accounts
  popSearchInput.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    if (!q) {
      renderVaultList(allAccounts);
      return;
    }
    const filtered = allAccounts.filter(a =>
      (a.app_name || '').toLowerCase().includes(q) ||
      (a.app_username || '').toLowerCase().includes(q) ||
      (a.email || '').toLowerCase().includes(q)
    );
    renderVaultList(filtered);
  });

  // Generator Logic
  function generatePassword() {
    const len = parseInt(popGenRange.value, 10);
    popGenLenLabel.textContent = `${len} حرفاً`;

    let chars = '';
    if (popOptLower.checked) chars += 'abcdefghijklmnopqrstuvwxyz';
    if (popOptUpper.checked) chars += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (popOptNums.checked) chars += '0123456789';
    if (popOptSymbols.checked) chars += '!@#$%^&*()_+~`|}{[]:;?><,./-=';

    if (!chars) chars = 'abcdefghijklmnopqrstuvwxyz0123456789';

    const rand = new Uint32Array(len);
    crypto.getRandomValues(rand);
    let pwd = '';
    for (let i = 0; i < len; i++) {
      pwd += chars[rand[i] % chars.length];
    }
    popGenResult.textContent = pwd;
  }

  popGenRange.addEventListener('input', generatePassword);
  [popOptUpper, popOptLower, popOptNums, popOptSymbols].forEach(cb => {
    cb.addEventListener('change', generatePassword);
  });
  popRegenBtn.addEventListener('click', generatePassword);

  popCopyGenBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(popGenResult.textContent);
    showToast('تم نسخ كلمة المرور المولدة! 📋');
  });

  // Generate initial password
  generatePassword();

  // Settings Save
  popSaveSettingsBtn.addEventListener('click', () => {
    const serverUrl = popServerUrlInput.value.trim();
    const autofillEnabled = popToggleAutofill.checked;
    const autoSaveEnabled = popToggleAutoSave.checked;

    chrome.runtime.sendMessage({
      action: 'SET_CONFIG',
      serverUrl,
      autofillEnabled,
      autoSaveEnabled
    }, () => {
      showToast('تم حفظ الإعدادات بنجاح! 💾');
    });
  });

  // Logout
  popLogoutBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'LOGOUT' }, () => {
      showToast('تم تسجيل الخروج');
      showLoginView();
    });
  });
});
