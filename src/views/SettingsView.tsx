import React, { useState } from 'react';
import { Puzzle, ShieldCheck } from 'lucide-react';
import { AppAccount, User, ViewState } from '../types';
import { calculatePasswordStrength, checkPasswordAge } from '../utils/crypto';
import { cleanStrengthLabel, getStrengthAccent } from '../components/PasswordGeneratorUtility';

interface SettingsViewProps {
  currentUser: User;
  accounts: AppAccount[];
  onUpdateEmail: (email: string) => Promise<boolean>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  onDeleteAccount: () => Promise<void>;
  onNavigate: (view: ViewState) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  accounts,
  onUpdateEmail,
  onChangePassword,
  onDeleteAccount,
  onNavigate,
}) => {
  const [email, setEmail] = useState(currentUser.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingPass, setLoadingPass] = useState(false);
  const [passError, setPassError] = useState('');

  const strength = calculatePasswordStrength(newPassword);
  const strengthLabel = cleanStrengthLabel(strength.label);
  const strengthColor = getStrengthAccent(strength.score, strength.color);

  const oldAccountsCount = accounts.filter(a =>
    checkPasswordAge(a.passwordUpdatedAt || a.createdAt).isOlderThan6Months
  ).length;
  const remindersCount = accounts.filter(a => a.remind6Months).length;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingEmail(true);
    await onUpdateEmail(email.trim());
    setLoadingEmail(false);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (newPassword !== confirmPassword) {
      setPassError('كلمة المرور الجديدة وتأكيدها غير متطابقين.');
      return;
    }
    if (newPassword.length < 8) {
      setPassError('يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل.');
      return;
    }
    setLoadingPass(true);
    const ok = await onChangePassword(currentPassword, newPassword);
    setLoadingPass(false);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  return (
    <main className="wrap-narrow">
      <nav className="breadcrumb" aria-label="مسار التنقل">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>
        <span aria-hidden="true">/</span>
        <span>الإعدادات</span>
      </nav>

      <header style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--heading)', marginBottom: '4px' }}>
          الإعدادات وأمان الحساب
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
          إدارة بياناتك الشخصية، كلمة المرور الرئيسية، وإعدادات إضافة المتصفح.
        </p>
      </header>

      <section className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">ملخص صحة الخزينة</h2>
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-card-label">إجمالي الحسابات</div>
            <div className="stat-card-num">{accounts.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">تنبيه 6 أشهر</div>
            <div className="stat-card-num">{remindersCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">أقدم من 6 أشهر</div>
            <div
              className="stat-card-num"
              style={{ color: oldAccountsCount > 0 ? '#D97706' : '#10B981' }}
            >
              {oldAccountsCount}
            </div>
          </div>
        </div>
      </section>

      <section className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">بيانات الحساب</h2>
        <div className="fg">
          <label htmlFor="settings-username">اسم المستخدم</label>
          <input
            id="settings-username"
            type="text"
            value={currentUser.username}
            disabled
            style={{ opacity: 0.7 }}
          />
        </div>
        <form onSubmit={handleEmailSubmit}>
          <div className="fg" style={{ marginBottom: 0 }}>
            <label htmlFor="settings-email">البريد الإلكتروني</label>
            <div className="input-action-row">
              <input
                id="settings-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={loadingEmail}
              >
                {loadingEmail ? 'جارٍ الحفظ...' : 'حفظ'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">تغيير كلمة المرور الرئيسية</h2>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '14px' }}>
          تغيير كلمة المرور الرئيسية يلغي تلقائياً جميع رموز إضافة المتصفح السابقة.
        </p>
        {passError && (
          <div className="alert alert-error" style={{ marginBottom: '14px' }}>
            {passError}
          </div>
        )}
        <form onSubmit={handlePasswordSubmit}>
          <div className="fg">
            <label htmlFor="cur-pass">كلمة المرور الحالية</label>
            <input
              id="cur-pass"
              type="password"
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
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
              <label htmlFor="new-pass" style={{ margin: 0 }}>
                كلمة المرور الجديدة (8 أحرف على الأقل)
              </label>
              {newPassword && (
                <span className="ui-strength-label" style={{ color: strengthColor }}>
                  <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
                  <span>{strengthLabel}</span>
                </span>
              )}
            </div>
            <input
              id="new-pass"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              minLength={8}
              autoComplete="new-password"
              required
            />
            {newPassword && (
              <div className="gen-strength-track" style={{ marginTop: '6px' }}>
                <div
                  className="gen-strength-fill"
                  style={{ width: `${strength.percentage}%`, backgroundColor: strengthColor }}
                />
              </div>
            )}
          </div>
          <div className="fg">
            <label htmlFor="confirm-pass">تأكيد كلمة المرور الجديدة</label>
            <input
              id="confirm-pass"
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              minLength={8}
              autoComplete="new-password"
              required
            />
          </div>
          <button type="submit" className="btn btn-ghost btn-block" disabled={loadingPass}>
            {loadingPass ? 'جارٍ التحديث...' : 'تحديث كلمة المرور الرئيسية'}
          </button>
        </form>
      </section>

      <section className="card" style={{ marginBottom: '20px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '14px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0, flex: '1 1 240px' }}>
            <span className="feat-icon-wrap" style={{ marginTop: '2px' }}>
              <Puzzle size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--heading)', marginBottom: '4px' }}>
                إضافة المتصفح
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.6 }}>
                اربط متصفحك بمدير الحسابات الشامل لتفعيل التعبئة التلقائية والحفظ التلقائي لكلمات المرور.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate({ view: 'extension' })}
          >
            فتح صفحة الإضافة
          </button>
        </div>
      </section>

      <section className="card" style={{ borderColor: 'rgba(239, 68, 68, 0.3)' }}>
        <h2 className="card-title" style={{ color: '#F87171' }}>
          حذف الحساب
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.7, marginBottom: '16px' }}>
          حذف الحساب سيمسح جميع بياناتك وكلمات مرورك المخزنة نهائياً ولا يمكن التراجع عنه.
        </p>
        <button
          type="button"
          className="btn btn-danger btn-block"
          onClick={() => setShowConfirmDelete(true)}
        >
          حذف حسابي نهائياً
        </button>
      </section>

      {showConfirmDelete && (
        <div className="flat-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
          <div className="flat-modal-card">
            <h3 id="delete-account-title" style={{ color: '#F87171' }}>
              تأكيد حذف الحساب نهائياً
            </h3>
            <p>هل أنت متأكد من حذف حسابك وكل بياناتك نهائياً من الخادم؟</p>
            <div className="flat-modal-actions">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  setShowConfirmDelete(false);
                  await onDeleteAccount();
                }}
              >
                نعم، احذف حسابي وبياناتي
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowConfirmDelete(false)}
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
