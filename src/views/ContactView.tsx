import React, { useState } from 'react';
import { ViewState } from '../types';
import { api } from '../utils/api';

interface ContactViewProps {
  onNavigate: (view: ViewState) => void;
  showFlash?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const DESTINATION_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || 'mradhrysy7@gmail.com';

const CATEGORIES = [
  { id: 'general', label: 'استفسار عام' },
  { id: 'support', label: 'طلب مساعدة تقنية' },
  { id: 'security', label: 'الإبلاغ عن مشكلة أمنية' },
  { id: 'suggestion', label: 'اقتراح ميزة أو تحسين' },
  { id: 'privacy', label: 'استفسار عن الخصوصية والتشفير' },
];

interface SubmittedSummary {
  id: number;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  emailRelayed: boolean;
  serverMessage: string;
  createdAt: string;
}

export const ContactView: React.FC<ContactViewProps> = ({ onNavigate, showFlash }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0].label);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DESTINATION_EMAIL);
      setCopiedEmail(true);
      if (showFlash) showFlash('تم نسخ البريد الإلكتروني بنجاح ✓', 'success');
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      if (showFlash) showFlash('تعذر النسخ التلقائي. انسخ البريد يدوياً.', 'error');
    }
  };

  const handleCopyMessageContent = async () => {
    const src = submitted || { name, email, category, subject, message };
    if (!src.message) return;
    const textToCopy = `الاسم: ${src.name}\nالبريد: ${src.email}\nالقسم: ${src.category}\nالموضوع: ${src.subject}\n\nنص الرسالة:\n${src.message}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMessage(true);
      if (showFlash) showFlash('تم نسخ نص الرسالة إلى الحافظة ✓', 'success');
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      if (showFlash) showFlash('تعذر النسخ التلقائي إلى الحافظة.', 'error');
    }
  };

  const activeSubject = submitted?.subject || subject.trim();
  const activeName = submitted?.name || name.trim();
  const activeEmail = submitted?.email || email.trim();
  const activeCategory = submitted?.category || category;
  const activeMessage = submitted?.message || message.trim();

  const fullSubject = activeSubject
    ? `[${activeCategory}] ${activeSubject}`
    : `[مدير الحسابات الشامل] رسالة جديدة من ${activeName || 'المستخدم'}`;

  const fullBody = `الاسم: ${activeName}\nالبريد الإلكتروني للرد: ${activeEmail}\nنوع الاستفسار: ${activeCategory}\n\nالرسالة:\n${activeMessage}`;
  const mailtoUrl = `mailto:${DESTINATION_EMAIL}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;
  const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(DESTINATION_EMAIL)}&su=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      const msg = 'يرجى ملء جميع الحقول المطلوبة.';
      setErrorMsg(msg);
      if (showFlash) showFlash(msg, 'error');
      return;
    }

    setIsSending(true);
    const res = await api.submitContact({
      name: name.trim(),
      email: email.trim(),
      category,
      subject: subject.trim(),
      message: message.trim(),
    });
    setIsSending(false);

    if (!res.ok || !res.data) {
      const msg = res.error || 'تعذر حفظ أو إرسال رسالتك حالياً. يمكنك استخدام رابط البريد المباشر أدناه.';
      setErrorMsg(msg);
      if (showFlash) showFlash(msg, 'error');
      return;
    }

    setSubmitted({
      id: res.data.id,
      name: name.trim(),
      email: email.trim(),
      category,
      subject: subject.trim(),
      message: message.trim(),
      emailRelayed: Boolean(res.data.emailRelayed),
      serverMessage: res.data.message,
      createdAt: new Date().toISOString(),
    });

    if (showFlash) {
      showFlash(res.data.message, res.data.emailRelayed ? 'success' : 'info');
    }
  };

  const handleReset = () => {
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setErrorMsg('');
    setSubmitted(null);
  };

  return (
    <main className="wrap-narrow">
      <nav className="breadcrumb">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>{' '}
        › <span>تواصل معنا</span>
      </nav>

      <header style={{ textAlign: 'center', marginBottom: '24px' }}>
        <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent)' }}>
          📬 فريق الدعم والتواصل
        </span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '8px' }}>
          تواصل مع مدير الحسابات الشامل
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--muted)', maxWidth: '540px', margin: '6px auto 0', lineHeight: 1.6 }}>
          نسعد باستقبال اقتراحاتك، استفساراتك، والإبلاغ عن أي مشكلات أمنية أو تقنية.
        </p>
      </header>

      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, var(--card) 0%, rgba(56, 189, 248, 0.08) 100%)',
          border: '1px solid var(--accent)',
          borderRadius: '12px',
          padding: '18px 20px',
          marginBottom: '24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
              البريد الإلكتروني الرسمي المعتمد للموقع:
            </div>
            <a
              href={`mailto:${DESTINATION_EMAIL}`}
              style={{
                fontSize: '17px',
                fontWeight: 800,
                color: 'var(--accent)',
                direction: 'ltr',
                display: 'inline-block',
                marginTop: '4px',
              }}
            >
              {DESTINATION_EMAIL}
            </a>
            <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>
              يتم حفظ الرسائل في قاعدة بيانات الخادم لتظهر في لوحة المشرف
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleCopyEmail}
            >
              {copiedEmail ? 'تم النسخ ✓' : '📋 نسخ البريد'}
            </button>
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(DESTINATION_EMAIL)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-info btn-sm"
              style={{ textDecoration: 'none' }}
            >
              فتح Gmail ↗
            </a>
            <a
              href={`mailto:${DESTINATION_EMAIL}`}
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none' }}
            >
              تطبيق البريد ↗
            </a>
          </div>
        </div>
      </div>

      <div className="card">
        {submitted ? (
          <div>
            <div
              className={`alert ${submitted.emailRelayed ? 'alert-success' : 'alert-info'}`}
              style={{ marginBottom: '20px', padding: '18px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontSize: '24px' }}>{submitted.emailRelayed ? '✅' : '📥'}</span>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                    {submitted.emailRelayed
                      ? 'تم حفظ رسالتك وإرسال نسخة إلى البريد الرسمي بنجاح'
                      : 'تم حفظ رسالتك في قاعدة بيانات الخادم بنجاح'}
                  </h3>
                  <span style={{ fontSize: '12px', opacity: 0.85 }}>
                    رقم الإشارة: #{submitted.id} · {new Date(submitted.createdAt).toLocaleString('ar-EG')}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: '13px', lineHeight: 1.7, margin: '8px 0 0' }}>
                {submitted.serverMessage}
              </p>
              {!submitted.emailRelayed && (
                <p style={{ fontSize: '12px', lineHeight: 1.6, margin: '8px 0 0' }}>
                  ملاحظة: خدمة إعادة التوجيه للبريد غير مفعلة حالياً على الخادم. رسالتك محفوظة في صندوق المشرف ويمكنك أيضاً إرسال نسخة مباشرة إلى <strong>{DESTINATION_EMAIL}</strong> عبر الأزرار أدناه.
                </p>
              )}
            </div>

            <div
              style={{
                background: 'var(--ibg)',
                border: '1px solid var(--ibr)',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '20px',
              }}
            >
              <h4 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--heading)', marginBottom: '10px' }}>
                خيارات التواصل المباشر عبر البريد:
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-info btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  🚀 فتح في بريد Gmail
                </a>
                <a
                  href={mailtoUrl}
                  className="btn btn-ghost btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  ✉️ فتح تطبيق البريد بجهازك
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-block"
                  onClick={handleCopyMessageContent}
                  style={{ fontSize: '13px' }}
                >
                  {copiedMessage ? 'تم نسخ الرسالة بالكامل ✓' : '📋 نسخ نص الرسالة بالكامل'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleReset}>
                ✍️ إرسال رسالة أخرى
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => onNavigate({ view: 'home' })}>
                العودة للرئيسية
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {errorMsg && (
              <div className="alert alert-error" style={{ marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            <div className="fgrid">
              <div className="fg">
                <label htmlFor="contact-name">الاسم الكريم *</label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="مثال: محمد أحمد"
                  maxLength={120}
                  required
                />
              </div>

              <div className="fg">
                <label htmlFor="contact-email">بريدك الإلكتروني (للرد عليك) *</label>
                <input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  maxLength={160}
                  required
                />
              </div>
            </div>

            <div className="fgrid">
              <div className="fg">
                <label htmlFor="contact-category">نوع الرسالة / القسم</label>
                <select
                  id="contact-category"
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    border: '1px solid var(--ibr)',
                    borderRadius: '8px',
                    fontSize: '14px',
                    background: 'var(--ibg)',
                    color: 'var(--itxt)',
                    outline: 'none',
                  }}
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.label}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fg">
                <label htmlFor="contact-subject">الموضوع *</label>
                <input
                  id="contact-subject"
                  type="text"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="موضوع استفسارك أو مشكلتك"
                  maxLength={180}
                  required
                />
              </div>
            </div>

            <div className="fg">
              <label htmlFor="contact-message">نص الرسالة بالتفصيل *</label>
              <textarea
                id="contact-message"
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="اكتب رسالتك واستفسارك بالتفصيل هنا..."
                rows={5}
                maxLength={4000}
                required
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={isSending}
                style={{ fontSize: '15px', padding: '12px' }}
              >
                {isSending ? '⏳ جارٍ الإرسال إلى الخادم...' : '🚀 إرسال الرسالة'}
              </button>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '8px',
                }}
              >
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                  style={{ textAlign: 'center', textDecoration: 'none' }}
                >
                  📧 فتح مباشرة في Gmail
                </a>
                <a
                  href={mailtoUrl}
                  className="btn btn-ghost btn-sm"
                  style={{ textAlign: 'center', textDecoration: 'none' }}
                >
                  ✉️ فتح في تطبيق البريد
                </a>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
};
