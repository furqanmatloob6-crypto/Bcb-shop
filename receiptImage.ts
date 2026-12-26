interface Html2CanvasOptions {
  backgroundColor?: string | null;
  scale?: number;
  useCORS?: boolean;
  allowTaint?: boolean;
  logging?: boolean;
  scrollX?: number;
  scrollY?: number;
}

type Html2CanvasFn = (
  element: HTMLElement,
  options?: Html2CanvasOptions
) => Promise<HTMLCanvasElement>;

declare global {
  interface Window {
    html2canvas?: Html2CanvasFn;
  }
}

const HTML2CANVAS_CDN =
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timeout`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function ensureHtml2Canvas(): Promise<Html2CanvasFn> {
  if (typeof window.html2canvas === 'function') {
    return window.html2canvas;
  }
  await withTimeout(
    new Promise<void>((resolve, reject) => {
      try {
        const existing = document.querySelector<HTMLScriptElement>(
          `script[src="${HTML2CANVAS_CDN}"]`
        );
        if (existing) {
          let tries = 0;
          const timer = window.setInterval(() => {
            tries += 1;
            if (typeof window.html2canvas === 'function') {
              window.clearInterval(timer);
              resolve();
            } else if (tries > 50) {
              window.clearInterval(timer);
              reject(new Error('html2canvas load timeout'));
            }
          }, 150);
          return;
        }
        const script = document.createElement('script');
        script.src = HTML2CANVAS_CDN;
        script.crossOrigin = 'anonymous';
        script.referrerPolicy = 'no-referrer';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load html2canvas'));
        document.head.appendChild(script);
      } catch (err) {
        reject(err);
      }
    }),
    10000,
    'html2canvas load'
  );
  if (typeof window.html2canvas !== 'function') {
    throw new Error('html2canvas unavailable');
  }
  return window.html2canvas;
}

export async function captureElementToPngBlob(element: HTMLElement): Promise<Blob> {
  if (!element) {
    throw new Error('Receipt element missing');
  }
  const html2canvas = await ensureHtml2Canvas();
  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    try {
      await withTimeout(document.fonts.ready, 2500, 'fonts');
    } catch {
      // Proceed even if font readiness times out or rejects offline
    }
  }
  const canvas = await withTimeout(
    html2canvas(element, {
      backgroundColor: '#FFFFFF',
      scale: 2,
      useCORS: true,
      allowTaint: false,
      logging: false,
      scrollX: 0,
      scrollY: 0,
    }),
    12000,
    'html2canvas render'
  );
  const blob = await withTimeout(
    new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/png', 1.0);
      } catch {
        resolve(null);
      }
    }),
    6000,
    'canvas toBlob'
  );
  if (!blob) {
    throw new Error('Could not generate PNG blob');
  }
  return blob;
}

export function downloadReceiptBlob(blob: Blob, filename = 'bill-receipt.png'): void {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore cleanup errors
      }
    }, 1500);
  } catch {
    throw new Error('Download failed');
  }
}

export function openExternalInNewTab(url: string): void {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Ignore blocked navigation
  }
}

export type ShareReceiptResult = 'shared' | 'copied' | 'cancelled' | 'unsupported';

export async function shareReceiptPng(params: {
  blob: Blob;
  filename?: string;
  title?: string;
  waUrl?: string;
}): Promise<ShareReceiptResult> {
  const filename = params.filename ?? 'bill-receipt.png';
  const title = params.title ?? 'THE BCB SHOP Receipt';
  const targetWaUrl = params.waUrl || 'https://wa.me/';
  const file = new File([params.blob], filename, { type: 'image/png' });

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  // Primary mobile path: open native share sheet directly with image file
  if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // If native share fails unexpectedly (e.g., restricted iframe), fall through to clipboard fallback
    }
  }

  // Fallback for desktop PC / iframe preview where file sharing is not supported:
  // Copy PNG to clipboard so the user can paste straight into WhatsApp Web/Desktop.
  const canWriteClipboardImage =
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  if (canWriteClipboardImage) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': params.blob }),
      ]);
      openExternalInNewTab(targetWaUrl);
      return 'copied';
    } catch {
      openExternalInNewTab(targetWaUrl);
      return 'unsupported';
    }
  }

  openExternalInNewTab(targetWaUrl);
  return 'unsupported';
}

export function buildBillNumber(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase();
  return `#${clean || '1001'}`;
}
