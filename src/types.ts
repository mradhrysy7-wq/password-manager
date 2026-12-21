export type AccountType = 'تطبيق' | 'بريد' | 'موقع';
export type UserRole = 'user' | 'admin';

export interface User {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string;
  accountsCount?: number;
}

export interface AppAccount {
  id: number;
  userId: number;
  accountType: AccountType;
  appName: string;
  appUsername: string;
  email: string;
  appUrl: string;
  hasPassword: boolean;
  remind6Months: boolean;
  createdAt: string;
  passwordUpdatedAt: string;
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
  | { view: 'edit'; accountId: number }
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
