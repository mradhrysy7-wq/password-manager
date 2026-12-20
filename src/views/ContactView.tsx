import React, { useState } from 'react';
import { ViewState, ContactMessage } from '../types';
import { addContactMessage, getContactMessages } from '../utils/storage';

interface ContactViewProps {
  onNavigate: (view: ViewState) => void;
  onSendMessage?: (data: { name: string; email: string; subject: string; message: string; category?: string }) => void;
  showFlash?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const DESTINATION_EMAIL = 'mradhrysy7@gmail.com';

const CATEGORIES = [
  { id: 'general', label: 'استفسار عام' },
  { id: 'support', label: 'طلب مساعدة تقنية' },
  { id: 'security', label: 'الإبلاغ عن مشكلة أمنية' },
  { id: 'suggestion', label: 'اقتراح ميزة أو تحسين' },
  { id: 'privacy', label: 'استفسار عن الخصوصية والتشفير' },
];

export const ContactView: React.FC<ContactViewProps> = ({ onNavigate, onSendMessage, showFlash }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0].label);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<ContactMessage | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const myMessages = getContactMessages();

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DESTINATION_EMAIL);
      setCopiedEmail(true);
      if (showFlash) showFlash('تم نسخ البريد الإلكتروني بنجاح ✓', 'success');
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleCopyMessageContent = async () => {
    if (!message && !submittedMessage) return;
    const textToCopy = `الاسم: ${name || submittedMessage?.name}\nالبريد: ${email || submittedMessage?.email}\nالقسم: ${category || submittedMessage?.category}\nالموضوع: ${subject || submittedMessage?.subject}\n\nنص الرسالة:\n${message || submittedMessage?.message}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMessage(true);
      if (showFlash) showFlash('تم نسخ نص الرسالة إلى الحافظة ✓', 'success');
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      // fallback
    }
  };

  const fullSubject = subject.trim()
    ? `[${category}] ${subject.trim()}`
    : `[مدير الحسابات الشامل] رسالة جديدة من ${name || 'المستخدم'}`;

  const fullBody = `الاسم: ${name}\nالبريد الإلكتروني للرد: ${email}\nنوع الاستفسار: ${category}\n\nالرسالة:\n${message}`;

  const mailtoUrl = `mailto:${DESTINATION_EMAIL}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${DESTINATION_EMAIL}&su=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      if (showFlash) showFlash('يرجى ملء جميع الحقول المطلوبة.', 'error');
      return;
    }

    setIsSending(true);

    // 1. Always save reliably to local inbox (accessible in Admin View)
    const saved = addContactMessage({
      name: name.trim(),
      email: email.trim(),
      category,
      subject: subject.trim(),
      message: message.trim(),
    });

    // 2. Also attempt external email dispatch (FormSubmit)
    try {
      await fetch(`https://formsubmit.co/ajax/${DESTINATION_EMAIL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          _subject: `[مدير الحسابات الشامل] ${category}: ${subject.trim()}`,
          category,
          message: message.trim(),
          _replyto: email.trim(),
        }),
      });
    } catch (err) {
      console.warn('FormSubmit network notice:', err);
    }

    // 3. Callback if passed
    if (onSendMessage) {
      onSendMessage({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        category,
        message: message.trim(),
      });
    }

    setIsSending(false);
    setSubmittedMessage(saved);
    if (showFlash) {
      showFlash(`تم حفظ وإرسال رسالتك بنجاح إلى (${DESTINATION_EMAIL})! ✅`, 'success');
    }
  };

  const handleReset = () => {
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setSubmittedMessage(null);
  };

  return (
    <main className="wrap-narrow">
      <nav className="breadcrumb">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>{' '}
        › <span>تواصل معنا</span>
      </nav>

      {/* Hero Header */}
      <header style={{ textAlign: 'center', marginBottom: '24px' }}>
        <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent)' }}>
          📬 فريق الدعم والتواصل
        </span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '8px' }}>
          تواصل مع مدير الحسابات الشامل
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--muted)', maxWidth: '540px', margin: '6px auto 0', lineHeight: 1.6 }}>
          نسعد دائماً باستقبال اقتراحاتك، استفساراتك، والإبلاغ عن أي مشاكل أمنية أو تقنية على مدار الساعة.
        </p>
      </header>

      {/* Official Email Information Card */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, var(--card) 0%, rgba(56, 189, 248, 0.08) 100%)',
          border: '1px solid var(--accent)',
          borderRadius: '12px',
          padding: '18px 20px',
          marginBottom: '24px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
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
              ⚡ يتم فحص الرسائل والرد عليها في أقرب وقت ممكن
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleCopyEmail}
              title="نسخ عنوان البريد إلى الحافظة"
            >
              {copiedEmail ? 'تم النسخ ✓' : '📋 نسخ البريد'}
            </button>
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${DESTINATION_EMAIL}`}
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

      {/* Main Form or Success Screen */}
      <div className="card">
        {submittedMessage ? (
          <div>
            <div className="alert alert-success" style={{ marginBottom: '20px', padding: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontSize: '24px' }}>✅</span>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#065f46' }}>
                    تم إرسال رسالتك وتوثيقها بنجاح!
                  </h3>
                  <span style={{ fontSize: '12px', color: '#047857' }}>
                    رقم الإشارة: {submittedMessage.id} · {new Date(submittedMessage.createdAt).toLocaleString('ar-EG')}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: '13px', lineHeight: 1.7, marginTop: '8px' }}>
                تم تسجيل رسالتك بنجاح في صندوق الرسائل وسيصل إشعار إلى البريد الرسمي (<strong>{DESTINATION_EMAIL}</strong>). سنقوم بالرد عليك على بريدك: <strong>{submittedMessage.email}</strong>.
              </p>
            </div>

            {/* Quick action buttons on success */}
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
                خيارات تسريع التواصل المباشر:
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-info btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  🚀 فتح في بريد Gmail لإرسال نسخة إضافية بضغطة زر
                </a>
                <a
                  href={mailtoUrl}
                  className="btn btn-ghost btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  ✉️ فتح تطبيق البريد بجهازك (Outlook / Apple Mail)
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
            <div className="fgrid">
              <div className="fg">
                <label htmlFor="contact-name">الاسم الكريم *</label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="مثال: محمد أحمد"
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
                {isSending ? (
                  <span>⏳ جارٍ التوثيق والإرسال إلى {DESTINATION_EMAIL}...</span>
                ) : (
                  <span>🚀 إرسال الرسالة إلى {DESTINATION_EMAIL}</span>
                )}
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

      {/* Sent Messages History Drawer / Section */}
      {myMessages.length > 0 && (
        <div className="card" style={{ marginTop: '20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: 'pointer',
            }}
            onClick={() => setShowHistory(!showHistory)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>📂</span>
              <span style={{ fontWeight: 700, color: 'var(--heading)' }}>
                سجل رسائل هذا الجهاز ({myMessages.length})
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm">
              {showHistory ? 'إخفاء ▲' : 'عرض السجل ▼'}
            </button>
          </div>

          {showHistory && (
            <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {myMessages.map(msg => (
                <div
                  key={msg.id}
                  style={{
                    background: 'var(--ibg)',
                    border: '1px solid var(--ibr)',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    fontSize: '13px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <strong style={{ color: 'var(--heading)' }}>{msg.subject}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                      {new Date(msg.createdAt).toLocaleDateString('ar-EG')}
                    </span>
                  </div>
                  <div style={{ color: 'var(--muted)', fontSize: '12px', marginBottom: '4px' }}>
                    من: {msg.name} ({msg.email}) {msg.category && `· القسم: ${msg.category}`}
                  </div>
                  <p style={{ color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.5, margin: 0 }}>
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
};
