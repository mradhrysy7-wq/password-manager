/**
 * مدير الحسابات الشامل - Content Script
 * Injected on web pages to detect password inputs, inject autofill UI, and intercept form submit for auto-saving.
 */

(function () {
  // Prevent duplicate execution
  if (window.__PWM_CONTENT_INJECTED__) return;
  window.__PWM_CONTENT_INJECTED__ = true;

  let activeDropdown = null;
  let activeBanner = null;
  let lastAutofilled = { username: '', password: '' };

  const KEY_ICON_SVG = `
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 2l-2 2m-2-2l2 2m-2 2l2-2m-7 7l7-7 2 2-7 7"></path>
      <circle cx="7.5" cy="15.5" r="5.5"></circle>
      <path d="m14 10 7.5-7.5"></path>
      <path d="M19 3l2 2"></path>
    </svg>`;

  const SHIELD_ICON_SVG = `
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
      <path d="m9 12 2 2 4-4"></path>
    </svg>`;

  // Helper: Find username or email input associated with a password input
  function findAssociatedUsernameInput(pwdInput) {
    const form = pwdInput.form;
    const candidates = [];

    if (form) {
      const inputs = Array.from(form.querySelectorAll('input:not([type="hidden"]):not([type="password"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])'));
      for (const inp of inputs) {
        if (inp === pwdInput) continue;
        const type = (inp.type || '').toLowerCase();
        const name = (inp.name || '').toLowerCase();
        const id = (inp.id || '').toLowerCase();
        const ac = (inp.getAttribute('autocomplete') || '').toLowerCase();

        // High priority
        if (type === 'email' || ac.includes('username') || ac.includes('email') || name.includes('user') || name.includes('email') || name.includes('login') || id.includes('user') || id.includes('email')) {
          return inp;
        }
        candidates.push(inp);
      }
      if (candidates.length > 0) {
        return candidates[candidates.length - 1]; // closest input before password
      }
    }

    // If not inside a form, search preceding sibling or closest input in parent container
    let prev = pwdInput.previousElementSibling;
    while (prev) {
      if (prev.tagName === 'INPUT' && prev.type !== 'password' && prev.type !== 'hidden') {
        return prev;
      }
      const subInp = prev.querySelector && prev.querySelector('input:not([type="password"]):not([type="hidden"])');
      if (subInp) return subInp;
      prev = prev.previousElementSibling;
    }

    return null;
  }

  // Trigger input and change events for framework reactivity (React, Vue, etc.)
  function setNativeValue(element, value) {
    const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')
      ? Object.getOwnPropertyDescriptor(element, 'value').set
      : null;
    const prototype = Object.getPrototypeOf(element);
    const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')
      ? Object.getOwnPropertyDescriptor(prototype, 'value').set
      : null;

    if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
      prototypeValueSetter.call(element, value);
    } else if (valueSetter) {
      valueSetter.call(element, value);
    } else {
      element.value = value;
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  // Position badge nicely inside password field
  function positionBadge(pwdInput, badge) {
    const rect = pwdInput.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    badge.style.position = 'fixed';
    badge.style.top = `${rect.top + (rect.height - 26) / 2}px`;
    // Place on the right side with 8px margin
    badge.style.left = `${rect.right - 34}px`;
  }

  // Show Toast
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'pwm-toast-notification';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(15px)';
      setTimeout(() => toast.remove(), 350);
    }, 3200);
  }

  // Close active dropdown
  function closeDropdown() {
    if (activeDropdown) {
      activeDropdown.remove();
      activeDropdown = null;
    }
  }

  // Render Autofill Dropdown Panel
  function showAutofillDropdown(pwdInput, badge) {
    closeDropdown();

    const dropdown = document.createElement('div');
    dropdown.className = 'pwm-dropdown-panel';

    const rect = pwdInput.getBoundingClientRect();
    dropdown.style.position = 'fixed';
    dropdown.style.top = `${rect.bottom + 6}px`;
    dropdown.style.left = `${Math.max(10, rect.right - 320)}px`;

    dropdown.innerHTML = `
      <div class="pwm-dropdown-header">
        <span>🔐 مدير الحسابات الشامل</span>
        <button class="pwm-close-btn" id="pwmCloseDropdownBtn" title="إغلاق">✕</button>
      </div>
      <div class="pwm-accounts-list" id="pwmAccountsList">
        <div class="pwm-empty-state">جاري البحث عن حسابات مطابقة... ⏳</div>
      </div>
      <div class="pwm-dropdown-actions">
        <button class="pwm-action-btn" id="pwmGeneratePassBtn">
          ⚡ توليد كلمة سر قوية وجديدة
        </button>
      </div>
    `;

    document.body.appendChild(dropdown);
    activeDropdown = dropdown;

    dropdown.querySelector('#pwmCloseDropdownBtn').onclick = (e) => {
      e.stopPropagation();
      closeDropdown();
    };

    // Password generator action
    dropdown.querySelector('#pwmGeneratePassBtn').onclick = (e) => {
      e.stopPropagation();
      chrome.runtime.sendMessage({ action: 'GENERATE_PASSWORD', length: 18 }, (resp) => {
        if (resp && resp.password) {
          setNativeValue(pwdInput, resp.password);
          showToast('تم توليد كلمة سر قوية ووضعها في الحقل! ⚡');
          badge.classList.add('pwm-success');
          setTimeout(() => badge.classList.remove('pwm-success'), 2000);
          closeDropdown();
        }
      });
    };

    // Request accounts from background
    chrome.runtime.sendMessage({ action: 'GET_MATCHING_ACCOUNTS', url: window.location.href }, (resp) => {
      const listEl = dropdown.querySelector('#pwmAccountsList');
      if (!listEl) return;

      if (!resp || resp.notLoggedIn) {
        listEl.innerHTML = `
          <div class="pwm-empty-state">
            <p style="margin-bottom:8px;">لم تسجل الدخول في الإضافة بعد.</p>
            <p style="font-size:11px;color:#A3B5BC;">افتح أيقونة الإضافة في شريط الأدوات وسجّل دخولك لحفظ وتعبئة الحسابات.</p>
          </div>
        `;
        return;
      }

      const accounts = resp.accounts || [];
      if (accounts.length === 0) {
        listEl.innerHTML = `
          <div class="pwm-empty-state">
            <p style="margin-bottom:6px;">لا توجد حسابات محفوظة لهذا الموقع.</p>
            <p style="font-size:11px;color:#A3B5BC;">عند تسجيل الدخول أو كتابة كلمة المرور، سنسألك تلقائياً لحفظها!</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = '';
      accounts.forEach((acc) => {
        const item = document.createElement('div');
        item.className = 'pwm-account-item';
        item.innerHTML = `
          <div class="pwm-account-info">
            <div class="pwm-account-title">${acc.app_name || 'حساب محفوظ'}</div>
            <div class="pwm-account-sub">${acc.app_username || acc.email || 'بيانات الدخول'}</div>
          </div>
          <span class="pwm-fill-badge">تعبئة ↵</span>
        `;

        item.onclick = (e) => {
          e.stopPropagation();
          // Autofill password
          if (acc.password) {
            setNativeValue(pwdInput, acc.password);
          }

          // Autofill username / email
          const userInput = findAssociatedUsernameInput(pwdInput);
          const userVal = acc.app_username || acc.email;
          if (userInput && userVal) {
            setNativeValue(userInput, userVal);
          }

          lastAutofilled = {
            username: userVal || '',
            password: acc.password || ''
          };

          badge.classList.add('pwm-success');
          setTimeout(() => badge.classList.remove('pwm-success'), 1800);
          showToast(`تم تعبئة بيانات ${acc.app_name} بنجاح! ✨`);
          closeDropdown();
        };

        listEl.appendChild(item);
      });
    });
  }

  // Attach badge to an input
  function attachBadgeToPasswordInput(pwdInput) {
    if (pwdInput.dataset.pwmInjected === 'true') return;
    pwdInput.dataset.pwmInjected = 'true';

    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'pwm-badge-btn';
    badge.title = 'تعبئة تلقائية من مدير الحسابات الشامل';
    badge.innerHTML = KEY_ICON_SVG;

    document.body.appendChild(badge);
    positionBadge(pwdInput, badge);

    // Reposition on window scroll or resize
    const updatePos = () => {
      if (!document.body.contains(pwdInput)) {
        badge.remove();
        window.removeEventListener('scroll', updatePos, true);
        window.removeEventListener('resize', updatePos);
      } else {
        positionBadge(pwdInput, badge);
      }
    };

    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);

    // On badge click
    badge.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      showAutofillDropdown(pwdInput, badge);
    };

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      if (activeDropdown && !activeDropdown.contains(e.target) && e.target !== badge) {
        closeDropdown();
      }
    });
  }

  // ==========================================================
  // AUTO-SAVE FEATURE (INTERCEPT FORM SUBMIT & SHOW BANNER)
  // ==========================================================

  function showAutoSaveBanner(username, password, form) {
    if (activeBanner) activeBanner.remove();

    const domain = window.location.hostname.replace(/^www\./, '');
    const banner = document.createElement('div');
    banner.className = 'pwm-save-banner';

    banner.innerHTML = `
      <div class="pwm-save-header">
        <div class="pwm-save-title">
          ${SHIELD_ICON_SVG}
          <span>مدير الحسابات الشامل</span>
        </div>
        <button class="pwm-close-btn" id="pwmBannerCloseBtn">✕</button>
      </div>
      <div class="pwm-save-body">
        هل ترغب في حفظ بيانات تسجيل الدخول لموقع <strong>${domain}</strong> بأمان في خزنتك؟
      </div>
      <div class="pwm-save-details">
        <div class="pwm-detail-row">
          <span class="pwm-detail-label">الموقع / النطاق:</span>
          <span class="pwm-detail-value">${domain}</span>
        </div>
        <div class="pwm-detail-row">
          <span class="pwm-detail-label">اسم المستخدم / البريد:</span>
          <span class="pwm-detail-value">${username || 'غير محدد'}</span>
        </div>
        <div class="pwm-detail-row">
          <span class="pwm-detail-label">كلمة المرور:</span>
          <span class="pwm-detail-value">••••••••••••</span>
        </div>
      </div>
      <div class="pwm-save-actions">
        <button class="pwm-btn-cancel" id="pwmBannerDismissBtn">ليس الآن</button>
        <button class="pwm-btn-save" id="pwmBannerSaveBtn">حفظ في الخزنة 💾</button>
      </div>
    `;

    document.body.appendChild(banner);
    activeBanner = banner;

    const closeBanner = () => {
      if (activeBanner) {
        activeBanner.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        activeBanner.style.opacity = '0';
        activeBanner.style.transform = 'translate(-50%, -15px)';
        setTimeout(() => {
          if (activeBanner) activeBanner.remove();
          activeBanner = null;
        }, 280);
      }
    };

    banner.querySelector('#pwmBannerCloseBtn').onclick = closeBanner;
    banner.querySelector('#pwmBannerDismissBtn').onclick = closeBanner;

    banner.querySelector('#pwmBannerSaveBtn').onclick = () => {
      const saveBtn = banner.querySelector('#pwmBannerSaveBtn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'جاري الحفظ... ⏳';

      chrome.runtime.sendMessage({
        action: 'SAVE_CREDENTIALS',
        url: window.location.href,
        appName: domain.charAt(0).toUpperCase() + domain.slice(1),
        username: username,
        email: username.includes('@') ? username : '',
        password: password,
        accountType: 'موقع'
      }, (resp) => {
        if (resp && resp.success) {
          showToast(resp.message || 'تم حفظ كلمة المرور بنجاح في مدير الحسابات الشامل! ✅');
          closeBanner();
        } else {
          saveBtn.disabled = false;
          saveBtn.textContent = 'حفظ في الخزنة 💾';
          showToast(resp?.error || 'تعذر الحفظ، تأكد من تسجيل دخولك في الإضافة');
        }
      });
    };

    // Auto dismiss after 18 seconds
    setTimeout(closeBanner, 18000);
  }

  function handleFormCapture(form) {
    const pwdInputs = Array.from(form.querySelectorAll('input[type="password"]'));
    if (pwdInputs.length === 0) return;

    // Use the first non-empty password input
    const pwdInput = pwdInputs.find(p => p.value && p.value.trim().length >= 3) || pwdInputs[0];
    const password = pwdInput ? pwdInput.value : '';

    if (!password || password.trim().length < 3) return;

    const userInput = findAssociatedUsernameInput(pwdInput);
    const username = userInput ? userInput.value.trim() : '';

    // If the exact same credential was just autofilled, no need to prompt
    if (lastAutofilled.password === password && (!lastAutofilled.username || lastAutofilled.username === username)) {
      return;
    }

    showAutoSaveBanner(username, password, form);
  }

  // Intercept form submissions
  function hookForm(form) {
    if (form.dataset.pwmHooked === 'true') return;
    form.dataset.pwmHooked = 'true';

    form.addEventListener('submit', function () {
      handleFormCapture(form);
    }, { capture: true });

    // Also listen to submit buttons
    const submitBtns = form.querySelectorAll('button[type="submit"], input[type="submit"], button:not([type="button"]):not([type="reset"])');
    submitBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        setTimeout(() => handleFormCapture(form), 100);
      });
    });
  }

  // Scan document for password inputs & forms
  function scanDocument() {
    const pwdInputs = document.querySelectorAll('input[type="password"]');
    pwdInputs.forEach(pwd => {
      attachBadgeToPasswordInput(pwd);
      if (pwd.form) {
        hookForm(pwd.form);
      }
    });

    // Also look for forms containing password inputs
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
      if (form.querySelector('input[type="password"]')) {
        hookForm(form);
      }
    });
  }

  // Initial scan
  scanDocument();

  // Observe DOM for dynamic forms (React, Vue, SPAs, modals)
  const observer = new MutationObserver(() => {
    scanDocument();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
})();
