import {
  type Bill,
  type Customer,
  DEFAULT_RATE_VALUES,
  MEAT_CATEGORY_IDS,
  type RateValues,
} from '../types';
import { formatExactKg, type StoredBill } from './billHistory';
import type { DirectoryContact } from './customerDirectory';
import { getMeatLabel } from './i18n';
import {
  type CustomChickenItem,
  type ReceiptSettings,
  sanitizeReceiptSettings,
} from './receiptSettings';
import { safePositive, safeStr } from './safeStorage';

const PIN_SALT = 'bcb_shop_pin_v1:';

/**
 * Generates a Firestore-safe custom chicken item ID matching ^custom_[a-zA-Z0-9_]{1,40}$.
 */
export function makeCustomItemId(nameEn: string): string {
  const slug = nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 8);
  const core = slug ? `${slug}_${rand}` : `item_${rand}`;
  return `custom_${core}`.slice(0, 47);
}

/**
 * Compresses an uploaded logo or QR code image into a small, CORS-free PNG/WebP data URL.
 */
export function compressImageToDataUrl(file: File, maxDimension = 280): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('INVALID_IMAGE_TYPE'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('IMAGE_TOO_LARGE'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('IMAGE_READ_FAILED'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('IMAGE_READ_FAILED'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          reject(new Error('IMAGE_DECODE_FAILED'));
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        // Preserve PNG transparency for logos; JPEG/WEBP photos encode compactly
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/webp';
        let dataUrl = canvas.toDataURL(outputType, 0.85);
        if (!dataUrl.startsWith('data:image/')) {
          dataUrl = canvas.toDataURL('image/png');
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Hashes a 4-digit PIN using Web Crypto SHA-256 so plaintext PIN is never stored.
 */
export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  const payload = `${PIN_SALT}${clean}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through to deterministic fallback hash
  }
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !/^\d{4}$/.test(pin.trim())) return false;
  const candidate = await hashPin(pin.trim());
  if (candidate.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

export interface FullShopBackup {
  app: 'BCB Shop Manager';
  version: 2;
  exportedAt: string;
  shopName: string;
  rates: RateValues;
  bills: StoredBill[];
  customers: Array<{
    id: string;
    name: string;
    phone: string;
    balance: number;
    totalCreditGiven: number;
    totalPaid: number;
  }>;
  directory: DirectoryContact[];
  settings: ReceiptSettings;
}

export function buildBackupJson(params: {
  shopName: string;
  rates: RateValues;
  bills: StoredBill[];
  customers: Customer[];
  directory: DirectoryContact[];
  settings: ReceiptSettings;
}): string {
  const safeRates: RateValues = { ...DEFAULT_RATE_VALUES };
  for (const id of MEAT_CATEGORY_IDS) {
    safeRates[id] = safePositive(params.rates?.[id], DEFAULT_RATE_VALUES[id]) || DEFAULT_RATE_VALUES[id];
  }
  const payload: FullShopBackup = {
    app: 'BCB Shop Manager',
    version: 2,
    exportedAt: new Date().toISOString(),
    shopName: safeStr(params.shopName) || params.settings.shopName,
    rates: safeRates,
    bills: Array.isArray(params.bills) ? params.bills : [],
    customers: (Array.isArray(params.customers) ? params.customers : []).map((c) => ({
      id: safeStr(c.id),
      name: safeStr(c.name),
      phone: safeStr(c.phone),
      balance: safePositive(c.balance),
      totalCreditGiven: safePositive(c.totalCreditGiven),
      totalPaid: safePositive(c.totalPaid),
    })),
    directory: Array.isArray(params.directory) ? params.directory : [],
    settings: sanitizeReceiptSettings(params.settings),
  };
  return JSON.stringify(payload, null, 2);
}

export function validateAndParseBackupJson(rawText: string): FullShopBackup {
  if (!rawText || rawText.length > 20 * 1024 * 1024) {
    throw new Error('BACKUP_INVALID');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('BACKUP_INVALID');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('BACKUP_INVALID');
  }
  const obj = parsed as Record<string, unknown>;
  const hasKnownShape =
    Array.isArray(obj.bills) ||
    Array.isArray(obj.customers) ||
    Array.isArray(obj.directory) ||
    (obj.settings && typeof obj.settings === 'object');
  if (!hasKnownShape) {
    throw new Error('BACKUP_INVALID');
  }

  const rawRates = (obj.rates && typeof obj.rates === 'object' ? obj.rates : {}) as Record<string, unknown>;
  const rates: RateValues = { ...DEFAULT_RATE_VALUES };
  for (const id of MEAT_CATEGORY_IDS) {
    const v = safePositive(rawRates[id], DEFAULT_RATE_VALUES[id]);
    if (v > 0 && v <= 50000) rates[id] = Math.round(v);
  }

  const bills: StoredBill[] = Array.isArray(obj.bills)
    ? obj.bills
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object' && safeStr((b as Record<string, unknown>).id)))
        .map((b) => ({
          id: safeStr(b.id).slice(0, 128),
          ownerId: safeStr(b.ownerId).slice(0, 128),
          category: safeStr(b.category) || 'chicken',
          weightGrams: safePositive(b.weightGrams, 0),
          ratePerKg: safePositive(b.ratePerKg, 0),
          totalAmount: safePositive(b.totalAmount, 0),
          paymentMethod: b.paymentMethod === 'credit' ? 'credit' : 'cash',
          customerId: safeStr(b.customerId).slice(0, 128),
          customerName: safeStr(b.customerName).slice(0, 100),
          dateKey: /^\d{4}-\d{2}-\d{2}$/.test(safeStr(b.dateKey))
            ? safeStr(b.dateKey)
            : new Date().toISOString().slice(0, 10),
          note: safeStr(b.note).slice(0, 200),
          createdAtMs: safePositive(b.createdAtMs, Date.now()) || Date.now(),
        }))
    : [];

  const customers: FullShopBackup['customers'] = Array.isArray(obj.customers)
    ? obj.customers
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && safeStr((c as Record<string, unknown>).name).trim()))
        .map((c) => ({
          id: safeStr(c.id).slice(0, 128),
          name: safeStr(c.name).trim().slice(0, 100),
          phone: safeStr(c.phone).trim().slice(0, 25),
          balance: safePositive(c.balance),
          totalCreditGiven: safePositive(c.totalCreditGiven),
          totalPaid: safePositive(c.totalPaid),
        }))
    : [];

  const directory: DirectoryContact[] = Array.isArray(obj.directory)
    ? obj.directory
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object' && safeStr((d as Record<string, unknown>).name).trim()))
        .map((d, idx) => ({
          id: safeStr(d.id).trim() || `dir_restore_${idx}_${Date.now()}`,
          name: safeStr(d.name).trim().slice(0, 100),
          phone: safeStr(d.phone).trim().slice(0, 25),
          updatedAt: safePositive(d.updatedAt, Date.now()) || Date.now(),
        }))
    : [];

  const settings = sanitizeReceiptSettings(
    obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<ReceiptSettings>) : undefined
  );

  return {
    app: 'BCB Shop Manager',
    version: 2,
    exportedAt: safeStr(obj.exportedAt) || new Date().toISOString(),
    shopName: safeStr(obj.shopName) || settings.shopName,
    rates,
    bills,
    customers,
    directory,
    settings,
  };
}

/**
 * Neutralizes CSV formula injection and escapes according to RFC-4180.
 */
function csvCell(value: string | number): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Builds an Excel-friendly UTF-8 BOM CSV containing Sales Bills and Udhaar Customer Ledger.
 */
export function buildSalesCsv(
  bills: Array<Pick<Bill, 'dateKey' | 'category' | 'weightGrams' | 'ratePerKg' | 'totalAmount' | 'paymentMethod' | 'customerName' | 'note'>>,
  customers: Customer[],
  customItems: CustomChickenItem[] = []
): string {
  const lines: string[] = [];
  lines.push(
    [
      'Type',
      'Date',
      'Item (EN)',
      'Item (UR)',
      'Weight (KG)',
      'Rate (PKR/KG)',
      'Total (PKR)',
      'Payment / Status',
      'Customer Name',
      'Phone / Note',
    ]
      .map(csvCell)
      .join(',')
  );

  for (const bill of bills) {
    const label = getMeatLabel(bill.category, customItems);
    lines.push(
      [
        'SALE',
        bill.dateKey,
        label.short.en,
        label.short.ur,
        formatExactKg(bill.weightGrams),
        Math.round(safePositive(bill.ratePerKg)),
        Math.round(safePositive(bill.totalAmount)),
        bill.paymentMethod === 'credit' ? 'UDHAAR' : 'CASH',
        bill.customerName || 'Walk-in Customer',
        bill.note || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  for (const cust of customers) {
    lines.push(
      [
        'UDHAAR_ACCOUNT',
        '',
        'Balance / بقایا',
        '',
        '',
        '',
        Math.round(safePositive(cust.balance)),
        cust.balance > 0 ? 'PENDING' : 'CLEAR',
        cust.name,
        cust.phone || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
