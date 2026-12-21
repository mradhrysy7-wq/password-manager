import React from 'react';
import { ViewState } from '../types';

interface FooterProps {
  onNavigate: (view: ViewState) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const year = 2026;

  return (
    <footer className="site-footer" role="contentinfo">
      <div className="footer-inner">
        <div className="footer-links">
          <button type="button" onClick={() => onNavigate({ view: 'home' })}>
            الرئيسية
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'blog' })}>
            المدونة
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'extension' })}>
            إضافة المتصفح
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'about' })}>
            عن الموقع
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'privacy' })}>
            سياسة الخصوصية
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'terms' })}>
            شروط الاستخدام
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'contact' })}>
            تواصل معنا
          </button>
        </div>
        <p>© {year} مدير الحسابات الشامل · جميع الحقوق محفوظة</p>
        <p className="footer-note">
          قد يستخدم الموقع Google AdSense في الصفحات العامة فقط لعرض إعلانات مخصصة.{' '}
          <button
            type="button"
            className="footer-note-link"
            onClick={() => onNavigate({ view: 'privacy' })}
          >
            سياسة الخصوصية
          </button>
        </p>
      </div>
    </footer>
  );
};
