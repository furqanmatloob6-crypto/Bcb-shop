import { type Bill, type Customer, type DailyRates, DEFAULT_RATE_VALUES, MEAT_CATEGORY_IDS, type RateValues } from '../types';
import type { StoredBill } from './billHistory';
import type { DirectoryContact } from './customerDirectory';
import type { ReceiptSettings } from './receiptSettings';

export const SHADOW_BACKUP_KEY = 'bcb_shop_backup_data';

export interface ShadowBackupPayload {
  version: number;
  updatedAt: number;
  uid: string;
  bills?: StoredBill[];
  customers?: Array<{
    id: string;
    name: string;
    phone: string;
    balance: number;
    totalCreditGiven: number;
    totalPaid: number;
  }>;
  rates?: Partial<RateValues>;
  directory?: DirectoryContact[];
  settings?: ReceiptSettings;
}

export interface StorageWriteResult {
  ok: boolean;
  quotaExceeded: boolean;
}

let quotaWarningHandler: (() => void) | null = null;
let lastQuotaNotifyAt = 0;

export function registerStorageQuotaHandler(handler: (() => void) | null): void {
  quotaWarningHandler = handler;
}

function notifyQuotaExceeded(): void {
  const now = Date.now();
  // Throttle repeated warnings so the user isn't spammed
  if (now - lastQuotaNotifyAt < 8000) return;
  lastQuotaNotifyAt = now;
  try {
    quotaWarningHandler?.();
  } catch {
    // Ignore callback errors
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

/** Strict finite number guard: never returns NaN, Infinity, or -Infinity. */
export function safeNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim();
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function safePositive(val: unknown, fallback = 0): number {
  return Math.max(0, safeNum(val, fallback));
}

export function safeInt(val: unknown, fallback = 0): number {
  return Math.round(safeNum(val, fallback));
}

/** Safe division guard: never produces NaN or Infinity on division by zero. */
export function safeDiv(numerator: unknown, denominator: unknown, fallback = 0): number {
  const num = safeNum(numerator, 0);
  const den = safeNum(denominator, 0);
  if (den === 0) return fallback;
  const res = num / den;
  return Number.isFinite(res) ? res : fallback;
}

export function safeStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

/**
 * Safely reads and JSON-parses a LocalStorage key inside try-catch.
 * Returns `fallback` if storage is unavailable, empty, or corrupted.
 */
export function safeGetRaw(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetRaw(key: string, value: string): StorageWriteResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, quotaExceeded: false };
    }
    window.localStorage.setItem(key, value);
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const quota = isQuotaExceededError(err);
    if (quota) notifyQuotaExceeded();
    return { ok: false, quotaExceeded: quota };
  }
}

export function safeGetJson<T>(
  key: string,
  fallback: T,
  validate?: (parsed: unknown) => parsed is T
): { value: T; corrupted: boolean } {
  const raw = safeGetRaw(key);
  if (!raw) return { value: fallback, corrupted: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (validate && !validate(parsed)) {
      return { value: fallback, corrupted: true };
    }
    return { value: parsed as T, corrupted: false };
  } catch {
    return { value: fallback, corrupted: true };
  }
}

export function safeSetJson(key: string, data: unknown): StorageWriteResult {
  try {
    const serialized = JSON.stringify(data);
    return safeSetRaw(key, serialized);
  } catch {
    return { ok: false, quotaExceeded: false };
  }
}

export function readShadowBackup(): ShadowBackupPayload | null {
  const { value } = safeGetJson<ShadowBackupPayload | null>(
    SHADOW_BACKUP_KEY,
    null,
    (parsed): parsed is ShadowBackupPayload =>
      Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed))
  );
  return value;
}

export function writeShadowBackup(
  patch: Partial<Omit<ShadowBackupPayload, 'version' | 'updatedAt'>> & { uid?: string }
): StorageWriteResult {
  const existing = readShadowBackup();
  const next: ShadowBackupPayload = {
    version: 1,
    updatedAt: Date.now(),
    uid: patch.uid ?? existing?.uid ?? 'default',
    bills: patch.bills ?? existing?.bills,
    customers: patch.customers ?? existing?.customers,
    rates: patch.rates ?? existing?.rates,
    directory: patch.directory ?? existing?.directory,
    settings: patch.settings ?? existing?.settings,
  };
  return safeSetJson(SHADOW_BACKUP_KEY, next);
}

export function sanitizeCustomerListForBackup(
  customers: Customer[]
): NonNullable<ShadowBackupPayload['customers']> {
  return (Array.isArray(customers) ? customers : [])
    .filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string')
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: safeStr(c.phone),
      balance: safePositive(c.balance),
      totalCreditGiven: safePositive(c.totalCreditGiven),
      totalPaid: safePositive(c.totalPaid),
    }));
}

export function sanitizeRatesForBackup(
  rates?: Partial<DailyRates> | null
): NonNullable<ShadowBackupPayload['rates']> {
  const out: RateValues = { ...DEFAULT_RATE_VALUES };
  for (const id of MEAT_CATEGORY_IDS) {
    out[id] = safePositive(rates?.[id], DEFAULT_RATE_VALUES[id]) || DEFAULT_RATE_VALUES[id];
  }
  return out;
}

export function safeBillAmount(bill?: Partial<Bill> | null): number {
  return safePositive(bill?.totalAmount, 0);
}
