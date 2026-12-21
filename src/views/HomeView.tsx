import React from 'react';
import {
  ArrowLeft,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Puzzle,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { User, ViewState, AppAccount } from '../types';
import { ARTICLES } from '../data/articles';
import { AdUnit } from '../components/AdUnit';
import { PasswordGeneratorUtility } from '../components/PasswordGeneratorUtility';

interface HomeViewProps {
  currentUser: User | null;
  accounts: AppAccount[];
  onNavigate: (view: ViewState) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  accounts,
  onNavigate,
}) => {
  const recentArticles = ARTICLES.slice(0, 3);

  // Logged-in dashboard: strictly NO AdUnit components inside authenticated vault area
  if (currentUser) {
    const appCount = accounts.filter(a => a.accountType === 'تطبيق').length;
    const emailCount = accounts.filter(a => a.accountType === 'بريد').length;
    const siteCount = accounts.filter(a => a.accountType === 'موقع').length;

    return (
      <main className="wrap">
        <header style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '24px', color: 'var(--heading)', fontWeight: 700, marginBottom: '4px' }}>
            مرحباً، {currentUser.username}
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--muted)' }}>
            اختر قسماً لإدارة حساباتك وكلمات مرورك المشفرة على الخادم.
          </p>
        </header>

        <div className="feat-grid-3" style={{ marginBottom: '24px' }}>
          <button
            type="button"
            className="feat-card feat-card-interactive"
            onClick={() => onNavigate({ view: 'category', category: 'تطبيق' })}
          >
            <span className="feat-icon-wrap">
              <Smartphone size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>التطبيقات والمنصات</h3>
            <p className="feat-count">إدارة حسابات التطبيقات · {appCount} حساب</p>
          </button>

          <button
            type="button"
            className="feat-card feat-card-interactive"
            onClick={() => onNavigate({ view: 'category', category: 'بريد' })}
          >
            <span className="feat-icon-wrap">
              <Mail size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>البريد الإلكتروني</h3>
            <p className="feat-count">إدارة جميع حسابات البريد · {emailCount} حساب</p>
          </button>

          <button
            type="button"
            className="feat-card feat-card-interactive"
            onClick={() => onNavigate({ view: 'category', category: 'موقع' })}
          >
            <span className="feat-icon-wrap">
              <Globe size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>المواقع الإلكترونية</h3>
            <p className="feat-count">إدارة حسابات المواقع والروابط · {siteCount} حساب</p>
          </button>
        </div>

        <div className="dashboard-strip">
          <div className="dashboard-strip-info">
            <span className="feat-icon-wrap" style={{ marginTop: '2px' }}>
              <Puzzle size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <div>
              <h2>إضافة المتصفح</h2>
              <p>اكتشاف حقول تسجيل الدخول وتعبئة وحفظ كلمات المرور تلقائياً مع ربط مشفر بالخادم.</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate({ view: 'extension' })}
          >
            إعداد الإضافة
          </button>
        </div>

        <section className="section-block">
          <div className="section-header">
            <h2>آخر مقالات الأمن الرقمي</h2>
            <button
              type="button"
              className="section-header-link"
              onClick={() => onNavigate({ view: 'blog' })}
            >
              <span>عرض جميع المقالات</span>
              <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div className="blog-grid">
            {recentArticles.map(art => (
              <button
                key={art.slug}
                type="button"
                className="blog-card"
                onClick={() => onNavigate({ view: 'article', slug: art.slug })}
              >
                <div className="blog-cat">
                  {art.cat} · {art.readTime}
                </div>
                <h2>{art.title}</h2>
                <p>{art.desc}</p>
                <span className="blog-link">
                  <span>اقرأ المقال</span>
                  <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  // Public guest homepage: merged hero + flat standalone generator matching reference
  return (
    <main className="wrap">
      <section className="home-top-grid" aria-label="الواجهة الرئيسية">
        <div className="hero-unified">
          <h1>كلمات مرورك، تحت سيطرتك الكاملة</h1>
          <p>
            منصة عربية موحّدة لتنظيم بيانات حساباتك وتشفير كلمات المرور على الخادم بخوارزمية Fernet، مع جلسات محمية وإضافة متصفح للتعبئة والحفظ التلقائي.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate({ view: 'auth', initialTab: 'register' })}
            >
              إنشاء حساب جديد
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onNavigate({ view: 'extension' })}
            >
              <Puzzle size={15} strokeWidth={1.7} aria-hidden="true" />
              <span>إضافة المتصفح</span>
            </button>
          </div>
        </div>

        <aside className="generator-panel" aria-labelledby="generator-title">
          <div className="generator-panel-kicker">أداة فورية</div>
          <h2 id="generator-title" className="generator-panel-title">
            مولّد كلمات المرور المستقل
          </h2>
          <PasswordGeneratorUtility embedded onApplyPassword={() => {}} />
          <p className="gen-note">
            يتم التوليد محلياً داخل متصفحك عبر Web Crypto API دون إرسال أي كلمة مرور إلى الخادم.
          </p>
          <AdUnit slot="generator-bottom" />
        </aside>
      </section>

      <section className="section-block" aria-labelledby="feat-title">
        <div className="section-header">
          <h2 id="feat-title">لماذا مدير الحسابات الشامل؟</h2>
        </div>
        <div className="feat-grid">
          <div className="feat-card">
            <span className="feat-icon-wrap">
              <Lock size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>تشفير خادمي قوي</h3>
            <p>تشفير Fernet بمفتاح محفوظ في متغيرات البيئة فقط.</p>
          </div>
          <div className="feat-card">
            <span className="feat-icon-wrap">
              <Puzzle size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>إضافة المتصفح</h3>
            <p>تعبئة وحفظ تلقائي لكلمات المرور مع رموز دخول منتهية الصلاحية.</p>
          </div>
          <div className="feat-card">
            <span className="feat-icon-wrap">
              <ShieldCheck size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>عزل تام للصلاحيات</h3>
            <p>كل مستخدم يصل لبياناته فقط، ولا يرى المشرف كلمات مرور المستخدمين.</p>
          </div>
          <div className="feat-card">
            <span className="feat-icon-wrap">
              <EyeOff size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h3>خزنة خالية من الإعلانات</h3>
            <p>جميع صفحات الدخول والخزنة والإعدادات والإدارة معزولة تماماً عن الإعلانات.</p>
          </div>
        </div>
      </section>

      <section className="section-block" aria-labelledby="blog-title">
        <div className="section-header">
          <h2 id="blog-title">مقالات الأمن الرقمي</h2>
          <button
            type="button"
            className="section-header-link"
            onClick={() => onNavigate({ view: 'blog' })}
          >
            <span>اقرأ جميع المقالات</span>
            <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="blog-grid">
          {recentArticles.map(art => (
            <button
              key={art.slug}
              type="button"
              className="blog-card"
              onClick={() => onNavigate({ view: 'article', slug: art.slug })}
            >
              <div className="blog-cat">
                {art.cat} · {art.readTime} · {art.date}
              </div>
              <h2>{art.title}</h2>
              <p>{art.desc}</p>
              <span className="blog-link">
                <span>اقرأ المقال</span>
                <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="faq-title">
        <h2 id="faq-title" className="card-title">
          الأسئلة الشائعة
        </h2>
        <div className="faq-list">
          <div className="faq-item">
            <h3>هل بياناتي آمنة ومفصولة عن المستخدمين الآخرين؟</h3>
            <p>
              نعم. كل استعلام في الخادم يتحقق من هوية صاحب الجلسة ويربط السجلات بـ <code>user_id</code> الخاص به فقط، ولا يملك المشرف أي مسار لقراءة أو فك تشفير كلمات مرور المستخدمين.
            </p>
          </div>
          <div className="faq-item">
            <h3>كيف تتم إدارة كلمات المرور الرئيسية؟</h3>
            <p>
              تُجزَّأ كلمات المرور الرئيسية باستخدام تجزئة آمنة على الخادم مع ملح عشوائي لكل مستخدم، ولا تُخزَّن أبداً كنص مكشوف أو داخل المتصفح.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
