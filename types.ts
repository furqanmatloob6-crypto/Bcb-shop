import type { Timestamp } from 'firebase/firestore';

export type MeatCategory =
  | 'chicken'
  | 'boneless'
  | 'chest'
  | 'leg'
  | 'wings'
  | 'qeema'
  | 'kaleji_pota'
  | 'live_chicken'
  | 'desi_murgi';

export type PaymentMethod = 'cash' | 'credit';
export type WastageReason = 'cleaning' | 'bones' | 'skin' | 'spoilage' | 'other';
export type ExpenseCategory = 'ice' | 'bags' | 'electricity' | 'wages' | 'rent' | 'other';
export type AppScreen = 'dashboard' | 'billing' | 'ledger' | 'stock' | 'settings';

export const LIMITS = {
  MAX_SHOP_NAME: 100,
  MAX_NAME: 100,
  MAX_NOTE: 200,
  MAX_PHONE: 25,
  MAX_ID: 128,
  MAX_RATE: 50000,
  MAX_BILL_WEIGHT_GRAMS: 500000,
  MAX_PURCHASE_WEIGHT_GRAMS: 5000000,
  MAX_AMOUNT: 50000000,
  MAX_BALANCE: 100000000,
  PHONE_REGEX: /^$|^[0-9+\-\s]{7,25}$/,
  DATE_KEY_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export interface MeatCategoryMeta {
  id: MeatCategory;
  nameUr: string;
  shortUr: string;
  descUr: string;
  imageUrl: string;
  defaultRate: number;
  accentClass: string;
}

export const MEAT_CATEGORIES: MeatCategoryMeta[] = [
  {
    id: 'chicken',
    nameUr: 'چکن (مکس)',
    shortUr: 'چکن (مکس)',
    descUr: 'مکمل تازہ سالن کٹ',
    imageUrl: '',
    defaultRate: 620,
    accentClass: 'bg-[#F3F4EA] text-[#373E02]',
  },
  {
    id: 'boneless',
    nameUr: 'بون لیس',
    shortUr: 'بون لیس',
    descUr: 'بغیر ہڈی صاف گوشت',
    imageUrl: '',
    defaultRate: 980,
    accentClass: 'bg-[#FAF5E0] text-[#373E02]',
  },
  {
    id: 'chest',
    nameUr: 'سینہ',
    shortUr: 'سینہ',
    descUr: 'تازہ سینہ پیس کٹ',
    imageUrl: '',
    defaultRate: 780,
    accentClass: 'bg-[#F3F4EA] text-[#373E02]',
  },
  {
    id: 'leg',
    nameUr: 'لیگ پیس',
    shortUr: 'لیگ پیس',
    descUr: 'تازہ ٹانگ / ران پیس',
    imageUrl: '',
    defaultRate: 680,
    accentClass: 'bg-[#FAF5E0] text-[#373E02]',
  },
  {
    id: 'wings',
    nameUr: 'ونگز',
    shortUr: 'ونگز',
    descUr: 'تازہ چکن ونگز (پر)',
    imageUrl: '',
    defaultRate: 480,
    accentClass: 'bg-[#F3F4EA] text-[#373E02]',
  },
  {
    id: 'qeema',
    nameUr: 'چکن قیمہ',
    shortUr: 'چکن قیمہ',
    descUr: 'باریک مشین کا قیمہ',
    imageUrl: '',
    defaultRate: 850,
    accentClass: 'bg-[#FAF5E0] text-[#373E02]',
  },
  {
    id: 'kaleji_pota',
    nameUr: 'کلیجی پوٹا',
    shortUr: 'کلیجی پوٹا',
    descUr: 'تازہ کلیجی اور پوٹا',
    imageUrl: '',
    defaultRate: 420,
    accentClass: 'bg-[#F3F4EA] text-[#373E02]',
  },
  {
    id: 'live_chicken',
    nameUr: 'زندہ مرغی',
    shortUr: 'زندہ مرغی',
    descUr: 'تازہ زندہ برائلر وزن',
    imageUrl: '',
    defaultRate: 430,
    accentClass: 'bg-[#FAF5E0] text-[#373E02]',
  },
  {
    id: 'desi_murgi',
    nameUr: 'دیسی مرغی',
    shortUr: 'دیسی مرغی',
    descUr: 'خالص دیسی مرغی',
    imageUrl: '',
    defaultRate: 1250,
    accentClass: 'bg-[#F3F4EA] text-[#373E02]',
  },
];

export const MEAT_CATEGORY_IDS: MeatCategory[] = MEAT_CATEGORIES.map((m) => m.id);

export const MEAT_MAP: Record<MeatCategory, MeatCategoryMeta> = MEAT_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MeatCategory, MeatCategoryMeta>
);

export type RateValues = Record<MeatCategory, number>;

export const DEFAULT_RATE_VALUES: RateValues = {
  chicken: 620,
  boneless: 980,
  chest: 780,
  leg: 680,
  wings: 480,
  qeema: 850,
  kaleji_pota: 420,
  live_chicken: 430,
  desi_murgi: 1250,
};

export function normalizeDailyRates(raw?: Partial<DailyRates> | null, ownerId = ''): DailyRates {
  const out: DailyRates = {
    ownerId: typeof raw?.ownerId === 'string' ? raw.ownerId : ownerId,
    chicken: DEFAULT_RATE_VALUES.chicken,
    boneless: DEFAULT_RATE_VALUES.boneless,
    chest: DEFAULT_RATE_VALUES.chest,
    leg: DEFAULT_RATE_VALUES.leg,
    wings: DEFAULT_RATE_VALUES.wings,
    qeema: DEFAULT_RATE_VALUES.qeema,
    kaleji_pota: DEFAULT_RATE_VALUES.kaleji_pota,
    live_chicken: DEFAULT_RATE_VALUES.live_chicken,
    desi_murgi: DEFAULT_RATE_VALUES.desi_murgi,
    updatedAt: raw?.updatedAt ?? null,
  };
  for (const id of MEAT_CATEGORY_IDS) {
    const val = Number(raw?.[id]);
    if (Number.isFinite(val) && val > 0) {
      out[id] = Math.min(LIMITS.MAX_RATE, Math.round(val));
    }
  }
  return out;
}

export function isMeatCategory(val: unknown): val is MeatCategory {
  return typeof val === 'string' && (MEAT_CATEGORY_IDS as string[]).includes(val);
}

export function isCustomItemCategory(val: unknown): val is string {
  return typeof val === 'string' && /^custom_[a-zA-Z0-9_]{1,40}$/.test(val);
}

export function isValidBillCategory(val: unknown): boolean {
  return isMeatCategory(val) || isCustomItemCategory(val) || val === 'beef';
}

export const WASTAGE_REASONS: { id: WastageReason; labelUr: string }[] = [
  { id: 'cleaning', labelUr: 'صفائی و چربی' },
  { id: 'bones', labelUr: 'ہڈی و چھانٹ' },
  { id: 'skin', labelUr: 'کھال و پر' },
  { id: 'spoilage', labelUr: 'خراب گوشت' },
  { id: 'other', labelUr: 'دیگر ضیاع' },
];

export const WASTAGE_REASON_MAP: Record<WastageReason, string> = WASTAGE_REASONS.reduce(
  (acc, r) => {
    acc[r.id] = r.labelUr;
    return acc;
  },
  {} as Record<WastageReason, string>
);

export const EXPENSE_CATEGORIES: { id: ExpenseCategory; labelUr: string; defaultTitleUr: string }[] = [
  { id: 'bags', labelUr: 'شاپنگ بیگ', defaultTitleUr: 'شاپر اور پیکنگ بیگ' },
  { id: 'electricity', labelUr: 'بجلی', defaultTitleUr: 'بجلی بل / جنریٹر' },
  { id: 'wages', labelUr: 'تنخواہ / مزدوری', defaultTitleUr: 'ملازم کی دیہاڑی' },
  { id: 'rent', labelUr: 'کرایہ', defaultTitleUr: 'دکان کرایہ' },
  { id: 'other', labelUr: 'دیگر خرچہ', defaultTitleUr: 'متفرق خرچہ' },
];

export const EXPENSE_CATEGORY_MAP: Record<ExpenseCategory, string> = EXPENSE_CATEGORIES.reduce(
  (acc, c) => {
    acc[c.id] = c.labelUr;
    return acc;
  },
  {} as Record<ExpenseCategory, string>
);

export interface UserProfile {
  ownerId: string;
  shopName: string;
  email: string;
  phone: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DailyRates extends RateValues {
  ownerId: string;
  updatedAt?: Timestamp | null;
}

export interface Bill {
  id: string;
  ownerId: string;
  category: MeatCategory | string;
  weightGrams: number;
  ratePerKg: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  customerId: string;
  customerName: string;
  dateKey: string;
  note: string;
  createdAt?: Timestamp | null;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  balance: number;
  totalCreditGiven: number;
  totalPaid: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LedgerTransaction {
  id: string;
  ownerId: string;
  customerId: string;
  type: 'credit' | 'payment';
  amount: number;
  billId: string;
  note: string;
  dateKey: string;
  createdAt?: Timestamp | null;
}

export interface StockPurchase {
  id: string;
  ownerId: string;
  category: MeatCategory;
  supplierName: string;
  weightGrams: number;
  ratePerKg: number;
  totalCost: number;
  dateKey: string;
  note: string;
  createdAt?: Timestamp | null;
}

export interface WastageRecord {
  id: string;
  ownerId: string;
  category: MeatCategory;
  reason: WastageReason;
  weightGrams: number;
  estimatedLoss: number;
  dateKey: string;
  note: string;
  createdAt?: Timestamp | null;
}

export interface ExpenseRecord {
  id: string;
  ownerId: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  dateKey: string;
  note: string;
  createdAt?: Timestamp | null;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatPKR(amount: number): string {
  const n = Number(amount);
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  return rounded.toLocaleString('en-US');
}

export function formatWeightUr(grams: number): string {
  const n = Number(grams);
  const g = Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
  if (g >= 1000) {
    const kg = Math.floor(g / 1000);
    const rem = g % 1000;
    if (rem === 0) return `${kg} کلو`;
    return `${kg} کلو ${rem} گرام`;
  }
  return `${g} گرام`;
}

export function formatWeightKg(grams: number): string {
  const n = Number(grams);
  const kg = Math.max(0, Number.isFinite(n) ? n : 0) / 1000;
  return kg.toFixed(kg % 1 === 0 ? 1 : 2);
}

export function formatUrduDate(dateKey?: string): string {
  try {
    const d = dateKey ? new Date(`${dateKey}T12:00:00`) : new Date();
    return new Intl.DateTimeFormat('ur-PK', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(d);
  } catch {
    return dateKey ?? getTodayDateKey();
  }
}

export function formatTimeShort(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'ابھی';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(ts.toDate());
  } catch {
    return '';
  }
}

export function normalizePakPhoneForWhatsApp(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0092')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 10) return `92${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('3')) return `92${digits}`;
  return digits;
}

export function buildWhatsAppReminderUrl(customer: Customer, shopName: string): string {
  const phone = normalizePakPhoneForWhatsApp(customer.phone);
  const message = buildWhatsAppReminderText(customer, shopName);
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWhatsAppReminderText(customer: Customer, shopName: string): string {
  return `السلام علیکم ${customer.name} صاحب،\n${shopName} کی جانب سے یاد دہانی: آپ کے ادھار کھاتے میں ${formatPKR(customer.balance)} روپے بقایا ہیں۔ برائے مہربانی سہولت کے مطابق ادائیگی کر دیں۔ شکریہ!`;
}

export function buildBillReceiptText(bill: Bill, shopName: string): string {
  const meat = bill.category in MEAT_MAP ? MEAT_MAP[bill.category as MeatCategory].nameUr : bill.category;
  const method = bill.paymentMethod === 'cash' ? 'نقد ادائیگی' : `ادھار (${bill.customerName})`;
  return `${shopName}\nرسید برائے گوشت\nقسم: ${meat}\nوزن: ${formatWeightUr(bill.weightGrams)}\nریٹ: ${formatPKR(bill.ratePerKg)} روپے/کلو\nکل رقم: ${formatPKR(bill.totalAmount)} روپے\nادائیگی: ${method}\nشکریہ، دوبارہ تشریف لائیں!`;
}

export function sanitizeIdSegment(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}_${rand}`;
}
