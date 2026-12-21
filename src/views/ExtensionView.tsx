import React, { useCallback, useEffect, useState } from 'react';
import JSZip from 'jszip';
import { AccountType, AppAccount, User } from '../types';
import { getApiBaseUrl } from '../utils/api';

interface ExtensionViewProps {
  currentUser: User | null;
  accounts: AppAccount[];
  onRevealPassword: (accountId: number) => Promise<string | null>;
  onAddAccount: (data: {
    accountType: AccountType;
    appName?: string;
    appUsername?: string;
    email?: string;
    appUrl?: string;
    password: string;
    remind6Months?: boolean;
  }) => Promise<boolean>;
  onNavigateHome: () => void;
  showFlash: (text: string, type: 'success' | 'error' | 'info') => void;
}

export const ExtensionView: React.FC<ExtensionViewProps> = ({
  currentUser,
  accounts,
  onRevealPassword,
  onAddAccount,
  onNavigateHome,
  showFlash,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const apiBaseUrl = getApiBaseUrl();

  // Interactive Sandbox state
  const [sandboxUsername, setSandboxUsername] = useState('');
  const [sandboxPassword, setSandboxPassword] = useState('');
  const [sandboxSite, setSandboxSite] = useState('facebook.com');
  const [showSandboxBanner, setShowSandboxBanner] = useState(false);
  const [sandboxNotice, setSandboxNotice] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const checkBackendHealth = useCallback(async () => {
    setBackendStatus('checking');
    try {
      const resp = await fetch(`${apiBaseUrl}/api/extension/status`, {
        signal: AbortSignal.timeout(3500),
      });
      setBackendStatus(resp.ok ? 'online' : 'offline');
    } catch {
      setBackendStatus('offline');
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    checkBackendHealth();
  }, [checkBackendHealth]);

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      const filePaths = [
        'extension/manifest.json',
        'extension/background.js',
        'extension/content.js',
        'extension/content.css',
        'extension/popup/popup.html',
        'extension/popup/popup.css',
        'extension/popup/popup.js',
        'extension/options/options.html',
        'extension/options/options.js',
        'extension/icons/icon16.png',
        'extension/icons/icon48.png',
        'extension/icons/icon128.png',
      ];

      let packedCount = 0;
      for (const p of filePaths) {
        try {
          const resp = await fetch(`/${p}`);
          if (resp.ok) {
            const relativePath = p.replace(/^extension\//, '');
            if (p.endsWith('.png')) {
              zip.file(relativePath, await resp.blob());
            } else {
              zip.file(relativePath, await resp.text());
            }
            packedCount += 1;
          }
        } catch (err) {
          console.warn(`Could not fetch /${p}`, err);
        }
      }

      if (packedCount === 0) {
        showFlash('تعذر تجهيز ملفات الإضافة للتحميل.', 'error');
        return;
      }

      zip.file(
        'README-تعليمات-التثبيت.txt',
        `مدير الحسابات الشامل - إضافة المتصفح (Browser Extension)
===================================================

طريقة التثبيت السريعة:
1. قم بفك ضغط هذا الملف ZIP في مجلد على حاسوبك.
2. افتح متصفح Google Chrome أو Microsoft Edge أو Brave.
3. ادخل في شريط العناوين إلى:
   - في Chrome: chrome://extensions
   - في Edge: edge://extensions
4. فعّل "وضع مطوّر البرامج" (Developer Mode).
5. اضغط على "تحميل إضافة مفكوكة" (Load Unpacked) واختر المجلد المستخرج.
6. افتح إعدادات الإضافة (Options) وأدخل رابط الخادم:
   ${apiBaseUrl}
   (في بيئة الإنتاج استخدم HTTPS دائماً لحماية بيانات الاعتماد أثناء النقل.)
`
      );

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'universal-password-manager-extension.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showFlash('تم تجهيز وتحميل حزمة إضافة المتصفح بنجاح.', 'success');
    } catch {
      showFlash('حدث خطأ أثناء إنشاء ملف ZIP للإضافة.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleSandboxAutofill = async (acc: AppAccount) => {
    const plainPass = await onRevealPassword(acc.id);
    if (plainPass === null) {
      setSandboxNotice({ text: 'تعذر فك التشفير من الخادم. تأكد من تسجيل الدخول.', type: 'error' });
      return;
    }
    setSandboxUsername(acc.appUsername || acc.email || '');
    setSandboxPassword(plainPass);
    setSandboxNotice({ text: `تمت تعبئة بيانات ${acc.appName || acc.email} بنجاح ⚡`, type: 'success' });
    setTimeout(() => setSandboxNotice(null), 3000);
  };

  const handleSandboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sandboxPassword || sandboxPassword.length < 3) {
      setSandboxNotice({ text: 'يرجى إدخال كلمة مرور لا تقل عن 3 أحرف لتجربة الحفظ التلقائي.', type: 'error' });
      return;
    }
    setSandboxNotice(null);
    setShowSandboxBanner(true);
  };

  const handleConfirmSaveToVault = async () => {
    setShowSandboxBanner(false);
    if (!currentUser) {
      setSandboxNotice({
        text: 'تمت محاكاة الحفظ التلقائي محلياً. سجّل الدخول لحفظ الحساب فعلياً في خزنتك على الخادم.',
        type: 'info',
      });
      return;
    }

    const ok = await onAddAccount({
      accountType: 'موقع',
      appName: sandboxSite,
      appUrl: `https://${sandboxSite}`,
      appUsername: sandboxUsername.includes('@') ? '' : sandboxUsername,
      email: sandboxUsername.includes('@') ? sandboxUsername : '',
      password: sandboxPassword,
      remind6Months: true,
    });

    if (ok) {
      setSandboxNotice({ text: `تم حفظ حساب ${sandboxSite} مشفراً في خزنتك على الخادم 🔐`, type: 'success' });
      setSandboxPassword('');
    } else {
      setSandboxNotice({ text: 'تعذر حفظ الحساب في الخادم حالياً.', type: 'error' });
    }
  };

  return (
    <main className="wrap">
      <section className="welcome-panel" style={{ textAlign: 'center', padding: '36px 20px', marginBottom: '28px' }}>
        <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: '#38BDF8', fontSize: '13px', padding: '4px 14px' }}>
          🧩 إضافة المتصفح الرسمية
        </span>
        <h1 style={{ fontSize: 'clamp(22px, 4vw, 32px)', color: 'var(--heading)', fontWeight: 800, margin: '12px 0 10px' }}>
          إضافة المتصفح الذكية (Browser Extension)
        </h1>
        <p style={{ maxWidth: '680px', margin: '0 auto 20px', fontSize: '15px', color: 'var(--text)', lineHeight: '1.7' }}>
          تعبئة تلقائية وحفظ تلقائي لكلمات المرور على أي موقع تزوره، مع ربط مباشر ومشفر بخادم Flask باستخدام رموز دخول مؤقتة قابلة للإلغاء.
        </p>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: '15px', padding: '12px 26px' }}
            onClick={handleDownloadZip}
            disabled={downloading}
          >
            {downloading ? 'جارٍ تجهيز الحزمة... ⏳' : '📥 تحميل إضافة المتصفح (ZIP)'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onNavigateHome}>
            ← العودة للرئيسية
          </button>
        </div>
      </section>

      <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background:
                    backendStatus === 'online'
                      ? '#10B981'
                      : backendStatus === 'checking'
                      ? '#EAB308'
                      : '#EF4444',
                }}
              />
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--heading)', margin: 0 }}>
                حالة اتصال واجهة الإضافة بالخادم:{' '}
                {backendStatus === 'online'
                  ? 'متصل وجاهز'
                  : backendStatus === 'checking'
                  ? 'جارٍ الفحص...'
                  : 'غير متصل حالياً'}
              </h2>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px', marginBottom: 0 }}>
              عنوان الربط المقترح في إعدادات الإضافة:{' '}
              <code dir="ltr" style={{ color: 'var(--accent)', background: 'var(--ibg)', padding: '2px 6px', borderRadius: '4px' }}>
                {apiBaseUrl}
              </code>
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={checkBackendHealth}>
            🔄 إعادة فحص الخادم
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '32px' }}>
        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>⚡</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>التعبئة التلقائية (Autofill)</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            تكتشف الإضافة حقول كلمات المرور <code>&lt;input type="password"&gt;</code> وتعرض بياناتك المطابقة فقط بطريقة آمنة داخل الصفحة.
          </p>
        </div>

        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>💾</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>الحفظ التلقائي (Auto-Save)</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            عند تسجيل الدخول في أي موقع جديد، تعرض الإضافة شريطاً يتيح لك حفظ كلمة المرور مباشرة في خزنتك المشفرة على الخادم.
          </p>
        </div>

        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>🛡️</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>رموز دخول قابلة للإلغاء</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            تستخدم الإضافة رمز Bearer مؤقتاً ينتهي تلقائياً ويُلغى فوراً عند تغيير كلمة المرور الرئيسية أو تسجيل الخروج.
          </p>
        </div>
      </div>

      <section className="card" style={{ padding: '26px', marginBottom: '32px' }}>
        <div style={{ borderBottom: '2px solid var(--brd)', paddingBottom: '12px', marginBottom: '20px' }}>
          <span className="badge">دليل الإعداد السريع</span>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
            🚀 كيفية تثبيت الإضافة في متصفحك (Chrome / Edge / Brave)
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>01</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>تحميل وفك الضغط</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              اضغط على زر تحميل ملف ZIP بالأعلى ثم فك الضغط في مجلد ثابت على جهازك.
            </p>
          </div>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>02</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>فتح صفحة الإضافات</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              انتقل إلى <code dir="ltr">chrome://extensions</code> أو <code dir="ltr">edge://extensions</code>.
            </p>
          </div>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>03</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>تفعيل وضع المطوّر</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              فعّل خيار Developer Mode ثم اضغط Load Unpacked واختر مجلد الإضافة.
            </p>
          </div>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>04</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>ربط عنوان الخادم</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              افتح إعدادات الإضافة وضع رابط خادمك عبر HTTPS للإنتاج أو رابط التطوير المحلي.
            </p>
          </div>
        </div>
      </section>

      <section className="card" style={{ padding: '26px', border: '1px solid var(--accent)' }}>
        <div style={{ marginBottom: '18px' }}>
          <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: 'var(--accent)' }}>
            مختبر المحاكاة التفاعلي
          </span>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
            🧪 جرّب التعبئة التلقائية والحفظ التلقائي
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text)', marginTop: '4px' }}>
            يحاكي هذا النموذج صفحة تسجيل دخول خارجية لتجربة اكتشاف الحقول وتدفق الحفظ.
          </p>
        </div>

        {sandboxNotice && (
          <div
            className={`alert ${
              sandboxNotice.type === 'success'
                ? 'alert-success'
                : sandboxNotice.type === 'error'
                ? 'alert-error'
                : 'alert-info'
            }`}
            style={{ marginBottom: '16px' }}
          >
            {sandboxNotice.text}
          </div>
        )}

        <form
          onSubmit={handleSandboxSubmit}
          style={{
            maxWidth: '500px',
            margin: '0 auto',
            background: 'var(--ibg)',
            padding: '22px',
            borderRadius: '12px',
            border: '1px solid var(--ibr)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--ibr)',
            }}
          >
            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>الموقع المفترض:</span>
            <select
              value={sandboxSite}
              onChange={e => setSandboxSite(e.target.value)}
              style={{
                background: 'var(--card)',
                color: 'var(--heading)',
                border: '1px solid var(--ibr)',
                borderRadius: '6px',
                padding: '4px 8px',
                fontSize: '12px',
              }}
            >
              <option value="facebook.com">facebook.com</option>
              <option value="google.com">google.com</option>
              <option value="github.com">github.com</option>
              <option value="x.com">x.com</option>
              <option value="telegram.org">telegram.org</option>
            </select>
          </div>

          <div className="fg">
            <label>اسم المستخدم أو البريد الإلكتروني</label>
            <input
              type="text"
              value={sandboxUsername}
              onChange={e => setSandboxUsername(e.target.value)}
              placeholder="user@example.com"
              required
            />
          </div>

          <div className="fg">
            <label>كلمة المرور (&lt;input type="password"&gt;)</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="password"
                value={sandboxPassword}
                onChange={e => setSandboxPassword(e.target.value)}
                placeholder="أدخل كلمة المرور..."
                autoComplete="new-password"
                style={{ flex: 1 }}
                required
              />
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                title="تعبئة تلقائية من الخزنة"
                onClick={() => {
                  if (accounts.length > 0) {
                    handleSandboxAutofill(accounts[0]);
                  } else {
                    setSandboxNotice({
                      text: currentUser
                        ? 'لا توجد حسابات محفوظة في خزنتك بعد.'
                        : 'سجّل الدخول أولاً لتجربة التعبئة من خزنتك.',
                      type: 'info',
                    });
                  }
                }}
              >
                🔐
              </button>
            </div>
          </div>

          {currentUser && accounts.length > 0 && (
            <div style={{ margin: '12px 0', padding: '10px', background: 'var(--card)', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '6px' }}>
                حساباتك المحفوظة للتعبئة السريعة:
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {accounts.slice(0, 3).map(acc => (
                  <button
                    key={acc.id}
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ fontSize: '11px', padding: '4px 8px' }}
                    onClick={() => handleSandboxAutofill(acc)}
                  >
                    ⚡ {acc.appName || acc.email || 'حساب'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: '12px' }}>
            إرسال النموذج (اختبار الحفظ التلقائي)
          </button>
        </form>

        {showSandboxBanner && (
          <div
            style={{
              marginTop: '20px',
              background: 'var(--card)',
              border: '2px solid var(--accent)',
              borderRadius: '12px',
              padding: '18px',
              maxWidth: '500px',
              margin: '20px auto 0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div style={{ fontWeight: 800, color: 'var(--accent)', fontSize: '14px' }}>
                🛡️ مدير الحسابات الشامل (محاكاة شريط الإضافة)
              </div>
              <button
                type="button"
                onClick={() => setShowSandboxBanner(false)}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: '16px' }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--heading)', marginBottom: '10px' }}>
              هل ترغب في حفظ بيانات موقع <strong>{sandboxSite}</strong>؟
            </p>
            <div style={{ background: 'var(--ibg)', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px', fontFamily: 'monospace' }}>
              <div>المستخدم: {sandboxUsername}</div>
              <div>كلمة المرور: ••••••••••••</div>
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowSandboxBanner(false)}>
                تجاهل
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleConfirmSaveToVault}>
                {currentUser ? 'حفظ فعلي في الخزنة 💾' : 'إنهاء المحاكاة'}
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
};
