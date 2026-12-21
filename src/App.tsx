import React, { useCallback, useEffect, useState } from 'react';
import { AccountType, AppAccount, FlashMessage, User, ViewState } from './types';
import { api } from './utils/api';
import { getSavedTheme, purgeLegacyVaultStorage, saveTheme } from './utils/storage';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomeView } from './views/HomeView';
import { AuthView } from './views/AuthView';
import { CategoryView } from './views/CategoryView';
import { EditView } from './views/EditView';
import { SettingsView } from './views/SettingsView';
import { AdminView } from './views/AdminView';
import { BlogView } from './views/BlogView';
import { ArticleView } from './views/ArticleView';
import { AboutView } from './views/AboutView';
import { PrivacyView } from './views/PrivacyView';
import { TermsView } from './views/TermsView';
import { ContactView } from './views/ContactView';
import { ExtensionView } from './views/ExtensionView';

function pathToView(pathname: string): ViewState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/auth' || clean === '/login' || clean === '/register') {
    return { view: 'auth', initialTab: clean === '/register' ? 'register' : 'login' };
  }
  if (clean === '/blog') return { view: 'blog' };
  if (clean.startsWith('/article/')) {
    const slug = decodeURIComponent(clean.slice('/article/'.length));
    return slug ? { view: 'article', slug } : { view: 'blog' };
  }
  if (clean === '/about') return { view: 'about' };
  if (clean === '/privacy') return { view: 'privacy' };
  if (clean === '/terms') return { view: 'terms' };
  if (clean === '/contact') return { view: 'contact' };
  if (clean === '/extension') return { view: 'extension' };
  if (clean === '/settings') return { view: 'settings' };
  if (clean === '/admin') return { view: 'admin' };
  if (clean === '/category/apps') return { view: 'category', category: 'تطبيق' };
  if (clean === '/category/emails') return { view: 'category', category: 'بريد' };
  if (clean === '/category/sites') return { view: 'category', category: 'موقع' };
  return { view: 'home' };
}

function viewToPath(state: ViewState): string {
  switch (state.view) {
    case 'home':
      return '/';
    case 'auth':
      return state.initialTab === 'register' ? '/register' : '/auth';
    case 'blog':
      return '/blog';
    case 'article':
      return `/article/${encodeURIComponent(state.slug)}`;
    case 'about':
      return '/about';
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'contact':
      return '/contact';
    case 'extension':
      return '/extension';
    case 'settings':
      return '/settings';
    case 'admin':
      return '/admin';
    case 'category':
      if (state.category === 'تطبيق') return '/category/apps';
      if (state.category === 'بريد') return '/category/emails';
      return '/category/sites';
    case 'edit':
      return `/edit/${state.accountId}`;
  }
}

export function App() {
  const [viewState, setViewState] = useState<ViewState>(() => pathToView(window.location.pathname));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<AppAccount[]>([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => getSavedTheme() === 'light');
  const [flash, setFlash] = useState<FlashMessage | null>(null);

  const showFlash = useCallback((text: string, type: FlashMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setFlash({ id, type, text });
    window.setTimeout(() => {
      setFlash(prev => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  const navigate = useCallback((next: ViewState) => {
    setViewState(next);
    const nextPath = viewToPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    document.body.classList.toggle('light-theme', isLightTheme);
    saveTheme(isLightTheme ? 'light' : 'dark');
  }, [isLightTheme]);

  useEffect(() => {
    const onPopState = () => setViewState(pathToView(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadVault = useCallback(async () => {
    const res = await api.listAccounts();
    if (res.ok && res.data) {
      setAccounts(res.data.accounts || []);
    } else if (res.status === 401) {
      setCurrentUser(null);
      setAccounts([]);
    }
  }, []);

  useEffect(() => {
    purgeLegacyVaultStorage();
    let active = true;

    (async () => {
      const meRes = await api.me();
      if (!active) return;
      if (meRes.ok && meRes.data?.authenticated && meRes.data.user) {
        setCurrentUser(meRes.data.user);
        const accRes = await api.listAccounts();
        if (active && accRes.ok && accRes.data) {
          setAccounts(accRes.data.accounts || []);
        }
      } else {
        setCurrentUser(null);
        setAccounts([]);
      }
      setBootLoading(false);
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (username: string, password: string) => {
    const res = await api.login(username, password);
    if (!res.ok || !res.data?.user) {
      showFlash(res.error || 'فشل تسجيل الدخول.', 'error');
      return { success: false, message: res.error };
    }
    setCurrentUser(res.data.user);
    await loadVault();
    showFlash(res.data.message || 'تم تسجيل الدخول بنجاح.', 'success');
    navigate({ view: 'home' });
    return { success: true, message: res.data.message };
  };

  const handleRegister = async (username: string, password: string, email?: string) => {
    const res = await api.register(username, password, email);
    if (!res.ok) {
      showFlash(res.error || 'تعذر إنشاء الحساب.', 'error');
      return { success: false, message: res.error };
    }
    showFlash(res.data?.message || 'تم إنشاء الحساب بنجاح! يمكنك تسجيل الدخول الآن.', 'success');
    return { success: true, message: res.data?.message || '' };
  };

  const handleLogout = async () => {
    await api.logout();
    setCurrentUser(null);
    setAccounts([]);
    showFlash('تم تسجيل الخروج بنجاح.', 'info');
    navigate({ view: 'home' });
  };

  const handleAddAccount = async (payload: {
    accountType: AccountType;
    appName?: string;
    appUsername?: string;
    email?: string;
    appUrl?: string;
    password: string;
    remind6Months?: boolean;
  }): Promise<boolean> => {
    const res = await api.createAccount(payload);
    if (!res.ok || !res.data) {
      if (res.status === 401) {
        setCurrentUser(null);
        setAccounts([]);
        navigate({ view: 'auth', initialTab: 'login' });
      }
      showFlash(res.error || 'تعذر حفظ الحساب.', 'error');
      return false;
    }
    setAccounts(prev => [res.data!.account, ...prev]);
    showFlash(res.data.message || 'تم حفظ الحساب مشفراً بنجاح.', 'success');
    return true;
  };

  const handleUpdateAccount = async (
    id: number,
    payload: {
      appName?: string;
      appUsername?: string;
      email?: string;
      appUrl?: string;
      password?: string;
      remind6Months?: boolean;
    }
  ): Promise<boolean> => {
    const res = await api.updateAccount(id, payload);
    if (!res.ok || !res.data) {
      if (res.status === 401) {
        setCurrentUser(null);
        setAccounts([]);
        navigate({ view: 'auth', initialTab: 'login' });
      }
      showFlash(res.error || 'تعذر تحديث الحساب.', 'error');
      return false;
    }
    setAccounts(prev => prev.map(a => (a.id === id ? res.data!.account : a)));
    showFlash(res.data.message || 'تم تحديث بيانات الحساب بنجاح.', 'success');
    return true;
  };

  const handleRevealPassword = async (id: number): Promise<string | null> => {
    const res = await api.revealPassword(id);
    if (!res.ok || !res.data) {
      if (res.status === 401) {
        setCurrentUser(null);
        setAccounts([]);
        navigate({ view: 'auth', initialTab: 'login' });
      }
      showFlash(res.error || 'تعذر فك تشفير كلمة المرور.', 'error');
      return null;
    }
    return res.data.password;
  };

  const handleDeleteAccount = async (id: number): Promise<void> => {
    const res = await api.deleteAccount(id);
    if (!res.ok) {
      showFlash(res.error || 'تعذر حذف الحساب.', 'error');
      return;
    }
    setAccounts(prev => prev.filter(a => a.id !== id));
    showFlash(res.data?.message || 'تم حذف الحساب بنجاح.', 'success');
  };

  const handleUpdateEmail = async (email: string): Promise<boolean> => {
    const res = await api.updateProfile(email);
    if (!res.ok || !res.data?.user) {
      showFlash(res.error || 'تعذر تحديث البريد الإلكتروني.', 'error');
      return false;
    }
    setCurrentUser(res.data.user);
    showFlash(res.data.message || 'تم تحديث البريد الإلكتروني بنجاح.', 'success');
    return true;
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    const res = await api.changePassword(currentPassword, newPassword);
    if (!res.ok) {
      showFlash(res.error || 'تعذر تغيير كلمة المرور.', 'error');
      return false;
    }
    showFlash(res.data?.message || 'تم تغيير كلمة المرور وإلغاء رموز الإضافة القديمة.', 'success');
    return true;
  };

  const handleDeleteOwnAccount = async (): Promise<void> => {
    const res = await api.deleteOwnAccount();
    if (!res.ok) {
      showFlash(res.error || 'تعذر حذف الحساب.', 'error');
      return;
    }
    setCurrentUser(null);
    setAccounts([]);
    showFlash('تم حذف حسابك وجميع بياناتك نهائياً.', 'success');
    navigate({ view: 'home' });
  };

  const renderContent = () => {
    if (bootLoading) {
      return (
        <main className="wrap" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <p style={{ color: 'var(--muted)' }}>جارٍ التحقق من الجلسة...</p>
        </main>
      );
    }

    switch (viewState.view) {
      case 'home':
        return <HomeView currentUser={currentUser} accounts={accounts} onNavigate={navigate} />;
      case 'auth':
        if (currentUser) {
          return <HomeView currentUser={currentUser} accounts={accounts} onNavigate={navigate} />;
        }
        return (
          <AuthView
            onLogin={handleLogin}
            onRegister={handleRegister}
            onNavigate={navigate}
            initialTab={viewState.initialTab}
          />
        );
      case 'category':
        if (!currentUser) {
          return (
            <AuthView
              onLogin={handleLogin}
              onRegister={handleRegister}
              onNavigate={navigate}
              initialTab="login"
            />
          );
        }
        return (
          <CategoryView
            category={viewState.category}
            accounts={accounts}
            onAddAccount={handleAddAccount}
            onRevealPassword={handleRevealPassword}
            onDeleteAccount={handleDeleteAccount}
            onNavigate={navigate}
          />
        );
      case 'edit':
        if (!currentUser) {
          return (
            <AuthView
              onLogin={handleLogin}
              onRegister={handleRegister}
              onNavigate={navigate}
              initialTab="login"
            />
          );
        }
        return (
          <EditView
            accountId={viewState.accountId}
            accounts={accounts}
            onRevealPassword={handleRevealPassword}
            onUpdateAccount={handleUpdateAccount}
            onNavigate={navigate}
          />
        );
      case 'settings':
        if (!currentUser) {
          return (
            <AuthView
              onLogin={handleLogin}
              onRegister={handleRegister}
              onNavigate={navigate}
              initialTab="login"
            />
          );
        }
        return (
          <SettingsView
            currentUser={currentUser}
            accounts={accounts}
            onUpdateEmail={handleUpdateEmail}
            onChangePassword={handleChangePassword}
            onDeleteAccount={handleDeleteOwnAccount}
            onNavigate={navigate}
          />
        );
      case 'admin':
        return (
          <AdminView
            currentUser={currentUser}
            onNavigate={navigate}
            showFlash={showFlash}
          />
        );
      case 'blog':
        return <BlogView onNavigate={navigate} />;
      case 'article':
        return <ArticleView slug={viewState.slug} onNavigate={navigate} />;
      case 'about':
        return <AboutView onNavigate={navigate} />;
      case 'privacy':
        return <PrivacyView onNavigate={navigate} />;
      case 'terms':
        return <TermsView onNavigate={navigate} />;
      case 'contact':
        return <ContactView onNavigate={navigate} showFlash={showFlash} />;
      case 'extension':
        return (
          <ExtensionView
            currentUser={currentUser}
            accounts={accounts}
            onRevealPassword={handleRevealPassword}
            onAddAccount={handleAddAccount}
            onNavigateHome={() => navigate({ view: 'home' })}
            showFlash={showFlash}
          />
        );
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Navbar
        currentUser={currentUser}
        activeView={viewState.view}
        onNavigate={navigate}
        isLightTheme={isLightTheme}
        onToggleTheme={() => setIsLightTheme(prev => !prev)}
        onLogout={handleLogout}
      />

      {flash && (
        <div className="wrap" style={{ paddingBottom: 0, paddingTop: '14px' }}>
          <div className={`alert alert-${flash.type}`} role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span>{flash.text}</span>
            <button
              type="button"
              onClick={() => setFlash(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '16px' }}
              aria-label="إغلاق الإشعار"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div style={{ flex: 1 }}>{renderContent()}</div>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default App;
