/**
 * مدير الحسابات الشامل - Popup Logic
 * Uses safe DOM construction (createElement + textContent) with zero untrusted innerHTML interpolation.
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

  const popGenResult = document.getElementById('popGenResult');
  const popGenRange = document.getElementById('popGenRange');
  const popGenLenLabel = document.getElementById('popGenLenLabel');
  const popOptUpper = document.getElementById('popOptUpper');
  const popOptLower = document.getElementById('popOptLower');
  const popOptNums = document.getElementById('popOptNums');
  const popOptSymbols = document.getElementById('popOptSymbols');
  const popRegenBtn = document.getElementById('popRegenBtn');
  const popCopyGenBtn = document.getElementById('popCopyGenBtn');

  const popServerUrlInput = document.getElementById('popServerUrlInput');
  const popToggleAutofill = document.getElementById('popToggleAutofill');
  const popToggleAutoSave = document.getElementById('popToggleAutoSave');
  const popSaveSettingsBtn = document.getElementById('popSaveSettingsBtn');
  const popLogoutBtn = document.getElementById('popLogoutBtn');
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

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  currentActiveTab = tabs && tabs[0] ? tabs[0] : null;
  const currentDomain = currentActiveTab ? getDomain(currentActiveTab.url) : '';
  if (popCurrentDomain) {
    popCurrentDomain.textContent = currentDomain || 'غير محدد';
  }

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

  document.querySelectorAll('.pop-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.pop-tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
      tabBtn.classList.add('active');
      const targetId = tabBtn.dataset.tab;
      const targetPane = document.getElementById(targetId);
      if (targetPane) targetPane.classList.add('active');
    });
  });

  function showLoginView() {
    popLoginView.classList.remove('hidden');
    popMainView.classList.add('hidden');
    popUserAction.textContent = '';
  }

  function showAuthenticatedView(user) {
    popLoginView.classList.add('hidden');
    popMainView.classList.remove('hidden');
    popUserAction.textContent = '';

    const badge = document.createElement('span');
    badge.style.fontSize = '11px';
    badge.style.fontWeight = '700';
    badge.style.color = '#38BDF8';
    badge.style.background = 'rgba(56,189,248,0.15)';
    badge.style.padding = '3px 8px';
    badge.style.borderRadius = '12px';
    badge.textContent = `👤 ${user && user.username ? user.username : 'مستخدم'}`;
    popUserAction.appendChild(badge);

    loadMatchedAccounts();
    loadVaultAccounts();
  }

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

  function loadMatchedAccounts() {
    popMatchContent.textContent = '';
    if (!currentActiveTab || !currentActiveTab.url) {
      const msg = document.createElement('div');
      msg.style.fontSize = '11px';
      msg.style.color = '#A3B5BC';
      msg.textContent = 'صفحة غير قابلة للتعبئة.';
      popMatchContent.appendChild(msg);
      return;
    }

    chrome.runtime.sendMessage(
      { action: 'GET_MATCHING_ACCOUNTS', url: currentActiveTab.url },
      (resp) => {
        if (!resp || resp.notLoggedIn) return;

        const accounts = Array.isArray(resp.accounts) ? resp.accounts : [];
        popMatchContent.textContent = '';

        if (accounts.length === 0) {
          const empty = document.createElement('div');
          empty.style.fontSize = '11px';
          empty.style.color = '#82949E';
          empty.style.padding = '6px 0';
          empty.textContent = 'لا توجد حسابات مسجلة لهذا الموقع حتى الآن. يمكنك حفظه فور تسجيل الدخول.';
          popMatchContent.appendChild(empty);
          return;
        }

        accounts.forEach((acc) => {
          const card = document.createElement('div');
          card.className = 'match-card';

          const info = document.createElement('div');
          const nameEl = document.createElement('div');
          nameEl.className = 'match-user-name';
          nameEl.textContent = acc.app_name || 'حساب محفوظ';

          const subEl = document.createElement('div');
          subEl.className = 'match-user-sub';
          subEl.textContent = acc.app_username || acc.email || '';

          info.appendChild(nameEl);
          info.appendChild(subEl);

          const fillBtn = document.createElement('button');
          fillBtn.type = 'button';
          fillBtn.className = 'btn-fill-now';
          fillBtn.textContent = 'تعبئة الآن ⚡';
          fillBtn.addEventListener('click', () => autofillCredentialsInTab(acc));

          card.appendChild(info);
          card.appendChild(fillBtn);
          popMatchContent.appendChild(card);
        });
      }
    );
  }

  function autofillCredentialsInTab(acc) {
    if (!currentActiveTab || !currentActiveTab.id) return;

    chrome.scripting.executeScript(
      {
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
            const form = pwd.form;
            let userInp = null;
            if (form) {
              userInp = form.querySelector(
                'input[type="text"], input[type="email"], input[autocomplete="username"]'
              );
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
        args: [acc.app_username || acc.email || '', acc.password || ''],
      },
      (results) => {
        if (results && results[0] && results[0].result) {
          showToast('تمت التعبئة في الصفحة بنجاح! ⚡');
        } else {
          showToast('لم يتم العثور على حقل كلمة مرور في هذه الصفحة');
        }
      }
    );
  }

  function loadVaultAccounts() {
    chrome.runtime.sendMessage({ action: 'GET_ALL_ACCOUNTS' }, (resp) => {
      if (!resp || resp.notLoggedIn) return;
      allAccounts = Array.isArray(resp.accounts) ? resp.accounts : [];
      renderVaultList(allAccounts);
    });
  }

  function renderVaultList(accounts) {
    popVaultList.textContent = '';
    if (accounts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'pop-loading';
      empty.textContent = 'لا توجد حسابات محفوظة بعد.';
      popVaultList.appendChild(empty);
      return;
    }

    accounts.forEach((acc) => {
      const item = document.createElement('div');
      item.className = 'vault-item';

      const info = document.createElement('div');
      info.className = 'vault-item-info';

      const title = document.createElement('div');
      title.className = 'vault-item-title';
      title.textContent = acc.app_name || 'حساب محفوظ';

      const sub = document.createElement('div');
      sub.className = 'vault-item-sub';
      sub.textContent = acc.app_username || acc.email || 'بدون بريد';

      info.appendChild(title);
      info.appendChild(sub);

      const actions = document.createElement('div');
      actions.className = 'vault-actions';

      const copyUserBtn = document.createElement('button');
      copyUserBtn.type = 'button';
      copyUserBtn.className = 'vault-btn-icon';
      copyUserBtn.title = 'نسخ اسم المستخدم';
      copyUserBtn.textContent = '👤';
      copyUserBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(acc.app_username || acc.email || '');
        showToast('تم نسخ اسم المستخدم! 📋');
      });

      const copyPassBtn = document.createElement('button');
      copyPassBtn.type = 'button';
      copyPassBtn.className = 'vault-btn-icon';
      copyPassBtn.title = 'نسخ كلمة المرور';
      copyPassBtn.textContent = '🔑';
      copyPassBtn.addEventListener('click', () => {
        if (acc.password) {
          navigator.clipboard.writeText(acc.password);
          showToast('تم نسخ كلمة المرور! 🔑');
          return;
        }
        chrome.runtime.sendMessage({ action: 'REVEAL_ACCOUNT_PASSWORD', id: acc.id }, (resp) => {
          if (resp && resp.success && resp.password) {
            navigator.clipboard.writeText(resp.password);
            showToast('تم نسخ كلمة المرور! 🔑');
          } else {
            showToast(resp?.error || 'تعذر نسخ كلمة المرور');
          }
        });
      });

      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'vault-btn-icon';
      fillBtn.title = 'تعبئة في الصفحة';
      fillBtn.textContent = '⚡';
      fillBtn.addEventListener('click', () => {
        if (acc.password) {
          autofillCredentialsInTab(acc);
          return;
        }
        chrome.runtime.sendMessage({ action: 'REVEAL_ACCOUNT_PASSWORD', id: acc.id }, (resp) => {
          if (resp && resp.success) {
            autofillCredentialsInTab({ ...acc, password: resp.password });
          } else {
            showToast(resp?.error || 'تعذر جلب كلمة المرور للتعبئة');
          }
        });
      });

      actions.appendChild(copyUserBtn);
      actions.appendChild(copyPassBtn);
      actions.appendChild(fillBtn);

      item.appendChild(info);
      item.appendChild(actions);
      popVaultList.appendChild(item);
    });
  }

  popSearchInput.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    if (!q) {
      renderVaultList(allAccounts);
      return;
    }
    const filtered = allAccounts.filter(
      (a) =>
        (a.app_name || '').toLowerCase().includes(q) ||
        (a.app_username || '').toLowerCase().includes(q) ||
        (a.email || '').toLowerCase().includes(q)
    );
    renderVaultList(filtered);
  });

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
  [popOptUpper, popOptLower, popOptNums, popOptSymbols].forEach((cb) => {
    cb.addEventListener('change', generatePassword);
  });
  popRegenBtn.addEventListener('click', generatePassword);

  popCopyGenBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(popGenResult.textContent);
    showToast('تم نسخ كلمة المرور المولدة! 📋');
  });

  generatePassword();

  popSaveSettingsBtn.addEventListener('click', () => {
    const serverUrl = popServerUrlInput.value.trim();
    const autofillEnabled = popToggleAutofill.checked;
    const autoSaveEnabled = popToggleAutoSave.checked;

    chrome.runtime.sendMessage(
      {
        action: 'SET_CONFIG',
        serverUrl,
        autofillEnabled,
        autoSaveEnabled,
      },
      () => {
        showToast('تم حفظ الإعدادات بنجاح! 💾');
      }
    );
  });

  popLogoutBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'LOGOUT' }, () => {
      showToast('تم تسجيل الخروج');
      showLoginView();
    });
  });
});
