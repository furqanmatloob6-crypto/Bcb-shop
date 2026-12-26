import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Lang } from '../lib/i18n';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function OfflineIndicator({ lang }: { lang: Lang }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-2xl border border-[#D4AF37]/70 bg-[#373E02] px-4 py-2 text-xs font-bold text-[#D4AF37] shadow-lg md:bottom-6"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {lang === 'ur'
          ? 'آف لائن موڈ — محفوظ شدہ ڈیٹا استعمال ہو رہا ہے'
          : 'Offline Mode — Cached data active'}
      </span>
    </div>
  );
}
