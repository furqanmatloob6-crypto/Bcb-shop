import { BookOpen, Calculator, PackageCheck, ShieldCheck } from 'lucide-react';
import { type Lang, MEAT_LABELS, UI_TEXT } from '../lib/i18n';
import { formatPKR, MEAT_CATEGORIES } from '../types';
import { BcbLogoBadge } from './BcbLogoBadge';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MeatIcon } from './MeatIcon';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  lang: Lang;
  onChangeLang: (next: Lang) => void;
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function AuthGate({ lang, onChangeLang, onSignIn, loading, error }: AuthGateProps) {
  const t = UI_TEXT[lang];
  return (
    <div dir={lang === 'ur' ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#F7F7F2] text-[#1A1D08]">
      {/* Dark Olive Top Brand Header */}
      <header className="border-b border-[#D4AF37]/40 bg-[#373E02] text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 lg:px-10">
          <div className="flex min-w-0 items-center gap-2.5">
            <BcbLogoBadge size="sm" />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                {t.brand}
              </div>
              <div
                dir="ltr"
                className="truncate text-[10px] font-medium tracking-wide text-[#D4AF37] sm:text-[11px]"
              >
                {t.brandSubtitle}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton lang={lang} />
            <LanguageSwitcher lang={lang} onChange={onChangeLang} darkHeader />
          </div>
        </div>
      </header>

      <div className="mx-auto grid min-h-[calc(100dvh-64px)] max-w-6xl grid-cols-1 items-center gap-8 px-5 py-8 lg:grid-cols-12 lg:gap-12 lg:px-10">
        {/* Start Column: Sign-In Hero */}
        <div className="flex flex-col justify-center lg:col-span-6">
          <div className="mb-4 flex items-center gap-4">
            <BcbLogoBadge size="lg" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#373E02]">
                {t.auth.kicker}
              </div>
              <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight text-[#373E02] sm:text-4xl">
                {t.brand}
              </h1>
              <p dir="ltr" className="mt-0.5 text-xs font-semibold text-[#8A6D14] sm:text-sm">
                {t.brandSubtitle}
              </p>
            </div>
          </div>

          <p className="mb-7 max-w-lg text-base leading-relaxed text-[#52563E] sm:text-lg">
            {t.auth.subtitle}
          </p>

          <div className="mb-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E2E4D8] bg-white p-4">
              <Calculator className="mb-2 h-5 w-5 text-[#373E02]" />
              <div className="text-sm font-bold text-[#1A1D08]">{t.auth.f1Title}</div>
              <div className="mt-0.5 text-xs text-[#52563E]">{t.auth.f1Desc}</div>
            </div>
            <div className="rounded-2xl border border-[#E2E4D8] bg-white p-4">
              <BookOpen className="mb-2 h-5 w-5 text-[#373E02]" />
              <div className="text-sm font-bold text-[#1A1D08]">{t.auth.f2Title}</div>
              <div className="mt-0.5 text-xs text-[#52563E]">{t.auth.f2Desc}</div>
            </div>
            <div className="rounded-2xl border border-[#E2E4D8] bg-white p-4">
              <PackageCheck className="mb-2 h-5 w-5 text-[#373E02]" />
              <div className="text-sm font-bold text-[#1A1D08]">{t.auth.f3Title}</div>
              <div className="mt-0.5 text-xs text-[#52563E]">{t.auth.f3Desc}</div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-[#B91C1C]/20 bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/60 bg-[#373E02] px-8 py-3.5 text-lg font-bold text-[#D4AF37] shadow-sm transition-all hover:bg-[#2A3002] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <svg className="h-5 w-5 shrink-0 rounded-full bg-white p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            {loading ? t.auth.signingIn : t.auth.signInBtn}
          </button>

          <div className="mt-4 flex items-center gap-2 text-xs text-[#52563E]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#373E02]" />
            <span>{t.auth.privacy}</span>
          </div>
        </div>

        {/* End Column: Preview of Meat Rate Grid */}
        <div className="lg:col-span-6">
          <div className="rounded-3xl border border-[#E2E4D8] bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E4D8] pb-3">
              <div className="text-base font-bold text-[#1A1D08]">{t.auth.previewTitle}</div>
              <div className="text-xs text-[#52563E]">{t.auth.previewUnit}</div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {MEAT_CATEGORIES.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-2 py-2.5 text-center"
                >
                  <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-xl bg-white shadow-xs">
                    <MeatIcon category={item.id} className="h-6 w-6" />
                  </div>
                  <span className="line-clamp-1 text-[11px] font-bold text-[#1A1D08]">
                    {MEAT_LABELS[item.id].short[lang]}
                  </span>
                  <span className="font-num mt-0.5 text-xs font-extrabold text-[#373E02]">
                    {formatPKR(item.defaultRate)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
