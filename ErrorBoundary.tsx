import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, ShieldCheck } from 'lucide-react';
import { getInitialLang } from '../lib/i18n';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isPermissionIssue: boolean;
}

function safeReadLang(): 'ur' | 'en' {
  try {
    return getInitialLang();
  } catch {
    return 'ur';
  }
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    isPermissionIssue: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    let isPermissionIssue = false;
    try {
      const msg = typeof error?.message === 'string' ? error.message : '';
      if (msg.includes('Missing or insufficient permissions')) {
        isPermissionIssue = true;
      } else if (msg.startsWith('{')) {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed?.error?.includes('Missing or insufficient permissions')) {
          isPermissionIssue = true;
        }
      }
    } catch {
      // Ignore parse failures in crash handler
    }
    return { hasError: true, isPermissionIssue };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    try {
      console.error('BCB Shop Manager ErrorBoundary caught:', error, info);
    } catch {
      // Never throw inside componentDidCatch
    }
  }

  private handleReload = () => {
    try {
      this.setState({ hasError: false, isPermissionIssue: false });
      window.location.reload();
    } catch {
      // Fallback hard reset of error state if reload is blocked
      this.setState({ hasError: false, isPermissionIssue: false });
    }
  };

  public render() {
    if (this.state.hasError) {
      const lang = safeReadLang();
      const isUr = lang === 'ur';
      return (
        <div
          dir={isUr ? 'rtl' : 'ltr'}
          className="flex min-h-dvh items-center justify-center bg-[#373E02] p-5"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-[#D4AF37]/60 bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
              <AlertTriangle className="h-8 w-8" />
            </div>

            <h2 className="text-xl font-extrabold text-[#1A1D08]">
              {isUr ? 'معذرت، عارضی مسئلہ پیش آگیا' : 'Something went wrong'}
            </h2>
            <p className="mt-1 text-xs font-bold tracking-wide text-[#373E02]">
              BCB Shop Manager
            </p>

            <p className="mt-3 text-sm leading-relaxed text-[#52563E]">
              {this.state.isPermissionIssue
                ? isUr
                  ? 'آپ کے اکاؤنٹ ڈیٹا تک رسائی عارضی طور پر رک گئی ہے۔ برائے مہربانی ایپ دوبارہ چلائیں یا دوبارہ لاگ ان کریں۔'
                  : 'Access to your shop data paused briefly. Please reload the app or sign in again.'
                : isUr
                ? 'ایپ میں ایک غیر متوقع خرابی آئی ہے لیکن پریشان نہ ہوں — آپ کے بل، گاہک اور ریٹس محفوظ ہیں۔'
                : 'An unexpected error occurred, but do not worry — your saved bills, customers, and rates are completely safe.'}
            </p>

            <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#FAF5E0]/70 px-3 py-2 text-xs font-bold text-[#373E02]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {isUr
                  ? 'محفوظ ڈیٹا ختم نہیں ہوگا'
                  : 'Saved shop data will NOT be wiped'}
              </span>
            </div>

            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-6 py-3 text-base font-extrabold text-[#D4AF37] shadow-sm transition-colors hover:bg-[#2A3002] active:scale-[0.99]"
            >
              <RotateCcw className="h-5 w-5 shrink-0" />
              <span>Reload App / ایپ دوبارہ چلائیں</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
