import type { MeatCategory } from '../types';
import {
  readShadowBackup,
  safeGetJson,
  safePositive,
  safeSetJson,
  safeStr,
  writeShadowBackup,
} from './safeStorage';

export type ReceiptThemeId = 'green' | 'red' | 'mono';

/** Fixed official fallback branding constants for THE BCB SHOP (Bismillah Chicken and Beef Shop). */
export const BCB_FIXED_BRAND = {
  logoTop: 'The',
  logoMain: 'B C B',
  logoSub: 'SHOP',
  logoBy: 'BY MSS',
  shopName: 'THE BCB SHOP',
  tagline: 'Bismillah Chicken and Beef Shop',
  ownerName: 'Prop: Matloob Ahmed',
  address: 'Address: Shop No. 1, Plot F-62, Alfalah Society, Malir Halt, Karachi',
  footerUrdu: 'شکریہ! دوبارہ تشریف لائیں۔',
  disclaimerEn: 'Note: Check weight & quality before leaving the shop.',
  disclaimerUr: 'وزن اور کوالٹی چیک کر کے لیں۔',
  colors: {
    olive: '#373E02',
    gold: '#D4AF37',
    forest: '#0F4C3A',
    burgundy: '#6B1214',
    redStamp: '#B91C1C',
    ink: '#111827',
    muted: '#374151',
    whatsapp: '#25D366',
  },
} as const;

export const DEFAULT_WA_TEMPLATE_UR =
  'السلام علیکم {name} صاحب،\n{shop} کی جانب سے یاد دہانی: آپ کے ادھار کھاتے میں {balance} روپے بقایا ہیں۔ برائے مہربانی سہولت کے مطابق ادائیگی کر دیں۔ شکریہ!';

export const DEFAULT_WA_TEMPLATE_EN =
  'Assalam-o-Alaikum {name} Bhai,\nGentle reminder from {shop}: Your Udhaar balance is Rs {balance}. Please pay when convenient. Shukriya!';

export interface CustomChickenItem {
  id: string;
  nameEn: string;
  nameUr: string;
  defaultRate: number;
}

export interface ReceiptSettings {
  // 1. Shop & Receipt Profile
  logoDataUrl: string;
  shopName: string;
  tagline: string;
  ownerName: string;
  callNumber: string;
  whatsappNumber: string;
  address: string;
  footerUrdu: string;
  // 2. Online Payment Accounts & QR
  easypaisaJazzcash: string;
  bankRaastDetails: string;
  paymentQrDataUrl: string;
  // 3. Manage Chicken Items (Custom + Hidden)
  customItems: CustomChickenItem[];
  hiddenItemIds: string[];
  // 4. Security & 4-Digit PIN Lock (hashed only, never plaintext)
  pinEnabled: boolean;
  pinHash: string;
  // 5. Custom WhatsApp Udhaar Message Template
  whatsappTemplateUr: string;
  whatsappTemplateEn: string;
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  logoDataUrl: '',
  shopName: BCB_FIXED_BRAND.shopName,
  tagline: BCB_FIXED_BRAND.tagline,
  ownerName: BCB_FIXED_BRAND.ownerName,
  callNumber: '0300-1234567',
  whatsappNumber: '0321-7654321',
  address: BCB_FIXED_BRAND.address,
  footerUrdu: BCB_FIXED_BRAND.footerUrdu,
  easypaisaJazzcash: '',
  bankRaastDetails: '',
  paymentQrDataUrl: '',
  customItems: [],
  hiddenItemIds: [],
  pinEnabled: false,
  pinHash: '',
  whatsappTemplateUr: DEFAULT_WA_TEMPLATE_UR,
  whatsappTemplateEn: DEFAULT_WA_TEMPLATE_EN,
};

function sanitizeCustomItems(raw: unknown): CustomChickenItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomChickenItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = safeStr(obj.id).trim();
    if (!/^custom_[a-zA-Z0-9_]{1,40}$/.test(id) || seen.has(id)) continue;
    const nameEn = safeStr(obj.nameEn).trim().slice(0, 40);
    const nameUr = safeStr(obj.nameUr).trim().slice(0, 40);
    if (!nameEn && !nameUr) continue;
    const defaultRate = Math.min(50000, Math.max(1, Math.round(safePositive(obj.defaultRate, 500))));
    seen.add(id);
    out.push({
      id,
      nameEn: nameEn || nameUr,
      nameUr: nameUr || nameEn,
      defaultRate,
    });
  }
  return out;
}

function sanitizeHiddenItemIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<string>();
  for (const id of raw) {
    if (typeof id === 'string' && id.trim() && id.length <= 50) {
      out.add(id.trim());
    }
  }
  return Array.from(out);
}

function sanitizeImageDataUrl(raw: unknown): string {
  const s = safeStr(raw).trim();
  if (!s) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
    return s;
  }
  return '';
}

export function sanitizeReceiptSettings(source?: Partial<ReceiptSettings> | null): ReceiptSettings {
  const src = source && typeof source === 'object' ? source : {};
  const pinHash = safeStr(src.pinHash).trim().slice(0, 128);
  const pinEnabled = Boolean(src.pinEnabled && pinHash);
  return {
    logoDataUrl: sanitizeImageDataUrl(src.logoDataUrl),
    shopName: safeStr(src.shopName).trim().slice(0, 80) || DEFAULT_RECEIPT_SETTINGS.shopName,
    tagline: safeStr(src.tagline).trim().slice(0, 100) || DEFAULT_RECEIPT_SETTINGS.tagline,
    ownerName: safeStr(src.ownerName).trim().slice(0, 80) || DEFAULT_RECEIPT_SETTINGS.ownerName,
    callNumber: safeStr(src.callNumber).trim().slice(0, 25) || DEFAULT_RECEIPT_SETTINGS.callNumber,
    whatsappNumber:
      safeStr(src.whatsappNumber).trim().slice(0, 25) || DEFAULT_RECEIPT_SETTINGS.whatsappNumber,
    address: safeStr(src.address).trim().slice(0, 160) || DEFAULT_RECEIPT_SETTINGS.address,
    footerUrdu: safeStr(src.footerUrdu).trim().slice(0, 120) || DEFAULT_RECEIPT_SETTINGS.footerUrdu,
    easypaisaJazzcash: safeStr(src.easypaisaJazzcash).trim().slice(0, 120),
    bankRaastDetails: safeStr(src.bankRaastDetails).trim().slice(0, 200),
    paymentQrDataUrl: sanitizeImageDataUrl(src.paymentQrDataUrl),
    customItems: sanitizeCustomItems(src.customItems),
    hiddenItemIds: sanitizeHiddenItemIds(src.hiddenItemIds),
    pinEnabled,
    pinHash: pinEnabled ? pinHash : '',
    whatsappTemplateUr:
      safeStr(src.whatsappTemplateUr).trim().slice(0, 600) || DEFAULT_WA_TEMPLATE_UR,
    whatsappTemplateEn:
      safeStr(src.whatsappTemplateEn).trim().slice(0, 600) || DEFAULT_WA_TEMPLATE_EN,
  };
}

function storageKey(uid?: string): string {
  return uid ? `bcb_shop_contacts_${uid}` : 'bcb_shop_contacts_default';
}

export function loadReceiptSettings(uid?: string): ReceiptSettings {
  const { value, corrupted } = safeGetJson<Partial<ReceiptSettings>>(
    storageKey(uid),
    DEFAULT_RECEIPT_SETTINGS,
    (parsed): parsed is Partial<ReceiptSettings> =>
      Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed))
  );

  let source: Partial<ReceiptSettings> = value ?? DEFAULT_RECEIPT_SETTINGS;
  if (corrupted) {
    const shadowSettings = readShadowBackup()?.settings;
    if (shadowSettings && typeof shadowSettings === 'object') {
      source = shadowSettings;
      safeSetJson(storageKey(uid), shadowSettings);
    }
  }

  return sanitizeReceiptSettings(source);
}

export function saveReceiptSettings(uid: string | undefined, settings: ReceiptSettings): ReceiptSettings {
  const clean = sanitizeReceiptSettings(settings);
  safeSetJson(storageKey(uid), clean);
  writeShadowBackup({ uid: uid || 'default', settings: clean });
  return clean;
}

export interface ReceiptLineItem {
  category: MeatCategory | string;
  weightGrams: number;
  ratePerKg: number;
  totalAmount: number;
}

export function formatReceiptDateDDMMYYYY(date?: Date): string {
  const d = date ?? new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatReceiptTime12h(date?: Date): string {
  const d = date ?? new Date();
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}
