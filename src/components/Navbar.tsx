import React from 'react';
import { Moon, Shield, Sun } from 'lucide-react';
import { User, ViewState } from '../types';

interface NavbarProps {
  currentUser: User | null;
  activeView: ViewState['view'];
  onNavigate: (view: ViewState) => void;
  isLightTheme: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  activeView,
  onNavigate,
  isLightTheme,
  onToggleTheme,
  onLogout,
}) => {
  const isAdmin = currentUser?.role === 'admin';

  return (
    <header className="site-nav" role="banner">
      <div className="nav-inner">
        <button
          type="button"
          className="nav-logo"
          onClick={() => onNavigate({ view: 'home' })}
        >
          <Shield size={18} strokeWidth={1.75} className="nav-logo-icon" aria-hidden="true" />
          <span>مدير الحسابات الشامل</span>
        </button>

        <nav className="nav-center hide-sm" aria-label="القائمة الرئيسية">
          <button
            type="button"
            className={`nav-link${activeView === 'blog' || activeView === 'article' ? ' is-active' : ''}`}
            onClick={() => onNavigate({ view: 'blog' })}
          >
            المدونة
          </button>
          <button
            type="button"
            className={`nav-link${activeView === 'extension' ? ' is-active' : ''}`}
            onClick={() => onNavigate({ view: 'extension' })}
          >
            إضافة المتصفح
          </button>
          <button
            type="button"
            className={`nav-link${activeView === 'contact' ? ' is-active' : ''}`}
            onClick={() => onNavigate({ view: 'contact' })}
          >
            تواصل معنا
          </button>
          {currentUser ? (
            <>
              <button
                type="button"
                className={`nav-link${activeView === 'settings' ? ' is-active' : ''}`}
                onClick={() => onNavigate({ view: 'settings' })}
              >
                الإعدادات
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className={`nav-link${activeView === 'admin' ? ' is-active' : ''}`}
                  onClick={() => onNavigate({ view: 'admin' })}
                >
                  المشرف
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className={`nav-link${activeView === 'about' ? ' is-active' : ''}`}
                onClick={() => onNavigate({ view: 'about' })}
              >
                عن الموقع
              </button>
              <button
                type="button"
                className={`nav-link${activeView === 'privacy' ? ' is-active' : ''}`}
                onClick={() => onNavigate({ view: 'privacy' })}
              >
                الخصوصية
              </button>
            </>
          )}
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            id="themeToggle"
            className="nav-icon-btn"
            title={isLightTheme ? 'الوضع الداكن' : 'الوضع الفاتح'}
            aria-label={isLightTheme ? 'التبديل إلى الوضع الداكن' : 'التبديل إلى الوضع الفاتح'}
            onClick={onToggleTheme}
          >
            {isLightTheme ? (
              <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          {currentUser ? (
            <button type="button" className="nav-logout" onClick={onLogout}>
              خروج
            </button>
          ) : (
            <button
              type="button"
              className="nav-cta"
              onClick={() => onNavigate({ view: 'auth', initialTab: 'login' })}
            >
              دخول / تسجيل
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
