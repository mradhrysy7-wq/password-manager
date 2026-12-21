import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Mail,
  Pencil,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { AccountType, AppAccount, ViewState } from '../types';
import { calculatePasswordStrength, checkPasswordAge } from '../utils/crypto';
import {
  cleanStrengthLabel,
  getStrengthAccent,
  PasswordGeneratorUtility,
} from '../components/PasswordGeneratorUtility';

interface CategoryViewProps {
  category: AccountType;
  accounts: AppAccount[];
  onAddAccount: (data: {
    accountType: AccountType;
    appName?: string;
    appUsername?: string;
    email?: string;
    appUrl?: string;
    password: string;
    remind6Months?: boolean;
  }) => Promise<boolean>;
  onRevealPassword: (accountId: number) => Promise<string | null>;
  onDeleteAccount: (accountId: number) => Promise<void>;
  onNavigate: (view: ViewState) => void;
}

export const CategoryView: React.FC<CategoryViewProps> = ({
  category,
  accounts,
  onAddAccount,
  onRevealPassword,
  onDeleteAccount,
  onNavigate,
}) => {
  const catNames: Record<AccountType, string> = {
    'تطبيق': 'التطبيقات والمنصات',
    'بريد': 'البريد الإلكتروني',
    'موقع': 'المواقع الإلكترونية',
  };
  const catName = catNames[category];

  const [appName, setAppName] = useState('');
  const [appUsername, setAppUsername] = useState('');
  const [email, setEmail] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [password, setPassword] = useState('');
  const [remind6Months, setRemind6Months] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, string>>({});
  const [loadingRevealId, setLoadingRevealId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteCandidateId, setDeleteCandidateId] = useState<number | null>(null);

  const filteredAccounts = accounts
    .filter(a => a.accountType === category)
    .filter(a => {
      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;
      return (
        a.appName.toLowerCase().includes(q) ||
        a.appUsername.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.appUrl.toLowerCase().includes(q)
      );
    });

  const handleTogglePassword = async (id: number) => {
    if (revealedPasswords[id] !== undefined) {
      setRevealedPasswords(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    setLoadingRevealId(id);
    const plain = await onRevealPassword(id);
    setLoadingRevealId(null);
    if (plain !== null) {
      setRevealedPasswords(prev => ({ ...prev, [id]: plain }));
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyPassword = async (id: number) => {
    const plain =
      revealedPasswords[id] !== undefined
        ? revealedPasswords[id]
        : await onRevealPassword(id);
    if (plain) {
      await handleCopyText(`pw-${id}`, plain);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setIsSubmitting(true);
    const ok = await onAddAccount({
      accountType: category,
      appName: appName.trim(),
      appUsername: appUsername.trim(),
      email: email.trim(),
      appUrl: appUrl.trim(),
      password,
      remind6Months,
    });
    setIsSubmitting(false);
    if (ok) {
      setAppName('');
      setAppUsername('');
      setEmail('');
      setAppUrl('');
      setPassword('');
    }
  };

  const passwordStrength = calculatePasswordStrength(password);
  const strengthLabel = cleanStrengthLabel(passwordStrength.label);
  const strengthColor = getStrengthAccent(passwordStrength.score, passwordStrength.color);

  const renderCategoryIcon = () => {
    if (category === 'تطبيق') return <Smartphone size={16} strokeWidth={1.6} aria-hidden="true" />;
    if (category === 'بريد') return <Mail size={16} strokeWidth={1.6} aria-hidden="true" />;
    return <Globe size={16} strokeWidth={1.6} aria-hidden="true" />;
  };

  return (
    <main className="wrap">
      <nav className="breadcrumb" aria-label="مسار التنقل">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>
        <span aria-hidden="true">/</span>
        <span>{catName}</span>
      </nav>

      <header style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--heading)', marginBottom: '4px' }}>
          {catName}
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
          إجمالي الحسابات المحفوظة في هذا القسم · {accounts.filter(a => a.accountType === category).length} حساب
        </p>
      </header>

      <section className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">إضافة حساب جديد</h2>
        <form onSubmit={handleSubmit}>
          <div className="fgrid">
            {category !== 'بريد' && (
              <div className="fg">
                <label>{category === 'تطبيق' ? 'اسم التطبيق / الخدمة' : 'اسم الموقع / الخدمة'}</label>
                <input
                  type="text"
                  value={appName}
                  onChange={e => setAppName(e.target.value)}
                  placeholder={category === 'تطبيق' ? 'مثال: Telegram' : 'مثال: GitHub'}
                  required
                />
              </div>
            )}

            <div className="fg">
              <label>البريد الإلكتروني</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="example@mail.com"
                required={category === 'بريد'}
              />
            </div>

            {category !== 'بريد' && (
              <div className="fg">
                <label>اسم المستخدم</label>
                <input
                  type="text"
                  value={appUsername}
                  onChange={e => setAppUsername(e.target.value)}
                  placeholder="اسم المستخدم"
                  required={category === 'تطبيق'}
                />
              </div>
            )}

            {category === 'موقع' && (
              <div className="fg">
                <label>رابط الموقع (اختياري)</label>
                <input
                  type="url"
                  value={appUrl}
                  onChange={e => setAppUrl(e.target.value)}
                  placeholder="https://example.com"
                  dir="ltr"
                />
              </div>
            )}

            <div className="fg">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px',
                  gap: '8px',
                }}
              >
                <label style={{ margin: 0 }}>كلمة المرور</label>
                {password && (
                  <span className="ui-strength-label" style={{ color: strengthColor }}>
                    <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
                    <span>{strengthLabel}</span>
                  </span>
                )}
              </div>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور أو ولّدها أدناه"
                required
                autoComplete="new-password"
              />
              {password && (
                <div className="gen-strength-track" style={{ marginTop: '6px' }}>
                  <div
                    className="gen-strength-fill"
                    style={{ width: `${passwordStrength.percentage}%`, backgroundColor: strengthColor }}
                  />
                </div>
              )}
            </div>
          </div>

          <div style={{ margin: '4px 0 12px' }}>
            <label className="ui-check-label">
              <input
                type="checkbox"
                className="ui-check-input"
                checked={remind6Months}
                onChange={e => setRemind6Months(e.target.checked)}
              />
              <span className="ui-check-box" aria-hidden="true">
                {remind6Months && <Check size={11} strokeWidth={2.2} />}
              </span>
              <span>تذكيري بمراجعة كلمة المرور بعد 6 أشهر</span>
            </label>
          </div>

          <PasswordGeneratorUtility onApplyPassword={pwd => setPassword(pwd)} />

          <button
            type="submit"
            className="btn btn-primary btn-block"
            style={{ marginTop: '8px' }}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'جارٍ التشفير والحفظ...' : 'حفظ الحساب'}
          </button>
        </form>
      </section>

      <section className="card">
        <div className="vault-toolbar">
          <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', margin: 0 }}>
            الحسابات المحفوظة ·{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
              {filteredAccounts.length}
            </span>
          </h2>
          <div className="vault-search-wrap">
            <Search size={15} strokeWidth={1.7} className="vault-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="vault-search-input"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="بحث في الحسابات..."
              aria-label="بحث في الحسابات"
            />
          </div>
        </div>

        <div className="vault-list">
          {filteredAccounts.length === 0 ? (
            <div className="vault-empty">
              لا توجد حسابات مطابقة بعد. أضف أول حساب من النموذج أعلاه.
            </div>
          ) : (
            filteredAccounts.map(acc => {
              const isRevealed = revealedPasswords[acc.id] !== undefined;
              const displayPass = isRevealed ? revealedPasswords[acc.id] : '••••••••••••';
              const ageInfo = checkPasswordAge(acc.passwordUpdatedAt || acc.createdAt);
              const primaryTitle = category === 'بريد' ? acc.email || 'بريد إلكتروني' : acc.appName || acc.email || 'حساب محفوظ';

              return (
                <article key={acc.id} className="vault-row">
                  <div className="vault-row-main">
                    <span className="vault-row-icon">{renderCategoryIcon()}</span>
                    <div className="vault-row-text">
                      <div className="vault-row-title">{primaryTitle}</div>
                      {category !== 'بريد' && acc.appUrl && (
                        <div className="vault-row-sub" dir="ltr" style={{ textAlign: 'right' }}>
                          {acc.appUrl.replace(/^https?:\/\//, '')}
                        </div>
                      )}
                      {acc.remind6Months && ageInfo.isOlderThan6Months && (
                        <div className="vault-row-note">
                          <AlertTriangle size={12} strokeWidth={1.8} aria-hidden="true" />
                          <span>مرّ أكثر من 6 أشهر على التحديث</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="vault-row-meta">
                    {acc.appUsername && (
                      <button
                        type="button"
                        className="vault-copy-inline"
                        onClick={() => handleCopyText(`user-${acc.id}`, acc.appUsername)}
                        title="نسخ اسم المستخدم"
                      >
                        <span className="vault-copy-text">{acc.appUsername}</span>
                        {copiedId === `user-${acc.id}` ? (
                          <Check size={12} strokeWidth={2} style={{ color: '#10B981', flexShrink: 0 }} aria-hidden="true" />
                        ) : (
                          <Copy size={12} strokeWidth={1.6} style={{ flexShrink: 0 }} aria-hidden="true" />
                        )}
                      </button>
                    )}
                    {acc.email && category !== 'بريد' && (
                      <button
                        type="button"
                        className="vault-copy-inline"
                        onClick={() => handleCopyText(`email-${acc.id}`, acc.email)}
                        title="نسخ البريد الإلكتروني"
                      >
                        <span className="vault-copy-text">{acc.email}</span>
                        {copiedId === `email-${acc.id}` ? (
                          <Check size={12} strokeWidth={2} style={{ color: '#10B981', flexShrink: 0 }} aria-hidden="true" />
                        ) : (
                          <Copy size={12} strokeWidth={1.6} style={{ flexShrink: 0 }} aria-hidden="true" />
                        )}
                      </button>
                    )}
                    {!acc.appUsername && category === 'بريد' && (
                      <button
                        type="button"
                        className="vault-copy-inline"
                        onClick={() => handleCopyText(`email-${acc.id}`, acc.email)}
                        title="نسخ البريد الإلكتروني"
                      >
                        <span className="vault-copy-text">نسخ البريد</span>
                        {copiedId === `email-${acc.id}` ? (
                          <Check size={12} strokeWidth={2} style={{ color: '#10B981', flexShrink: 0 }} aria-hidden="true" />
                        ) : (
                          <Copy size={12} strokeWidth={1.6} style={{ flexShrink: 0 }} aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="vault-row-password">
                    <span className="vault-pw-value" title={isRevealed ? displayPass : 'كلمة مرور مخفية'}>
                      {displayPass}
                    </span>
                    <button
                      type="button"
                      className="nav-icon-btn"
                      style={{ width: '32px', height: '32px' }}
                      onClick={() => handleTogglePassword(acc.id)}
                      disabled={loadingRevealId === acc.id}
                      aria-label={isRevealed ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      title={isRevealed ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {isRevealed ? (
                        <EyeOff size={14} strokeWidth={1.7} aria-hidden="true" />
                      ) : (
                        <Eye size={14} strokeWidth={1.7} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="nav-icon-btn"
                      style={{ width: '32px', height: '32px' }}
                      onClick={() => handleCopyPassword(acc.id)}
                      aria-label="نسخ كلمة المرور"
                      title="نسخ كلمة المرور"
                    >
                      {copiedId === `pw-${acc.id}` ? (
                        <Check size={14} strokeWidth={2} style={{ color: '#10B981' }} aria-hidden="true" />
                      ) : (
                        <Copy size={14} strokeWidth={1.7} aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="vault-row-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onNavigate({ view: 'edit', accountId: acc.id })}
                    >
                      <Pencil size={13} strokeWidth={1.7} aria-hidden="true" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteCandidateId(acc.id)}
                    >
                      <Trash2 size={13} strokeWidth={1.7} aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {deleteCandidateId !== null && (
        <div className="flat-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
          <div className="flat-modal-card">
            <h3 id="delete-modal-title">تأكيد الحذف</h3>
            <p>هل أنت متأكد من حذف هذا الحساب نهائياً؟ لا يمكن التراجع عن هذا الإجراء.</p>
            <div className="flat-modal-actions">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  const id = deleteCandidateId;
                  setDeleteCandidateId(null);
                  await onDeleteAccount(id);
                }}
              >
                نعم، احذف الحساب
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDeleteCandidateId(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
