# مدير الحسابات الشامل (Universal Password Manager)

تطبيق ويب عربي لإدارة كلمات المرور والحسابات الرقمية بمعمارية **خدمة موحّدة (Single Web Service)**:
- **الواجهة الأمامية (Frontend):** React + TypeScript + Vite + Tailwind CSS تُبنى داخل `./dist`.
- **الخادم الخلفي (Backend):** Flask (`app.py`) يقدم واجهة `/api/*` ويخدم ملفات `./dist` المبنية.
- **قاعدة البيانات والتشفير:** SQLite مع تشفير **Fernet** لكلمات المرور المحفوظة وتجزئة آمنة لكلمات المرور الرئيسية عبر Werkzeug.
- **الجلسات والإضافة:** كوكيز `HttpOnly` للويب (مهلة خمول 15 دقيقة) + رموز `Bearer` مؤقتة وقابلة للإلغاء لإضافة المتصفح في مجلد `extension/`.

## هيكل المشروع الرئيسي
```text
├── app.py                  # خادم Flask API وخدمة React SPA من ./dist
├── requirements.txt        # تبعيات Python المثبّتة بإصدارات محددة
├── render.yaml             # إعدادات النشر الموحدة على Render
├── Procfile                # أمر التشغيل للإنتاج عبر Gunicorn
├── .env.example            # قائمة متغيرات البيئة المطلوبة (بدون أسرار)
├── SECURITY.md             # سياسة الأمان وقائمة التحقق قبل الإنتاج
├── tests/
│   └── test_app.py         # اختبارات الوحدة والتكامل للخادم الخلفي
├── extension/              # إضافة المتصفح (Chrome / Edge / Brave)
├── public/
│   ├── extension/          # نسخة متزامنة لتحميل الإضافة كملف ZIP
│   ├── robots.txt
│   └── sitemap.xml
└── src/
    ├── App.tsx             # موجّه رشيق وإدارة الحالة العامة فقط
    ├── types.ts            # تعريفات TypeScript الموحدة مع الخادم
    ├── components/         # Navbar, Footer, AdUnit, PasswordGeneratorUtility
    ├── data/articles.ts    # مقالات المدونة
    ├── utils/              # api.ts, crypto.ts (Web Crypto فقط), storage.ts (theme فقط)
    └── views/              # جميع صفحات التطبيق
```

## متغيرات البيئة المطلوبة
انسخ `.env.example` إلى `.env` للتطوير المحلي، واضبط القيم التالية في Render للإنتاج:

| المتغير | الغرض |
| --- | --- |
| `APP_ENV` | `production` في الإنتاج (يُفعّل `Secure` cookies وHSTS ويشترط وجود المفاتيح) |
| `SECRET_KEY` | مفتاح توقيع الجلسات في Flask |
| `ENCRYPTION_KEY` | مفتاح **Fernet** لتشفير كلمات المرور المحفوظة (احتفظ بنسخة احتياطية آمنة منه) |
| `DATABASE_PATH` | مسار ملف SQLite (يفضّل قرص دائم في Render عند الاستخدام الإنتاجي) |
| `SITE_URL` | الرابط الرسمي للموقع (`https://password-manager-g47g.onrender.com`) |
| `ALLOWED_ORIGINS` | النطاقات المسموح لها بـ CORS بدون `*` |
| `CONTACT_EMAIL` | البريد الرسمي لاستلام إشعارات التواصل |
| `ADMIN_USERNAME` | (اختياري) اسم مستخدم المشرف الذي يُهيأ عند تشغيل الخادم |
| `ADMIN_PASSWORD` | (اختياري) كلمة مرور المشرف (8 أحرف على الأقل) |
| `ENABLE_FORMSUBMIT_RELAY` | `true` أو `false` لتفعيل إعادة توجيه رسائل التواصل عبر FormSubmit |

### توليد مفاتيح الإنتاج
```bash
python3 -c "import secrets; print('SECRET_KEY=' + secrets.token_hex(32))"
python3 -c "from cryptography.fernet import Fernet; print('ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
```

## التشغيل المحلي
### 1. تثبيت وتشغيل الخادم الخلفي (Flask)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python3 app.py
```

### 2. تثبيت وتشغيل الواجهة الأمامية (Vite مع Proxy إلى `/api`)
```bash
npm install
npm run dev
```

## البناء والاختبارات
```bash
# بناء واجهة الإنتاج
npm run build

# فحص TypeScript
npm run lint

# تشغيل اختبارات الخادم الخلفي
pip install -r requirements.txt
python3 -m unittest discover -s tests -v
```
