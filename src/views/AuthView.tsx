import React, { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { ViewState } from '../types';
import { calculatePasswordStrength } from '../utils/crypto';
import {
  PasswordGeneratorUtility,
  cleanStrengthLabel,
  getStrengthAccent,
} from '../components/PasswordGeneratorUtility';

interface AuthViewProps {
  onLogin: (username: string, password: string) => Promise<{ success: boolean; message: string }>;
  onRegister: (username: string, password: string, email?: string) => Promise<{ success: boolean; message: string }>;
  onNavigate: (view: ViewState) => void;
  initialTab?: 'login' | 'register';
}

export const AuthView: React.FC<AuthViewProps> = ({
  onLogin,
  onRegister,
  onNavigate,
  initialTab = 'login',
}) => {
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  const [regUser, setRegUser] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const [activeTab, setActiveTab] = useState<'login' | 'register'>(initialTab);
  const [loading, setLoading] = useState(false);

  const regStrength = calculatePasswordStrength(regPass);
  const regStrengthLabel = cleanStrengthLabel(regStrength.label);
  const regStrengthColor = getStrengthAccent(regStrength.score, regStrength.color);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUser.trim() || !loginPass) return;
    setLoading(true);
    await onLogin(loginUser.trim(), loginPass);
    setLoading(false);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regUser.trim() || !regPass) return;
    setLoading(true);
    const res = await onRegister(regUser.trim(), regPass, regEmail.trim());
    setLoading(false);
    if (res.success) {
      setLoginUser(regUser.trim());
      setRegPass('');
      setActiveTab('login');
    }
  };

  return (
    <main className="wrap-narrow" style={{ maxWidth: '480px' }}>
      <header style={{ textAlign: 'center', margin: '12px 0 24px' }}>
        <h1 style={{ fontSize: '24px', color: 'var(--heading)', fontWeight: 700, marginBottom: '6px' }}>
          {activeTab === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
          {activeTab === 'login'
            ? 'ادخل إلى خزنتك المشفرة على الخادم.'
            : 'أنشئ حساباً جديداً لإدارة كلمات المرور بأمان.'}
        </p>
      </header>

      <div className="segmented-tabs" role="tablist" aria-label="خيارات الحساب">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'login'}
          className={`segmented-tab${activeTab === 'login' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('login')}
        >
          تسجيل الدخول
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'register'}
          className={`segmented-tab${activeTab === 'register' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('register')}
        >
          إنشاء حساب جديد
        </button>
      </div>

      {activeTab === 'login' ? (
        <article className="card" id="login-section">
          <form onSubmit={handleLoginSubmit}>
            <div className="fg">
              <label htmlFor="li-username">اسم المستخدم</label>
              <input
                id="li-username"
                type="text"
                value={loginUser}
                onChange={e => setLoginUser(e.target.value)}
                placeholder="اسم المستخدم"
                autoComplete="username"
                required
              />
            </div>

            <div className="fg">
              <label htmlFor="li-pass">كلمة المرور الرئيسية</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  id="li-pass"
                  type={showLoginPass ? 'text' : 'password'}
                  value={loginPass}
                  onChange={e => setLoginPass(e.target.value)}
                  placeholder="كلمة المرور"
                  autoComplete="current-password"
                  required
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  className="nav-icon-btn"
                  style={{ width: '42px', height: 'auto' }}
                  onClick={() => setShowLoginPass(prev => !prev)}
                  aria-label={showLoginPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  title={showLoginPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showLoginPass ? (
                    <EyeOff size={16} strokeWidth={1.7} aria-hidden="true" />
                  ) : (
                    <Eye size={16} strokeWidth={1.7} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: '6px' }}
            >
              {loading ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول'}
            </button>
          </form>
        </article>
      ) : (
        <article className="card" id="register-section">
          <form onSubmit={handleRegisterSubmit}>
            <div className="fg">
              <label htmlFor="re-username">اسم المستخدم (3–32 حرفاً إنجليزياً أو رقماً بدون مسافات)</label>
              <input
                id="re-username"
                type="text"
                value={regUser}
                onChange={e => setRegUser(e.target.value)}
                placeholder="example_user"
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_.\-]{3,32}"
                autoComplete="username"
                required
              />
            </div>

            <div className="fg">
              <label htmlFor="re-email">البريد الإلكتروني (اختياري)</label>
              <input
                id="re-email"
                type="email"
                value={regEmail}
                onChange={e => setRegEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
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
                }}
              >
                <label htmlFor="re-pass" style={{ margin: 0 }}>
                  كلمة المرور الرئيسية (8 أحرف على الأقل)
                </label>
                {regPass && (
                  <span className="ui-strength-label" style={{ color: regStrengthColor }}>
                    <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
                    <span>{regStrengthLabel}</span>
                  </span>
                )}
              </div>
              <PasswordGeneratorUtility onApplyPassword={pwd => setRegPass(pwd)} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  id="re-pass"
                  type={showRegPass ? 'text' : 'password'}
                  value={regPass}
                  onChange={e => setRegPass(e.target.value)}
                  placeholder="كلمة مرور قوية لا تقل عن 8 أحرف"
                  minLength={8}
                  autoComplete="new-password"
                  required
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  className="nav-icon-btn"
                  style={{ width: '42px', height: 'auto' }}
                  onClick={() => setShowRegPass(prev => !prev)}
                  aria-label={showRegPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  title={showRegPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showRegPass ? (
                    <EyeOff size={16} strokeWidth={1.7} aria-hidden="true" />
                  ) : (
                    <Eye size={16} strokeWidth={1.7} aria-hidden="true" />
                  )}
                </button>
              </div>
              {regPass && (
                <div className="gen-strength-track" style={{ marginTop: '8px' }}>
                  <div
                    className="gen-strength-fill"
                    style={{
                      width: `${regStrength.percentage}%`,
                      backgroundColor: regStrengthColor,
                    }}
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: '6px' }}
            >
              {loading ? 'جارٍ إنشاء الحساب...' : 'إنشاء حساب'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: '14px', fontSize: '12px', color: 'var(--muted)' }}>
            بالتسجيل توافق على{' '}
            <button
              type="button"
              className="footer-note-link"
              onClick={() => onNavigate({ view: 'terms' })}
            >
              شروط الاستخدام
            </button>{' '}
            و{' '}
            <button
              type="button"
              className="footer-note-link"
              onClick={() => onNavigate({ view: 'privacy' })}
            >
              سياسة الخصوصية
            </button>
          </p>
        </article>
      )}
    </main>
  );
};
