import React, { useState, useEffect } from 'react';
import { Check, Eye, ShieldCheck } from 'lucide-react';
import { AppAccount, ViewState } from '../types';
import { calculatePasswordStrength } from '../utils/crypto';
import {
  cleanStrengthLabel,
  getStrengthAccent,
  PasswordGeneratorUtility,
} from '../components/PasswordGeneratorUtility';

interface EditViewProps {
  accountId: number;
  accounts: AppAccount[];
  onRevealPassword: (accountId: number) => Promise<string | null>;
  onUpdateAccount: (
    id: number,
    data: {
      appName?: string;
      appUsername?: string;
      email?: string;
      appUrl?: string;
      password?: string;
      remind6Months?: boolean;
    }
  ) => Promise<boolean>;
  onNavigate: (view: ViewState) => void;
}

export const EditView: React.FC<EditViewProps> = ({
  accountId,
  accounts,
  onRevealPassword,
  onUpdateAccount,
  onNavigate,
}) => {
  const account = accounts.find(a => a.id === accountId);

  const [appName, setAppName] = useState('');
  const [appUsername, setAppUsername] = useState('');
  const [email, setEmail] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [password, setPassword] = useState('');
  const [remind6Months, setRemind6Months] = useState(false);
  const [passwordLoaded, setPasswordLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (account) {
      setAppName(account.appName || '');
      setAppUsername(account.appUsername || '');
      setEmail(account.email || '');
      setAppUrl(account.appUrl || '');
      setRemind6Months(Boolean(account.remind6Months));
      setPassword('');
      setPasswordLoaded(false);
    }
  }, [account]);

  if (!account) {
    return (
      <main className="wrap-narrow" style={{ maxWidth: '520px' }}>
        <div className="card">
          <p style={{ color: 'var(--heading)', marginBottom: '14px' }}>
            الحساب غير موجود أو تم حذفه.
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate({ view: 'home' })}
          >
            العودة للرئيسية
          </button>
        </div>
      </main>
    );
  }

  const handleLoadCurrentPassword = async () => {
    const plain = await onRevealPassword(account.id);
    if (plain !== null) {
      setPassword(plain);
      setPasswordLoaded(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const payload: {
      appName?: string;
      appUsername?: string;
      email?: string;
      appUrl?: string;
      password?: string;
      remind6Months?: boolean;
    } = {
      appName: appName.trim(),
      appUsername: appUsername.trim(),
      email: email.trim(),
      appUrl: appUrl.trim(),
      remind6Months,
    };
    if (password.trim()) {
      payload.password = password;
    }
    const ok = await onUpdateAccount(accountId, payload);
    setIsSaving(false);
    if (ok) {
      onNavigate({ view: 'category', category: account.accountType });
    }
  };

  const strength = calculatePasswordStrength(password);
  const strengthLabel = cleanStrengthLabel(strength.label);
  const strengthColor = getStrengthAccent(strength.score, strength.color);

  const categoryLabel =
    account.accountType === 'تطبيق'
      ? 'التطبيقات'
      : account.accountType === 'بريد'
      ? 'البريد'
      : 'المواقع';

  return (
    <main className="wrap-narrow" style={{ maxWidth: '540px' }}>
      <nav className="breadcrumb" aria-label="مسار التنقل">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'category', category: account.accountType })}
        >
          {categoryLabel}
        </button>
        <span aria-hidden="true">/</span>
        <span>تعديل</span>
      </nav>

      <div className="card">
        <h1 className="card-title">تعديل بيانات الحساب</h1>

        <form onSubmit={handleSubmit}>
          {account.accountType !== 'بريد' ? (
            <>
              <div className="fg">
                <label>اسم التطبيق / الموقع</label>
                <input
                  type="text"
                  value={appName}
                  onChange={e => setAppName(e.target.value)}
                  required
                />
              </div>
              <div className="fg">
                <label>البريد الإلكتروني</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <div className="fg">
                <label>اسم المستخدم</label>
                <input
                  type="text"
                  value={appUsername}
                  onChange={e => setAppUsername(e.target.value)}
                />
              </div>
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
            </>
          ) : (
            <div className="fg">
              <label>البريد الإلكتروني</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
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
                flexWrap: 'wrap',
              }}
            >
              <label style={{ margin: 0 }}>كلمة المرور الجديدة</label>
              {password && (
                <span className="ui-strength-label" style={{ color: strengthColor }}>
                  <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
                  <span>{strengthLabel}</span>
                </span>
              )}
            </div>
            <div className="input-action-row">
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="اتركه فارغاً للإبقاء على الحالية"
                autoComplete="new-password"
              />
              {!passwordLoaded && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLoadCurrentPassword}
                >
                  <Eye size={14} strokeWidth={1.7} aria-hidden="true" />
                  <span>جلب الحالية</span>
                </button>
              )}
            </div>
            {password && (
              <div className="gen-strength-track" style={{ marginTop: '6px' }}>
                <div
                  className="gen-strength-fill"
                  style={{ width: `${strength.percentage}%`, backgroundColor: strengthColor }}
                />
              </div>
            )}
          </div>

          <div style={{ margin: '6px 0 12px' }}>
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
              <span>تذكيري بتحديث كلمة المرور كل 6 أشهر</span>
            </label>
          </div>

          <PasswordGeneratorUtility onApplyPassword={pwd => setPassword(pwd)} />

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={isSaving}
            style={{ marginTop: '8px' }}
          >
            {isSaving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
          </button>
        </form>

        <button
          type="button"
          className="btn btn-ghost btn-block"
          style={{ marginTop: '10px' }}
          onClick={() => onNavigate({ view: 'category', category: account.accountType })}
        >
          إلغاء والعودة
        </button>
      </div>
    </main>
  );
};
