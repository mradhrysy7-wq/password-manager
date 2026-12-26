import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  generateSecurePassword,
  calculatePasswordStrength,
  PasswordGeneratorOptions,
} from '../utils/crypto';

const DEFAULT_GENERATOR_OPTIONS: Required<PasswordGeneratorOptions> = {
  length: 16,
  includeUppercase: true,
  includeLowercase: true,
  includeNumbers: true,
  includeSymbols: true,
};

export function cleanStrengthLabel(label: string): string {
  return label.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim();
}

export function getStrengthAccent(score: number, fallback: string): string {
  if (score >= 4) return '#10B981';
  if (score === 3) return '#60A5FA';
  if (score === 2) return '#D97706';
  if (score === 1) return '#EF4444';
  return fallback;
}

interface PasswordGeneratorUtilityProps {
  onApplyPassword: (password: string) => void;
  initialIsOpen?: boolean;
  embedded?: boolean;
}

export const PasswordGeneratorUtility: React.FC<PasswordGeneratorUtilityProps> = ({
  onApplyPassword,
  initialIsOpen = false,
  embedded = false,
}) => {
  const [isOpen, setIsOpen] = useState(initialIsOpen || embedded);
  const [length, setLength] = useState(DEFAULT_GENERATOR_OPTIONS.length);
  const [includeUppercase, setIncludeUppercase] = useState(DEFAULT_GENERATOR_OPTIONS.includeUppercase);
  const [includeLowercase, setIncludeLowercase] = useState(DEFAULT_GENERATOR_OPTIONS.includeLowercase);
  const [includeNumbers, setIncludeNumbers] = useState(DEFAULT_GENERATOR_OPTIONS.includeNumbers);
  const [includeSymbols, setIncludeSymbols] = useState(DEFAULT_GENERATOR_OPTIONS.includeSymbols);

  // Kept strictly in React memory; regenerated freshly via Web Crypto on every page load/refresh
  const [generatedPassword, setGeneratedPassword] = useState<string>(() =>
    generateSecurePassword(DEFAULT_GENERATOR_OPTIONS)
  );
  const [copied, setCopied] = useState(false);
  const hasMountedRef = useRef(false);

  const handleGenerate = useCallback(() => {
    const opts: PasswordGeneratorOptions = {
      length,
      includeUppercase,
      includeLowercase,
      includeNumbers,
      includeSymbols,
    };
    setGeneratedPassword(generateSecurePassword(opts));
    setCopied(false);
  }, [length, includeUppercase, includeLowercase, includeNumbers, includeSymbols]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (isOpen || embedded) {
      handleGenerate();
    }
  }, [isOpen, embedded, handleGenerate]);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && (isOpen || embedded)) {
        handleGenerate();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [isOpen, embedded, handleGenerate]);

  const handleCopy = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  const handleApply = () => {
    if (!generatedPassword) return;
    onApplyPassword(generatedPassword);
  };

  const strength = calculatePasswordStrength(generatedPassword);
  const strengthLabel = cleanStrengthLabel(strength.label);
  const strengthColor = getStrengthAccent(strength.score, strength.color);

  if (!isOpen && !embedded) {
    return (
      <div style={{ margin: '8px 0 14px' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setIsOpen(true);
            handleGenerate();
          }}
        >
          <KeyRound size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>توليد كلمة مرور قوية</span>
        </button>
      </div>
    );
  }

  return (
    <div className={embedded ? 'gen-widget' : 'gen-widget gen-widget-boxed'}>
      {!embedded && (
        <div className="gen-header">
          <span className="gen-header-title">مولّد كلمات المرور</span>
          <button
            type="button"
            className="nav-icon-btn"
            style={{ width: '28px', height: '28px' }}
            onClick={() => setIsOpen(false)}
            aria-label="إغلاق المولّد"
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="gen-length-row">
        <label htmlFor={embedded ? 'pwd-length-home' : 'pwd-length'}>طول كلمة المرور</label>
        <span className="gen-length-value">{length} حرفاً</span>
      </div>

      <input
        id={embedded ? 'pwd-length-home' : 'pwd-length'}
        type="range"
        min={8}
        max={32}
        value={length}
        className="gen-slider"
        onChange={e => setLength(parseInt(e.target.value, 10))}
      />

      <div className="gen-options">
        <label className="ui-check-label">
          <input
            type="checkbox"
            className="ui-check-input"
            checked={includeNumbers}
            onChange={e => setIncludeNumbers(e.target.checked)}
          />
          <span className="ui-check-box" aria-hidden="true">
            {includeNumbers && <Check size={11} strokeWidth={2.2} />}
          </span>
          <span>أرقام (0-9)</span>
        </label>

        <label className="ui-check-label">
          <input
            type="checkbox"
            className="ui-check-input"
            checked={includeSymbols}
            onChange={e => setIncludeSymbols(e.target.checked)}
          />
          <span className="ui-check-box" aria-hidden="true">
            {includeSymbols && <Check size={11} strokeWidth={2.2} />}
          </span>
          <span>رموز (!@#)</span>
        </label>

        <label className="ui-check-label">
          <input
            type="checkbox"
            className="ui-check-input"
            checked={includeUppercase}
            onChange={e => setIncludeUppercase(e.target.checked)}
          />
          <span className="ui-check-box" aria-hidden="true">
            {includeUppercase && <Check size={11} strokeWidth={2.2} />}
          </span>
          <span>أحرف كبيرة (A-Z)</span>
        </label>

        <label className="ui-check-label">
          <input
            type="checkbox"
            className="ui-check-input"
            checked={includeLowercase}
            onChange={e => setIncludeLowercase(e.target.checked)}
          />
          <span className="ui-check-box" aria-hidden="true">
            {includeLowercase && <Check size={11} strokeWidth={2.2} />}
          </span>
          <span>أحرف صغيرة (a-z)</span>
        </label>
      </div>

      <div className="gen-output-row">
        <div className="gen-output-box" title={generatedPassword}>
          {generatedPassword}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleGenerate}
          title="توليد كلمة مرور جديدة"
          aria-label="توليد كلمة مرور جديدة"
          style={{ padding: '9px 10px' }}
        >
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleCopy}
          style={{ padding: '9px 14px' }}
        >
          {copied ? (
            <>
              <Check size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>تم النسخ</span>
            </>
          ) : (
            <>
              <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>نسخ</span>
            </>
          )}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div className="gen-meta-row">
          <span>قوة كلمة المرور</span>
          <span className="ui-strength-label" style={{ color: strengthColor }}>
            <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
            <span>{strengthLabel}</span>
          </span>
        </div>
        <div className="gen-strength-track">
          <div
            className="gen-strength-fill"
            style={{
              width: `${strength.percentage}%`,
              backgroundColor: strengthColor,
            }}
          />
        </div>
      </div>

      {!embedded && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleApply}
          >
            استخدام كلمة المرور
          </button>
        </div>
      )}
    </div>
  );
};
