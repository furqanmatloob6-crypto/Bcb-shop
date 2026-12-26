import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import type { Lang } from '../lib/i18n';
import { buildWhatsAppChatUrl } from '../lib/customerDirectory';
import {
  captureElementToPngBlob,
  downloadReceiptBlob,
  shareReceiptPng,
} from '../lib/receiptImage';
import type { ReceiptLineItem, ReceiptSettings } from '../lib/receiptSettings';
import type { Bill, Customer, LedgerTransaction } from '../types';
import { ReceiptCard } from './ReceiptCard';

interface ReceiptShareModalProps {
  lang: Lang;
  settings: ReceiptSettings;
  mode: 'bill' | 'udhaar';
  bill?: Bill;
  items?: ReceiptLineItem[];
  discount?: number;
  customerName?: string;
  customerPhone?: string;
  paymentMethod?: 'cash' | 'credit';
  previousBalance?: number;
  generatedAt?: Date;
  customer?: Customer;
  transactions?: LedgerTransaction[];
  daysOverdue?: number;
  waTextUrl: string;
  copyText: string;
  primaryCloseLabel: string;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const RECEIPT_FILENAME = 'bill-receipt.png';
const RECEIPT_TITLE = 'THE BCB SHOP Receipt';

export function ReceiptShareModal({
  lang,
  settings,
  mode,
  bill,
  items,
  discount = 0,
  customerName,
  customerPhone,
  paymentMethod,
  previousBalance = 0,
  generatedAt,
  customer,
  transactions = [],
  daysOverdue = 0,
  waTextUrl,
  copyText,
  primaryCloseLabel,
  onClose,
  onNotify,
}: ReceiptShareModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const cachedBlobRef = useRef<Blob | null>(null);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | null>(null);
  const isUr = lang === 'ur';

  // Pre-render the PNG blob once the receipt card mounts so mobile browsers
  // (especially iOS Safari) can call navigator.share synchronously inside the tap gesture.
  useEffect(() => {
    let active = true;
    cachedBlobRef.current = null;
    const timer = window.setTimeout(() => {
      if (!cardRef.current) return;
      captureElementToPngBlob(cardRef.current)
        .then((blob) => {
          if (active) cachedBlobRef.current = blob;
        })
        .catch(() => {
          // Will retry lazily when user taps Share or Download
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, bill, items, discount, customerName, customerPhone, paymentMethod, previousBalance, customer]);

  const getPngBlob = async (): Promise<Blob> => {
    if (cachedBlobRef.current) {
      return cachedBlobRef.current;
    }
    if (!cardRef.current) {
      throw new Error('Receipt not ready');
    }
    const blob = await captureElementToPngBlob(cardRef.current);
    cachedBlobRef.current = blob;
    return blob;
  };

  const handleShareOnWhatsApp = async () => {
    setBusyAction('share');
    try {
      const blob = await getPngBlob();
      const targetPhone = customerPhone || customer?.phone || '';
      const result = await shareReceiptPng({
        blob,
        filename: RECEIPT_FILENAME,
        title: RECEIPT_TITLE,
        waUrl: buildWhatsAppChatUrl(targetPhone),
      });

      if (result === 'shared') {
        onNotify(isUr ? 'بل کی تصویر شیئر کر دی گئی' : 'Receipt image shared', 'success');
      } else if (result === 'copied') {
        onNotify(
          'Bill image copied! Paste it in WhatsApp / بل کاپی ہو گیا ہے، واٹس ایپ میں پیسٹ کریں',
          'success'
        );
      } else if (result === 'unsupported') {
        onNotify(
          isUr
            ? 'یہ براؤزر براہِ راست کاپی سپورٹ نہیں کرتا — نیچے "تصویر ڈاؤن لوڈ کریں" استعمال کریں'
            : 'Direct copy unavailable here — tap "Download Image" below and attach in WhatsApp',
          'error'
        );
      }
    } catch {
      onNotify(
        isUr ? 'تصویر بنانے میں مسئلہ آیا، دوبارہ کوشش کریں' : 'Could not create receipt image',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    setBusyAction('download');
    try {
      const blob = await getPngBlob();
      downloadReceiptBlob(blob, RECEIPT_FILENAME);
      onNotify(isUr ? 'رسید تصویر ڈاؤن لوڈ ہو گئی' : 'Receipt image saved', 'success');
    } catch {
      onNotify(
        isUr ? 'ڈاؤن لوڈ میں مسئلہ آیا، دوبارہ کوشش کریں' : 'Could not download receipt image',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyText = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(copyText || '');
      onNotify(isUr ? 'پیغام کاپی ہو گیا' : 'Message copied', 'success');
    } catch {
      onNotify(
        isUr
          ? 'کاپی ممکن نہیں — واٹس ایپ ٹیکسٹ بٹن استعمال کریں'
          : 'Copy unavailable here — tap "WhatsApp Text" instead',
        'error'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#F7F7F2] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E4D8] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F4EA] text-[#373E02]">
              <Check className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-[#1A1D08]">
              {mode === 'bill'
                ? isUr
                  ? 'بل محفوظ — ڈیجیٹل پرچی'
                  : 'Bill Saved — Digital Receipt'
                : isUr
                ? 'ادھار کھاتہ پرچی'
                : 'Udhaar Statement Receipt'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#F7F7F2]"
            aria-label={isUr ? 'بند کریں' : 'Close'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt Preview */}
        <div className="flex-1 overflow-y-auto px-2 py-3 sm:px-4">
          <ReceiptCard
            ref={cardRef}
            settings={settings}
            mode={mode}
            bill={bill}
            items={items}
            discount={discount}
            customerName={customerName}
            customerPhone={customerPhone}
            paymentMethod={paymentMethod}
            previousBalance={previousBalance}
            generatedAt={generatedAt}
            customer={customer}
            transactions={transactions}
            daysOverdue={daysOverdue}
          />
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 border-t border-[#E2E4D8] bg-white p-4">
          <button
            type="button"
            onClick={handleShareOnWhatsApp}
            disabled={busyAction !== null}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-4 text-sm font-bold text-[#D4AF37] transition-colors hover:bg-[#2A3002] active:scale-[0.99] disabled:opacity-60"
          >
            <Share2 className="h-5 w-5 shrink-0" />
            {busyAction === 'share'
              ? isUr
                ? 'تصویر تیار ہو رہی ہے...'
                : 'Preparing image...'
              : isUr
              ? 'واٹس ایپ پر شیئر کریں'
              : 'Share on WhatsApp'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={busyAction !== null}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E2E4D8] bg-white px-4 text-sm font-bold text-[#1A1D08] transition-colors hover:bg-[#F7F7F2] active:scale-[0.99] disabled:opacity-60"
          >
            <Download className="h-4 w-4 shrink-0" />
            {busyAction === 'download'
              ? isUr
                ? 'ڈاؤن لوڈ ہو رہا ہے...'
                : 'Downloading...'
              : isUr
              ? 'تصویر ڈاؤن لوڈ کریں'
              : 'Download Image'}
          </button>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <a
              href={waTextUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#F3F4EA] px-3 text-xs font-bold text-[#373E02] hover:bg-[#E6E8D3]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {isUr ? 'واٹس ایپ ٹیکسٹ' : 'WhatsApp Text'}
            </a>
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#F7F7F2] px-3 text-xs font-bold text-[#52563E] hover:text-[#1A1D08]"
            >
              <Copy className="h-3.5 w-3.5" />
              {isUr ? 'کاپی کریں' : 'Copy Text'}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl text-sm font-bold text-[#373E02] hover:bg-[#F3F4EA]"
          >
            {primaryCloseLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
