import { useEffect, useState } from 'react';
import { Delete, Lock, X } from 'lucide-react';
import type { Lang } from '../lib/i18n';
import { verifyPin } from '../lib/shopBackup';

interface PinPromptModalProps {
  lang: Lang;
  pinHash: string;
  title?: string;
  subtitle?: string;
  onSuccess: () => void;
  onClose: () => void;
}

export function PinPromptModal({
  lang,
  pinHash,
  title,
  subtitle,
  onSuccess,
  onClose,
}: PinPromptModalProps) {
  const isUr = lang === 'ur';
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const attemptVerify = async (candidate: string) => {
    if (candidate.length !== 4 || checking) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyPin(candidate, pinHash);
      if (ok) {
        onSuccess();
      } else {
        setDigits('');
        setError(
          isUr ? 'غلط پن کوڈ! دوبارہ کوشش کریں' : 'Incorrect PIN! Please try again'
        );
      }
    } catch {
      setDigits('');
      setError(isUr ? 'پن چیک نہ ہو سکا' : 'Could not verify PIN');
    } finally {
      setChecking(false);
    }
  };

  const pushDigit = (d: string) => {
    if (digits.length >= 4 || checking) return;
    setError('');
    const next = `${digits}${d}`;
    setDigits(next);
    if (next.length === 4) {
      void attemptVerify(next);
    }
  };

  const popDigit = () => {
    if (checking) return;
    setError('');
    setDigits((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key >= '0' && e.key <= '9') {
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        popDigit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const resolvedTitle =
    title || (isUr ? '4 ہندسوں کا پن کوڈ درج کریں' : 'Enter 4-Digit PIN');
  const resolvedSub =
    subtitle ||
    (isUr
      ? 'آگے بڑھنے کے لیے دکان کا سیکیورٹی پن لگائیں'
      : 'Verify shop security PIN to continue');

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
    >
      <div className="w-full max-w-xs overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Olive & Gold Header */}
        <div className="flex items-center justify-between bg-[#373E02] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">{resolvedTitle}</h3>
              <p className="text-[11px] text-[#F5E7B2]/85">{resolvedSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isUr ? 'بند کریں' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#F5E7B2] hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dots Display */}
        <div className="px-6 pt-6 pb-4">
          <div dir="ltr" className="flex items-center justify-center gap-4">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < digits.length;
              return (
                <div
                  key={idx}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-all ${
                    error
                      ? 'border-[#B91C1C] bg-[#FEF2F2]'
                      : filled
                      ? 'border-[#373E02] bg-[#FAF5E0]'
                      : 'border-[#E2E4D8] bg-[#F7F7F2]'
                  }`}
                >
                  {filled && (
                    <span className="h-3.5 w-3.5 rounded-full bg-[#373E02]" />
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 min-h-[18px] text-center text-xs font-bold text-[#B91C1C]">
            {error || (checking ? (isUr ? 'چیک ہو رہا ہے...' : 'Checking...') : '')}
          </div>
        </div>

        {/* Numeric Keypad */}
        <div dir="ltr" className="grid grid-cols-3 gap-2.5 px-6 pb-6">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => pushDigit(k)}
              className="font-num flex h-14 items-center justify-center rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] text-xl font-extrabold text-[#1A1D08] transition-colors hover:bg-[#FAF5E0] active:scale-95"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="flex h-14 items-center justify-center rounded-2xl text-xs font-bold text-[#52563E] hover:bg-[#F7F7F2]"
          >
            {isUr ? 'منسوخ' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => pushDigit('0')}
            className="font-num flex h-14 items-center justify-center rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] text-xl font-extrabold text-[#1A1D08] transition-colors hover:bg-[#FAF5E0] active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label={isUr ? 'مٹائیں' : 'Backspace'}
            className="flex h-14 items-center justify-center rounded-2xl border border-[#E2E4D8] bg-white text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C] active:scale-95"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
