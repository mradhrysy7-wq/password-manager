/**
 * مدير الحسابات الشامل - Content Script
 * Detects password inputs, injects autofill UI, and intercepts form submit for auto-saving.
 * Uses safe DOM construction (createElement + textContent) with zero untrusted innerHTML interpolation.
 */

(function () {
  if (window.__PWM_CONTENT_INJECTED__) return;
  window.__PWM_CONTENT_INJECTED__ = true;

  let activeDropdown = null;
  let activeBanner = null;
  let lastAutofilled = { username: '', password: '' };

  function createSvgIcon(paths) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    paths.forEach((cfg) => {
      const el = document.createElementNS(svgNS, cfg.tag);
      Object.entries(cfg.attrs).forEach(([k, v]) => el.setAttribute(k, v));
      svg.appendChild(el);
    });
    return svg;
  }

  function createKeyIcon() {
    return createSvgIcon([
      { tag: 'path', attrs: { d: 'M21 2l-2 2m-2-2l2 2m-2 2l2-2m-7 7l7-7 2 2-7 7' } },
      { tag: 'circle', attrs: { cx: '7.5', cy: '15.5', r: '5.5' } },
      { tag: 'path', attrs: { d: 'm14 10 7.5-7.5' } },
      { tag: 'path', attrs: { d: 'M19 3l2 2' } },
    ]);
  }

  function createShieldIcon() {
    return createSvgIcon([
      { tag: 'path', attrs: { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' } },
      { tag: 'path', attrs: { d: 'm9 12 2 2 4-4' } },
    ]);
  }

  function findAssociatedUsernameInput(pwdInput) {
    const form = pwdInput.form;
    const candidates = [];

    if (form) {
      const inputs = Array.from(
        form.querySelectorAll(
          'input:not([type="hidden"]):not([type="password"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])'
        )
      );
      for (const inp of inputs) {
        if (inp === pwdInput) continue;
        const type = (inp.type || '').toLowerCase();
        const name = (inp.name || '').toLowerCase();
        const id = (inp.id || '').toLowerCase();
        const ac = (inp.getAttribute('autocomplete') || '').toLowerCase();

        if (
          type === 'email' ||
          ac.includes('username') ||
          ac.includes('email') ||
          name.includes('user') ||
          name.includes('email') ||
          name.includes('login') ||
          id.includes('user') ||
          id.includes('email')
        ) {
          return inp;
        }
        candidates.push(inp);
      }
      if (candidates.length > 0) {
        return candidates[candidates.length - 1];
      }
    }

    let prev = pwdInput.previousElementSibling;
    while (prev) {
      if (prev.tagName === 'INPUT' && prev.type !== 'password' && prev.type !== 'hidden') {
        return prev;
      }
      const subInp =
        prev.querySelector &&
        prev.querySelector('input:not([type="password"]):not([type="hidden"])');
      if (subInp) return subInp;
      prev = prev.previousElementSibling;
    }

    return null;
  }

  function setNativeValue(element, value) {
    const desc = Object.getOwnPropertyDescriptor(element, 'value');
    const valueSetter = desc ? desc.set : null;
    const prototype = Object.getPrototypeOf(element);
    const protoDesc = Object.getOwnPropertyDescriptor(prototype, 'value');
    const prototypeValueSetter = protoDesc ? protoDesc.set : null;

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

  function positionBadge(pwdInput, badge) {
    const rect = pwdInput.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    badge.style.position = 'fixed';
    badge.style.top = `${rect.top + (rect.height - 26) / 2}px`;
    badge.style.left = `${rect.right - 34}px`;
  }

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

  function closeDropdown() {
    if (activeDropdown) {
      activeDropdown.remove();
      activeDropdown = null;
    }
  }

  function renderEmptyState(container, lines) {
    container.textContent = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'pwm-empty-state';
    lines.forEach((line, idx) => {
      const p = document.createElement('p');
      p.textContent = line;
      if (idx === 0) {
        p.style.marginBottom = '6px';
      } else {
        p.style.fontSize = '11px';
        p.style.color = '#A3B5BC';
      }
      wrapper.appendChild(p);
    });
    container.appendChild(wrapper);
  }

  function showAutofillDropdown(pwdInput, badge) {
    closeDropdown();

    const dropdown = document.createElement('div');
    dropdown.className = 'pwm-dropdown-panel';

    const rect = pwdInput.getBoundingClientRect();
    dropdown.style.position = 'fixed';
    dropdown.style.top = `${rect.bottom + 6}px`;
    dropdown.style.left = `${Math.max(10, rect.right - 320)}px`;

    const header = document.createElement('div');
    header.className = 'pwm-dropdown-header';
    const headerTitle = document.createElement('span');
    headerTitle.textContent = '🔐 مدير الحسابات الشامل';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pwm-close-btn';
    closeBtn.title = 'إغلاق';
    closeBtn.textContent = '✕';
    header.appendChild(headerTitle);
    header.appendChild(closeBtn);

    const listEl = document.createElement('div');
    listEl.className = 'pwm-accounts-list';
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'pwm-empty-state';
    loadingDiv.textContent = 'جاري البحث عن حسابات مطابقة... ⏳';
    listEl.appendChild(loadingDiv);

    const actions = document.createElement('div');
    actions.className = 'pwm-dropdown-actions';
    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'pwm-action-btn';
    genBtn.textContent = '⚡ توليد كلمة سر قوية وجديدة';
    actions.appendChild(genBtn);

    dropdown.appendChild(header);
    dropdown.appendChild(listEl);
    dropdown.appendChild(actions);

    document.body.appendChild(dropdown);
    activeDropdown = dropdown;

    closeBtn.onclick = (e) => {
      e.stopPropagation();
      closeDropdown();
    };

    genBtn.onclick = (e) => {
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

    chrome.runtime.sendMessage(
      { action: 'GET_MATCHING_ACCOUNTS', url: window.location.href },
      (resp) => {
        if (!document.body.contains(listEl)) return;

        if (!resp || resp.notLoggedIn) {
          renderEmptyState(listEl, [
            'لم تسجل الدخول في الإضافة بعد.',
            'افتح أيقونة الإضافة في شريط الأدوات وسجّل دخولك لحفظ وتعبئة الحسابات.',
          ]);
          return;
        }

        const accounts = Array.isArray(resp.accounts) ? resp.accounts : [];
        if (accounts.length === 0) {
          renderEmptyState(listEl, [
            'لا توجد حسابات محفوظة لهذا الموقع.',
            'عند تسجيل الدخول أو كتابة كلمة المرور، سنسألك تلقائياً لحفظها.',
          ]);
          return;
        }

        listEl.textContent = '';
        accounts.forEach((acc) => {
          const item = document.createElement('div');
          item.className = 'pwm-account-item';

          const info = document.createElement('div');
          info.className = 'pwm-account-info';

          const title = document.createElement('div');
          title.className = 'pwm-account-title';
          title.textContent = acc.app_name || 'حساب محفوظ';

          const sub = document.createElement('div');
          sub.className = 'pwm-account-sub';
          sub.textContent = acc.app_username || acc.email || 'بيانات الدخول';

          info.appendChild(title);
          info.appendChild(sub);

          const fillBadge = document.createElement('span');
          fillBadge.className = 'pwm-fill-badge';
          fillBadge.textContent = 'تعبئة ↵';

          item.appendChild(info);
          item.appendChild(fillBadge);

          item.onclick = (e) => {
            e.stopPropagation();
            if (acc.password) {
              setNativeValue(pwdInput, acc.password);
            }

            const userInput = findAssociatedUsernameInput(pwdInput);
            const userVal = acc.app_username || acc.email;
            if (userInput && userVal) {
              setNativeValue(userInput, userVal);
            }

            lastAutofilled = {
              username: userVal || '',
              password: acc.password || '',
            };

            badge.classList.add('pwm-success');
            setTimeout(() => badge.classList.remove('pwm-success'), 1800);
            showToast(`تم تعبئة بيانات ${acc.app_name || 'الحساب'} بنجاح! ✨`);
            closeDropdown();
          };

          listEl.appendChild(item);
        });
      }
    );
  }

  function attachBadgeToPasswordInput(pwdInput) {
    if (pwdInput.dataset.pwmInjected === 'true') return;
    pwdInput.dataset.pwmInjected = 'true';

    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'pwm-badge-btn';
    badge.title = 'تعبئة تلقائية من مدير الحسابات الشامل';
    badge.appendChild(createKeyIcon());

    document.body.appendChild(badge);
    positionBadge(pwdInput, badge);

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

    badge.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      showAutofillDropdown(pwdInput, badge);
    };

    document.addEventListener('click', (e) => {
      if (activeDropdown && !activeDropdown.contains(e.target) && e.target !== badge) {
        closeDropdown();
      }
    });
  }

  function createDetailRow(labelText, valueText) {
    const row = document.createElement('div');
    row.className = 'pwm-detail-row';

    const label = document.createElement('span');
    label.className = 'pwm-detail-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'pwm-detail-value';
    value.textContent = valueText;

    row.appendChild(label);
    row.appendChild(value);
    return row;
  }

  function showAutoSaveBanner(username, password) {
    if (activeBanner) activeBanner.remove();

    const domain = window.location.hostname.replace(/^www\./, '');
    const banner = document.createElement('div');
    banner.className = 'pwm-save-banner';

    const header = document.createElement('div');
    header.className = 'pwm-save-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pwm-save-title';
    titleWrap.appendChild(createShieldIcon());
    const titleSpan = document.createElement('span');
    titleSpan.textContent = 'مدير الحسابات الشامل';
    titleWrap.appendChild(titleSpan);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pwm-close-btn';
    closeBtn.textContent = '✕';

    header.appendChild(titleWrap);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'pwm-save-body';
    body.appendChild(document.createTextNode('هل ترغب في حفظ بيانات تسجيل الدخول لموقع '));
    const strongDomain = document.createElement('strong');
    strongDomain.textContent = domain;
    body.appendChild(strongDomain);
    body.appendChild(document.createTextNode(' بأمان في خزنتك؟'));

    const details = document.createElement('div');
    details.className = 'pwm-save-details';
    details.appendChild(createDetailRow('الموقع / النطاق:', domain));
    details.appendChild(createDetailRow('اسم المستخدم / البريد:', username || 'غير محدد'));
    details.appendChild(createDetailRow('كلمة المرور:', '••••••••••••'));

    const actions = document.createElement('div');
    actions.className = 'pwm-save-actions';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'pwm-btn-cancel';
    dismissBtn.textContent = 'ليس الآن';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'pwm-btn-save';
    saveBtn.textContent = 'حفظ في الخزنة 💾';

    actions.appendChild(dismissBtn);
    actions.appendChild(saveBtn);

    banner.appendChild(header);
    banner.appendChild(body);
    banner.appendChild(details);
    banner.appendChild(actions);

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

    closeBtn.onclick = closeBanner;
    dismissBtn.onclick = closeBanner;

    saveBtn.onclick = () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'جاري الحفظ... ⏳';

      chrome.runtime.sendMessage(
        {
          action: 'SAVE_CREDENTIALS',
          url: window.location.href,
          appName: domain.charAt(0).toUpperCase() + domain.slice(1),
          username: username,
          email: username.includes('@') ? username : '',
          password: password,
          accountType: 'موقع',
        },
        (resp) => {
          if (resp && resp.success) {
            showToast(resp.message || 'تم حفظ كلمة المرور بنجاح في مدير الحسابات الشامل! ✅');
            closeBanner();
          } else {
            saveBtn.disabled = false;
            saveBtn.textContent = 'حفظ في الخزنة 💾';
            showToast(resp?.error || 'تعذر الحفظ، تأكد من تسجيل دخولك في الإضافة');
          }
        }
      );
    };

    setTimeout(closeBanner, 18000);
  }

  function handleFormCapture(form) {
    const pwdInputs = Array.from(form.querySelectorAll('input[type="password"]'));
    if (pwdInputs.length === 0) return;

    const pwdInput = pwdInputs.find((p) => p.value && p.value.trim().length >= 3) || pwdInputs[0];
    const password = pwdInput ? pwdInput.value : '';

    if (!password || password.trim().length < 3) return;

    const userInput = findAssociatedUsernameInput(pwdInput);
    const username = userInput ? userInput.value.trim() : '';

    if (
      lastAutofilled.password === password &&
      (!lastAutofilled.username || lastAutofilled.username === username)
    ) {
      return;
    }

    showAutoSaveBanner(username, password);
  }

  function hookForm(form) {
    if (form.dataset.pwmHooked === 'true') return;
    form.dataset.pwmHooked = 'true';

    form.addEventListener(
      'submit',
      function () {
        handleFormCapture(form);
      },
      { capture: true }
    );

    const submitBtns = form.querySelectorAll(
      'button[type="submit"], input[type="submit"], button:not([type="button"]):not([type="reset"])'
    );
    submitBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setTimeout(() => handleFormCapture(form), 100);
      });
    });
  }

  function scanDocument() {
    const pwdInputs = document.querySelectorAll('input[type="password"]');
    pwdInputs.forEach((pwd) => {
      attachBadgeToPasswordInput(pwd);
      if (pwd.form) {
        hookForm(pwd.form);
      }
    });

    const forms = document.querySelectorAll('form');
    forms.forEach((form) => {
      if (form.querySelector('input[type="password"]')) {
        hookForm(form);
      }
    });
  }

  scanDocument();

  const observer = new MutationObserver(() => {
    scanDocument();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
})();
