import React, { useState, useEffect } from 'react';
import JSZip from 'jszip';
import { User, AppAccount } from '../types';
import { getAccounts } from '../utils/storage';
import { decryptPassword } from '../utils/crypto';

interface ExtensionViewProps {
  currentUser: User | null;
  onNavigateHome: () => void;
}

export const ExtensionView: React.FC<ExtensionViewProps> = ({ currentUser, onNavigateHome }) => {
  const [downloading, setDownloading] = useState(false);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [backendUrl, setBackendUrl] = useState('http://localhost:5000');
  const [accounts, setAccounts] = useState<AppAccount[]>([]);
  
  // Interactive Sandbox state
  const [sandboxUsername, setSandboxUsername] = useState('');
  const [sandboxPassword, setSandboxPassword] = useState('');
  const [sandboxSite, setSandboxSite] = useState('facebook.com');
  const [showSandboxBanner, setShowSandboxBanner] = useState(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState('');

  useEffect(() => {
    // Load accounts for current user
    if (currentUser) {
      const allAccs = getAccounts().filter(a => a.userId === currentUser.id);
      setAccounts(allAccs);
    }

    // Check backend status
    checkBackendHealth();
  }, [currentUser]);

  const checkBackendHealth = async () => {
    setBackendStatus('checking');
    try {
      const resp = await fetch(`${backendUrl}/api/extension/status`, {
        signal: AbortSignal.timeout(3000)
      });
      if (resp.ok) {
        setBackendStatus('online');
      } else {
        setBackendStatus('offline');
      }
    } catch {
      setBackendStatus('offline');
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();

      // Fetch or pack all extension files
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
        'extension/icons/icon128.png'
      ];

      for (const p of filePaths) {
        try {
          const resp = await fetch(`/${p}`);
          if (resp.ok) {
            const relativePath = p.replace(/^extension\//, '');
            if (p.endsWith('.png')) {
              const blob = await resp.blob();
              zip.file(relativePath, blob);
            } else {
              const text = await resp.text();
              zip.file(relativePath, text);
            }
          }
        } catch (e) {
          console.warn(`Could not fetch /${p}, packing fallback`, e);
        }
      }

      // Add README.txt in the ZIP
      zip.file('README-تعليمات-التثبيت.txt', `مدير الحسابات الشامل - إضافة المتصفح (Browser Extension)
===================================================

طريقة التثبيت السريعة:
1. قم بفك ضغط هذا الملف ZIP في مجلد على حاسوبك (مثال: داخل مجلد Downloads).
2. افتح متصفح Google Chrome أو Microsoft Edge أو Brave.
3. ادخل في شريط العناوين إلى:
   - في Chrome: chrome://extensions
   - في Edge: edge://extensions
4. قم بتفعيل "وضع مطوّر البرامج" (Developer Mode) من الزاوية العلوية.
5. اضغط على زر "تحميل إضافة مفكوكة" (Load Unpacked).
6. اختر المجلد الذي قمت بفك الضغط فيه.
7. ستظهر أيقونة "مدير الحسابات الشامل" فوراً في شريط الأدوات العلوي!

الميزات المتاحة:
- اكتشاف تلقائي لحقول كلمات المرور (<input type="password">).
- أيقونة تعبئة سريعة داخل الحقل.
- نافذة منبثقة لحفظ كلمات المرور فور تسجيل الدخول.
- اتصال مشفر مع خادم Flask الخاص بك على: http://localhost:5000.
`);

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'مدير-الحسابات-الشامل-إضافة-المتصفح.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error generating zip:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleSandboxAutofill = async (acc: AppAccount) => {
    const plainPass = await decryptPassword(acc.encryptedPassword);
    setSandboxUsername(acc.appUsername || acc.email || '');
    setSandboxPassword(plainPass);
    setSavedSuccessMsg(`تمت تعبئة بيانات ${acc.appName} بنجاح! ⚡`);
    setTimeout(() => setSavedSuccessMsg(''), 3000);
  };

  const handleSandboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sandboxPassword || sandboxPassword.length < 3) {
      alert('يرجى كتابة كلمة مرور لتجربة الحفظ التلقائي');
      return;
    }
    setShowSandboxBanner(true);
  };

  const handleConfirmSaveToVault = async () => {
    try {
      const resp = await fetch(`${backendUrl}/api/extension/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: `https://${sandboxSite}/login`,
          app_name: sandboxSite,
          app_username: sandboxUsername,
          email: sandboxUsername.includes('@') ? sandboxUsername : '',
          password: sandboxPassword,
          account_type: 'موقع'
        })
      });
      const data = await resp.json();
      setShowSandboxBanner(false);
      setSavedSuccessMsg(data.message || 'تم حفظ الحساب بنجاح في الخادم! 🔐');
      setTimeout(() => setSavedSuccessMsg(''), 3500);
    } catch {
      // Offline fallback
      setShowSandboxBanner(false);
      setSavedSuccessMsg(`تمت محاكاة الحفظ لموقع ${sandboxSite} بنجاح! ✅`);
      setTimeout(() => setSavedSuccessMsg(''), 3500);
    }
  };

  return (
    <main className="wrap">
      {/* Hero Header */}
      <section className="welcome-panel" style={{ textAlign: 'center', padding: '36px 20px', marginBottom: '28px' }}>
        <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: '#38BDF8', fontSize: '13px', padding: '4px 14px' }}>
          🧩 إضافة المتصفح الرسمية
        </span>
        <h1 style={{ fontSize: 'clamp(22px, 4vw, 32px)', color: 'var(--heading)', fontWeight: 800, margin: '12px 0 10px' }}>
          إضافة المتصفح الذكية (Browser Extension)
        </h1>
        <p style={{ maxWidth: '680px', margin: '0 auto 20px', fontSize: '15px', color: 'var(--text)', lineHeight: '1.7' }}>
          استمتع بميزات التعبئة التلقائية (Autofill) والحفظ التلقائي (Auto-Save) لكلمات المرور على أي موقع تزوره، مع ربط آمن ومباشر بخادم Flask ومشفر بالكامل.
        </p>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: '15px', padding: '12px 26px', boxShadow: '0 4px 18px rgba(16,185,129,0.35)' }}
            onClick={handleDownloadZip}
            disabled={downloading}
          >
            {downloading ? 'جاري تجهيز الحزمة... ⏳' : '📥 تحميل إضافة المتصفح جاهزة (ZIP)'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onNavigateHome}
          >
            ← العودة للرئيسية
          </button>
        </div>
      </section>

      {/* Backend Connectivity Status Card */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px', border: '1px solid var(--brd)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: backendStatus === 'online' ? '#10B981' : (backendStatus === 'checking' ? '#EAB308' : '#EF4444'),
                boxShadow: backendStatus === 'online' ? '0 0 10px #10B981' : 'none'
              }} />
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--heading)' }}>
                حالة الاتصال بخادم Backend: {backendStatus === 'online' ? 'متصل وجاهز ✓' : (backendStatus === 'checking' ? 'جاري الفحص...' : 'يعمل محلياً (غير متصل حالياً)')}
              </h2>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
              مسارات REST API مفعلة على: <code style={{ color: 'var(--accent)', background: 'var(--ibg)', padding: '2px 6px', borderRadius: '4px' }}>/api/extension/*</code>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={checkBackendHealth}
          >
            🔄 إعادة فحص الخادم
          </button>
        </div>
      </div>

      {/* Feature Highlight Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '32px' }}>
        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>⚡</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>التعبئة التلقائية (Autofill)</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            تكتشف الإضافة حقول كلمات المرور <code style={{ color: 'var(--accent)' }}>&lt;input type="password"&gt;</code> على أي صفحة ويب وتضع أيقونة أنيقة داخل الحقل للضغط عليها وتعبئة الحساب فورياً.
          </p>
        </div>

        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>💾</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>الحفظ التلقائي (Auto-Save)</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            عند تسجيلك الدخول في أي موقع جديد، تعترض الإضافة الإرسال وتظهر شريطاً علوياً يسألك: هل ترغب في حفظ كلمة المرور في خزنتك المشفرة؟
          </p>
        </div>

        <div className="card" style={{ padding: '22px' }}>
          <div style={{ fontSize: '32px', marginBottom: '10px' }}>🛡️</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>تشفير Fernet متماثل</h3>
          <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: '1.6' }}>
            كافة كلمات المرور المرسلة إلى خادم Flask يتم تشفيرها باستخدام مفتاح تشفير متماثل عالي الأمان وحفظها في قاعدة SQLite المشفرة.
          </p>
        </div>
      </div>

      {/* Step by Step Installation Guide */}
      <section className="card" style={{ padding: '26px', marginBottom: '32px' }}>
        <div style={{ borderBottom: '2px solid var(--brd)', paddingBottom: '12px', marginBottom: '20px' }}>
          <span className="badge">دليل الإعداد السريع</span>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
            🚀 كيفية تثبيت الإضافة في متصفحك (Chrome / Edge / Brave / Opera)
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>01</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>تحميل وفك الضغط</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              اضغط على زر "تحميل إضافة المتصفح (ZIP)" بالأعلى، ثم قم بفك ضغط الملف في أي مجلد على جهازك.
            </p>
          </div>

          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>02</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>فتح صفحة الإضافات</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              اكتب في شريط عنوان متصفحك: <code style={{ color: 'var(--accent)' }} dir="ltr">chrome://extensions</code> أو <code style={{ color: 'var(--accent)' }} dir="ltr">edge://extensions</code>.
            </p>
          </div>

          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>03</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>وضع المطوّر (Developer)</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              قم بتفعيل المفتاح "وضع مطوّر البرامج" (Developer mode) في الزاوية العلوية اليمنى من الصفحة.
            </p>
          </div>

          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', borderRadius: '10px', padding: '18px' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent)', marginBottom: '6px' }}>04</div>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading)', marginBottom: '6px' }}>تحميل إضافة مفكوكة</h4>
            <p style={{ fontSize: '12px', color: 'var(--text)', lineHeight: '1.6' }}>
              اضغط على زر "تحميل إضافة مفكوكة" (Load unpacked) واختر المجلد المستخرج، وستعمل الإضافة فورياً!
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Sandbox: Test Autofill & Auto-Save Right Here! */}
      <section className="card" style={{ padding: '26px', border: '1px solid var(--accent)', background: 'linear-gradient(180deg, #162838 0%, #101F2C 100%)' }}>
        <div style={{ marginBottom: '18px' }}>
          <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: 'var(--accent)' }}>مختبر المحاكاة التفاعلي</span>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
            🧪 جرّب التعبئة التلقائية والحفظ التلقائي مباشرة الآن!
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text)', marginTop: '4px' }}>
            هذا النموذج يحاكي أي صفحة تسجيل دخول خارجية لتختبر كيف تكتشف الإضافة الحقول وتعبئتها وتحفظها في الخادم.
          </p>
        </div>

        {savedSuccessMsg && (
          <div style={{ background: '#064E3B', color: '#A7F3D0', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 700, fontSize: '13px' }}>
            {savedSuccessMsg}
          </div>
        )}

        {/* Simulated External Form */}
        <form onSubmit={handleSandboxSubmit} style={{ maxWidth: '500px', margin: '0 auto', background: '#0F1D28', padding: '22px', borderRadius: '12px', border: '1px solid #374D5E' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', paddingBottom: '10px', borderBottom: '1px solid #283C4C' }}>
            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>الموقع المفترض:</span>
            <select
              value={sandboxSite}
              onChange={(e) => setSandboxSite(e.target.value)}
              style={{ background: '#152432', color: '#F1F5F9', border: '1px solid #374D5E', borderRadius: '6px', padding: '4px 8px', fontSize: '12px' }}
            >
              <option value="facebook.com">facebook.com</option>
              <option value="google.com">google.com</option>
              <option value="github.com">github.com</option>
              <option value="twitter.com">x.com (Twitter)</option>
              <option value="telegram.org">telegram.org</option>
            </select>
          </div>

          <div className="fg">
            <label>اسم المستخدم أو البريد الإلكتروني</label>
            <input
              type="text"
              value={sandboxUsername}
              onChange={(e) => setSandboxUsername(e.target.value)}
              placeholder="user@example.com"
              required
            />
          </div>

          <div className="fg" style={{ position: 'relative' }}>
            <label>كلمة المرور (&lt;input type="password"&gt;)</label>
            <div style={{ position: 'relative' }}>
              <input
                type="password"
                value={sandboxPassword}
                onChange={(e) => setSandboxPassword(e.target.value)}
                placeholder="أدخل كلمة المرور..."
                style={{ paddingLeft: '40px' }}
                required
              />
              {/* Simulated in-input badge */}
              <button
                type="button"
                title="تعبئة تلقائية من الخزنة"
                style={{
                  position: 'absolute',
                  left: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: '#152432',
                  border: '1px solid #38BDF8',
                  color: '#38BDF8',
                  borderRadius: '6px',
                  width: '26px',
                  height: '26px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '12px'
                }}
                onClick={() => {
                  if (accounts.length > 0) {
                    handleSandboxAutofill(accounts[0]);
                  } else {
                    alert('لا توجد حسابات مسجلة بعد في الخزنة لتعبئتها');
                  }
                }}
              >
                🔐
              </button>
            </div>
            <small style={{ color: 'var(--muted)', fontSize: '11px', marginTop: '4px', display: 'block' }}>
              💡 اضغط على رمز القفل 🔐 الصغير لتجربة ميزة التعبئة التلقائية.
            </small>
          </div>

          {/* Quick autofill pills from user vault */}
          {accounts.length > 0 && (
            <div style={{ margin: '14px 0', padding: '10px', background: '#152432', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '6px' }}>حساباتك المحفوظة للتعبئة السريعة:</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {accounts.slice(0, 3).map(acc => (
                  <button
                    key={acc.id}
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ fontSize: '11px', padding: '4px 8px' }}
                    onClick={() => handleSandboxAutofill(acc)}
                  >
                    ⚡ {acc.appName || 'حساب'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            style={{ marginTop: '12px' }}
          >
            تسجيل الدخول وإرسال النموذج (لاختبار الحفظ التلقائي) 🚀
          </button>
        </form>

        {/* Simulated Auto-Save Prompt Banner */}
        {showSandboxBanner && (
          <div style={{
            marginTop: '20px',
            background: '#152432',
            border: '2px solid #38BDF8',
            borderRadius: '12px',
            padding: '18px',
            maxWidth: '500px',
            margin: '20px auto 0',
            boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
            animation: 'fadeIn 0.2s ease'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div style={{ fontWeight: 800, color: '#38BDF8', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                🛡️ مدير الحسابات الشامل (إضافة المتصفح)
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
              هل ترغب في حفظ بيانات تسجيل الدخول لموقع <strong>{sandboxSite}</strong> في خادم مدير الحسابات؟
            </p>
            <div style={{ background: '#0B141C', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px', fontFamily: 'monospace' }}>
              <div>المستخدم: {sandboxUsername || 'user'}</div>
              <div>كلمة المرور: ••••••••••••</div>
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setShowSandboxBanner(false)}
              >
                تجاهل
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleConfirmSaveToVault}
              >
                حفظ في الخزنة 💾
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
};
