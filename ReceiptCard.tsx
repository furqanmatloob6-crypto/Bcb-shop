import { forwardRef } from 'react';
import {
  BCB_FIXED_BRAND,
  type CustomChickenItem,
  formatReceiptDateDDMMYYYY,
  formatReceiptTime12h,
  type ReceiptLineItem,
  type ReceiptSettings,
} from '../lib/receiptSettings';
import { type Bill, type Customer, formatPKR, type LedgerTransaction, type MeatCategory } from '../types';

const BILINGUAL_ITEM_NAMES: Record<MeatCategory, { en: string; ur: string }> = {
  chicken: { en: 'Chicken (Mix)', ur: 'چکن (مکس)' },
  boneless: { en: 'Boneless', ur: 'بون لیس' },
  chest: { en: 'Chest (Seena)', ur: 'سینہ' },
  leg: { en: 'Leg Piece', ur: 'لیگ پیس' },
  wings: { en: 'Wings', ur: 'ونگز' },
  qeema: { en: 'Chicken Qeema', ur: 'چکن قیمہ' },
  kaleji_pota: { en: 'Kaleji Pota', ur: 'کلیجی پوٹا' },
  live_chicken: { en: 'Live Chicken', ur: 'زندہ مرغی' },
  desi_murgi: { en: 'Desi Murgi', ur: 'دیسی مرغی' },
};

function getBilingualItemName(
  category: MeatCategory | string,
  customItems?: CustomChickenItem[]
): { en: string; ur: string } {
  if (category in BILINGUAL_ITEM_NAMES) {
    return BILINGUAL_ITEM_NAMES[category as MeatCategory];
  }
  if (customItems && customItems.length > 0) {
    const custom = customItems.find((item) => item.id === category);
    if (custom) {
      return { en: custom.nameEn || custom.nameUr, ur: custom.nameUr || custom.nameEn };
    }
  }
  if (category === 'beef') {
    return { en: 'Beef', ur: 'بیف (بڑا گوشت)' };
  }
  return BILINGUAL_ITEM_NAMES.chicken;
}

function CornerOrnament({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const transforms: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
    tl: 'none',
    tr: 'scaleX(-1)',
    bl: 'scaleY(-1)',
    br: 'scale(-1, -1)',
  };
  const posStyle: Record<'tl' | 'tr' | 'bl' | 'br', React.CSSProperties> = {
    tl: { top: 0, left: 0 },
    tr: { top: 0, right: 0 },
    bl: { bottom: 0, left: 0 },
    br: { bottom: 0, right: 0 },
  };
  return (
    <svg
      width="48"
      height="48"
      viewBox="0 0 60 60"
      fill="none"
      aria-hidden="true"
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        transform: transforms[position],
        ...posStyle[position],
      }}
    >
      {/* Crisp white patch over corner frame lines */}
      <rect x="0" y="0" width="44" height="44" fill="#FFFFFF" />
      {/* Outer burgundy frame tie-ins */}
      <path d="M5 60 V5 H60" stroke="#6B1214" strokeWidth="1.6" />
      {/* Inner forest green frame tie-ins */}
      <path d="M11 60 V11 H60" stroke="#0F4C3A" strokeWidth="1.4" />
      {/* Interlacing Islamic geometric corner lattice */}
      <path d="M5 24 L24 5" stroke="#0F4C3A" strokeWidth="1.3" />
      <path d="M5 36 L36 5" stroke="#6B1214" strokeWidth="1.2" />
      <path d="M11 28 L28 11" stroke="#0F4C3A" strokeWidth="1.2" />
      <path d="M5 17 L17 5" stroke="#0F4C3A" strokeWidth="1.2" />
      <path d="M11 11 L26 26" stroke="#0F4C3A" strokeWidth="1.1" />
      <rect x="13" y="13" width="12" height="12" stroke="#0F4C3A" strokeWidth="1.2" fill="#FFFFFF" />
      <rect x="16" y="16" width="6" height="6" fill="#6B1214" />
      {/* Corner diamond extensions */}
      <path d="M25 11 L33 19 L25 27" stroke="#0F4C3A" strokeWidth="1.2" fill="none" />
      <path d="M11 25 L19 33 L27 25" stroke="#0F4C3A" strokeWidth="1.2" fill="none" />
      <circle cx="5" cy="5" r="2.2" fill="#6B1214" />
    </svg>
  );
}

function DiamondDivider({ width = '100%' }: { width?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width,
        margin: '0 auto',
      }}
      aria-hidden="true"
    >
      <div style={{ flex: 1, height: '1.2px', backgroundColor: '#0F4C3A' }} />
      <svg width="110" height="14" viewBox="0 0 110 14" fill="none" style={{ flexShrink: 0, margin: '0 4px' }}>
        <polygon points="8,7 14,3 20,7 14,11" fill="#6B1214" />
        <line x1="20" y1="7" x2="34" y2="7" stroke="#0F4C3A" strokeWidth="1.2" />
        <polygon points="34,7 55,1.5 76,7 55,12.5" stroke="#0F4C3A" strokeWidth="1.3" fill="#FFFFFF" />
        <polygon points="48,7 55,3.2 62,7 55,10.8" fill="#6B1214" />
        <line x1="76" y1="7" x2="90" y2="7" stroke="#0F4C3A" strokeWidth="1.2" />
        <polygon points="90,7 96,3 102,7 96,11" fill="#6B1214" />
      </svg>
      <div style={{ flex: 1, height: '1.2px', backgroundColor: '#0F4C3A' }} />
    </div>
  );
}

function formatWeightKgFixed(grams: number): string {
  const kg = Math.max(0, Number.isFinite(grams) ? grams : 0) / 1000;
  return `${kg.toFixed(3)} KG`;
}

export interface ReceiptCardProps {
  settings: ReceiptSettings;
  mode: 'bill' | 'udhaar';
  // Bill mode dynamic fields
  bill?: Bill;
  items?: ReceiptLineItem[];
  discount?: number;
  customerName?: string;
  customerPhone?: string;
  paymentMethod?: 'cash' | 'credit';
  previousBalance?: number;
  generatedAt?: Date;
  // Udhaar statement mode fields
  customer?: Customer;
  transactions?: LedgerTransaction[];
  daysOverdue?: number;
  compact?: boolean;
}

/**
 * Exact recreation of THE BCB SHOP (Bismillah Chicken and Beef Shop) Digital Bill Receipt.
 * Uses 100% explicit inline hex colors (zero Tailwind v4 oklch() colors) so html2canvas
 * renders razor-sharp PNG images every time.
 */
export const ReceiptCard = forwardRef<HTMLDivElement, ReceiptCardProps>(function ReceiptCard(
  {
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
    compact = false,
  },
  ref
) {
  const C = BCB_FIXED_BRAND.colors;
  const now = generatedAt ?? new Date();
  const dateStr = formatReceiptDateDDMMYYYY(now);
  const timeStr = formatReceiptTime12h(now);

  const lineItems: ReceiptLineItem[] =
    items && items.length > 0
      ? items
      : bill
      ? [
          {
            category: bill.category,
            weightGrams: bill.weightGrams,
            ratePerKg: bill.ratePerKg,
            totalAmount: bill.totalAmount,
          },
        ]
      : [];

  const grossTotal = lineItems.reduce((sum, item) => sum + Math.round(item.totalAmount), 0);
  const cleanDiscount = Math.max(0, Math.min(grossTotal, Math.round(discount || 0)));
  const netTotal = Math.max(0, grossTotal - cleanDiscount);

  const resolvedMethod: 'cash' | 'credit' =
    mode === 'udhaar'
      ? (customer?.balance ?? 0) > 0
        ? 'credit'
        : 'cash'
      : paymentMethod ?? bill?.paymentMethod ?? 'cash';
  const isPaid = resolvedMethod === 'cash';

  const resolvedCustomerName =
    mode === 'udhaar'
      ? customer?.name || 'Customer'
      : customerName?.trim() ||
        bill?.customerName?.trim() ||
        'Walk-in Customer';
  const resolvedCustomerPhone =
    mode === 'udhaar'
      ? customer?.phone || ''
      : customerPhone?.trim() || '';

  const stampColor = isPaid ? C.forest : C.redStamp;
  const stampEn = isPaid ? 'PAID' : 'UDHAAR';
  const stampUr = isPaid ? 'نقد وصول' : 'ادھار';

  const newTotalDue =
    mode === 'bill' && resolvedMethod === 'credit' && previousBalance > 0
      ? previousBalance + netTotal
      : 0;

  return (
    <div
      ref={ref}
      dir="ltr"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: compact ? '300px' : '400px',
        margin: '0 auto',
        backgroundColor: '#FFFFFF',
        color: C.ink,
        padding: compact ? '12px 10px' : '14px 12px 14px',
        fontFamily: '"DM Sans", "Noto Sans Arabic", system-ui, sans-serif',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {/* Double Outer Border Frame (Burgundy outer + Forest Green inner) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '4px',
          border: `1.6px solid ${C.burgundy}`,
          pointerEvents: 'none',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '9px',
          border: `1.4px solid ${C.forest}`,
          pointerEvents: 'none',
        }}
      />

      {/* 4 Geometric Corner Ornaments */}
      <CornerOrnament position="tl" />
      <CornerOrnament position="tr" />
      <CornerOrnament position="bl" />
      <CornerOrnament position="br" />

      {/* Receipt Inner Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          padding: compact ? '6px 4px 2px' : '8px 6px 4px',
          boxSizing: 'border-box',
          width: '100%',
        }}
      >
        {/* Shop Logo Badge (custom uploaded logo or default circular Dark Olive & Gold BCB badge) */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: compact ? '8px' : '10px' }}>
          {settings.logoDataUrl ? (
            <div
              style={{
                width: compact ? '66px' : '90px',
                height: compact ? '66px' : '90px',
                borderRadius: '9999px',
                overflow: 'hidden',
                backgroundColor: C.olive,
                border: `2px solid ${C.gold}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img
                src={settings.logoDataUrl}
                alt={settings.shopName || BCB_FIXED_BRAND.shopName}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>
          ) : (
            <div
              style={{
                width: compact ? '66px' : '90px',
                height: compact ? '66px' : '90px',
                borderRadius: '9999px',
                backgroundColor: C.olive,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                lineHeight: 1.05,
                userSelect: 'none',
              }}
            >
              <span
                style={{
                  fontFamily: '"Great Vibes", "Cormorant Garamond", Georgia, serif',
                  fontStyle: 'italic',
                  fontSize: compact ? '12px' : '16px',
                  color: C.gold,
                  marginBottom: compact ? '-1px' : '-2px',
                }}
              >
                {BCB_FIXED_BRAND.logoTop}
              </span>
              <span
                style={{
                  fontFamily: '"DM Sans", system-ui, sans-serif',
                  fontSize: compact ? '13px' : '18px',
                  fontWeight: 800,
                  letterSpacing: '0.16em',
                  color: C.gold,
                  paddingLeft: '0.16em',
                }}
              >
                {BCB_FIXED_BRAND.logoMain}
              </span>
              <span
                style={{
                  fontSize: compact ? '7.5px' : '10px',
                  fontWeight: 700,
                  letterSpacing: '0.18em',
                  color: C.gold,
                  paddingLeft: '0.18em',
                  marginTop: '1px',
                }}
              >
                {BCB_FIXED_BRAND.logoSub}
              </span>
              <span
                style={{
                  fontSize: compact ? '6px' : '7.5px',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  color: C.gold,
                  paddingLeft: '0.12em',
                  marginTop: compact ? '3px' : '5px',
                  opacity: 0.92,
                }}
              >
                {BCB_FIXED_BRAND.logoBy}
              </span>
            </div>
          )}
        </div>

        {/* Shop Name, Tagline, Owner, Contact Icons & Address */}
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: compact ? '18px' : '25px',
              fontWeight: 800,
              letterSpacing: '0.03em',
              color: C.olive,
              lineHeight: 1.15,
            }}
          >
            {settings.shopName || BCB_FIXED_BRAND.shopName}
          </div>
          <div
            style={{
              fontSize: compact ? '10.5px' : '13.5px',
              fontWeight: 500,
              color: '#1F2937',
              marginTop: '2px',
            }}
          >
            {settings.tagline || BCB_FIXED_BRAND.tagline}
          </div>
          <div
            style={{
              fontSize: compact ? '9.5px' : '11.5px',
              fontWeight: 600,
              color: '#1F2937',
              marginTop: compact ? '4px' : '7px',
            }}
          >
            {settings.ownerName || BCB_FIXED_BRAND.ownerName}
          </div>

          {/* Call & WhatsApp Icons + Editable Numbers */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: compact ? '6px' : '8px',
              marginTop: '3px',
              fontSize: compact ? '9px' : '11px',
              fontWeight: 600,
              color: '#111827',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <svg width={compact ? '10' : '12'} height={compact ? '10' : '12'} viewBox="0 0 24 24" fill={C.forest}>
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span style={{ fontFamily: '"IBM Plex Mono", monospace' }}>{settings.callNumber}</span>
            </span>
            <span style={{ color: C.olive }}>•</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: compact ? '12px' : '14px',
                  height: compact ? '12px' : '14px',
                  borderRadius: '9999px',
                  backgroundColor: C.whatsapp,
                }}
              >
                <svg width={compact ? '8' : '9'} height={compact ? '8' : '9'} viewBox="0 0 24 24" fill="#FFFFFF">
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42zM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.45-4.44 9.89-9.89 9.89zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
                </svg>
              </span>
              <span style={{ fontFamily: '"IBM Plex Mono", monospace' }}>{settings.whatsappNumber}</span>
            </span>
          </div>

          <div
            style={{
              fontSize: compact ? '8.5px' : '10.5px',
              color: '#1F2937',
              marginTop: '3px',
              lineHeight: 1.35,
            }}
          >
            {settings.address || BCB_FIXED_BRAND.address}
          </div>
        </div>

        {/* Top Ornamental Diamond Divider */}
        <div style={{ margin: compact ? '8px 0 7px' : '12px 0 11px' }}>
          <DiamondDivider width="96%" />
        </div>

        {/* DYNAMIC 1: Customer Name/Phone & Live Date/Time (STRICTLY NO Bill Number!) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '6px',
            fontSize: compact ? '8.5px' : '10.5px',
            color: '#111827',
            marginBottom: compact ? '7px' : '10px',
            lineHeight: 1.45,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ flex: 1, minWidth: 0, overflowWrap: 'break-word' }}>
            <div>
              <strong style={{ fontWeight: 700 }}>Customer / </strong>
              <span
                style={{
                  fontFamily: '"Noto Sans Arabic", sans-serif',
                  fontWeight: 700,
                }}
              >
                گاہک
              </span>
              <strong>: </strong>
              <span style={{ fontWeight: 600 }}>{resolvedCustomerName}</span>
            </div>
            {resolvedCustomerPhone && (
              <div
                style={{
                  fontSize: compact ? '8.5px' : '10.5px',
                  color: '#374151',
                  fontFamily: '"IBM Plex Mono", monospace',
                  marginTop: '1px',
                }}
              >
                {resolvedCustomerPhone}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div>
              <strong style={{ fontWeight: 700 }}>Date / </strong>
              <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif', fontWeight: 700 }}>
                تاریخ
              </span>
              <strong>: </strong>
              <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                {dateStr}
              </span>
            </div>
            <div>
              <strong style={{ fontWeight: 700 }}>Time / </strong>
              <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif', fontWeight: 700 }}>
                وقت
              </span>
              <strong>: </strong>
              <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                {timeStr}
              </span>
            </div>
          </div>
        </div>

        {/* DYNAMIC 2: Bilingual Itemized Table (BILL MODE) */}
        {mode === 'bill' && (
          <>
            <table
              style={{
                width: '100%',
                tableLayout: 'fixed',
                borderCollapse: 'collapse',
                fontSize: compact ? '8.5px' : '10px',
                border: `1.2px solid ${C.forest}`,
                boxSizing: 'border-box',
              }}
            >
              <colgroup>
                <col style={{ width: '34%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '24%' }} />
              </colgroup>
              <thead>
                <tr style={{ backgroundColor: C.forest, color: '#FFFFFF' }}>
                  <th
                    style={{
                      padding: compact ? '5px 3px' : '6px 4px',
                      textAlign: 'left',
                      fontWeight: 700,
                      borderRight: '1px solid rgba(255,255,255,0.28)',
                      lineHeight: 1.25,
                      fontSize: compact ? '8px' : '9.5px',
                      boxSizing: 'border-box',
                    }}
                  >
                    Item / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>آئٹم</span>
                  </th>
                  <th
                    style={{
                      padding: compact ? '5px 2px' : '6px 3px',
                      textAlign: 'center',
                      fontWeight: 700,
                      borderRight: '1px solid rgba(255,255,255,0.28)',
                      lineHeight: 1.25,
                      fontSize: compact ? '8px' : '9.5px',
                      whiteSpace: 'nowrap',
                      boxSizing: 'border-box',
                    }}
                  >
                    Weight / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>وزن</span>
                  </th>
                  <th
                    style={{
                      padding: compact ? '5px 2px' : '6px 3px',
                      textAlign: 'center',
                      fontWeight: 700,
                      borderRight: '1px solid rgba(255,255,255,0.28)',
                      lineHeight: 1.25,
                      fontSize: compact ? '8px' : '9.5px',
                      whiteSpace: 'nowrap',
                      boxSizing: 'border-box',
                    }}
                  >
                    Rate / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>ریٹ</span>
                  </th>
                  <th
                    style={{
                      padding: compact ? '5px 3px' : '6px 4px',
                      textAlign: 'right',
                      fontWeight: 700,
                      lineHeight: 1.25,
                      fontSize: compact ? '8px' : '9.5px',
                      whiteSpace: 'nowrap',
                      boxSizing: 'border-box',
                    }}
                  >
                    Total / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>کل رقم</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((item, idx) => {
                  const bi = getBilingualItemName(item.category, settings.customItems);
                  return (
                    <tr key={`${item.category}-${idx}`} style={{ backgroundColor: '#FFFFFF' }}>
                      <td
                        style={{
                          padding: compact ? '5px 3px' : '7px 4px',
                          borderTop: `1px solid ${C.forest}`,
                          borderRight: `1px solid ${C.forest}`,
                          color: '#111827',
                          fontWeight: 600,
                          whiteSpace: 'normal',
                          overflowWrap: 'break-word',
                          lineHeight: 1.3,
                          fontSize: compact ? '8px' : '9.5px',
                          boxSizing: 'border-box',
                        }}
                      >
                        <span>{bi.en} / </span>
                        <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>{bi.ur}</span>
                      </td>
                      <td
                        style={{
                          padding: compact ? '5px 2px' : '7px 2px',
                          borderTop: `1px solid ${C.forest}`,
                          borderRight: `1px solid ${C.forest}`,
                          textAlign: 'center',
                          fontFamily: '"IBM Plex Mono", monospace',
                          fontWeight: 600,
                          color: '#111827',
                          whiteSpace: 'nowrap',
                          fontSize: compact ? '7.5px' : '9px',
                          boxSizing: 'border-box',
                        }}
                      >
                        {formatWeightKgFixed(item.weightGrams)}
                      </td>
                      <td
                        style={{
                          padding: compact ? '5px 2px' : '7px 2px',
                          borderTop: `1px solid ${C.forest}`,
                          borderRight: `1px solid ${C.forest}`,
                          textAlign: 'center',
                          fontFamily: '"IBM Plex Mono", monospace',
                          color: '#111827',
                          whiteSpace: 'nowrap',
                          fontSize: compact ? '7.5px' : '9px',
                          boxSizing: 'border-box',
                        }}
                      >
                        Rs. {formatPKR(item.ratePerKg)}
                      </td>
                      <td
                        style={{
                          padding: compact ? '5px 3px' : '7px 4px',
                          borderTop: `1px solid ${C.forest}`,
                          textAlign: 'right',
                          fontFamily: '"IBM Plex Mono", monospace',
                          fontWeight: 700,
                          color: '#111827',
                          whiteSpace: 'nowrap',
                          fontSize: compact ? '7.5px' : '9px',
                          boxSizing: 'border-box',
                        }}
                      >
                        Rs. {formatPKR(item.totalAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Dashed Separator Under Table */}
            <div
              style={{
                borderTop: '1.2px dashed #6B7280',
                marginTop: compact ? '7px' : '10px',
                marginBottom: compact ? '5px' : '8px',
              }}
            />

            {/* Totals Block (Gross, Discount, NET TOTAL Bar) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '4px',
                width: '100%',
                boxSizing: 'border-box',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  boxSizing: 'border-box',
                  fontSize: compact ? '9.5px' : '11.5px',
                  fontWeight: 700,
                  color: '#111827',
                  padding: '0 4px 4px',
                  borderBottom: `1px solid ${C.forest}`,
                  gap: '8px',
                }}
              >
                <span style={{ whiteSpace: 'nowrap' }}>
                  Gross Total /{' '}
                  <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>کل رقم</span>:
                </span>
                <span style={{ fontFamily: '"IBM Plex Mono", monospace', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  Rs. {formatPKR(grossTotal)}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  boxSizing: 'border-box',
                  fontSize: compact ? '9.5px' : '11.5px',
                  fontWeight: 700,
                  color: '#111827',
                  padding: '2px 4px 4px',
                  gap: '8px',
                }}
              >
                <span style={{ whiteSpace: 'nowrap' }}>
                  Discount /{' '}
                  <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>رعایت</span>:
                </span>
                <span style={{ fontFamily: '"IBM Plex Mono", monospace', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  Rs. {formatPKR(cleanDiscount)}
                </span>
              </div>

              {/* Bold Responsive Forest Green NET TOTAL Banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'nowrap',
                  gap: '8px',
                  backgroundColor: C.forest,
                  color: '#FFFFFF',
                  padding: compact ? '6px 8px' : '8px 10px',
                  width: '100%',
                  boxSizing: 'border-box',
                  fontWeight: 700,
                  overflow: 'hidden',
                }}
              >
                <span
                  style={{
                    fontSize: compact ? '9px' : '11px',
                    whiteSpace: 'nowrap',
                    minWidth: 0,
                  }}
                >
                  NET TOTAL /{' '}
                  <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>
                    واجب الادا رقم
                  </span>
                </span>
                <span
                  style={{
                    borderLeft: '1.2px solid rgba(255,255,255,0.55)',
                    paddingLeft: '8px',
                    fontFamily: '"IBM Plex Mono", monospace',
                    fontSize: compact ? '12px' : '14.5px',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  Rs. {formatPKR(netTotal)}
                </span>
              </div>

              {newTotalDue > 0 && (
                <div
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: compact ? '8.5px' : '10.5px',
                    color: C.redStamp,
                    fontWeight: 700,
                    marginTop: '3px',
                    padding: '0 4px',
                    gap: '8px',
                  }}
                >
                  <span>Previous + New Udhaar:</span>
                  <span style={{ fontFamily: '"IBM Plex Mono", monospace', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    Rs. {formatPKR(newTotalDue)}
                  </span>
                </div>
              )}
            </div>
          </>
        )}

        {/* DYNAMIC 2B: Full Khata Statement Mode (Dark Olive #373E02 & Gold #D4AF37) */}
        {mode === 'udhaar' && customer && (() => {
          const creditEntries = transactions.filter((t) => t.type === 'credit');
          const paymentEntries = transactions.filter((t) => t.type === 'payment');
          const isOverdue = customer.balance > 0 && daysOverdue >= 7;

          return (
            <div style={{ width: '100%', boxSizing: 'border-box' }}>
              {/* Olive & Gold Khata Statement Banner */}
              <div
                style={{
                  backgroundColor: C.olive,
                  color: C.gold,
                  padding: compact ? '5px 8px' : '7px 10px',
                  textAlign: 'center',
                  fontWeight: 800,
                  fontSize: compact ? '9.5px' : '11.5px',
                  letterSpacing: '0.04em',
                  marginBottom: '6px',
                  borderBottom: `2px solid ${C.gold}`,
                }}
              >
                FULL KHATA STATEMENT /{' '}
                <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>
                  مکمل کھاتہ پرچی
                </span>
              </div>

              {isOverdue && (
                <div
                  style={{
                    backgroundColor: '#FEF2F2',
                    border: `1.2px solid ${C.redStamp}`,
                    color: C.redStamp,
                    textAlign: 'center',
                    fontWeight: 800,
                    fontSize: compact ? '8.5px' : '10px',
                    padding: '4px 6px',
                    marginBottom: '6px',
                  }}
                >
                  7+ Days Overdue ({daysOverdue}d) /{' '}
                  <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>
                    ۷ دن سے زائد پرانا ادھار
                  </span>
                </div>
              )}

              {/* Credit / Unpaid Bills Table */}
              {creditEntries.length > 0 && (
                <table
                  style={{
                    width: '100%',
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                    fontSize: compact ? '8px' : '9.5px',
                    border: `1px solid ${C.olive}`,
                    marginBottom: '6px',
                  }}
                >
                  <colgroup>
                    <col style={{ width: '27%' }} />
                    <col style={{ width: '49%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <thead>
                    <tr style={{ backgroundColor: '#F3F4EA', color: C.olive }}>
                      <th style={{ padding: '4px 4px', textAlign: 'left', borderBottom: `1px solid ${C.olive}`, fontWeight: 700 }}>
                        Date / تاریخ
                      </th>
                      <th style={{ padding: '4px 4px', textAlign: 'left', borderBottom: `1px solid ${C.olive}`, fontWeight: 700 }}>
                        Bill / تفصیل
                      </th>
                      <th style={{ padding: '4px 4px', textAlign: 'right', borderBottom: `1px solid ${C.olive}`, fontWeight: 700 }}>
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {creditEntries.slice(0, 12).map((tx) => (
                      <tr key={tx.id}>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            fontFamily: '"IBM Plex Mono", monospace',
                            color: '#374151',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tx.dateKey.slice(5)}
                        </td>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            color: '#111827',
                            overflowWrap: 'break-word',
                          }}
                        >
                          {tx.note || 'Udhaar Bill'}
                        </td>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            textAlign: 'right',
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontWeight: 700,
                            color: C.redStamp,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          +Rs.{formatPKR(tx.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Received Payments Table */}
              {paymentEntries.length > 0 && (
                <table
                  style={{
                    width: '100%',
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                    fontSize: compact ? '8px' : '9.5px',
                    border: `1px solid ${C.forest}`,
                    marginBottom: '6px',
                  }}
                >
                  <colgroup>
                    <col style={{ width: '27%' }} />
                    <col style={{ width: '49%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <thead>
                    <tr style={{ backgroundColor: '#EAF5F0', color: C.forest }}>
                      <th style={{ padding: '4px 4px', textAlign: 'left', borderBottom: `1px solid ${C.forest}`, fontWeight: 700 }}>
                        Date / تاریخ
                      </th>
                      <th style={{ padding: '4px 4px', textAlign: 'left', borderBottom: `1px solid ${C.forest}`, fontWeight: 700 }}>
                        Payment / وصولی
                      </th>
                      <th style={{ padding: '4px 4px', textAlign: 'right', borderBottom: `1px solid ${C.forest}`, fontWeight: 700 }}>
                        Paid
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentEntries.slice(0, 8).map((tx) => (
                      <tr key={tx.id}>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            fontFamily: '"IBM Plex Mono", monospace',
                            color: '#374151',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tx.dateKey.slice(5)}
                        </td>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            color: '#111827',
                            overflowWrap: 'break-word',
                          }}
                        >
                          {tx.note || 'Received'}
                        </td>
                        <td
                          style={{
                            padding: '4px 4px',
                            borderBottom: '1px solid #E2E4D8',
                            textAlign: 'right',
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontWeight: 700,
                            color: C.forest,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          -Rs.{formatPKR(tx.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Totals Summary Box */}
              <div style={{ width: '100%', boxSizing: 'border-box', marginTop: '4px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: compact ? '9px' : '11px',
                    fontWeight: 700,
                    padding: '3px 4px',
                    borderBottom: '1px solid #E2E4D8',
                    color: '#111827',
                  }}
                >
                  <span>
                    Total Udhaar / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>کل ادھار</span>:
                  </span>
                  <span style={{ fontFamily: '"IBM Plex Mono", monospace', whiteSpace: 'nowrap' }}>
                    Rs. {formatPKR(customer.totalCreditGiven)}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: compact ? '9px' : '11px',
                    fontWeight: 700,
                    padding: '3px 4px 5px',
                    color: C.forest,
                  }}
                >
                  <span>
                    Total Paid / <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>کل وصول</span>:
                  </span>
                  <span style={{ fontFamily: '"IBM Plex Mono", monospace', whiteSpace: 'nowrap' }}>
                    Rs. {formatPKR(customer.totalPaid)}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'nowrap',
                    gap: '8px',
                    backgroundColor: customer.balance > 0 ? C.olive : C.forest,
                    color: customer.balance > 0 ? C.gold : '#FFFFFF',
                    padding: compact ? '6px 8px' : '8px 10px',
                    width: '100%',
                    boxSizing: 'border-box',
                    fontWeight: 800,
                  }}
                >
                  <span style={{ fontSize: compact ? '9px' : '11px', whiteSpace: 'nowrap' }}>
                    REMAINING /{' '}
                    <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>
                      بقایا ادھار
                    </span>
                  </span>
                  <span
                    style={{
                      borderLeft: '1.2px solid rgba(212,175,55,0.55)',
                      paddingLeft: '8px',
                      fontFamily: '"IBM Plex Mono", monospace',
                      fontSize: compact ? '12px' : '14.5px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    Rs. {formatPKR(customer.balance)}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* DYNAMIC 3: Tilted Rubber Stamp (Bottom-Right) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: compact ? '10px' : '14px',
            marginBottom: compact ? '2px' : '4px',
            paddingRight: compact ? '4px' : '10px',
          }}
        >
          <div
            style={{
              transform: 'rotate(-8deg)',
              border: `2.5px solid ${stampColor}`,
              borderRadius: '8px',
              padding: '2px',
              backgroundColor: '#FFFFFF',
            }}
          >
            <div
              style={{
                border: `1.2px solid ${stampColor}`,
                borderRadius: '5px',
                padding: compact ? '3px 10px' : '5px 16px',
                textAlign: 'center',
                color: stampColor,
                minWidth: compact ? '70px' : '94px',
              }}
            >
              <div
                style={{
                  fontSize: compact ? '13px' : '18px',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  lineHeight: 1.05,
                }}
              >
                {stampEn}
              </div>
              <div
                style={{
                  height: '1px',
                  backgroundColor: stampColor,
                  margin: compact ? '2px 0' : '3px 0',
                  opacity: 0.7,
                }}
              />
              <div
                style={{
                  fontFamily: '"Noto Sans Arabic", sans-serif',
                  fontSize: compact ? '10px' : '12.5px',
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                {stampUr}
              </div>
            </div>
          </div>
        </div>

        {/* Optional Online Payment Accounts & QR Code Block */}
        {(settings.easypaisaJazzcash || settings.bankRaastDetails || settings.paymentQrDataUrl) && (
          <div
            style={{
              marginTop: compact ? '6px' : '8px',
              padding: compact ? '6px 7px' : '8px 10px',
              border: `1px solid ${C.olive}`,
              backgroundColor: '#FAF8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left', lineHeight: 1.35 }}>
              <div
                style={{
                  fontSize: compact ? '7.5px' : '9px',
                  fontWeight: 800,
                  color: C.olive,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: '2px',
                }}
              >
                Online Payment / آن لائن ادائیگی
              </div>
              {settings.easypaisaJazzcash && (
                <div
                  style={{
                    fontSize: compact ? '8px' : '9.5px',
                    color: '#111827',
                    fontWeight: 600,
                    overflowWrap: 'break-word',
                  }}
                >
                  <strong style={{ color: C.forest }}>EP/JC: </strong>
                  {settings.easypaisaJazzcash}
                </div>
              )}
              {settings.bankRaastDetails && (
                <div
                  style={{
                    fontSize: compact ? '7.5px' : '9px',
                    color: '#374151',
                    marginTop: '1px',
                    overflowWrap: 'break-word',
                  }}
                >
                  {settings.bankRaastDetails}
                </div>
              )}
            </div>
            {settings.paymentQrDataUrl && (
              <img
                src={settings.paymentQrDataUrl}
                alt="Payment QR"
                style={{
                  width: compact ? '44px' : '58px',
                  height: compact ? '44px' : '58px',
                  objectFit: 'contain',
                  backgroundColor: '#FFFFFF',
                  border: `1px solid ${C.gold}`,
                  padding: '2px',
                  flexShrink: 0,
                  display: 'block',
                }}
              />
            )}
          </div>
        )}

        {/* Bottom Ornamental Divider */}
        <div style={{ margin: compact ? '4px 0 6px' : '6px 0 8px' }}>
          <DiamondDivider width="82%" />
        </div>

        {/* Footer Note & Weight Check Disclaimer */}
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontFamily: '"Noto Nastaliq Urdu", "Noto Sans Arabic", serif',
              fontSize: compact ? '14px' : '20px',
              fontWeight: 700,
              color: '#111827',
              lineHeight: 1.9,
            }}
          >
            {settings.footerUrdu || BCB_FIXED_BRAND.footerUrdu}
          </div>
          <div
            style={{
              fontSize: compact ? '7.5px' : '9.5px',
              color: '#1F2937',
              marginTop: compact ? '2px' : '3px',
              fontWeight: 500,
              lineHeight: 1.4,
            }}
          >
            <span>{BCB_FIXED_BRAND.disclaimerEn}</span>
            <span style={{ margin: '0 4px' }}>•</span>
            <span style={{ fontFamily: '"Noto Sans Arabic", sans-serif' }}>
              {BCB_FIXED_BRAND.disclaimerUr}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
