import React from 'react';
import { ViewState } from '../types';

interface AboutViewProps {
  onNavigate: (view: ViewState) => void;
}

const CONTACT_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || 'mradhrysy7@gmail.com';

export const AboutView: React.FC<AboutViewProps> = ({ onNavigate }) => {
  return (
    <main className="wrap-narrow">
      <nav className="breadcrumb">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>{' '}
        › <span>عن الموقع</span>
      </nav>

      <article className="card">
        <h1 className="card-title">🛡️ عن مدير الحسابات الشامل</h1>
        <div className="article-body">
          <p>
            <strong>مدير الحسابات الشامل</strong> هو تطبيق ويب عربي لإدارة كلمات المرور والحسابات الرقمية في مكان واحد منظم وآمن. يعمل التطبيق بمعمارية موحّدة: واجهة React حديثة تخدمها واجهة خلفية بـ Flask وقاعدة بيانات SQLite مشفّرة.
          </p>

          <h2>🎯 رسالتنا</h2>
          <p>
            نؤمن بأن الأمن الرقمي حق أساسي لكل مستخدم. لذلك صمّمنا المنصة بواجهة واضحة ومباشرة دون تعقيدات أو تتبع سلوكي غير ضروري.
          </p>

          <h2>🔐 معايير الأمان المعتمدة</h2>
          <ul>
            <li>تشفير كلمات المرور المحفوظة على الخادم باستخدام <strong>Fernet (AES-128-CBC + HMAC-SHA256)</strong> مع مفتاح محفوظ في متغيرات البيئة فقط.</li>
            <li>تجزئة كلمات المرور الرئيسية لكل مستخدم باستخدام خوارزمية تجزئة آمنة مع ملح عشوائي فريد عبر <strong>Werkzeug Security</strong>.</li>
            <li>جلسات ويب محمية بكوكيز <strong>HttpOnly</strong> و<strong>SameSite=Lax</strong> (ومع <strong>Secure</strong> في الإنتاج) تنتهي تلقائياً بعد <strong>15 دقيقة</strong> من عدم النشاط.</li>
            <li>عزل صارم لكل مستخدم على مستوى استعلامات قاعدة البيانات، ولا يملك المشرف أي صلاحية لعرض أو فك تشفير كلمات مرور المستخدمين.</li>
            <li>إضافة متصفح تتصل عبر رموز Bearer مؤقتة تُلغى تلقائياً عند تغيير كلمة المرور الرئيسية.</li>
            <li>عزل تام للإعلانات بحيث لا تظهر مطلقاً داخل صفحات تسجيل الدخول أو الخزنة أو الإعدادات أو لوحة المشرف.</li>
          </ul>

          <h2>📧 تواصل معنا</h2>
          <p>
            لأي استفسار أو اقتراح أو إبلاغ عن ثغرة أمنية، يرجى التواصل عبر{' '}
            <button
              type="button"
              onClick={() => onNavigate({ view: 'contact' })}
              style={{ color: '#60a5fa', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              صفحة التواصل
            </button>
            {' أو مباشرة عبر البريد الإلكتروني: '}
            <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: '#60a5fa' }}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </div>
      </article>
    </main>
  );
};
