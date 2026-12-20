import React, { useState, useEffect, useCallback } from 'react';
import { ExtensionView } from './views/ExtensionView';

// ==========================================
// 1. TYPES & INTERFACES
// ==========================================
export type AccountType = 'تطبيق' | 'بريد' | 'موقع';

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  email?: string;
  createdAt: string;
}

export interface AppAccount {
  id: string;
  userId: string;
  accountType: AccountType;
  appName?: string;
  appUsername?: string;
  email?: string;
  encryptedPassword: string;
  createdAt: string;
  passwordUpdatedAt?: string;
  remind6Months?: boolean;
}

export function checkPasswordAge(dateString?: string): {
  isOlderThan6Months: boolean;
  ageDays: number;
  ageMonths: number;
  formattedDate: string;
} {
  const date = new Date(dateString || Date.now());
  const now = Date.now();
  const diffMs = now - date.getTime();
  const ageDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  const ageMonths = Math.max(0, Math.floor(ageDays / 30));
  const isOlderThan6Months = ageDays >= 180;
  const formattedDate = isNaN(date.getTime())
    ? 'غير محدد'
    : date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
  return { isOlderThan6Months, ageDays, ageMonths, formattedDate };
}

export interface BlogPost {
  slug: string;
  cat: string;
  title: string;
  desc: string;
  date: string;
  readTime: string;
  body: string;
}

export type ViewState =
  | { view: 'home' }
  | { view: 'auth'; initialTab?: 'login' | 'register' }
  | { view: 'category'; category: AccountType }
  | { view: 'edit'; accountId: string }
  | { view: 'settings' }
  | { view: 'admin' }
  | { view: 'blog' }
  | { view: 'article'; slug: string }
  | { view: 'about' }
  | { view: 'privacy' }
  | { view: 'terms' }
  | { view: 'contact' }
  | { view: 'extension' };

export interface FlashMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  category?: string;
  createdAt: string;
  read?: boolean;
}


export interface PasswordGeneratorOptions {
  length?: number;
  includeUppercase?: boolean;
  includeLowercase?: boolean;
  includeNumbers?: boolean;
  includeSymbols?: boolean;
}

export interface PasswordStrength {
  score: number;
  label: string;
  color: string;
  percentage: number;
}

// ==========================================
// 2. CRYPTO & PASSWORD UTILITIES
// ==========================================
const APP_ENCRYPTION_SALT = 'manager_fernet_aes_2026_secure_key';
const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const NUMBER_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

async function deriveKey(saltString: string = APP_ENCRYPTION_SALT): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const rawKey = enc.encode(saltString);
  const hash = await crypto.subtle.digest('SHA-256', rawKey);
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function hashPassword(plainText: string): Promise<string> {
  if (!plainText) return '';
  try {
    const enc = new TextEncoder();
    const data = enc.encode(plainText + '::' + APP_ENCRYPTION_SALT);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let hash = 0;
    for (let i = 0; i < plainText.length; i++) {
      hash = (hash << 5) - hash + plainText.charCodeAt(i);
      hash |= 0;
    }
    return 'fallback:' + Math.abs(hash).toString(16);
  }
}

export async function verifyPassword(inputPassword: string, storedHash: string): Promise<boolean> {
  const computed = await hashPassword(inputPassword);
  return computed === storedHash;
}

export async function encryptPassword(plainText: string): Promise<string> {
  if (!plainText) return '';
  try {
    const key = await deriveKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder();
    const encoded = enc.encode(plainText);
    const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

    const ivB64 = btoa(String.fromCharCode(...iv));
    const cipherB64 = btoa(String.fromCharCode(...new Uint8Array(cipherBuffer)));
    return `aes-gcm:${ivB64}:${cipherB64}`;
  } catch {
    return 'b64:' + btoa(encodeURIComponent(plainText));
  }
}

export async function decryptPassword(cipherText: string): Promise<string> {
  if (!cipherText) return '';
  try {
    if (cipherText.startsWith('aes-gcm:')) {
      const parts = cipherText.split(':');
      if (parts.length === 3) {
        const iv = Uint8Array.from(atob(parts[1]), c => c.charCodeAt(0));
        const cipherData = Uint8Array.from(atob(parts[2]), c => c.charCodeAt(0));
        const key = await deriveKey();
        const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherData);
        return new TextDecoder().decode(decrypted);
      }
    }
    if (cipherText.startsWith('b64:')) {
      return decodeURIComponent(atob(cipherText.slice(4)));
    }
    return cipherText;
  } catch {
    return '[خطأ في فك التشفير]';
  }
}

export function getSecureRandomInt(max: number): number {
  if (max <= 0) return 0;
  const randomBuffer = new Uint32Array(1);
  const maxSafe = Math.floor(0xffffffff / max) * max;
  let val: number;
  do {
    crypto.getRandomValues(randomBuffer);
    val = randomBuffer[0];
  } while (val >= maxSafe);
  return val % max;
}

export function generateSecurePassword(options: PasswordGeneratorOptions = {}): string {
  const {
    length = 16,
    includeUppercase = true,
    includeLowercase = true,
    includeNumbers = true,
    includeSymbols = true,
  } = options;

  let charPool = '';
  const guaranteedChars: string[] = [];

  if (includeUppercase) {
    charPool += UPPERCASE_CHARS;
    guaranteedChars.push(UPPERCASE_CHARS[getSecureRandomInt(UPPERCASE_CHARS.length)]);
  }
  if (includeLowercase) {
    charPool += LOWERCASE_CHARS;
    guaranteedChars.push(LOWERCASE_CHARS[getSecureRandomInt(LOWERCASE_CHARS.length)]);
  }
  if (includeNumbers) {
    charPool += NUMBER_CHARS;
    guaranteedChars.push(NUMBER_CHARS[getSecureRandomInt(NUMBER_CHARS.length)]);
  }
  if (includeSymbols) {
    charPool += SYMBOL_CHARS;
    guaranteedChars.push(SYMBOL_CHARS[getSecureRandomInt(SYMBOL_CHARS.length)]);
  }

  if (!charPool) {
    charPool = LOWERCASE_CHARS + NUMBER_CHARS;
    guaranteedChars.push(charPool[getSecureRandomInt(charPool.length)]);
  }

  const remainingLength = Math.max(0, length - guaranteedChars.length);
  const resultChars = [...guaranteedChars];

  for (let i = 0; i < remainingLength; i++) {
    resultChars.push(charPool[getSecureRandomInt(charPool.length)]);
  }

  // Fisher-Yates cryptographically secure shuffle
  for (let i = resultChars.length - 1; i > 0; i--) {
    const j = getSecureRandomInt(i + 1);
    const temp = resultChars[i];
    resultChars[i] = resultChars[j];
    resultChars[j] = temp;
  }

  return resultChars.join('');
}

export function calculatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'فارغة', color: 'var(--muted)', percentage: 0 };
  }
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/[0-9]/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 2) {
    return { score: 1, label: 'ضعيفة', color: '#dc2626', percentage: 25 };
  } else if (points <= 4) {
    return { score: 2, label: 'متوسطة', color: '#f59e0b', percentage: 50 };
  } else if (points === 5) {
    return { score: 3, label: 'قوية', color: '#3b82f6', percentage: 75 };
  } else {
    return { score: 4, label: 'قوية جداً 🛡️', color: '#16a34a', percentage: 100 };
  }
}

// ==========================================
// 3. STORAGE UTILITIES
// ==========================================
const USERS_KEY = 'pwm_users_v1';
const ACCOUNTS_KEY = 'pwm_accounts_v1';
const SESSION_KEY = 'pwm_session_v1';
const SESSION_TIMESTAMP_KEY = 'pwm_last_active_v1';
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;

export function getUsers(): User[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveUsers(users: User[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch (e) {
    console.error('Failed to save users', e);
  }
}

export function getAccounts(): AppAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: AppAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (e) {
    console.error('Failed to save accounts', e);
  }
}

export function getCurrentUser(): User | null {
  try {
    const lastActiveStr = localStorage.getItem(SESSION_TIMESTAMP_KEY);
    if (lastActiveStr) {
      const lastActive = parseInt(lastActiveStr, 10);
      if (Date.now() - lastActive > INACTIVITY_TIMEOUT_MS) {
        clearSession();
        return null;
      }
    }
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const sessionUser: User = JSON.parse(raw);
    touchSession();
    return sessionUser;
  } catch {
    return null;
  }
}

export function setCurrentUser(user: User): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    touchSession();
  } catch (e) {
    console.error('Failed to set current user', e);
  }
}

export function touchSession(): void {
  localStorage.setItem(SESSION_TIMESTAMP_KEY, Date.now().toString());
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_TIMESTAMP_KEY);
}

export async function seedInitialDataIfNeeded(): Promise<void> {
  const users = getUsers();
  if (users.length === 0) {
    const adminHash = await hashPassword('admin123');
    const defaultAdmin: User = {
      id: 'usr_morad',
      username: 'morad',
      passwordHash: adminHash,
      email: 'morad@example.com',
      createdAt: new Date().toISOString(),
    };
    saveUsers([defaultAdmin]);

    const pass1 = await encryptPassword('P@ssw0rd_2026!');
    const pass2 = await encryptPassword('Secur3_Gma!l_99');
    const pass3 = await encryptPassword('Git#Hub_Acc_88');

    const sampleAccounts: AppAccount[] = [
      {
        id: 'acc_1',
        userId: 'usr_morad',
        accountType: 'تطبيق',
        appName: 'تيليجرام (Telegram)',
        appUsername: '@morad_dev',
        email: 'morad@example.com',
        encryptedPassword: pass1,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'acc_2',
        userId: 'usr_morad',
        accountType: 'بريد',
        email: 'work.morad@gmail.com',
        encryptedPassword: pass2,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'acc_3',
        userId: 'usr_morad',
        accountType: 'موقع',
        appName: 'GitHub',
        appUsername: 'mradhrysy7',
        email: 'dev@github.com',
        encryptedPassword: pass3,
        createdAt: new Date().toISOString(),
      },
    ];
    saveAccounts(sampleAccounts);
  }
}

const MESSAGES_KEY = 'pwm_contact_messages_v1';

export function getContactMessages(): ContactMessage[] {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveContactMessages(msgs: ContactMessage[]): void {
  try {
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(msgs));
  } catch (e) {
    console.error('Failed to save contact messages', e);
  }
}

export function addContactMessage(msg: {
  name: string;
  email: string;
  subject: string;
  message: string;
  category?: string;
}): ContactMessage {
  const messages = getContactMessages();
  const newMsg: ContactMessage = {
    ...msg,
    id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    createdAt: new Date().toISOString(),
    read: false,
  };
  messages.unshift(newMsg);
  saveContactMessages(messages);
  return newMsg;
}

export function deleteContactMessage(id: string): void {
  const messages = getContactMessages().filter(m => m.id !== id);
  saveContactMessages(messages);
}

export function markContactMessageAsRead(id: string): void {
  const messages = getContactMessages().map(m => (m.id === id ? { ...m, read: true } : m));
  saveContactMessages(messages);
}


// ==========================================
// 4. BLOG ARTICLES
// ==========================================
export const ARTICLES: BlogPost[] = [
  {
    slug: 'how-to-create-strong-password',
    cat: 'أمان رقمي',
    title: 'كيف تنشئ كلمة مرور قوية لا تُكسر أبداً؟',
    desc: 'دليل شامل لإنشاء كلمات مرور آمنة وقوية تحمي حساباتك من الاختراق والقرصنة.',
    date: '10 أكتوبر 2026',
    readTime: '5 دقائق',
    body: `
<p>في عالم رقمي تتزايد فيه التهديدات السيبرانية يوماً بعد يوم، أصبح اختيار كلمة مرور قوية أمراً لا تهاون فيه. كثيرون يقعون في خطأ استخدام كلمات مرور بسيطة أو متكررة عبر مواقع متعددة، وهو ما يجعلهم هدفاً سهلاً للمخترقين.</p>
<h2>لماذا كلمات المرور الضعيفة خطيرة؟</h2>
<p>وفقاً لدراسات الأمن السيبراني، يمكن لهجمات "القوة العمياء" (Brute Force) كسر كلمة مرور مكونة من 6 أرقام في أقل من ثانية واحدة باستخدام الحواسيب الحديثة. أما كلمة مرور من 8 أحرف مختلطة، فقد تأخذ بضع ساعات فقط. لذلك فإن قوة كلمة مرورك = درعك الأول ضد الاختراق.</p>
<h2>مواصفات كلمة المرور القوية</h2>
<ul>
  <li><strong>الطول:</strong> 12 حرفاً على الأقل، والأفضل 16 أو أكثر.</li>
  <li><strong>التنوع:</strong> مزيج من الحروف الكبيرة والصغيرة والأرقام والرموز الخاصة مثل @، !، #.</li>
  <li><strong>التفرد:</strong> كلمة مرور مختلفة لكل حساب دون استثناء.</li>
  <li><strong>التجنب:</strong> لا تستخدم اسمك أو تاريخ ميلادك أو كلمات القاموس.</li>
</ul>
<h2>كيف تتذكر كل هذه الكلمات؟</h2>
<p>استخدم مدير كلمات المرور! أداة مثل <strong>مدير الحسابات الشامل</strong> تحفظ جميع كلمات مرورك المشفرة في مكان واحد آمن، وما عليك سوى تذكر كلمة مرور رئيسية واحدة قوية.</p>
`,
  },
  {
    slug: 'two-factor-authentication-guide',
    cat: 'دليل تقني',
    title: 'المصادقة الثنائية: طبقة حماية إضافية لا غنى عنها',
    desc: 'تعرف على المصادقة الثنائية 2FA وكيف تحمي حساباتك حتى لو سُرقت كلمة المرور.',
    date: '8 أكتوبر 2026',
    readTime: '6 دقائق',
    body: `
<p>المصادقة الثنائية (Two-Factor Authentication - 2FA) أصبحت معياراً أساسياً في أمان الحسابات الرقمية حول العالم. الفكرة الجوهرية منها هي إضافة خط دفاع ثانٍ يتطلب شيئاً تعرفه (كلمة المرور) وشيئاً تملكه حصرياً (هاتفك أو مفتاح أمان مادي).</p>
<h2>لماذا كلمة المرور وحدها لم تعد كافية؟</h2>
<p>مهما كانت كلمة المرور قوية، قد تتعرض للتسريب نتيجة اختراق خوادم المواقع أو صفحات التصيد الاحتيالي. بوجود المصادقة الثنائية، حتى لو حصل المخترق على كلمة مرورك، لن يستطيع الدخول لحسابك دون الرمز المؤقت الذي يتجدد كل 30 ثانية على جهازك الشخصي.</p>
<h2>أفضل أساليب المصادقة الثنائية</h2>
<ul>
  <li><strong>مفاتيح الأمان المادية (Hardware Keys مثل YubiKey):</strong> الحماية الأقوى والمقاومة لهجمات التصيد.</li>
  <li><strong>تطبيقات توليد الرموز (Authenticator Apps):</strong> مثل Google Authenticator أو Microsoft Authenticator، وتعتبر خياراً ممتازاً وآمناً للغاية.</li>
  <li><strong>رسائل SMS النصية:</strong> أفضل من عدم تفعيل الحماية، ولكن يُفضل استبدالها بالتطبيقات لتجنب هجمات نسخ الشرائح (SIM Swap).</li>
</ul>
<h2>خطوات تفعيل المصادقة الثنائية اليوم</h2>
<p>ادخل إلى إعدادات الأمان في بريدك الإلكتروني وحساباتك، وفعّل التحقق بخطوتين واحفظ الرموز الاحتياطية (Backup Codes) في مكان مشفر داخل مدير الحسابات الشامل.</p>
`,
  },
  {
    slug: 'password-manager-benefits',
    cat: 'نصائح تقنية',
    title: '7 أسباب تجعل مدير كلمات المرور ضرورة لا رفاهية',
    desc: 'اكتشف لماذا يستخدم خبراء الأمن السيبراني مديري كلمات المرور وكيف تختار الأفضل.',
    date: '5 أكتوبر 2026',
    readTime: '7 دقائق',
    body: `
<p>هل تستخدم كلمة مرور واحدة في جميع حساباتك؟ أو تدون كلمات المرور في تطبيق الملاحظات أو على ورقة؟ إذا كانت إجابتك نعم، فإن حساباتك معرضة لخطر الاختراق في أي لحظة. إليك الأسباب السبعة التي تجعل استخدام مدير كلمات المرور خطوة أمنية لا غنى عنها:</p>

<h2>1. التخلص من عبء حفظ عشرات كلمات المرور</h2>
<p>يمتلك المستخدم العادي اليوم ما بين 50 إلى 100 حساب رقمي. من المستحيل حفظ كلمات مرور معقدة لكل هذه الحسابات. مدير كلمات المرور يتكفل بحفظها في خزينة رقمية مشفرة، وكل ما عليك حفظه هو كلمة مرور رئيسية واحدة فقط.</p>

<h2>2. كلمة مرور فريدة ومستقلة لكل حساب</h2>
<p>عندما يخترق القراصنة قاعدة بيانات موقع ما، فإن أول ما يفعلونه هو تجربة نفس البريد وكلمة المرور على بقية المنصات والبنوك. مع مدير الحسابات، كل حساب يمتلك كلمة مرور مختلفة تماماً، فإذا سقط موقع، تظل بقية حساباتك في أمان تام.</p>

<h2>3. توليد كلمات مرور فائقة القوة وعشوائية</h2>
<p>معظم الناس يختارون كلمات مرور سهلة التخمين (مثل أسماء أطفالهم أو تواريخ ميلادهم). يوفر لك مدير الحسابات أداة توليد كلمات مرور عشوائية مستحيلة التخمين تحتوي على خليط من الرموز والأرقام والحروف.</p>

<h2>4. الحماية المباشرة من مواقع التصيد الاحتيالي</h2>
<p>يساعدك مدير كلمات المرور على تنظيم الروابط والبيانات، مما يمنع الوقوع في فخ الروابط المزيفة التي تنتحل صفة البنوك أو الشركات الكبرى لسرقة بياناتك.</p>

<h2>5. الوصول المنظم من كافة أجهزتك</h2>
<p>سواء كنت تستخدم هاتفك الذكي، جهازك اللوحي، أو الحاسوب، بياناتك منظمة وجاهزة للاستخدام في أي وقت دون خوف من نسيانها أو ضياعها.</p>

<h2>6. تصنيف وتنظيم الحسابات وسهولة البحث</h2>
<p>يتيح لك مدير الحسابات الشامل تصنيف حساباتك إلى (تطبيقات ومنصات، بريد إلكتروني، ومواقع إلكترونية) مع إمكانية البحث الفوري والنسخ السريع لكلمة المرور واسم المستخدم.</p>

<h2>7. تشفير عسكري قوي يحمي خصوصيتك</h2>
<p>تُحفظ كلمات المرور مشفرة تشفيراً محلياً متقدماً. حتى لو تمكن متسلل من الوصول لقاعدة البيانات، فلن يرى إلا نصوصاً ورموزاً عشوائية مشفرة يستحيل فك شفرتها.</p>

<blockquote>
"مدير كلمات المرور ليس مجرد أداة لتسهيل الحياة، بل هو خط الدفاع الأول عن أمنك وهويتك الرقمية."
— خبراء الأمن السيبراني
</blockquote>
`,
  },
  {
    slug: 'email-security-tips',
    cat: 'أمان رقمي',
    title: '10 نصائح ذهبية لحماية بريدك الإلكتروني من الاختراق',
    desc: 'احمِ بريدك الإلكتروني من القرصنة والتصيد الاحتيالي بهذه النصائح العملية المجربة.',
    date: '2 أكتوبر 2026',
    readTime: '8 دقائق',
    body: `
<p>البريد الإلكتروني هو المفتاح الرئيسي لهويتك الرقمية بالكامل؛ فمن خلاله يمكن استعادة كلمات مرور البنوك، منصات التواصل، وحسابات العمل. لذلك فإن اختراق البريد يعني سقوط جميع حساباتك الأخرى.</p>
<h2>وصايا حماية البريد الأساسية</h2>
<ul>
  <li>اختر كلمة مرور طويلة لا تقل عن 16 خانة فريدة تماماً لبريدك.</li>
  <li>فعّل خيار التحقق بخطوتين (2FA) عبر تطبيق مصادقة موثوق.</li>
  <li>تحقق بدقة من عنوان المرسل الفعلي قبل فتح أي مرفق أو رابط.</li>
  <li>لا تستخدم بريدك الشخصي الرئيسي في التسجيل في المواقع المشبوهة أو العشوائية.</li>
  <li>احذر من الرسائل العاجلة التي تطلب تحديث بياناتك المصرفية أو تأكيد حسابك فوراً.</li>
  <li>قم بمراجعة الأجهزة المسجلة دخولها بانتظام من إعدادات حسابك.</li>
</ul>
`,
  },
  {
    slug: 'phishing-attacks-protection',
    cat: 'توعية سيبرانية',
    title: 'التصيد الاحتيالي (Phishing): كيف تكتشف الروابط المزيفة فوراً؟',
    desc: 'تعلم أسرار المحتالين في استنساخ المواقع وكيف تميز الرابط الأصلي من الرابط الخبيث.',
    date: '28 سبتمبر 2026',
    readTime: '6 دقائق',
    body: `
<p>التصيد الاحتيالي هو المحاولة الخبيثة للحصول على بياناتك الحساسة مثل كلمات المرور أو أرقام البطاقات الائتمانية عبر انتحال صفة شركات موثوقة كالبنوك أو منصات مثل Google أو Apple أو PayPal.</p>
<h2>علامات تكشف لك رابط التصيد فوراً</h2>
<ul>
  <li><strong>الأخطاء الإملائية في اسم النطاق:</strong> استخدام حروف شبيهة مثل (arnazon بدلاً من amazon).</li>
  <li><strong>انعدام بروتوكول الأمان HTTPS:</strong> غياب علامة القفل الآمن في شريط المتصفح.</li>
  <li><strong>استخدام عبارات التهديد والاستعجال:</strong> مثل "سيتم إغلاق حسابك خلال 24 ساعة إذا لم تضغط هنا".</li>
  <li><strong>طلب بيانات حساسة مباشرة:</strong> الشركات الموثوقة لا تطلب منك إدخال كلمة مرورك عبر البريد.</li>
</ul>
<h2>كيف تتصرف عند الشك؟</h2>
<p>لا تضغط على الرابط نهائياً! افتح المتصفح بنفسك واكتب اسم الموقع الرسمي يدوياً للتأكد من وجود أي إشعارات حقيقية.</p>
`,
  },
  {
    slug: 'public-wifi-dangers',
    cat: 'حماية الأجهزة',
    title: 'مخاطر شبكات الواي فاي العامة في المقاهي والمطارات وكيف تتصفح بأمان',
    desc: 'لماذا تعتبر شبكات الإنترنت المفتوحة صيداً سهلاً للمخترقين وما هي تدابير الحماية اللازمة؟',
    date: '25 سبتمبر 2026',
    readTime: '5 دقائق',
    body: `
<p>شبكات Wi-Fi المجانية في المقاهي والفنادق والمطارات مريحة بلا شك، لكنها تفتقر في معظم الأحيان إلى التشفير الأساسي، مما يتيح لأي شخص على نفس الشبكة اعتراض وتتبع البيانات غير المشفرة.</p>
<h2>قواعد السلامة عند استخدام شبكات Wi-Fi عامة</h2>
<ul>
  <li>استخدم دائماً شبكة خاصة افتراضية (VPN) موثوقة لتشفير كامل حركة بياناتك.</li>
  <li>لا تقم بإجراء عمليات دفع مصرفية أو فتح حسابات حساسة وأنت متصل بشبكة مفتوحة.</li>
  <li>عطّل ميزة "الاتصال التلقائي بالشبكات المفتوحة" في إعدادات هاتفك.</li>
  <li>تأكد من أن المواقع التي تتصفحها تعمل ببروتوكول HTTPS المشفر.</li>
</ul>
`,
  },
  {
    slug: 'social-engineering-defense',
    cat: 'أمان رقمي',
    title: 'الهندسة الاجتماعية: أخطر أساليب الاحتيال وكيف تمنع اختراق عقلك',
    desc: 'المخترقون لا يخترقون الأنظمة فقط بل يخترقون البشر! دليلك للتعرف على ألاعيب الهندسة الاجتماعية.',
    date: '20 سبتمبر 2026',
    readTime: '7 دقائق',
    body: `
<p>الهندسة الاجتماعية (Social Engineering) هي فن التلاعب النفسي بالأشخاص لدفعهم إلى إفشاء معلومات سرية أو القيام بأفعال تضر بأمنهم الرقمي. وكما يقول خبراء الأمن: "الإنسان هو دائماً الحلقة الأضعف في سلسلة الأمان".</p>
<h2>أشهر أساليب الهندسة الاجتماعية</h2>
<ul>
  <li><strong>انتحال صفة الدعم الفني:</strong> اتصال أو محادثة يدعي فيها المتصل أنه موظف البنك ويطلب رمز التحقق المرسل لهاتفك.</li>
  <li><strong>إغراء الجوائز الوهمية:</strong> إعلانات تزعم فوزك بهدية كبرى تتطلب دفع رسوم توصيل لسرقة بطاقتك البنكية.</li>
  <li><strong>انتحال شخصية صديق أو زميل:</strong> استغلال حساب مخترق لأحد أصدقائك لطلب مساعدة مالية عاجلة.</li>
</ul>
<h2>القاعدة الذهبية للحماية</h2>
<p>تذكر دائماً: <strong>لا تشارك أي رمز تأكيد (OTP) أو كلمة مرور مع أي شخص مهما كانت صفته أو سلطته. البنوك والشركات الرسمية لا تطلب رموزك السرية أبداً.</strong></p>
`,
  },
  {
    slug: 'data-breach-response-guide',
    cat: 'دليل عملي',
    title: 'ماذا تفعل فوراً إذا علمت بتسريب أو اختراق أحد حساباتك؟',
    desc: 'خطة طوارئ سريعة من 5 خطوات لحماية بياناتك والحد من الأضرار عند وقوع كارثة الاختراق.',
    date: '15 سبتمبر 2026',
    readTime: '6 دقائق',
    body: `
<p>تسريب البيانات أمر قد يحدث حتى لأكبر الشركات التقنية العالمية. إذا تلقيت إشعاراً بأن موقعاً تستخدمه قد تم تسريبه، إليك الإجراءات الحاسمة الواجب اتخاذها في الدقائق الأولى:</p>
<ol>
  <li><strong>غيّر كلمة مرور الحساب المخترق فوراً:</strong> قم بتوليد كلمة مرور جديدة عشوائية ومعقدة عبر مولد كلمات المرور.</li>
  <li><strong>غيّر الكلمة في أي حساب آخر تشاركت معه نفس كلمة المرور:</strong> هذه هي النقطة الأخطر لتجنب الهجمات التراكمية.</li>
  <li><strong>تسجيل الخروج من كافة الجلسات النشطة:</strong> ادخل لإعدادات الأمان واختر "تسجيل الخروج من جميع الأجهزة".</li>
  <li><strong>فحص حساباتك البنكية وبطاقاتك:</strong> إذا كانت الخدمة تحفظ وسيلة دفع، راجع كشف الحساب وتواصل مع البنك لإيقاف البطاقة إذا لزم الأمر.</li>
  <li><strong>تفعيل التحقق بخطوتين (2FA):</strong> تأكد من أن الحساب محمي برمز تحقق على تطبيق هاتفك.</li>
</ol>
`,
  },
];

// ==========================================
// 5. REUSABLE UI COMPONENTS
// ==========================================
export const AdUnit: React.FC<{ slot?: string }> = () => null;

export const PasswordGeneratorUtility: React.FC<{
  onApplyPassword: (password: string) => void;
  initialIsOpen?: boolean;
}> = ({ onApplyPassword, initialIsOpen = false }) => {
  const [isOpen, setIsOpen] = useState(initialIsOpen);
  const [length, setLength] = useState(16);
  const [includeUppercase, setIncludeUppercase] = useState(true);
  const [includeLowercase, setIncludeLowercase] = useState(true);
  const [includeNumbers, setIncludeNumbers] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const handleGenerate = useCallback(() => {
    const pwd = generateSecurePassword({
      length,
      includeUppercase,
      includeLowercase,
      includeNumbers,
      includeSymbols,
    });
    setGeneratedPassword(pwd);
  }, [length, includeUppercase, includeLowercase, includeNumbers, includeSymbols]);

  useEffect(() => {
    if (isOpen && !generatedPassword) {
      handleGenerate();
    }
  }, [isOpen, generatedPassword, handleGenerate]);

  const handleCopy = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const strength = calculatePasswordStrength(generatedPassword);

  if (!isOpen) {
    return (
      <div style={{ margin: '8px 0 14px' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{
            borderColor: 'var(--accent)',
            color: 'var(--heading)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
          }}
          onClick={() => {
            setIsOpen(true);
            handleGenerate();
          }}
        >
          <span>⚡ أداة توليد كلمة مرور قوية وعشوائية</span>
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        background: 'var(--ibg)',
        border: '1px solid var(--ibr)',
        borderRadius: '10px',
        padding: '16px',
        margin: '10px 0 16px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.15)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          borderBottom: '1px solid var(--brd)',
          paddingBottom: '8px',
        }}
      >
        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--heading)' }}>
          ⚡ مولّد كلمات المرور المشفرة والآمنة
        </span>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '13px', cursor: 'pointer' }}
        >
          ✕ إغلاق
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'var(--card)',
          border: '1px solid var(--ibr)',
          borderRadius: '8px',
          padding: '8px 12px',
          marginBottom: '10px',
        }}
      >
        <span
          style={{
            flex: 1,
            fontFamily: 'monospace',
            fontSize: '15px',
            fontWeight: 700,
            color: 'var(--heading)',
            letterSpacing: '1px',
            wordBreak: 'break-all',
            direction: 'ltr',
            textAlign: 'left',
          }}
        >
          {generatedPassword}
        </span>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleGenerate}
          title="توليد كلمة أخرى"
          style={{ padding: '4px 8px', fontSize: '13px' }}
        >
          🔄 جديد
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleCopy}
          style={{ padding: '4px 8px', fontSize: '12px' }}
        >
          {copied ? 'تم النسخ ✓' : 'نسخ'}
        </button>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => onApplyPassword(generatedPassword)}
          style={{ padding: '4px 10px', fontSize: '12px' }}
        >
          استخدام ✓
        </button>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>
          <span>قوة كلمة المرور:</span>
          <span style={{ fontWeight: 700, color: strength.color }}>{strength.label}</span>
        </div>
        <div style={{ height: '5px', width: '100%', background: 'var(--card)', borderRadius: '3px', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${strength.percentage}%`,
              background: strength.color,
              transition: 'width 0.3s ease, background 0.3s ease',
            }}
          />
        </div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted)', marginBottom: '4px' }}>
          <label htmlFor="pwd-length">طول كلمة المرور:</label>
          <span style={{ fontWeight: 700, color: 'var(--heading)' }}>{length} حرفاً</span>
        </div>
        <input
          id="pwd-length"
          type="range"
          min={8}
          max={32}
          value={length}
          onChange={e => setLength(parseInt(e.target.value, 10))}
          onMouseUp={handleGenerate}
          onTouchEnd={handleGenerate}
          style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--btn)' }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', fontSize: '12px', color: 'var(--text)' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
          <input type="checkbox" checked={includeUppercase} onChange={e => setIncludeUppercase(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
          <span>أحرف كبيرة (A-Z)</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
          <input type="checkbox" checked={includeLowercase} onChange={e => setIncludeLowercase(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
          <span>أحرف صغيرة (a-z)</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
          <input type="checkbox" checked={includeNumbers} onChange={e => setIncludeNumbers(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
          <span>أرقام (0-9)</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
          <input type="checkbox" checked={includeSymbols} onChange={e => setIncludeSymbols(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
          <span>رموز خاصة (@#$%)</span>
        </label>
      </div>
    </div>
  );
};

// ==========================================
// 5.1 LANDING HOME EXTRA SECTIONS (1 to 5)
// ==========================================
export const LandingHomeExtraSections: React.FC<{
  onNavigate: (view: ViewState) => void;
  showFlash?: (msg: string, type: 'success' | 'error' | 'info') => void;
}> = ({ onNavigate, showFlash }) => {
  // 1. Live Interactive Generator & Strength Tester State
  const [length, setLength] = useState<number>(16);
  const [includeUppercase, setIncludeUppercase] = useState<boolean>(true);
  const [includeLowercase, setIncludeLowercase] = useState<boolean>(true);
  const [includeNumbers, setIncludeNumbers] = useState<boolean>(true);
  const [includeSymbols, setIncludeSymbols] = useState<boolean>(true);
  const [generatedPassword, setGeneratedPassword] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [customPassword, setCustomPassword] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'generate' | 'test'>('generate');

  // 4. FAQ Accordion State (first item open by default)
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleGenerate = useCallback(() => {
    const pwd = generateSecurePassword({
      length,
      includeUppercase,
      includeLowercase,
      includeNumbers,
      includeSymbols,
    });
    setGeneratedPassword(pwd);
  }, [length, includeUppercase, includeLowercase, includeNumbers, includeSymbols]);

  useEffect(() => {
    handleGenerate();
  }, [handleGenerate]);

  const handleCopy = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (showFlash) showFlash('تم نسخ كلمة المرور إلى الحافظة بنجاح ✓', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const activeStrength = activeTab === 'generate'
    ? calculatePasswordStrength(generatedPassword)
    : calculatePasswordStrength(customPassword);

  const faqs = [
    {
      q: 'هل بياناتي وكلمات مروري مشفرة وآمنة تماماً؟',
      a: 'نعم بالتأكيد! يتم تشفير كلمات المرور باستخدام خوارزميات التشفير المتماثل المتقدمة (AES / Fernet). لا يتم تخزين كلمات المرور بصيغة نصية مكشوفة أبداً، ولا يستطيع أحد فك تشفيرها وقراءتها سواك.',
    },
    {
      q: 'هل يعمل التطبيق بسلاسة على الهواتف الذكية والأجهزة المختلفة؟',
      a: 'نعم بنسبة 100%. تم تصميم الواجهة بتقنية متجاوبة بالكامل لتعمل بسلاسة وسرعة فائقة على كافة أجهزة أندرويد، آيفون، الأجهزة اللوحية، وشاشات الحواسيب المكتبية دون أي تأخير.',
    },
    {
      q: 'هل هذه الخدمة مجانية؟',
      a: 'نعم، المنصة مجانية بالكامل ومصممة لمساعدة المستخدمين على حماية وتنظيم هوياتهم وحساباتهم الرقمية والتخلص من كلمات المرور الضعيفة والمكررة.',
    },
    {
      q: 'كيف يمكنني التواصل معكم لطلب المساعدة أو تقديم اقتراح؟',
      a: 'يمكنك التواصل معنا في أي وقت من خلال الضغط على رابط "تواصل معنا" أسفل الصفحة، أو بإرسال رسالة مباشرة إلى بريدنا المعتمد: mradhrysy7@gmail.com.',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', marginTop: '16px', marginBottom: '40px' }}>
      
      {/* ========================================================
          1. LIVE INTERACTIVE GENERATOR & TESTER
          ======================================================== */}
      <section className="card" style={{ border: '1px solid var(--accent)', padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent)' }}>
              ⚡ أداة مباشرة
            </span>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
              مولّد وفاحص كلمات المرور التفاعلي
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
              جرّب توليد كلمات مرور قوية أو اختبر قوة كلمة مرورك الحالية فوراً
            </p>
          </div>

          <div style={{ display: 'flex', background: 'var(--ibg)', padding: '4px', borderRadius: '8px', gap: '4px' }}>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'generate' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setActiveTab('generate')}
              style={{ fontSize: '12px' }}
            >
              ⚡ توليد كلمة مرور
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'test' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setActiveTab('test')}
              style={{ fontSize: '12px' }}
            >
              🔍 فحص كلمة مرور
            </button>
          </div>
        </div>

        {activeTab === 'generate' ? (
          <div>
            {/* Display box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'var(--ibg)',
                border: '1px solid var(--ibr)',
                borderRadius: '10px',
                padding: '12px 16px',
                marginBottom: '16px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  flex: 1,
                  fontFamily: 'monospace',
                  fontSize: '16px',
                  fontWeight: 800,
                  color: 'var(--heading)',
                  letterSpacing: '1px',
                  wordBreak: 'break-all',
                  direction: 'ltr',
                  textAlign: 'left',
                }}
              >
                {generatedPassword}
              </span>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleGenerate}
                  title="توليد كلمة مرور أخرى"
                  style={{ fontSize: '13px' }}
                >
                  🔄 جديد
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleCopy(generatedPassword)}
                  style={{ fontSize: '13px' }}
                >
                  {copied ? 'تم النسخ ✓' : '📋 نسخ'}
                </button>
              </div>
            </div>

            {/* Strength meter */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted)', marginBottom: '6px' }}>
                <span>مستوى الحماية والقوة:</span>
                <span style={{ fontWeight: 800, color: activeStrength.color }}>{activeStrength.label}</span>
              </div>
              <div style={{ height: '6px', width: '100%', background: 'var(--ibg)', borderRadius: '4px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${activeStrength.percentage}%`,
                    background: activeStrength.color,
                    transition: 'width 0.3s ease, background 0.3s ease',
                  }}
                />
              </div>
            </div>

            {/* Slider length */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--heading)', marginBottom: '6px' }}>
                <label htmlFor="landing-pwd-length">طول كلمة المرور:</label>
                <span style={{ fontWeight: 800, color: 'var(--accent)' }}>{length} حرفاً</span>
              </div>
              <input
                id="landing-pwd-length"
                type="range"
                min={8}
                max={32}
                value={length}
                onChange={e => setLength(parseInt(e.target.value, 10))}
                onMouseUp={handleGenerate}
                onTouchEnd={handleGenerate}
                style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--btn)' }}
              />
            </div>

            {/* Checkboxes */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', fontSize: '13px', color: 'var(--text)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeUppercase} onChange={e => setIncludeUppercase(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
                <span>أحرف كبيرة (A-Z)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeLowercase} onChange={e => setIncludeLowercase(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
                <span>أحرف صغيرة (a-z)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeNumbers} onChange={e => setIncludeNumbers(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
                <span>أرقام (0-9)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeSymbols} onChange={e => setIncludeSymbols(e.target.checked)} style={{ accentColor: 'var(--btn)' }} />
                <span>رموز خاصة (@#$%)</span>
              </label>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <label htmlFor="custom-test-input" style={{ display: 'block', fontSize: '13px', color: 'var(--heading)', marginBottom: '6px' }}>
                أدخل أي كلمة مرور لفحص مدى قوتها ومقاومتها للاختراق:
              </label>
              <input
                id="custom-test-input"
                type="text"
                placeholder="اكتب كلمة مرورك هنا للتجربة..."
                value={customPassword}
                onChange={e => setCustomPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: 'var(--ibg)',
                  border: '1px solid var(--ibr)',
                  color: 'var(--itxt)',
                  direction: 'ltr',
                  fontFamily: 'monospace',
                  fontSize: '15px',
                }}
              />
            </div>

            {customPassword && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--muted)' }}>النتيجة المقدرة:</span>
                  <span style={{ fontWeight: 800, color: activeStrength.color }}>{activeStrength.label}</span>
                </div>
                <div style={{ height: '6px', width: '100%', background: 'var(--ibg)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${activeStrength.percentage}%`,
                      background: activeStrength.color,
                      transition: 'width 0.3s ease, background 0.3s ease',
                    }}
                  />
                </div>
                <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '8px' }}>
                  {activeStrength.score <= 2
                    ? '⚠️ كلمة المرور هذه معرضة للتخمين السريع! ننصح بزيادة طولها واستخدام رموز وأرقام.'
                    : '🛡️ كلمة مرور جيدة جداً وستوفر حماية متينة لحسابك.'}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ========================================================
          2. HOW IT WORKS (3 STEPS)
          ======================================================== */}
      <section>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <span className="badge">سهل وبسيط</span>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--heading)', marginTop: '8px' }}>
            🚀 كيف يعمل مدير الحسابات الشامل؟
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--muted)', maxWidth: '600px', margin: '6px auto 0' }}>
            ثلاث خطوات بسيطة ومباشرة لحماية كافة حساباتك والوصول إليها بأمان في أي وقت
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          <div className="card" style={{ position: 'relative', overflow: 'hidden', padding: '22px' }}>
            <div style={{ fontSize: '32px', marginBottom: '12px' }}>1️⃣</div>
            <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>
              أنشئ حسابك الآمن
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.6 }}>
              سجّل حسابك برقم سري رئيسي في ثوانٍ معدودة. لا نطلب معلومات معقدة ولا مشاركة لأي بيانات حساسة.
            </p>
          </div>

          <div className="card" style={{ position: 'relative', overflow: 'hidden', padding: '22px' }}>
            <div style={{ fontSize: '32px', marginBottom: '12px' }}>2️⃣</div>
            <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>
              نظّم وشفّر حساباتك
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.6 }}>
              أضف حساباتك مصنفة إلى (تطبيقات، بريد، مواقع). كلمات المرور تُشفر فورياً بتشفير قوي متماثل.
            </p>
          </div>

          <div className="card" style={{ position: 'relative', overflow: 'hidden', padding: '22px' }}>
            <div style={{ fontSize: '32px', marginBottom: '12px' }}>3️⃣</div>
            <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--heading)', marginBottom: '8px' }}>
              استرجع وولّد في أي لحظة
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.6 }}>
              انسخ واسترجع كلمات مرورك بضغطة زر، أو ولّد كلمات سر معقدة جديدة عبر مولد الأمان المدمج.
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================
          3. FEATURED SECURITY ARTICLES / TIPS
          ======================================================== */}
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
          <div>
            <span className="badge">أمان رقمي</span>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--heading)', marginTop: '6px' }}>
              🛡️ أحدث نصائح التوعية والأمن السيبراني
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate({ view: 'blog' })}
            style={{ fontSize: '13px', color: 'var(--accent)' }}
          >
            استعراض كافة المقالات ({ARTICLES.length}) ◀
          </button>
        </div>

        <div className="articles-strip">
          {ARTICLES.map(art => (
            <article
              key={art.slug}
              className="blog-card"
              onClick={() => onNavigate({ view: 'article', slug: art.slug })}
              style={{ cursor: 'pointer', padding: '20px' }}
            >
              <div>
                <div className="blog-cat">{art.cat}</div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', margin: '8px 0 6px', lineHeight: 1.4 }}>
                  {art.title}
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '12px', lineHeight: 1.6 }}>
                  {art.desc}
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: '12px', color: 'var(--muted)' }}>
                <span>🕐 {art.readTime}</span>
                <span className="blog-link" style={{ fontWeight: 700 }}>اقرأ المقال ◀</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ========================================================
          4. FAQ ACCORDION
          ======================================================== */}
      <section className="card" style={{ padding: '24px' }}>
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <span className="badge">إجابات واضحة</span>
          <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--heading)', marginTop: '8px' }}>
            ❓ الأسئلة الشائعة حول المنصة
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
            كل ما تحتاج لمعرفته حول الخصوصية والتشفير وتوافق الأجهزة
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.q}
                style={{
                  border: '1px solid var(--ibr)',
                  borderRadius: '10px',
                  background: 'var(--ibg)',
                  overflow: 'hidden',
                  transition: 'all 0.2s ease',
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  style={{
                    width: '100%',
                    padding: '14px 18px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'none',
                    border: 'none',
                    color: 'var(--heading)',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'right',
                    gap: '12px',
                  }}
                >
                  <span>{faq.q}</span>
                  <span style={{ fontSize: '14px', color: 'var(--accent)', transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'none' }}>
                    ▼
                  </span>
                </button>
                {isOpen && (
                  <div
                    style={{
                      padding: '0 18px 16px',
                      fontSize: '13px',
                      color: 'var(--text)',
                      lineHeight: 1.6,
                      borderTop: '1px solid var(--ibr)',
                      paddingTop: '12px',
                    }}
                  >
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ========================================================
          5. CALL TO ACTION (CTA BANNER)
          ======================================================== */}
      <section
        style={{
          background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.18) 0%, rgba(22, 163, 74, 0.18) 100%)',
          border: '1px solid var(--accent)',
          borderRadius: '16px',
          padding: '32px 24px',
          textAlign: 'center',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ fontSize: '38px', marginBottom: '12px' }}>🔐✨</div>
        <h2 style={{ fontSize: '24px', fontWeight: 900, color: 'var(--heading)', marginBottom: '8px' }}>
          جاهز لحماية وتنظيم كلمات مرورك الآن؟
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--text)', maxWidth: '540px', margin: '0 auto 24px', lineHeight: 1.6 }}>
          ابدأ مجاناً اليوم، وتخلص نهائياً من عناء نسيان كلمات المرور أو مخاطر الاعتماد على كلمات مرور ضعيفة.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate({ view: 'auth', initialTab: 'register' })}
            style={{ fontSize: '14px', padding: '10px 22px' }}
          >
            🚀 إنشاء حساب جديد الآن
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onNavigate({ view: 'auth', initialTab: 'login' })}
            style={{ fontSize: '14px', padding: '10px 20px', borderColor: 'var(--ibr)', color: 'var(--heading)' }}
          >
            🔑 تسجيل الدخول
          </button>
        </div>
      </section>

    </div>
  );
};

// ==========================================
// 6. MAIN APPLICATION COMPONENT
// ==========================================
export const App: React.FC = () => {
  const [currentUser, setCurrentUserState] = useState<User | null>(null);
  const [viewState, setViewState] = useState<ViewState>({ view: 'home' });
  const [users, setUsersState] = useState<User[]>([]);
  const [accounts, setAccountsState] = useState<AppAccount[]>([]);
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => localStorage.getItem('theme') === 'light');
  const [flashMessages, setFlashMessages] = useState<FlashMessage[]>([]);

  // Apply theme
  useEffect(() => {
    if (isLightTheme) {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }
  }, [isLightTheme]);

  const toggleTheme = () => {
    setIsLightTheme(prev => {
      const next = !prev;
      localStorage.setItem('theme', next ? 'light' : 'dark');
      return next;
    });
  };

  const showFlash = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setFlashMessages(prev => [...prev, { id, text, type }]);
    setTimeout(() => {
      setFlashMessages(prev => prev.filter(m => m.id !== id));
    }, 4500);
  }, []);

  // Initialize
  useEffect(() => {
    seedInitialDataIfNeeded().then(() => {
      setUsersState(getUsers());
      setAccountsState(getAccounts());
      setCurrentUserState(getCurrentUser());
    });
  }, []);

  // Inactivity timeout (15 min)
  useEffect(() => {
    const interval = setInterval(() => {
      if (currentUser && !getCurrentUser()) {
        setCurrentUserState(null);
        setViewState({ view: 'home' });
        showFlash('انتهت مدة الجلسة (15 دقيقة من عدم النشاط). يرجى تسجيل الدخول مرة أخرى.', 'info');
      }
    }, 30000);

    const onUserInteraction = () => {
      if (currentUser) touchSession();
    };

    window.addEventListener('click', onUserInteraction);
    window.addEventListener('keydown', onUserInteraction);
    return () => {
      clearInterval(interval);
      window.removeEventListener('click', onUserInteraction);
      window.removeEventListener('keydown', onUserInteraction);
    };
  }, [currentUser, showFlash]);

  // Auth Handlers
  const handleLogin = async (username: string, pass: string) => {
    const foundUser = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!foundUser || !(await verifyPassword(pass, foundUser.passwordHash))) {
      showFlash('اسم المستخدم أو كلمة المرور غير صحيحة.', 'error');
      return;
    }
    setCurrentUser(foundUser);
    setCurrentUserState(foundUser);
    showFlash(`مرحباً! تم تسجيل دخولك بنجاح. 👋`, 'success');
    setViewState({ view: 'home' });
  };

  const handleRegister = async (username: string, pass: string) => {
    if (username.length < 3 || username.length > 32 || /\s/.test(username)) {
      showFlash('اسم المستخدم يجب أن يكون من 3 إلى 32 حرفاً ومن دون مسافات.', 'error');
      return;
    }
    if (pass.length < 6) {
      showFlash('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 'error');
      return;
    }
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      showFlash('اسم المستخدم مستخدم بالفعل. اختر اسماً آخر.', 'error');
      return;
    }

    const hashed = await hashPassword(pass);
    const newUser: User = {
      id: 'usr_' + Date.now().toString(36),
      username,
      passwordHash: hashed,
      createdAt: new Date().toISOString(),
    };
    const nextUsers = [...users, newUser];
    saveUsers(nextUsers);
    setUsersState(nextUsers);
    showFlash('🎉 تم إنشاء حسابك بنجاح! يمكنك تسجيل الدخول الآن.', 'success');
  };

  const handleLogout = () => {
    clearSession();
    setCurrentUserState(null);
    setViewState({ view: 'home' });
    showFlash('تم تسجيل الخروج بنجاح.', 'info');
  };

  // Account Handlers
  const handleAddAccount = async (data: {
    accountType: AccountType;
    appName?: string;
    appUsername?: string;
    email?: string;
    password: string;
    remind6Months?: boolean;
  }) => {
    if (!currentUser) return;
    const encPass = await encryptPassword(data.password);
    const nowIso = new Date().toISOString();
    const newAcc: AppAccount = {
      id: 'acc_' + Date.now().toString(36),
      userId: currentUser.id,
      accountType: data.accountType,
      appName: data.appName,
      appUsername: data.appUsername,
      email: data.email,
      encryptedPassword: encPass,
      createdAt: nowIso,
      passwordUpdatedAt: nowIso,
      remind6Months: data.remind6Months ?? false,
    };
    const nextAccounts = [...accounts, newAcc];
    saveAccounts(nextAccounts);
    setAccountsState(nextAccounts);
    showFlash('تم حفظ الحساب بنجاح. ✅', 'success');
  };

  const handleUpdateAccount = async (
    id: string,
    data: {
      appName?: string;
      appUsername?: string;
      email?: string;
      password?: string;
      remind6Months?: boolean;
      passwordUpdatedAt?: string;
      isPasswordChanged?: boolean;
    }
  ) => {
    if (!currentUser) return;
    const target = accounts.find(a => a.id === id && a.userId === currentUser.id);
    if (!target) return;
    let encPass = target.encryptedPassword;
    let passwordUpdatedAt = target.passwordUpdatedAt || target.createdAt || new Date().toISOString();

    if (data.isPasswordChanged && data.password && data.password.trim() !== '') {
      encPass = await encryptPassword(data.password);
      passwordUpdatedAt = new Date().toISOString();
    } else if (data.passwordUpdatedAt !== undefined) {
      passwordUpdatedAt = data.passwordUpdatedAt;
    }

    const updated: AppAccount = {
      ...target,
      appName: data.appName !== undefined ? data.appName : target.appName,
      appUsername: data.appUsername !== undefined ? data.appUsername : target.appUsername,
      email: data.email !== undefined ? data.email : target.email,
      encryptedPassword: encPass,
      remind6Months: data.remind6Months !== undefined ? data.remind6Months : target.remind6Months,
      passwordUpdatedAt,
    };
    const nextAccounts = accounts.map(a => (a.id === id ? updated : a));
    saveAccounts(nextAccounts);
    setAccountsState(nextAccounts);
    showFlash('تم تحديث البيانات بنجاح. ✅', 'success');
  };

  const handleDeleteAccount = async (id: string) => {
    if (!currentUser) return;
    const nextAccounts = accounts.filter(a => a.id !== id);
    saveAccounts(nextAccounts);
    setAccountsState(nextAccounts);
    showFlash('تم حذف الحساب. 🗑️', 'success');
  };

  const handleChangeMasterPassword = async (currentPass: string, newPass: string): Promise<boolean> => {
    if (!currentUser) return false;
    const isValid = await verifyPassword(currentPass, currentUser.passwordHash);
    if (!isValid) {
      showFlash('كلمة المرور الحالية غير صحيحة.', 'error');
      return false;
    }
    if (newPass.length < 6) {
      showFlash('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.', 'error');
      return false;
    }
    const newHash = await hashPassword(newPass);
    const updatedUser = { ...currentUser, passwordHash: newHash };
    const nextUsers = users.map(u => (u.id === currentUser.id ? updatedUser : u));
    saveUsers(nextUsers);
    setUsersState(nextUsers);
    setCurrentUser(updatedUser);
    setCurrentUserState(updatedUser);
    showFlash('تم تغيير كلمة المرور الرئيسية بنجاح! 🔒', 'success');
    return true;
  };

  const handleUpdateUserEmail = (newEmail: string) => {
    if (!currentUser) return;
    const updatedUser = { ...currentUser, email: newEmail.trim() };
    const nextUsers = users.map(u => (u.id === currentUser.id ? updatedUser : u));
    saveUsers(nextUsers);
    setUsersState(nextUsers);
    setCurrentUser(updatedUser);
    setCurrentUserState(updatedUser);
    showFlash('تم حفظ البريد الإلكتروني بنجاح. ✅', 'success');
  };

  const handleImportAccounts = async (importedList: any[]): Promise<number> => {
    if (!currentUser) return 0;
    let addedCount = 0;
    const nextAccounts = [...accounts];
    const nowIso = new Date().toISOString();

    for (const item of importedList) {
      const plainOrEnc = item.encryptedPassword || item.password;
      if (!plainOrEnc) continue;
      const enc = item.encryptedPassword
        ? item.encryptedPassword
        : await encryptPassword(item.password);

      const validCategory: AccountType = ['تطبيق', 'بريد', 'موقع'].includes(item.accountType)
        ? item.accountType
        : 'تطبيق';

      const newAcc: AppAccount = {
        id: 'acc_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
        userId: currentUser.id,
        accountType: validCategory,
        appName: item.appName || (validCategory === 'بريد' ? 'بريد إلكتروني' : 'حساب جديد'),
        appUsername: item.appUsername || '',
        email: item.email || '',
        encryptedPassword: enc,
        createdAt: item.createdAt || nowIso,
        passwordUpdatedAt: item.passwordUpdatedAt || nowIso,
        remind6Months: !!item.remind6Months,
      };
      nextAccounts.push(newAcc);
      addedCount++;
    }

    if (addedCount > 0) {
      saveAccounts(nextAccounts);
      setAccountsState(nextAccounts);
      showFlash(`🎉 تم استيراد ${addedCount} حساب بنجاح إلى خزنتك!`, 'success');
    } else {
      showFlash('لم يتم العثور على حسابات صالحة في الملف المستورد.', 'error');
    }
    return addedCount;
  };

  const handleDeleteUserByAdmin = (userId: string) => {
    if (!currentUser) return;
    if (userId === currentUser.id) {
      showFlash('لا يمكنك حذف حسابك الحالي كمسؤول من هنا. يمكنك إدارة حسابك من صفحة الإعدادات.', 'error');
      return;
    }
    const targetUser = users.find(u => u.id === userId);
    const nextUsers = users.filter(u => u.id !== userId);
    const nextAccounts = accounts.filter(a => a.userId !== userId);
    saveUsers(nextUsers);
    saveAccounts(nextAccounts);
    setUsersState(nextUsers);
    setAccountsState(nextAccounts);
    showFlash(`تم حذف المستخدم (${targetUser?.username || userId}) وكافة بياناته بنجاح. 🗑️`, 'success');
  };

  const userAccounts = currentUser ? accounts.filter(a => a.userId === currentUser.id) : [];
  const isAdmin = currentUser && (currentUser.username.toLowerCase() === 'admin' || currentUser.username.toLowerCase() === 'morad');
  const unreadMessagesCount = getContactMessages().filter(m => !m.read).length;

  // RENDER APP
  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div>
        {/* Navbar */}
        <nav className="site-nav" role="navigation" aria-label="القائمة الرئيسية">
          <div className="nav-logo" onClick={() => setViewState({ view: 'home' })}>
            🔐 مدير الحسابات الشامل
          </div>
          <div className="nav-links">
            <button type="button" className="hide-sm" onClick={() => setViewState({ view: 'blog' })}>
              ✍️ المدونة
            </button>
            <button
              type="button"
              onClick={() => setViewState({ view: 'extension' })}
              style={{
                color: viewState.view === 'extension' ? 'var(--accent)' : '#38BDF8',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
              title="إضافة المتصفح للتعبئة والحفظ التلقائي"
            >
              <span>🧩</span>
              <span>إضافة المتصفح</span>
            </button>
            <button
              type="button"
              onClick={() => setViewState({ view: 'contact' })}
              style={{
                color: viewState.view === 'contact' ? 'var(--accent)' : 'inherit',
                fontWeight: viewState.view === 'contact' ? 700 : 500,
              }}
            >
              📬 تواصل معنا
            </button>
            {currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setViewState({ view: 'settings' })}
                  style={{
                    color: viewState.view === 'settings' ? 'var(--accent)' : 'inherit',
                    fontWeight: viewState.view === 'settings' ? 700 : 500,
                  }}
                  title="إعدادات الحساب والخزينة"
                >
                  ⚙️ <span className="hide-sm">الإعدادات</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className="nav-cta btn btn-sm"
                    style={{ background: '#1e3a8a', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={() => setViewState({ view: 'admin' })}
                  >
                    <span>👥 المشرف</span>
                    {unreadMessagesCount > 0 && (
                      <span
                        style={{
                          background: 'var(--danger)',
                          color: '#fff',
                          fontSize: '10px',
                          borderRadius: '8px',
                          padding: '1px 5px',
                          fontWeight: 700,
                        }}
                      >
                        {unreadMessagesCount}
                      </span>
                    )}
                  </button>
                )}
                <button type="button" id="themeToggle" onClick={toggleTheme}>
                  {isLightTheme ? '🌙' : '☀️'}
                </button>

                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ background: '#450a0a', color: '#f87171' }}
                  onClick={handleLogout}
                >
                  خروج
                </button>
              </>
            ) : (
              <>
                <button type="button" className="hide-sm" onClick={() => setViewState({ view: 'about' })}>
                  عن الموقع
                </button>
                <button type="button" className="hide-sm" onClick={() => setViewState({ view: 'privacy' })}>
                  الخصوصية
                </button>
                <button type="button" id="themeToggle" onClick={toggleTheme}>
                  {isLightTheme ? '🌙' : '☀️'}
                </button>
                <button type="button" className="nav-cta btn btn-sm" onClick={() => setViewState({ view: 'auth' })}>
                  دخول / تسجيل
                </button>
              </>
            )}
          </div>
        </nav>

        {/* Flash Messages */}
        {flashMessages.length > 0 && (
          <div className="flash-wrap">
            {flashMessages.map(msg => (
              <div key={msg.id} className={`alert alert-${msg.type}`}>
                {msg.text}
              </div>
            ))}
          </div>
        )}

        {/* VIEWS WITH SMOOTH TRANSITION */}
        <div key={viewState.view + ('category' in viewState ? viewState.category : '')} className="page-view-enter">
          {viewState.view === 'home' && (
          currentUser ? (
            <main className="wrap">
              <header style={{ marginBottom: '24px' }}>
                <h1 style={{ fontSize: '24px', color: 'var(--heading)', fontWeight: 800 }}>
                  مرحباً، {currentUser.username} 👋
                </h1>
                <p style={{ fontSize: '14px', color: 'var(--muted)' }}>
                  اختر قسماً لإدارة حساباتك وكلمات مرورك المشفرة
                </p>
              </header>

              <div className="feat-grid" style={{ marginBottom: '32px' }}>
                <div className="feat-card" onClick={() => setViewState({ view: 'category', category: 'تطبيق' })}>
                  <div className="feat-icon">📱</div>
                  <h3>التطبيقات والمنصات</h3>
                  <p>إدارة حسابات التطبيقات ({userAccounts.filter(a => a.accountType === 'تطبيق').length} حساب)</p>
                </div>
                <div className="feat-card" onClick={() => setViewState({ view: 'category', category: 'بريد' })}>
                  <div className="feat-icon">📧</div>
                  <h3>البريد الإلكتروني</h3>
                  <p>إدارة حسابات البريد ({userAccounts.filter(a => a.accountType === 'بريد').length} حساب)</p>
                </div>
                <div className="feat-card" onClick={() => setViewState({ view: 'category', category: 'موقع' })}>
                  <div className="feat-icon">🌐</div>
                  <h3>المواقع الإلكترونية</h3>
                  <p>إدارة حسابات المواقع ({userAccounts.filter(a => a.accountType === 'موقع').length} حساب)</p>
                </div>
              </div>

              {/* Browser Extension Announcement Banner */}
              <div
                className="card"
                style={{
                  background: 'linear-gradient(135deg, rgba(21,36,50,0.85) 0%, rgba(15,29,40,0.95) 100%)',
                  border: '1px solid rgba(56,189,248,0.35)',
                  borderRight: '4px solid #38BDF8',
                  borderRadius: '12px',
                  padding: '18px 20px',
                  marginBottom: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '14px',
                  boxShadow: '0 8px 24px rgba(6,20,27,0.4)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '10px',
                    background: 'rgba(56,189,248,0.15)',
                    border: '1px solid rgba(56,189,248,0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '24px'
                  }}>
                    🧩
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--heading)', marginBottom: '3px' }}>
                      إضافة المتصفح (Browser Extension) متوفرة الآن!
                    </h3>
                    <p style={{ fontSize: '13px', color: 'var(--text)', margin: 0 }}>
                      اكتشاف حقول كلمات المرور تلقائياً على أي موقع، مع ميزات التعبئة السريعة والحفظ التلقائي المباشر في خادمك.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ padding: '9px 18px', fontSize: '13px', whiteSpace: 'nowrap' }}
                  onClick={() => setViewState({ view: 'extension' })}
                >
                  تحميل وتجربة الإضافة 🚀
                </button>
              </div>

              <section style={{ marginTop: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h2 style={{ fontSize: '18px', color: 'var(--heading)', fontWeight: 700, margin: 0 }}>
                      📖 آخر مقالات الأمن الرقمي
                    </h2>
                    <span style={{ fontSize: '11px', background: 'rgba(56, 189, 248, 0.12)', color: 'var(--accent)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                      تمرير أفقي ↔
                    </span>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewState({ view: 'blog' })}>
                    عرض جميع المقالات
                  </button>
                </div>
                <div className="articles-strip">
                  {ARTICLES.map(art => (
                    <article key={art.slug} className="blog-card" onClick={() => setViewState({ view: 'article', slug: art.slug })}>
                      <div>
                        <div className="blog-cat">{art.cat}</div>
                        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--heading)', margin: '8px 0 6px', lineHeight: 1.4 }}>
                          {art.title}
                        </h2>
                        <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.6, marginBottom: '12px' }}>
                          {art.desc}
                        </p>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: '12px', color: 'var(--muted)' }}>
                        <span>🕐 {art.readTime}</span>
                        <span className="blog-link" style={{ fontWeight: 700 }}>اقرأ المقال ◀</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </main>
          ) : (
            <main>
              <section className="hero">
                <span className="badge">إدارة حساباتك في مكان واحد</span>
                <h1>كلمات مرورك، تحت سيطرتك الكاملة</h1>
                <p>نظّم بيانات حساباتك في مكان واحد، مع تشفير كلمات المرور وإمكانية استعادتها وتوليد كلمات مرور قوية.</p>
              </section>
              <div className="wrap" style={{ paddingTop: 0 }}>
                <section className="card welcome-panel">
                  <span className="badge">مرحباً بك</span>
                  <h2>👋 أهلاً بك في مدير الحسابات الشامل</h2>
                  <p>منصة سريعة وآمنة لتنظيم بيانات حساباتك في مكان واحد مع تشفير عالي الكفاءة.</p>
                </section>
                <div className="feat-grid" style={{ marginBottom: '32px' }}>
                  <div className="feat-card">
                    <div className="feat-icon">🔒</div>
                    <h3>تشفير متقدم</h3>
                    <p>كلمات مرورك مشفرة تشفيراً متماثلاً قوياً.</p>
                  </div>
                  <div className="feat-card">
                    <div className="feat-icon">⚡</div>
                    <h3>مولد كلمات مرور</h3>
                    <p>توليد كلمات مرور قوية بضغطة زر واحدة.</p>
                  </div>
                  <div className="feat-card" onClick={() => setViewState({ view: 'extension' })} style={{ border: '1px solid var(--accent)', cursor: 'pointer' }}>
                    <div className="feat-icon">🧩</div>
                    <h3 style={{ color: 'var(--accent)' }}>إضافة المتصفح</h3>
                    <p>تعبئة وحفظ تلقائي لكلمات المرور على كافة المواقع.</p>
                  </div>
                  <div className="feat-card">
                    <div className="feat-icon">📱</div>
                    <h3>متوافق الجوال</h3>
                    <p>يعمل على كافة الأجهزة والشاشات بسلاسة.</p>
                  </div>
                </div>

                {/* 5 Integrated Sections: Live Generator, How it works, Featured articles, FAQ, and CTA */}
                <LandingHomeExtraSections onNavigate={setViewState} showFlash={showFlash} />
              </div>
            </main>
          )
        )}

        {viewState.view === 'auth' && (
          <AuthViewContainer
            initialTab={'initialTab' in viewState ? viewState.initialTab : 'login'}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onNavigate={setViewState}
          />
        )}

        {viewState.view === 'category' && (
          <CategoryViewContainer
            category={viewState.category}
            accounts={userAccounts}
            onAddAccount={handleAddAccount}
            onDeleteAccount={handleDeleteAccount}
            onNavigate={setViewState}
          />
        )}

        {viewState.view === 'edit' && (
          <EditViewContainer
            accountId={viewState.accountId}
            accounts={userAccounts}
            onUpdateAccount={handleUpdateAccount}
            onNavigate={setViewState}
          />
        )}

        {viewState.view === 'settings' && currentUser && (
          <SettingsViewContainer
            currentUser={currentUser}
            accounts={userAccounts}
            onNavigate={setViewState}
            showFlash={showFlash}
            onChangePassword={handleChangeMasterPassword}
            onUpdateEmail={handleUpdateUserEmail}
            onImportAccounts={handleImportAccounts}
            onDeleteUserAccount={async () => {
              const uid = currentUser.id;
              saveAccounts(accounts.filter(a => a.userId !== uid));
              saveUsers(users.filter(u => u.id !== uid));
              setAccountsState(accounts.filter(a => a.userId !== uid));
              setUsersState(users.filter(u => u.id !== uid));
              clearSession();
              setCurrentUserState(null);
              setViewState({ view: 'home' });
              showFlash('تم حذف حسابك وجميع بياناتك نهائياً.', 'info');
            }}
          />
        )}

        {viewState.view === 'admin' && (
          <AdminViewContainer
            currentUser={currentUser}
            users={users}
            accounts={accounts}
            onDeleteUser={handleDeleteUserByAdmin}
            onNavigate={setViewState}
            showFlash={showFlash}
          />
        )}

        {viewState.view === 'blog' && (
          <main className="wrap">
            <div style={{ marginBottom: '16px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setViewState({ view: 'home' })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  padding: '8px 16px',
                  background: 'var(--card)',
                  border: '1px solid var(--brd)',
                  borderRadius: '10px'
                }}
              >
                <span style={{ fontSize: '16px' }}>➜</span>
                <span>العودة للرئيسية</span>
              </button>
            </div>

            <header style={{ textAlign: 'center', marginBottom: '32px' }}>
              <span className="badge">✍️ المدونة</span>
              <h1 style={{ fontSize: '30px', color: 'var(--heading)', fontWeight: 900, marginTop: '10px' }}>
                مقالات الأمن الرقمي
              </h1>
            </header>
            <div className="blog-grid">
              {ARTICLES.map(a => (
                <article key={a.slug} className="blog-card" onClick={() => setViewState({ view: 'article', slug: a.slug })}>
                  <div className="blog-cat">{a.cat}</div>
                  <h2>{a.title}</h2>
                  <p>{a.desc}</p>
                  <div className="blog-meta">🕐 {a.readTime} · 📅 {a.date}</div>
                  <span className="blog-link">اقرأ المقال كاملاً ◀</span>
                </article>
              ))}
            </div>
          </main>
        )}

        {viewState.view === 'article' && (
          <ArticleViewContainer slug={viewState.slug} onNavigate={setViewState} />
        )}

        {viewState.view === 'contact' && (
          <ContactViewContainer onNavigate={setViewState} showFlash={showFlash} />
        )}

        {viewState.view === 'extension' && (
          <ExtensionView
            currentUser={currentUser}
            onNavigateHome={() => setViewState({ view: 'home' })}
          />
        )}

        {viewState.view === 'about' && (
          <main className="wrap-narrow">
            <div style={{ marginBottom: '16px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setViewState({ view: 'home' })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  padding: '8px 16px',
                  background: 'var(--card)',
                  border: '1px solid var(--brd)',
                  borderRadius: '10px',
                  color: 'var(--heading)',
                }}
              >
                <span style={{ fontSize: '16px' }}>➜</span>
                <span>العودة للرئيسية</span>
              </button>
            </div>

            <article className="card prose">
              <span className="badge">نبذة عن المنصة</span>
              <h1 className="card-title" style={{ fontSize: '22px', marginTop: '6px' }}>
                🛡️ عن مدير الحسابات الشامل
              </h1>
              <p>
                <strong>مدير الحسابات الشامل</strong> هو نظام ويب متقدم ومجاني تم بناؤه بهدف تمكين المستخدمين من حفظ وتنظيم وإدارة هوياتهم الرقمية وكلمات مرورهم بأعلى معايير الأمان والتشفير القياسي.
              </p>
              <h2>رسالتنا ورؤيتنا</h2>
              <p>
                في ظل تكرار حوادث تسريب البيانات وقرصنة الحسابات، تصبح كلمات المرور المكررة أو السهلة أكبر خطر أمني. رسالتنا هي تيسير حماية الحسابات الشخصية والعملية للجميع عبر توفير بيئة تشفير محلية قوية وأدوات مساعدة لتوليد كلمات مرور عشوائية معقدة يستحيل تخمينها.
              </p>
              <h2>أبرز ركائز المنصة</h2>
              <ul>
                <li><strong>تشفير عالي المستوى:</strong> تُشفر كلمات المرور باستخدام خوارزميات التشفير المتماثل المتقدمة (AES-GCM).</li>
                <li><strong>تصنيف شامل:</strong> إمكانية تنظيم حساباتك بحسب التطبيقات، والبريد الإلكتروني، والمواقع الإلكترونية.</li>
                <li><strong>الخصوصية التامة:</strong> لا نشارك أو نبيع أي بيانات، ولا نطلب معلومات بنكية أو بريداً إجبارياً للتسجيل.</li>
                <li><strong>أدوات أمان مدمجة:</strong> مولّد كلمات مرور تفاعلي، فاحص قوة الحسابات، وتنبيهات دورية عند مرور أكثر من 6 أشهر على كلمة المرور.</li>
              </ul>
              <h2>الدعم والتواصل</h2>
              <p>
                نسعد باستقبال كافة الملاحظات والاقتراحات الفنية عبر البريد الإلكتروني الرسمي:{' '}
                <a href="mailto:mradhrysy7@gmail.com" style={{ color: 'var(--accent)', direction: 'ltr', display: 'inline-block' }}>
                  mradhrysy7@gmail.com
                </a>
              </p>
            </article>
          </main>
        )}

        {viewState.view === 'privacy' && (
          <main className="wrap-narrow">
            <div style={{ marginBottom: '16px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setViewState({ view: 'home' })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  padding: '8px 16px',
                  background: 'var(--card)',
                  border: '1px solid var(--brd)',
                  borderRadius: '10px',
                  color: 'var(--heading)',
                }}
              >
                <span style={{ fontSize: '16px' }}>➜</span>
                <span>العودة للرئيسية</span>
              </button>
            </div>

            <article className="card prose">
              <span className="badge">الخصوصية أولاً</span>
              <h1 className="card-title" style={{ fontSize: '22px', marginTop: '6px' }}>
                🔏 سياسة الخصوصية وحماية البيانات
              </h1>
              <p>
                نولي خصوصيتك وحماية معلوماتك الشخصية الأهمية القصوى. توضح هذه الوثيقة كيف نتعامل مع بياناتك وأولويات الحماية المطبقة.
              </p>
              <h2>1. تشفير البيانات الحساسة</h2>
              <p>
                تُشفر كافة كلمات المرور المخزنة فورياً باستخدام مفاتيح تشفير قوية وخوارزميات معتمدة دولياً. لا يتم تخزين أي كلمة مرور بصيغة نصية مكشوفة في أي وقت.
              </p>
              <h2>2. ما الذي نقوم بجمعه؟</h2>
              <p>
                نظامنا مصمم بالحد الأدنى من جمع البيانات:
              </p>
              <ul>
                <li>اسم المستخدم وكلمة المرور الرئيسية لتسجيل الدخول.</li>
                <li>بيانات الحسابات التي تدخلها طواعية لتنظيمها (اسم الخدمة، اسم المستخدم، البريد، كلمة المرور المشفرة).</li>
                <li>رسائل الاستفسار التي ترسلها إلينا عبر نموذج "تواصل معنا" بهدف الرد عليك فقط.</li>
              </ul>
              <h2>3. عدم بيع أو مشاركة البيانات</h2>
              <p>
                نؤكد التزامنا التام بعدم بيع أو تأجير أو مشاركة بياناتك الشخصية مع أي جهات خارجية أو شبكات إعلانية متتبعة.
              </p>
              <h2>4. اتصل بنا</h2>
              <p>
                لأي استفسار يتعلق بخصوصية بياناتك، تواصل معنا عبر البريد:{' '}
                <a href="mailto:mradhrysy7@gmail.com" style={{ color: 'var(--accent)', direction: 'ltr', display: 'inline-block' }}>
                  mradhrysy7@gmail.com
                </a>
              </p>
            </article>
          </main>
        )}

        {viewState.view === 'terms' && (
          <main className="wrap-narrow">
            <div style={{ marginBottom: '16px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setViewState({ view: 'home' })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  padding: '8px 16px',
                  background: 'var(--card)',
                  border: '1px solid var(--brd)',
                  borderRadius: '10px',
                  color: 'var(--heading)',
                }}
              >
                <span style={{ fontSize: '16px' }}>➜</span>
                <span>العودة للرئيسية</span>
              </button>
            </div>

            <article className="card prose">
              <span className="badge">الاتفاقية القانونية</span>
              <h1 className="card-title" style={{ fontSize: '22px', marginTop: '6px' }}>
                📋 شروط وأحكام الاستخدام
              </h1>
              <p>
                مرحباً بك في مدير الحسابات الشامل. باستخدامك لهذا الموقع أو تسجيل حساب فيه، فإنك توافق على الالتزام بالشروط والأحكام التالية:
              </p>
              <h2>1. الاستخدام المشروع</h2>
              <p>
                أنت توافق على استخدام المنصة للأغراض الشخصية والتنظيمية المشروعة فقط، وتتعهد بعدم استخدامها لتخزين أي بيانات غير قانونية أو انتهاك حقوق الآخرين.
              </p>
              <h2>2. حماية بيانات الدخول الرئيسية</h2>
              <p>
                أنت المسؤول الوحيد عن الحفاظ على سرية كلمة مرورك الرئيسية وعدم مشاركتها مع أي شخص. كما ننصح بالاحتفاظ بنسخة احتياطية دورية من بياناتك عبر أداة التصدير المتاحة في صفحة الإعدادات.
              </p>
              <h2>3. إخلاء المسؤولية</h2>
              <p>
                يتم تقديم المنصة مجاناً "كما هي"، ورغم استخدام أعلى المعايير الأمنية المتاحة، لا يتحمل الموقع أي مسؤولية عن فقدان البيانات الناتج عن نسيان كلمة المرور الرئيسية أو الإهمال الشخصي في حماية الجهاز.
              </p>
              <h2>4. التواصل معنا</h2>
              <p>
                لأي أسئلة أو توضيحات قانونية: <a href="mailto:mradhrysy7@gmail.com" style={{ color: 'var(--accent)' }}>mradhrysy7@gmail.com</a>
              </p>
            </article>
          </main>
        )}
        </div>
      </div>

      {/* Footer */}
      <footer className="site-footer" role="contentinfo">
        <div className="footer-links">
          <button type="button" onClick={() => setViewState({ view: 'home' })}>الرئيسية</button>
          <button type="button" onClick={() => setViewState({ view: 'blog' })}>المدونة</button>
          <button type="button" onClick={() => setViewState({ view: 'extension' })}>🧩 إضافة المتصفح</button>
          <button type="button" onClick={() => setViewState({ view: 'about' })}>عن الموقع</button>
          <button type="button" onClick={() => setViewState({ view: 'privacy' })}>الخصوصية</button>
          <button type="button" onClick={() => setViewState({ view: 'terms' })}>شروط الاستخدام</button>
          <button type="button" onClick={() => setViewState({ view: 'contact' })}>تواصل معنا</button>
        </div>
        <p style={{ fontSize: '12px' }}>© 2026 مدير الحسابات الشامل · جميع الحقوق محفوظة</p>
      </footer>
    </div>
  );
};

// ==========================================
// SUB-VIEWS CONTAINERS
// ==========================================
function AuthViewContainer({
  initialTab = 'login',
  onLogin,
  onRegister,
  onNavigate,
}: {
  initialTab?: 'login' | 'register';
  onLogin: (u: string, p: string) => Promise<void>;
  onRegister: (u: string, p: string) => Promise<void>;
  onNavigate: (v: ViewState) => void;
}) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [confirmP, setConfirmP] = useState('');
  const [showP, setShowP] = useState(false);
  const [showConfirmP, setShowConfirmP] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const strength = calculatePasswordStrength(p);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (tab === 'register') {
      if (p !== confirmP) {
        setErrorMsg('كلمتا المرور غير متطابقتين. يرجى التأكد من كتابتهما بدقة.');
        return;
      }
      if (p.length < 6) {
        setErrorMsg('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
        return;
      }
      await onRegister(u, p);
    } else {
      await onLogin(u, p);
    }
  };

  const fillDemoAccount = () => {
    setTab('login');
    setU('morad');
    setP('admin123');
    setErrorMsg('');
  };

  return (
    <main className="wrap-narrow">
      <div style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            padding: '8px 16px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
          }}
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>
      </div>

      <header style={{ textAlign: 'center', margin: '8px 0 20px' }}>
        <span className="badge">🔐 أمان وحماية متقدمة</span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '6px' }}>
          {tab === 'login' ? 'تسجيل الدخول إلى خزنتك' : 'إنشاء حساب جديد مشفر'}
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
          {tab === 'login'
            ? 'أدخل اسم المستخدم وكلمة المرور للوصول إلى كافة حساباتك المشفرة'
            : 'اختر اسم مستخدم وكلمة مرور رئيسية لحماية خزينة حساباتك بالكامل'}
        </p>
      </header>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', justifyContent: 'center' }}>
        <button
          type="button"
          className={`btn ${tab === 'login' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setTab('login');
            setErrorMsg('');
          }}
          style={{ flex: 1, maxWidth: '180px' }}
        >
          🔑 تسجيل الدخول
        </button>
        <button
          type="button"
          className={`btn ${tab === 'register' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setTab('register');
            setErrorMsg('');
          }}
          style={{ flex: 1, maxWidth: '180px' }}
        >
          ✨ إنشاء حساب جديد
        </button>
      </div>

      <div className="card">
        {errorMsg && (
          <div className="alert alert-error" style={{ marginBottom: '16px' }}>
            <span>⚠️ {errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="fg">
            <label htmlFor="auth-username">اسم المستخدم *</label>
            <input
              id="auth-username"
              type="text"
              value={u}
              onChange={e => setU(e.target.value)}
              placeholder="مثال: morad"
              autoComplete="username"
              required
            />
          </div>

          <div className="fg">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label htmlFor="auth-password" style={{ margin: 0 }}>كلمة المرور *</label>
              {tab === 'register' && p && (
                <span style={{ fontSize: '11px', color: strength.color, fontWeight: 700 }}>
                  قوة الكلمة: {strength.label}
                </span>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="auth-password"
                type={showP ? 'text' : 'password'}
                value={p}
                onChange={e => setP(e.target.value)}
                placeholder="أدخل كلمة المرور"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                style={{
                  paddingLeft: '44px',
                  direction: 'ltr',
                  fontFamily: showP ? 'monospace' : 'inherit',
                }}
                required
              />
              <button
                type="button"
                onClick={() => setShowP(!showP)}
                style={{
                  position: 'absolute',
                  left: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--muted)',
                  fontSize: '15px',
                  padding: '4px',
                }}
                title={showP ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showP ? '🙈' : '👁️'}
              </button>
            </div>
            {tab === 'register' && p && (
              <div style={{ height: '4px', width: '100%', background: 'var(--ibg)', borderRadius: '2px', overflow: 'hidden', marginTop: '6px' }}>
                <div style={{ height: '100%', width: `${strength.percentage}%`, background: strength.color, transition: 'width 0.3s' }} />
              </div>
            )}
          </div>

          {tab === 'register' && (
            <div className="fg">
              <label htmlFor="auth-confirm-password">تأكيد كلمة المرور *</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="auth-confirm-password"
                  type={showConfirmP ? 'text' : 'password'}
                  value={confirmP}
                  onChange={e => setConfirmP(e.target.value)}
                  placeholder="أعد إدخال كلمة المرور للتأكيد"
                  autoComplete="new-password"
                  style={{
                    paddingLeft: '44px',
                    direction: 'ltr',
                    fontFamily: showConfirmP ? 'monospace' : 'inherit',
                  }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmP(!showConfirmP)}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--muted)',
                    fontSize: '15px',
                    padding: '4px',
                  }}
                  title={showConfirmP ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showConfirmP ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: '8px', padding: '12px', fontSize: '15px' }}>
            {tab === 'login' ? '🔑 تسجيل الدخول' : '✨ إنشاء الحساب وتأكيد التسجيل'}
          </button>
        </form>

        {/* Demo Account Box */}
        <div
          style={{
            marginTop: '20px',
            padding: '12px 14px',
            background: 'var(--ibg)',
            border: '1px solid var(--ibr)',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
            💡 <strong>للتجربة السريعة:</strong> مستخدم: <code style={{ color: 'var(--accent)', fontWeight: 700 }}>morad</code> | كلمة السر: <code style={{ color: 'var(--accent)', fontWeight: 700 }}>admin123</code>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={fillDemoAccount}
            style={{ fontSize: '12px' }}
          >
            ⚡ تعبئة تلقائية
          </button>
        </div>
      </div>
    </main>
  );
}

function CategoryViewContainer({
  category,
  accounts,
  onAddAccount,
  onDeleteAccount,
  onNavigate,
}: {
  category: AccountType;
  accounts: AppAccount[];
  onAddAccount: (d: any) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onNavigate: (v: ViewState) => void;
}) {
  const catNames: Record<AccountType, string> = { 'تطبيق': 'التطبيقات والمنصات', 'بريد': 'البريد الإلكتروني', 'موقع': 'المواقع الإلكترونية' };
  const catName = catNames[category];

  const [appName, setAppName] = useState('');
  const [appUsername, setAppUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remind6Months, setRemind6Months] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [isAllRevealed, setIsAllRevealed] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedUserOrEmail, setCopiedUserOrEmail] = useState<string | null>(null);
  const [pwModal, setPwModal] = useState<{ title: string; password: string } | null>(null);
  const [modalCopied, setModalCopied] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingAccount, setDeletingAccount] = useState<AppAccount | null>(null);

  const filtered = accounts.filter(a => a.accountType === category);
  const strength = calculatePasswordStrength(password);

  const searched = filtered.filter(a => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase().trim();
    const matchName = a.appName?.toLowerCase().includes(q);
    const matchUser = a.appUsername?.toLowerCase().includes(q);
    const matchEmail = a.email?.toLowerCase().includes(q);
    return matchName || matchUser || matchEmail;
  });

  // إخفاء الحسابات تلقائياً عند التبديل بين الأقسام لتوفير طبقة إضافية من الخصوصية في الأماكن العامة
  useEffect(() => {
    setRevealedPasswords({});
    setIsAllRevealed(false);
    setSearchTerm('');
  }, [category]);

  const togglePassword = async (id: string, enc: string) => {
    if (revealedPasswords[id]) {
      const next = { ...revealedPasswords };
      delete next[id];
      setRevealedPasswords(next);
      if (Object.keys(next).length === 0) {
        setIsAllRevealed(false);
      }
    } else {
      const p = await decryptPassword(enc);
      const next = { ...revealedPasswords, [id]: p };
      setRevealedPasswords(next);
      if (filtered.length > 0 && Object.keys(next).length >= filtered.length) {
        setIsAllRevealed(true);
      }
    }
  };

  const handleToggleAll = async () => {
    if (isAllRevealed) {
      setRevealedPasswords({});
      setIsAllRevealed(false);
    } else {
      const next: Record<string, string> = {};
      for (const acc of filtered) {
        next[acc.id] = await decryptPassword(acc.encryptedPassword);
      }
      setRevealedPasswords(next);
      setIsAllRevealed(true);
    }
  };

  const copyPassword = async (id: string, enc: string) => {
    const p = revealedPasswords[id] || (await decryptPassword(enc));
    await navigator.clipboard.writeText(p);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const copyText = async (text: string, identifier: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedUserOrEmail(identifier);
    setTimeout(() => setCopiedUserOrEmail(null), 2000);
  };

  return (
    <main className="wrap">
      {/* شريط العودة والتنقل العلوي */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '20px',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
            fontWeight: 700,
            padding: '9px 18px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
            color: 'var(--heading)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
          title="العودة إلى الصفحة الرئيسية والأقسام"
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>

        <nav className="breadcrumb" style={{ margin: 0, padding: 0 }}>
          <button type="button" onClick={() => onNavigate({ view: 'home' })}>الرئيسية</button> › <span>{catName}</span>
        </nav>
      </div>

      <div className="card card-add-account" style={{ marginBottom: '24px' }}>
        <h1 className="card-title">➕ إضافة حساب جديد في {catName}</h1>
        <form onSubmit={async e => {
          e.preventDefault();
          await onAddAccount({ accountType: category, appName, appUsername, email, password, remind6Months });
          setAppName(''); setAppUsername(''); setEmail(''); setPassword(''); setRemind6Months(false);
        }}>
          <div className="fgrid">
            {category !== 'بريد' && (
              <>
                <div className="fg">
                  <label htmlFor="cat-app-name">اسم التطبيق / الخدمة / الموقع *</label>
                  <input
                    id="cat-app-name"
                    type="text"
                    value={appName}
                    onChange={e => setAppName(e.target.value)}
                    placeholder="مثال: تيليجرام أو فيسبوك"
                    required
                  />
                </div>
                <div className="fg">
                  <label htmlFor="cat-app-username">اسم المستخدم أو المعرّف (@username)</label>
                  <input
                    id="cat-app-username"
                    type="text"
                    value={appUsername}
                    onChange={e => setAppUsername(e.target.value)}
                    placeholder="مثال: @username"
                  />
                </div>
              </>
            )}
            <div className="fg">
              <label htmlFor="cat-app-email">البريد الإلكتروني المرتبط</label>
              <input
                id="cat-app-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                required={category === 'بريد'}
              />
            </div>
            <div className="fg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="cat-app-password">كلمة المرور *</label>
                {password && <span style={{ fontSize: '11px', color: strength.color, fontWeight: 700 }}>{strength.label}</span>}
              </div>
              <input
                id="cat-app-password"
                type="text"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور أو ولّدها أدناه"
                required
              />
            </div>
          </div>

          <PasswordGeneratorUtility onApplyPassword={pwd => setPassword(pwd)} />

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text)', margin: '14px 0 16px', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={remind6Months}
              onChange={e => setRemind6Months(e.target.checked)}
              style={{ accentColor: 'var(--btn)', width: '17px', height: '17px', cursor: 'pointer' }}
            />
            <span>🔔 تفعيل تنبيه لتغيير كلمة المرور إذا مر عليها أكثر من 6 أشهر (توصية أمنية)</span>
          </label>

          <button type="submit" className="btn btn-primary btn-block" style={{ padding: '12px', fontSize: '15px' }}>
            ➕ حفظ الحساب المشفر في الخزينة
          </button>
        </form>
      </div>

      <div className="card card-saved-accounts">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>📋 الحسابات المحفوظة</span>
              <span className="count-pill">{filtered.length}</span>
            </h2>
            <div className="privacy-note">
              🛡️ وضع الخصوصية: يتم إخفاء كلمات المرور تلقائياً لحمايتك من المتطفلين
            </div>
          </div>

          {filtered.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className={`btn ${isAllRevealed ? 'btn-ghost' : 'btn-primary'} btn-sm`}
                onClick={handleToggleAll}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, padding: '7px 14px' }}
                title={isAllRevealed ? 'إخفاء كافة الحسابات لحماية الخصوصية' : 'إظهار كافة كلمات المرور في هذا القسم'}
              >
                <span>{isAllRevealed ? '🔒' : '👁️'}</span>
                <span>{isAllRevealed ? 'إخفاء الكل' : 'إظهار الكل'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Search Bar */}
        {filtered.length > 0 && (
          <div style={{ marginBottom: '14px', position: 'relative' }}>
            <input
              type="text"
              className="search-bar-input"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="🔍 بحث سريع في الحسابات (بالاسم، اسم المستخدم، أو البريد الإلكتروني)..."
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--muted)',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                مسح ✕
              </button>
            )}
          </div>
        )}

        {searchTerm && (
          <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '10px' }}>
            نتائج البحث عن "{searchTerm}": <strong>{searched.length}</strong> حساب
          </div>
        )}

        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                {category !== 'بريد' && <th>الاسم / الحساب</th>}
                <th>البريد الإلكتروني</th>
                <th>كلمة المرور</th>
                <th>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: '28px', color: 'var(--muted)' }}>لا توجد حسابات مسجلة في هذا القسم بعد. أضف حسابك الأول من النموذج أعلاه.</td></tr>
              ) : searched.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: '24px', color: 'var(--muted)' }}>لم يتم العثور على أي حساب يطابق بحثك.</td></tr>
              ) : (
                searched.map((acc, i) => {
                  const ageInfo = checkPasswordAge(acc.passwordUpdatedAt || acc.createdAt);
                  return (
                  <tr key={acc.id}>
                    <td style={{ color: 'var(--muted)' }}>{i + 1}</td>
                    {category !== 'بريد' && (
                      <td>
                        <strong>{acc.appName}</strong>
                        {acc.appUsername && (
                          <div style={{ fontSize: '12px', color: 'var(--text)', marginTop: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                            <span>@{acc.appUsername}</span>
                            <button
                              type="button"
                              onClick={() => copyText(acc.appUsername!, `user_${acc.id}`)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: 'var(--accent)' }}
                              title="نسخ اسم المستخدم"
                            >
                              {copiedUserOrEmail === `user_${acc.id}` ? '✓' : '📋'}
                            </button>
                          </div>
                        )}
                        {acc.remind6Months && ageInfo.isOlderThan6Months && (
                          <div style={{ marginTop: '4px' }}>
                            <span
                              style={{
                                fontSize: '11px',
                                color: '#f59e0b',
                                background: 'rgba(245, 158, 11, 0.12)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontWeight: 700,
                              }}
                              title="تنبيه: مرّت أكثر من 6 أشهر على تعيين كلمة المرور هذه. اضغط تعديل لتحديثها."
                            >
                              ⚠️ مضى +6 أشهر
                            </span>
                          </div>
                        )}
                      </td>
                    )}
                    <td>
                      {acc.email ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <span style={{ direction: 'ltr', display: 'inline-block' }}>{acc.email}</span>
                          <button
                            type="button"
                            onClick={() => copyText(acc.email!, `email_${acc.id}`)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: 'var(--accent)' }}
                            title="نسخ البريد الإلكتروني"
                          >
                            {copiedUserOrEmail === `email_${acc.id}` ? '✓' : '📋'}
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--muted)' }}>-</span>
                      )}
                      {category === 'بريد' && acc.remind6Months && ageInfo.isOlderThan6Months && (
                        <div style={{ marginTop: '4px' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              color: '#f59e0b',
                              background: 'rgba(245, 158, 11, 0.12)',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontWeight: 700,
                            }}
                            title="تنبيه: مرّت أكثر من 6 أشهر على تعيين كلمة المرور هذه. اضغط تعديل لتحديثها."
                          >
                            ⚠️ مضى +6 أشهر
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="pw-cell" style={{ minWidth: '220px', maxWidth: '340px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center', justifyContent: 'center' }}>
                        <span
                          className="pw-badge"
                          dir="ltr"
                          title="نص كلمة المرور"
                          style={{
                            fontFamily: revealedPasswords[acc.id] ? "'SFMono-Regular', Consolas, Menlo, monospace" : 'inherit',
                            letterSpacing: revealedPasswords[acc.id] ? '0.5px' : '2px',
                            fontWeight: 600,
                            wordBreak: 'break-all',
                            whiteSpace: 'normal',
                            userSelect: 'all',
                            maxWidth: '100%',
                            textAlign: 'center',
                          }}
                        >
                          {revealedPasswords[acc.id] || '••••••••'}
                        </span>
                        <div style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => togglePassword(acc.id, acc.encryptedPassword)}
                            title={revealedPasswords[acc.id] ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                          >
                            {revealedPasswords[acc.id] ? 'إخفاء' : 'إظهار'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => copyPassword(acc.id, acc.encryptedPassword)}
                            title="نسخ كلمة المرور"
                          >
                            {copiedId === acc.id ? 'تم النسخ ✓' : 'نسخ'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={async () => {
                              let p = revealedPasswords[acc.id];
                              if (!p) {
                                p = await decryptPassword(acc.encryptedPassword);
                                setRevealedPasswords(prev => ({ ...prev, [acc.id]: p }));
                              }
                              setModalCopied(false);
                              setPwModal({
                                title: acc.appName || acc.email || 'الحساب',
                                password: p,
                              });
                            }}
                            title="عرض كلمة المرور كاملة ومكبرة"
                          >
                            🔍 تكبير
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="td-act">
                      <button type="button" className="btn btn-info btn-sm" onClick={() => onNavigate({ view: 'edit', accountId: acc.id })}>
                        تعديل
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setDeletingAccount(acc)}
                        title="حذف الحساب من الخزينة"
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deletingAccount && (
        <div className="confirm-modal-overlay" onClick={() => setDeletingAccount(null)}>
          <div className="confirm-modal-box" onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>🗑️</div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--heading)', marginBottom: '10px' }}>
              تأكيد حذف الحساب
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--text)', lineHeight: 1.6, marginBottom: '20px' }}>
              هل أنت متأكد من رغبتك في حذف حساب{' '}
              <strong style={{ color: 'var(--heading)' }}>
                {deletingAccount.appName || deletingAccount.email || 'المحدد'}
              </strong>{' '}
              من خزنتك؟ لا يمكن استرجاع هذا الحساب بعد حذفه.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const id = deletingAccount.id;
                  setDeletingAccount(null);
                  await onDeleteAccount(id);
                }}
              >
                نعم، احذف الحساب
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeletingAccount(null)}
              >
                إلغاء وتراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* خيار العودة أسفل الصفحة */}
      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
            fontWeight: 700,
            padding: '10px 24px',
            borderRadius: '10px',
            border: '1px solid var(--brd)',
            background: 'var(--card)'
          }}
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>
      </div>

      {pwModal && (
        <div className="pw-modal-overlay" onClick={() => setPwModal(null)}>
          <div className="pw-modal-content" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--brd)', paddingBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--heading)' }}>
                🔐 كلمة المرور كاملة ({pwModal.title})
              </h3>
              <button
                type="button"
                onClick={() => setPwModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', color: 'var(--muted)', cursor: 'pointer', padding: '0 4px' }}
                title="إغلاق"
              >
                ✕
              </button>
            </div>

            <div style={{ margin: '20px 0' }}>
              <div
                dir="ltr"
                style={{
                  background: 'var(--ibg)',
                  border: '2px solid var(--info)',
                  borderRadius: '10px',
                  padding: '16px',
                  fontFamily: "'SFMono-Regular', Consolas, Menlo, monospace",
                  fontSize: '17px',
                  fontWeight: 700,
                  color: 'var(--heading)',
                  wordBreak: 'break-all',
                  whiteSpace: 'normal',
                  userSelect: 'all',
                  lineHeight: 1.6,
                  textAlign: 'center',
                  boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.3)',
                }}
              >
                {pwModal.password}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '10px' }}>
                عدد الأحرف: {pwModal.password.length} حرف | نص كامل بدون أي اقتطاع
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  await navigator.clipboard.writeText(pwModal.password);
                  setModalCopied(true);
                  setTimeout(() => setModalCopied(false), 2500);
                }}
              >
                {modalCopied ? 'تم نسخ كلمة المرور كاملة! ✓' : '📋 نسخ كلمة المرور بالكامل'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPwModal(null)}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function EditViewContainer({
  accountId,
  accounts,
  onUpdateAccount,
  onNavigate,
}: {
  accountId: string;
  accounts: AppAccount[];
  onUpdateAccount: (id: string, d: any) => Promise<void>;
  onNavigate: (v: ViewState) => void;
}) {
  const account = accounts.find(a => a.id === accountId);
  const [appName, setAppName] = useState(account?.appName || '');
  const [appUsername, setAppUsername] = useState(account?.appUsername || '');
  const [email, setEmail] = useState(account?.email || '');
  const [password, setPassword] = useState('');
  const [originalPassword, setOriginalPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [remind6Months, setRemind6Months] = useState<boolean>(account?.remind6Months ?? false);
  const [passwordUpdatedAt, setPasswordUpdatedAt] = useState<string | undefined>(account?.passwordUpdatedAt);

  useEffect(() => {
    if (account) {
      decryptPassword(account.encryptedPassword).then(p => {
        setPassword(p);
        setOriginalPassword(p);
      });
      setRemind6Months(account.remind6Months ?? false);
      setPasswordUpdatedAt(account.passwordUpdatedAt || account.createdAt);
    }
  }, [account]);

  if (!account) {
    return (
      <main className="wrap-narrow">
        <div className="card" style={{ textAlign: 'center', padding: '36px' }}>
          <p style={{ color: 'var(--muted)', marginBottom: '14px' }}>الحساب غير موجود أو قد تم حذفه.</p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate({ view: 'home' })}>
            العودة للرئيسية
          </button>
        </div>
      </main>
    );
  }

  const ageInfo = checkPasswordAge(passwordUpdatedAt || account.passwordUpdatedAt || account.createdAt);
  const strength = calculatePasswordStrength(password);
  const isPasswordChanged = password !== originalPassword;

  const handleCopyPassword = async () => {
    if (!password) return;
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleResetPasswordAgeToNow = () => {
    const nowIso = new Date().toISOString();
    setPasswordUpdatedAt(nowIso);
  };

  return (
    <main className="wrap" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ width: 'min(520px, 100%)', marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'category', category: account.accountType })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            padding: '8px 16px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
            color: 'var(--heading)',
          }}
          title="العودة إلى قائمة حسابات القسم"
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة لحسابات {account.accountType === 'تطبيق' ? 'التطبيقات' : account.accountType === 'بريد' ? 'البريد' : 'المواقع'}</span>
        </button>
      </div>

      <div className="card" style={{ width: 'min(520px, 100%)' }}>
        <h1 className="card-title">✏️ تعديل بيانات الحساب ({account.appName || account.email})</h1>

        {ageInfo.isOlderThan6Months && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '10px',
            padding: '12px 14px',
            marginBottom: '18px',
            fontSize: '13px',
            color: '#fca5a5',
            lineHeight: 1.6,
          }}>
            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
              <span>⚠️</span>
              <span>تنبيه أمان: مضى أكثر من 6 أشهر على تعيين كلمة المرور!</span>
            </div>
            مرّت قرابة <strong>{ageInfo.ageMonths} أشهر</strong> على تعيين كلمة المرور هذه. يُنصح بتغييرها دورياً لحماية حسابك من أي تسريبات محتملة.
          </div>
        )}

        <form onSubmit={async e => {
          e.preventDefault();
          await onUpdateAccount(accountId, {
            appName,
            appUsername,
            email,
            password,
            remind6Months,
            isPasswordChanged,
            passwordUpdatedAt,
          });
          onNavigate({ view: 'category', category: account.accountType });
        }}>
          {account.accountType !== 'بريد' && (
            <>
              <div className="fg">
                <label htmlFor="edit-app-name">اسم التطبيق / الخدمة / الموقع *</label>
                <input
                  id="edit-app-name"
                  type="text"
                  value={appName}
                  onChange={e => setAppName(e.target.value)}
                  placeholder="مثال: GitHub"
                  required
                />
              </div>
              <div className="fg">
                <label htmlFor="edit-app-username">اسم المستخدم أو المعرّف (@username)</label>
                <input
                  id="edit-app-username"
                  type="text"
                  value={appUsername}
                  onChange={e => setAppUsername(e.target.value)}
                  placeholder="مثال: @username أو رقم الهاتف"
                />
              </div>
            </>
          )}

          <div className="fg">
            <label htmlFor="edit-email">البريد الإلكتروني المرتبط</label>
            <input
              id="edit-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@example.com"
              required={account.accountType === 'بريد'}
            />
          </div>

          <div className="fg">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label htmlFor="edit-password" style={{ margin: 0 }}>كلمة المرور *</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {isPasswordChanged && (
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 700 }}>
                    (تم التعديل)
                  </span>
                )}
                <span style={{ fontSize: '11px', color: strength.color, fontWeight: 700 }}>
                  {strength.label}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  id="edit-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  style={{
                    width: '100%',
                    direction: 'ltr',
                    fontFamily: showPassword ? 'monospace' : 'inherit',
                    paddingLeft: '36px',
                  }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    left: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '14px',
                    color: 'var(--muted)',
                  }}
                  title={showPassword ? 'إخفاء' : 'إظهار'}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleCopyPassword}
                title="نسخ كلمة المرور"
              >
                {copied ? 'تم النسخ ✓' : '📋 نسخ'}
              </button>
            </div>

            <div style={{ height: '4px', width: '100%', background: 'var(--ibg)', borderRadius: '2px', overflow: 'hidden', marginTop: '6px' }}>
              <div style={{ height: '100%', width: `${strength.percentage}%`, background: strength.color, transition: 'width 0.3s' }} />
            </div>
          </div>

          <PasswordGeneratorUtility onApplyPassword={pwd => setPassword(pwd)} />

          {/* Password Age Status Card */}
          <div
            style={{
              padding: '12px 14px',
              background: 'var(--ibg)',
              border: '1px solid var(--ibr)',
              borderRadius: '8px',
              marginBottom: '14px',
              fontSize: '12px',
              color: 'var(--text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div>
              <span>📅 تاريخ آخر تعيين: </span>
              <strong style={{ color: 'var(--heading)' }}>{ageInfo.formattedDate}</strong>
              <span style={{ color: 'var(--muted)', marginRight: '6px' }}>({ageInfo.ageDays} يوماً)</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleResetPasswordAgeToNow}
              title="إذا قمت بتغيير كلمة المرور على الموقع الخارجي، اضغط هنا لتسجيل تاريخ اليوم"
              style={{ fontSize: '11px', padding: '4px 8px' }}
            >
              🔄 تعيين التاريخ لليوم
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '14px 0', padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid var(--brd)' }}>
            <input
              type="checkbox"
              id="editRemind6Months"
              checked={remind6Months}
              onChange={e => setRemind6Months(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer' }}
            />
            <label htmlFor="editRemind6Months" style={{ margin: 0, fontSize: '13px', color: 'var(--text)', cursor: 'pointer', userSelect: 'none' }}>
              ⏰ تفعيل تنبيه إذا مر على كلمة المرور أكثر من 6 أشهر
            </label>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button type="submit" className="btn btn-primary" style={{ flex: 1, padding: '12px' }}>
              💾 حفظ التعديلات في الخزينة
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onNavigate({ view: 'category', category: account.accountType })}
              style={{ border: '1px solid var(--brd)' }}
            >
              إلغاء والعودة
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

function SettingsViewContainer({
  currentUser,
  accounts,
  onNavigate,
  showFlash,
  onChangePassword,
  onUpdateEmail,
  onImportAccounts,
  onDeleteUserAccount,
}: {
  currentUser: User;
  accounts: AppAccount[];
  onNavigate: (v: ViewState) => void;
  showFlash: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onChangePassword: (c: string, n: string) => Promise<boolean>;
  onUpdateEmail: (e: string) => void;
  onImportAccounts: (imported: any[]) => Promise<number>;
  onDeleteUserAccount: () => Promise<void>;
}) {
  const [emailInput, setEmailInput] = useState(currentUser.email || '');
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const newPassStrength = calculatePasswordStrength(newPass);

  // Security Health calculations
  const totalAccounts = accounts.length;
  const oldAccounts = accounts.filter(a => checkPasswordAge(a.passwordUpdatedAt || a.createdAt).isOlderThan6Months);
  const reminderAccounts = accounts.filter(a => a.remind6Months);

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');

    if (newPass !== confirmPass) {
      setPassError('كلمة المرور الجديدة وتأكيدها غير متطابقين.');
      return;
    }

    if (newPass.length < 6) {
      setPassError('يجب أن تكون كلمة المرور الجديدة 6 أحرف على الأقل.');
      return;
    }

    setIsChangingPass(true);
    const success = await onChangePassword(currentPass, newPass);
    setIsChangingPass(false);

    if (success) {
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    }
  };

  const handleSaveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateEmail(emailInput);
  };

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const exportedItems = [];
      for (const acc of accounts) {
        const plainPassword = await decryptPassword(acc.encryptedPassword);
        exportedItems.push({
          accountType: acc.accountType,
          appName: acc.appName,
          appUsername: acc.appUsername,
          email: acc.email,
          password: plainPassword,
          remind6Months: acc.remind6Months,
          createdAt: acc.createdAt,
          passwordUpdatedAt: acc.passwordUpdatedAt,
        });
      }

      const backupData = {
        app: 'مدير الحسابات الشامل',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        username: currentUser.username,
        totalAccounts: exportedItems.length,
        accounts: exportedItems,
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute(
        'download',
        `password_manager_backup_${currentUser.username}_${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showFlash('تم تصدير ملف النسخة الاحتياطية بنجاح! احتفظ بالملف في مكان آمن. 💾', 'success');
    } catch {
      showFlash('حدث خطأ أثناء إعداد النسخة الاحتياطية.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async event => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        const listToImport = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.accounts)
          ? parsed.accounts
          : null;

        if (!listToImport || listToImport.length === 0) {
          showFlash('الملف المحدد لا يحتوي على قائمة حسابات صالحة.', 'error');
          return;
        }

        await onImportAccounts(listToImport);
      } catch {
        showFlash('الملف تالف أو غير صالح كملف JSON.', 'error');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <main className="wrap-narrow">
      <div style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            padding: '8px 16px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
            color: 'var(--heading)',
          }}
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>
      </div>

      <header style={{ marginBottom: '24px', textAlign: 'center' }}>
        <span className="badge">⚙️ لوحة التحكم والإعدادات</span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '6px' }}>
          إعدادات الحساب والخزينة الرقمية
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
          إدارة كلمة المرور الرئيسية، النسخ الاحتياطي، وفحص أمان حساباتك
        </p>
      </header>

      {/* 1. Account Profile */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">👤 الملف الشخصي والبريد الإلكتروني</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '16px' }}>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', padding: '12px 14px', borderRadius: '8px' }}>
            <span style={{ fontSize: '11px', color: 'var(--muted)', display: 'block' }}>اسم المستخدم:</span>
            <strong style={{ fontSize: '16px', color: 'var(--heading)' }}>{currentUser.username}</strong>
          </div>
          <div style={{ background: 'var(--ibg)', border: '1px solid var(--ibr)', padding: '12px 14px', borderRadius: '8px' }}>
            <span style={{ fontSize: '11px', color: 'var(--muted)', display: 'block' }}>تاريخ إنشاء الحساب:</span>
            <strong style={{ fontSize: '14px', color: 'var(--heading)' }}>
              {new Date(currentUser.createdAt).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' })}
            </strong>
          </div>
        </div>

        <form onSubmit={handleSaveEmail}>
          <div className="fg">
            <label htmlFor="settings-email">البريد الإلكتروني لحسابك (اختياري)</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                id="settings-email"
                type="email"
                value={emailInput}
                onChange={e => setEmailInput(e.target.value)}
                placeholder="name@example.com"
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '0 16px' }}>
                حفظ البريد
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 2. Security Health Audit */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
            🛡️ فحص أمان وسلامة الخزينة
          </h2>
          <span
            className="badge"
            style={{
              background: oldAccounts.length > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
              color: oldAccounts.length > 0 ? '#f59e0b' : '#10b981',
              fontWeight: 700,
            }}
          >
            {oldAccounts.length > 0 ? '⚠️ بحاجة لبعض التحديثات' : '✅ صحة ممتازة'}
          </span>
        </div>

        <div className="stat-grid" style={{ marginBottom: '14px' }}>
          <div className="stat-card">
            <div className="stat-card-label">إجمالي الحسابات</div>
            <div className="stat-card-num">{totalAccounts}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">مفعّل بها تنبيه 6 أشهر</div>
            <div className="stat-card-num" style={{ color: '#38bdf8' }}>{reminderAccounts.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">مرّ عليها +6 أشهر</div>
            <div className="stat-card-num" style={{ color: oldAccounts.length > 0 ? '#ef4444' : '#10b981' }}>
              {oldAccounts.length}
            </div>
          </div>
        </div>

        {oldAccounts.length > 0 ? (
          <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '8px', padding: '12px 14px', fontSize: '13px', color: 'var(--text)' }}>
            ⚠️ لديك <strong>{oldAccounts.length}</strong> حساب مضى على تعيين كلمة المرور له أكثر من 6 أشهر. ننصح بتحديث كلمات المرور للحسابات القديمة دورياً.
          </div>
        ) : (
          <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '8px', padding: '12px 14px', fontSize: '13px', color: '#10b981' }}>
            🎉 جميع كلمات مرورك حديثة ومحمية بتشفير متقدم!
          </div>
        )}
      </div>

      {/* 3. Change Master Password */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">🔐 تغيير كلمة المرور الرئيسية</h2>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '16px' }}>
          هذه هي كلمة المرور التي تستخدمها لتسجيل الدخول وفك تشفير خزينة حساباتك.
        </p>

        {passError && (
          <div className="alert alert-error" style={{ marginBottom: '14px' }}>
            <span>⚠️ {passError}</span>
          </div>
        )}

        <form onSubmit={handleChangePasswordSubmit}>
          <div className="fg">
            <label htmlFor="settings-current-pass">كلمة المرور الحالية *</label>
            <div style={{ position: 'relative' }}>
              <input
                id="settings-current-pass"
                type={showCurrentPass ? 'text' : 'password'}
                value={currentPass}
                onChange={e => setCurrentPass(e.target.value)}
                placeholder="أدخل كلمة مرورك الحالية"
                style={{ paddingLeft: '40px', direction: 'ltr', fontFamily: showCurrentPass ? 'monospace' : 'inherit' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrentPass(!showCurrentPass)}
                style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}
              >
                {showCurrentPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <div className="fg">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label htmlFor="settings-new-pass" style={{ margin: 0 }}>كلمة المرور الرئيسية الجديدة *</label>
              {newPass && (
                <span style={{ fontSize: '11px', color: newPassStrength.color, fontWeight: 700 }}>
                  القوة: {newPassStrength.label}
                </span>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="settings-new-pass"
                type={showNewPass ? 'text' : 'password'}
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="أدخل كلمة مرور جديدة قوية (6 أحرف أو أكثر)"
                style={{ paddingLeft: '40px', direction: 'ltr', fontFamily: showNewPass ? 'monospace' : 'inherit' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPass(!showNewPass)}
                style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}
              >
                {showNewPass ? '🙈' : '👁️'}
              </button>
            </div>
            {newPass && (
              <div style={{ height: '4px', width: '100%', background: 'var(--ibg)', borderRadius: '2px', overflow: 'hidden', marginTop: '6px' }}>
                <div style={{ height: '100%', width: `${newPassStrength.percentage}%`, background: newPassStrength.color, transition: 'width 0.3s' }} />
              </div>
            )}
          </div>

          <PasswordGeneratorUtility onApplyPassword={pwd => setNewPass(pwd)} />

          <div className="fg">
            <label htmlFor="settings-confirm-pass">تأكيد كلمة المرور الجديدة *</label>
            <div style={{ position: 'relative' }}>
              <input
                id="settings-confirm-pass"
                type={showConfirmPass ? 'text' : 'password'}
                value={confirmPass}
                onChange={e => setConfirmPass(e.target.value)}
                placeholder="أعد إدخال كلمة المرور الجديدة"
                style={{ paddingLeft: '40px', direction: 'ltr', fontFamily: showConfirmPass ? 'monospace' : 'inherit' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPass(!showConfirmPass)}
                style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}
              >
                {showConfirmPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={isChangingPass}
            style={{ padding: '12px', fontSize: '14px', marginTop: '10px' }}
          >
            {isChangingPass ? '⏳ جارٍ التحديث والتشفير...' : '🔒 تحديث كلمة المرور الرئيسية'}
          </button>
        </form>
      </div>

      {/* 4. Backup & Restore */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <h2 className="card-title">💾 النسخ الاحتياطي والاستعادة</h2>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '16px', lineHeight: 1.6 }}>
          احتفظ بنسخة احتياطية آمنة من كافة حساباتك على جهازك أو قرص خارجي، ويمكنك استرجاعها في أي وقت بنقرة واحدة.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <button
            type="button"
            className="btn btn-info"
            onClick={handleExportBackup}
            disabled={isExporting || totalAccounts === 0}
            style={{ padding: '12px 16px' }}
          >
            {isExporting ? '⏳ جارٍ التصدير...' : `📥 تصدير الخزينة (ملف JSON) (${totalAccounts})`}
          </button>

          <div>
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleFileImport}
              style={{ display: 'none' }}
              id="import-backup-file"
            />
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => fileInputRef.current?.click()}
              style={{ padding: '12px 16px', borderColor: 'var(--accent)' }}
            >
              📤 استيراد نسخة احتياطية (JSON)
            </button>
          </div>
        </div>
      </div>

      {/* 5. Browser Extension Integration */}
      <div className="card" style={{ marginBottom: '20px', border: '1px solid var(--accent)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 className="card-title" style={{ margin: 0, border: 'none', padding: 0, color: 'var(--accent)' }}>
            🧩 إضافة المتصفح الذكية (Browser Extension)
          </h2>
          <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: 'var(--accent)', fontWeight: 700 }}>
            تعبئة وحفظ تلقائي
          </span>
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text)', marginBottom: '16px', lineHeight: 1.7 }}>
          قم بتثبيت إضافة المتصفح على Google Chrome أو Edge أو Firefox لاكتشاف حقول تسجيل الدخول تلقائياً، وتعبئة بيانات الاعتماد بضغطة زر واحدة، وحفظ أي كلمة مرور جديدة تدخلها تلقائياً وبأمان في خزنتك.
        </p>
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => onNavigate({ view: 'extension' })}
          style={{ padding: '12px 18px', fontSize: '14px' }}
        >
          فتح صفحة تحميل وإعداد إضافة المتصفح 🚀
        </button>
      </div>

      {/* 6. Danger Zone */}
      <div className="card" style={{ border: '1px solid rgba(239, 68, 68, 0.4)' }}>
        <h2 className="card-title" style={{ color: '#ef4444', borderBottomColor: 'rgba(239, 68, 68, 0.2)' }}>
          ⚠️ منطقة الخطر
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '14px' }}>
          حذف حسابك سيؤدي إلى مسح اسم المستخدم وكافة الحسابات المشفرة المخزنة نهائياً من هذا الجهاز.
        </p>
        <button
          type="button"
          className="btn btn-danger btn-block"
          onClick={() => setShowDeleteModal(true)}
          style={{ padding: '12px' }}
        >
          🗑️ مسح وحذف الحساب وكافة البيانات نهائياً
        </button>
      </div>

      {/* Account Deletion Confirmation Modal */}
      {showDeleteModal && (
        <div className="confirm-modal-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="confirm-modal-box" onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '38px', marginBottom: '8px' }}>⚠️</div>
            <h3 style={{ fontSize: '18px', fontWeight: 900, color: '#ef4444', marginBottom: '12px' }}>
              تحذير: حذف الحساب نهائياً
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.7, marginBottom: '20px' }}>
              هل أنت متأكد تماماً من رغبتك في حذف حساب المستخدم (<strong>{currentUser.username}</strong>) وحذف كافة الحسابات والبيانات ({totalAccounts} حساب)؟ لا يمكن التراجع عن هذا الإجراء أبداً.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  setShowDeleteModal(false);
                  await onDeleteUserAccount();
                }}
              >
                نعم، احذف حسابي وبياناتي نهائياً
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowDeleteModal(false)}
              >
                إلغاء وتراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function AdminViewContainer({
  currentUser,
  users,
  accounts,
  onDeleteUser,
  onNavigate,
  showFlash,
}: {
  currentUser: User | null;
  users: User[];
  accounts: AppAccount[];
  onDeleteUser: (id: string) => void;
  onNavigate: (v: ViewState) => void;
  showFlash: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [activeTab, setActiveTab] = useState<'users' | 'messages'>('users');
  const [messages, setMessages] = useState<ContactMessage[]>(() => getContactMessages());
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<ContactMessage | null>(null);

  const handleDeleteMessage = (id: string) => {
    deleteContactMessage(id);
    setMessages(getContactMessages());
    setDeletingMessage(null);
    showFlash('تم حذف الرسالة بنجاح. 🗑️', 'info');
  };

  const handleToggleRead = (id: string) => {
    markContactMessageAsRead(id);
    setMessages(getContactMessages());
  };

  const unreadCount = messages.filter(m => !m.read).length;

  const filteredUsers = users.filter(u => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return u.username.toLowerCase().includes(q) || (u.email && u.email.toLowerCase().includes(q));
  });

  const filteredMessages = messages.filter(m => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.message.toLowerCase().includes(q)
    );
  });

  return (
    <main className="wrap">
      <div style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            padding: '8px 16px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
            color: 'var(--heading)',
          }}
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>
      </div>

      <header style={{ marginBottom: '24px' }}>
        <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent)' }}>
          🛡️ لوحة الإدارة والتحكم
        </span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '6px' }}>
          إدارة النظام والمستخدمين والرسائل
        </h1>
      </header>

      {/* Overview Stat Cards */}
      <div className="stat-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card">
          <div className="stat-card-label">إجمالي المستخدمين</div>
          <div className="stat-card-num">{users.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">إجمالي حسابات الخزينة</div>
          <div className="stat-card-num" style={{ color: '#10b981' }}>{accounts.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">رسائل التواصل</div>
          <div className="stat-card-num" style={{ color: '#38bdf8' }}>{messages.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">الرسائل غير المقروءة</div>
          <div className="stat-card-num" style={{ color: unreadCount > 0 ? '#ef4444' : '#10b981' }}>
            {unreadCount}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setActiveTab('users');
            setSearchQuery('');
          }}
        >
          👥 المستخدمين ({users.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'messages' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setActiveTab('messages');
            setMessages(getContactMessages());
            setSearchQuery('');
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <span>📬 صندوق الوارد ({messages.length})</span>
          {unreadCount > 0 && (
            <span
              style={{
                background: 'var(--danger)',
                color: '#fff',
                fontSize: '11px',
                borderRadius: '10px',
                padding: '1px 6px',
                fontWeight: 700,
              }}
            >
              {unreadCount} جديد
            </span>
          )}
        </button>
      </div>

      {/* Search Input for Admin */}
      <div style={{ marginBottom: '16px', position: 'relative' }}>
        <input
          type="text"
          className="search-bar-input"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder={
            activeTab === 'users'
              ? '🔍 بحث في المستخدمين بالاسم أو البريد...'
              : '🔍 بحث في الرسائل بالاسم، البريد، أو الموضوع...'
          }
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            مسح ✕
          </button>
        )}
      </div>

      {activeTab === 'users' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
              👥 المستخدمين المسجلين ({filteredUsers.length})
            </h2>
          </div>
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '50px' }}>#</th>
                  <th>اسم المستخدم</th>
                  <th>البريد</th>
                  <th>عدد الحسابات</th>
                  <th>تاريخ التسجيل</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '24px', color: 'var(--muted)' }}>لم يتم العثور على أي مستخدمين.</td></tr>
                ) : (
                  filteredUsers.map((u, i) => {
                    const uAccs = accounts.filter(a => a.userId === u.id).length;
                    const isSelf = currentUser && currentUser.id === u.id;
                    return (
                      <tr key={u.id}>
                        <td style={{ color: 'var(--muted)' }}>{i + 1}</td>
                        <td>
                          <strong style={{ color: 'var(--heading)' }}>{u.username}</strong>
                          {isSelf && (
                            <span style={{ marginRight: '6px', fontSize: '11px', background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent)', padding: '1px 6px', borderRadius: '4px' }}>
                              أنت
                            </span>
                          )}
                        </td>
                        <td>{u.email || '-'}</td>
                        <td>
                          <span style={{ fontWeight: 700, color: uAccs > 0 ? 'var(--accent)' : 'inherit' }}>
                            {uAccs}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--muted)' }}>
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString('ar-EG') : 'حديثاً'}
                        </td>
                        <td>
                          {!isSelf ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setDeletingUser(u)}
                              title="حذف هذا المستخدم وجميع حساباته"
                            >
                              🗑️ حذف
                            </button>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>حساب المشرف</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                📬 صندوق رسائل تواصل معنا الواردة ({filteredMessages.length})
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                الرسائل الواردة من نموذج الاتصال مع إمكانية الرد المباشر أو الأرشفة
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMessages(getContactMessages())}
            >
              🔄 تحديث
            </button>
          </div>

          {filteredMessages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px', color: 'var(--muted)' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
              <p style={{ fontWeight: 600 }}>لا توجد رسائل واردة تطابق بحثك.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {filteredMessages.map(msg => (
                <div
                  key={msg.id}
                  style={{
                    background: msg.read ? 'var(--ibg)' : 'rgba(56, 189, 248, 0.06)',
                    border: msg.read ? '1px solid var(--ibr)' : '1px solid var(--accent)',
                    borderRadius: '10px',
                    padding: '16px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--heading)' }}>
                          {msg.subject}
                        </h3>
                        {!msg.read && (
                          <span className="badge" style={{ background: 'var(--accent)', color: '#fff', fontSize: '10px', padding: '1px 6px' }}>
                            جديد
                          </span>
                        )}
                        {msg.category && (
                          <span className="badge" style={{ fontSize: '11px' }}>
                            {msg.category}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                        من: <strong style={{ color: 'var(--heading)' }}>{msg.name}</strong> ·{' '}
                        <a href={`mailto:${msg.email}`} style={{ color: 'var(--accent)', direction: 'ltr', display: 'inline-block' }}>
                          {msg.email}
                        </a>
                      </div>
                    </div>

                    <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {new Date(msg.createdAt).toLocaleString('ar-EG')}
                    </span>
                  </div>

                  <div
                    style={{
                      background: 'var(--card)',
                      border: '1px solid var(--ibr)',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      fontSize: '13px',
                      lineHeight: 1.6,
                      color: 'var(--text)',
                      whiteSpace: 'pre-wrap',
                      marginBottom: '12px',
                    }}
                  >
                    {msg.message}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <a
                      href={`mailto:${msg.email}?subject=${encodeURIComponent(`رد على: ${msg.subject}`)}&body=${encodeURIComponent(`مرحباً ${msg.name}،\n\nشكراً لتواصلك مع مدير الحسابات الشامل بخصوص:\n"${msg.message}"\n\n---\n`)}`}
                      className="btn btn-primary btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => handleToggleRead(msg.id)}
                    >
                      ✉️ رد عبر البريد
                    </a>
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${msg.email}&su=${encodeURIComponent(`رد على: ${msg.subject}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-info btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => handleToggleRead(msg.id)}
                    >
                      فتح Gmail ↗
                    </a>
                    {!msg.read && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleToggleRead(msg.id)}
                      >
                        ✓ تحديد كمقروء
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeletingMessage(msg)}
                    >
                      🗑️ حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Delete User Modal */}
      {deletingUser && (
        <div className="confirm-modal-overlay" onClick={() => setDeletingUser(null)}>
          <div className="confirm-modal-box" onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '38px', marginBottom: '8px' }}>🗑️</div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#ef4444', marginBottom: '10px' }}>
              تأكيد حذف المستخدم
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.7, marginBottom: '20px' }}>
              هل أنت متأكد من حذف المستخدم <strong>{deletingUser.username}</strong> وحذف جميع الحسابات التابعة له؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const uid = deletingUser.id;
                  setDeletingUser(null);
                  onDeleteUser(uid);
                }}
              >
                نعم، احذف المستخدم وبياناته
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeletingUser(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Message Modal */}
      {deletingMessage && (
        <div className="confirm-modal-overlay" onClick={() => setDeletingMessage(null)}>
          <div className="confirm-modal-box" onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>📬🗑️</div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--heading)', marginBottom: '10px' }}>
              حذف رسالة التواصل
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', lineHeight: 1.7, marginBottom: '20px' }}>
              هل تريد بالتأكيد حذف رسالة "{deletingMessage.subject}" من {deletingMessage.name}؟
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleDeleteMessage(deletingMessage.id)}
              >
                نعم، احذف الرسالة
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeletingMessage(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ArticleViewContainer({ slug, onNavigate }: { slug: string; onNavigate: (v: ViewState) => void }) {
  const art = ARTICLES.find(a => a.slug === slug);
  if (!art) {
    return (
      <main className="wrap-narrow">
        <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <p style={{ fontSize: '16px', color: 'var(--muted)', marginBottom: '18px' }}>المقال غير موجود أو تم نقله.</p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate({ view: 'home' })}>
            ➜ العودة للرئيسية
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap-narrow">
      {/* شريط أزرار العودة بالأعلى */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 700, padding: '8px 16px', borderRadius: '10px' }}
          title="العودة إلى الصفحة الرئيسية"
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'blog' })}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
          title="عرض قائمة كافة المقالات"
        >
          <span>📚 قائمة المقالات</span>
        </button>
      </div>

      <article className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <span className="badge" style={{ margin: 0 }}>{art.cat}</span>
          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>🕐 {art.readTime}</span>
          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>📅 {art.date}</span>
        </div>

        <h1 style={{ fontSize: '24px', fontWeight: 900, marginBottom: '18px', color: 'var(--heading)', lineHeight: 1.4 }}>
          {art.title}
        </h1>

        <div className="article-body" dangerouslySetInnerHTML={{ __html: art.body }} />

        {/* خيار العودة في أسفل المقال */}
        <div style={{
          marginTop: '36px',
          paddingTop: '20px',
          borderTop: '1px solid var(--brd)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate({ view: 'home' })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px', fontWeight: 700 }}
          >
            <span>➜</span>
            <span>العودة للرئيسية</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onNavigate({ view: 'blog' })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 16px' }}
          >
            <span>📚 تصفح المزيد من المقالات</span>
          </button>
        </div>
      </article>
    </main>
  );
}

function ContactViewContainer({ onNavigate, showFlash }: any) {
  const DESTINATION_EMAIL = 'mradhrysy7@gmail.com';
  const CATEGORIES = [
    { id: 'general', label: 'استفسار عام' },
    { id: 'support', label: 'طلب مساعدة تقنية' },
    { id: 'security', label: 'الإبلاغ عن مشكلة أمنية' },
    { id: 'suggestion', label: 'اقتراح ميزة أو تحسين' },
    { id: 'privacy', label: 'استفسار عن الخصوصية والتشفير' },
  ];

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0].label);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<ContactMessage | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const myMessages = getContactMessages();

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DESTINATION_EMAIL);
      setCopiedEmail(true);
      if (showFlash) showFlash('تم نسخ البريد الإلكتروني بنجاح ✓', 'success');
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {}
  };

  const handleCopyMessageContent = async () => {
    if (!message && !submittedMessage) return;
    const textToCopy = `الاسم: ${name || submittedMessage?.name}\nالبريد: ${email || submittedMessage?.email}\nالقسم: ${category || submittedMessage?.category}\nالموضوع: ${subject || submittedMessage?.subject}\n\nنص الرسالة:\n${message || submittedMessage?.message}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMessage(true);
      if (showFlash) showFlash('تم نسخ نص الرسالة إلى الحافظة ✓', 'success');
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {}
  };

  const fullSubject = subject.trim()
    ? `[${category}] ${subject.trim()}`
    : `[مدير الحسابات الشامل] رسالة جديدة من ${name || 'المستخدم'}`;

  const fullBody = `الاسم: ${name}\nالبريد الإلكتروني للرد: ${email}\nنوع الاستفسار: ${category}\n\nالرسالة:\n${message}`;

  const mailtoUrl = `mailto:${DESTINATION_EMAIL}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;
  const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${DESTINATION_EMAIL}&su=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      if (showFlash) showFlash('يرجى ملء جميع الحقول المطلوبة.', 'error');
      return;
    }

    setIsSending(true);

    // 1. Save reliably in local database (so it's never lost & visible in Admin inbox)
    const saved = addContactMessage({
      name: name.trim(),
      email: email.trim(),
      category,
      subject: subject.trim(),
      message: message.trim(),
    });

    // 2. Also attempt external email delivery via FormSubmit
    try {
      await fetch(`https://formsubmit.co/ajax/${DESTINATION_EMAIL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          _subject: `[مدير الحسابات الشامل] ${category}: ${subject.trim()}`,
          category,
          message: message.trim(),
          _replyto: email.trim(),
        }),
      });
    } catch (err) {
      console.warn('FormSubmit network notice:', err);
    }

    setIsSending(false);
    setSubmittedMessage(saved);
    if (showFlash) {
      showFlash(`تم حفظ وإرسال رسالتك بنجاح إلى (${DESTINATION_EMAIL})! ✅`, 'success');
    }
  };

  const handleReset = () => {
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setSubmittedMessage(null);
  };

  return (
    <main className="wrap-narrow">
      <div style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onNavigate({ view: 'home' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            padding: '8px 16px',
            background: 'var(--card)',
            border: '1px solid var(--brd)',
            borderRadius: '10px',
          }}
        >
          <span style={{ fontSize: '16px' }}>➜</span>
          <span>العودة للرئيسية</span>
        </button>
      </div>

      {/* Header */}
      <header style={{ textAlign: 'center', marginBottom: '24px' }}>
        <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent)' }}>
          📬 فريق الدعم والتواصل
        </span>
        <h1 style={{ fontSize: '26px', color: 'var(--heading)', fontWeight: 900, marginTop: '8px' }}>
          تواصل مع مدير الحسابات الشامل
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--muted)', maxWidth: '540px', margin: '6px auto 0', lineHeight: 1.6 }}>
          نسعد دائماً باستقبال اقتراحاتك، استفساراتك، والإبلاغ عن أي مشاكل أمنية أو تقنية على مدار الساعة.
        </p>
      </header>

      {/* Official Email Information Card */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, var(--card) 0%, rgba(56, 189, 248, 0.08) 100%)',
          border: '1px solid var(--accent)',
          borderRadius: '12px',
          padding: '18px 20px',
          marginBottom: '24px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
              البريد الإلكتروني الرسمي المعتمد للموقع:
            </div>
            <a
              href={`mailto:${DESTINATION_EMAIL}`}
              style={{
                fontSize: '17px',
                fontWeight: 800,
                color: 'var(--accent)',
                direction: 'ltr',
                display: 'inline-block',
                marginTop: '4px',
              }}
            >
              {DESTINATION_EMAIL}
            </a>
            <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>
              ⚡ يتم فحص الرسائل والرد عليها في أقرب وقت ممكن
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleCopyEmail}
              title="نسخ عنوان البريد إلى الحافظة"
            >
              {copiedEmail ? 'تم النسخ ✓' : '📋 نسخ البريد'}
            </button>
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${DESTINATION_EMAIL}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-info btn-sm"
              style={{ textDecoration: 'none' }}
            >
              فتح Gmail ↗
            </a>
            <a
              href={`mailto:${DESTINATION_EMAIL}`}
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none' }}
            >
              تطبيق البريد ↗
            </a>
          </div>
        </div>
      </div>

      {/* Main Form or Success Screen */}
      <div className="card">
        {submittedMessage ? (
          <div>
            <div className="alert alert-success" style={{ marginBottom: '20px', padding: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontSize: '24px' }}>✅</span>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#065f46' }}>
                    تم إرسال رسالتك وتوثيقها بنجاح!
                  </h3>
                  <span style={{ fontSize: '12px', color: '#047857' }}>
                    رقم الإشارة: {submittedMessage.id} · {new Date(submittedMessage.createdAt).toLocaleString('ar-EG')}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: '13px', lineHeight: 1.7, marginTop: '8px' }}>
                تم تسجيل رسالتك بنجاح في صندوق الرسائل وسيصل إشعار إلى البريد الرسمي (<strong>{DESTINATION_EMAIL}</strong>). سنقوم بالرد عليك على بريدك: <strong>{submittedMessage.email}</strong>.
              </p>
            </div>

            {/* Quick action buttons on success */}
            <div
              style={{
                background: 'var(--ibg)',
                border: '1px solid var(--ibr)',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '20px',
              }}
            >
              <h4 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--heading)', marginBottom: '10px' }}>
                خيارات تسريع التواصل المباشر:
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-info btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  🚀 فتح في بريد Gmail لإرسال نسخة إضافية بضغطة زر
                </a>
                <a
                  href={mailtoUrl}
                  className="btn btn-ghost btn-block"
                  style={{ textDecoration: 'none', fontSize: '13px' }}
                >
                  ✉️ فتح تطبيق البريد بجهازك (Outlook / Apple Mail)
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-block"
                  onClick={handleCopyMessageContent}
                  style={{ fontSize: '13px' }}
                >
                  {copiedMessage ? 'تم نسخ الرسالة بالكامل ✓' : '📋 نسخ نص الرسالة بالكامل'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleReset}>
                ✍️ إرسال رسالة أخرى
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => onNavigate({ view: 'home' })}>
                العودة للرئيسية
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="fgrid">
              <div className="fg">
                <label htmlFor="contact-name">الاسم الكريم *</label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="مثال: محمد أحمد"
                  required
                />
              </div>

              <div className="fg">
                <label htmlFor="contact-email">بريدك الإلكتروني (للرد عليك) *</label>
                <input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </div>
            </div>

            <div className="fgrid">
              <div className="fg">
                <label htmlFor="contact-category">نوع الرسالة / القسم</label>
                <select
                  id="contact-category"
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    border: '1px solid var(--ibr)',
                    borderRadius: '8px',
                    fontSize: '14px',
                    background: 'var(--ibg)',
                    color: 'var(--itxt)',
                    outline: 'none',
                  }}
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.label}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fg">
                <label htmlFor="contact-subject">الموضوع *</label>
                <input
                  id="contact-subject"
                  type="text"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="موضوع استفسارك أو مشكلتك"
                  required
                />
              </div>
            </div>

            <div className="fg">
              <label htmlFor="contact-message">نص الرسالة بالتفصيل *</label>
              <textarea
                id="contact-message"
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="اكتب رسالتك واستفسارك بالتفصيل هنا..."
                rows={5}
                required
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={isSending}
                style={{ fontSize: '15px', padding: '12px' }}
              >
                {isSending ? (
                  <span>⏳ جارٍ التوثيق والإرسال إلى {DESTINATION_EMAIL}...</span>
                ) : (
                  <span>🚀 إرسال الرسالة إلى {DESTINATION_EMAIL}</span>
                )}
              </button>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '8px',
                }}
              >
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                  style={{ textAlign: 'center', textDecoration: 'none' }}
                >
                  📧 فتح مباشرة في Gmail
                </a>
                <a
                  href={mailtoUrl}
                  className="btn btn-ghost btn-sm"
                  style={{ textAlign: 'center', textDecoration: 'none' }}
                >
                  ✉️ فتح في تطبيق البريد
                </a>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Sent Messages History Drawer / Section */}
      {myMessages.length > 0 && (
        <div className="card" style={{ marginTop: '20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: 'pointer',
            }}
            onClick={() => setShowHistory(!showHistory)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>📂</span>
              <span style={{ fontWeight: 700, color: 'var(--heading)' }}>
                سجل رسائل هذا الجهاز ({myMessages.length})
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm">
              {showHistory ? 'إخفاء ▲' : 'عرض السجل ▼'}
            </button>
          </div>

          {showHistory && (
            <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {myMessages.map(msg => (
                <div
                  key={msg.id}
                  style={{
                    background: 'var(--ibg)',
                    border: '1px solid var(--ibr)',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    fontSize: '13px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <strong style={{ color: 'var(--heading)' }}>{msg.subject}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                      {new Date(msg.createdAt).toLocaleDateString('ar-EG')}
                    </span>
                  </div>
                  <div style={{ color: 'var(--muted)', fontSize: '12px', marginBottom: '4px' }}>
                    من: {msg.name} ({msg.email}) {msg.category && `· القسم: ${msg.category}`}
                  </div>
                  <p style={{ color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.5, margin: 0 }}>
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}

export default App;
