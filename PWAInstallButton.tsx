import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import type { Lang } from '../lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

interface PWAInstallButtonProps {
  lang: Lang;
  variant?: 'header' | 'menu';
}

export function PWAInstallButton({ lang, variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const isMenu = variant === 'menu';
  const btnClass = isMenu
    ? 'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#FAF5E0] px-4 text-sm font-bold text-[#373E02] transition-colors hover:bg-[#F3E9BE]'
    : 'inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D4AF37]/70 bg-[#D4AF37] px-2.5 py-1.5 text-xs font-extrabold text-[#2A3002] transition-colors hover:bg-[#e1be4d] active:scale-95';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={btnClass}>
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{lang === 'ur' ? 'ایپ انسٹال' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={btnClass}>
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'ur' ? 'انسٹال کریں' : 'Install'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D08]/60 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Install BCB Shop Manager"
          >
            <div className="w-full max-w-sm rounded-3xl border border-[#D4AF37]/40 bg-white p-6 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#373E02]">
                  {lang === 'ur' ? 'آئی فون / آئی پیڈ پر انسٹال کریں' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={lang === 'ur' ? 'بند کریں' : 'Close'}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#52563E] hover:bg-[#F3F4EA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2 text-sm leading-relaxed text-[#52563E]">
                <p className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#373E02] text-xs font-bold text-[#D4AF37]">
                    1
                  </span>
                  <span>
                    {lang === 'ur' ? (
                      <>
                        سفاری میں نیچے <strong>Share</strong> آئیکن دبائیں
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> button in Safari
                      </>
                    )}
                  </span>
                  <Share className="h-4 w-4 shrink-0 text-[#373E02]" />
                </p>
                <p className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#373E02] text-xs font-bold text-[#D4AF37]">
                    2
                  </span>
                  <span>
                    {lang === 'ur' ? (
                      <>
                        نیچے سکرول کر کے <strong>Add to Home Screen</strong> دبائیں
                      </>
                    ) : (
                      <>
                        Scroll down and tap <strong>Add to Home Screen</strong>
                      </>
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-2xl bg-[#373E02] text-sm font-bold text-[#D4AF37] hover:bg-[#2A3002]"
              >
                {lang === 'ur' ? 'سمجھ آ گیا' : 'Got It'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
