import { Languages } from 'lucide-react';
import type { Lang } from '../lib/i18n';

interface LanguageSwitcherProps {
  lang: Lang;
  onChange: (next: Lang) => void;
  darkHeader?: boolean;
}

export function LanguageSwitcher({ lang, onChange, darkHeader = false }: LanguageSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Language switcher"
      dir="ltr"
      className={
        darkHeader
          ? 'inline-flex shrink-0 items-center rounded-xl border border-[#D4AF37]/40 bg-[#2A3002] p-0.5'
          : 'inline-flex shrink-0 items-center rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] p-0.5'
      }
    >
      <span
        className={`hidden ps-2 pe-1 sm:inline-flex ${
          darkHeader ? 'text-[#D4AF37]/80' : 'text-[#52563E]'
        }`}
        aria-hidden="true"
      >
        <Languages className="h-3.5 w-3.5" />
      </span>
      <button
        type="button"
        onClick={() => onChange('ur')}
        className={`min-h-[34px] whitespace-nowrap rounded-[10px] px-2.5 text-xs font-bold transition-colors ${
          lang === 'ur'
            ? darkHeader
              ? 'bg-[#D4AF37] text-[#2A3002]'
              : 'bg-[#373E02] text-[#D4AF37]'
            : darkHeader
            ? 'text-[#F3F4EA]/85 hover:text-[#D4AF37]'
            : 'text-[#52563E] hover:text-[#1A1D08]'
        }`}
        aria-pressed={lang === 'ur'}
      >
        اردو
      </button>
      <button
        type="button"
        onClick={() => onChange('en')}
        className={`min-h-[34px] whitespace-nowrap rounded-[10px] px-2.5 text-xs font-bold transition-colors ${
          lang === 'en'
            ? darkHeader
              ? 'bg-[#D4AF37] text-[#2A3002]'
              : 'bg-[#373E02] text-[#D4AF37]'
            : darkHeader
            ? 'text-[#F3F4EA]/85 hover:text-[#D4AF37]'
            : 'text-[#52563E] hover:text-[#1A1D08]'
        }`}
        aria-pressed={lang === 'en'}
      >
        EN
      </button>
    </div>
  );
}
