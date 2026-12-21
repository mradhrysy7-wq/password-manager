// Local storage is used strictly for non-sensitive UI preferences (theme).
// User accounts, sessions, encryption keys, and vault passwords are never stored in localStorage.

const THEME_KEY = 'theme';

export function getSavedTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

// One-time cleanup of any legacy client-side vault keys from older versions
export function purgeLegacyVaultStorage(): void {
  const legacyKeys = [
    'pwm_users_v1',
    'pwm_accounts_v1',
    'pwm_session_v1',
    'pwm_last_active_v1',
    'pwm_contact_messages_v1',
  ];
  try {
    for (const key of legacyKeys) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
