import { getTodayDateKey, isValidBillCategory, type Bill, type PaymentMethod } from '../types';
import {
  readShadowBackup,
  safeGetJson,
  safePositive,
  safeSetJson,
  safeStr,
  writeShadowBackup,
} from './safeStorage';

export interface StoredBill extends Omit<Bill, 'createdAt'> {
  dateKey: string; // Always ISO YYYY-MM-DD
  createdAtMs: number;
}

const STORAGE_PREFIX = 'bcb_bill_history_';
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function storageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'default'}`;
}

export function extractBillMillis(
  bill: Pick<Bill, 'createdAt'> & { createdAtMs?: number }
): number {
  if (bill.createdAt && typeof bill.createdAt.toMillis === 'function') {
    return bill.createdAt.toMillis();
  }
  if (typeof bill.createdAtMs === 'number' && Number.isFinite(bill.createdAtMs)) {
    return bill.createdAtMs;
  }
  return Date.now();
}

export function formatTimeFromMs(ms: number | undefined, lang: 'ur' | 'en'): string {
  if (!ms || !Number.isFinite(ms)) {
    return lang === 'ur' ? 'ابھی' : 'Just now';
  }
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function toIsoDateKey(input?: string | Date): string {
  if (typeof input === 'string' && ISO_DATE_REGEX.test(input)) {
    return input;
  }
  const d = input instanceof Date ? input : new Date();
  if (Number.isNaN(d.getTime())) return getTodayDateKey();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const safe = ISO_DATE_REGEX.test(dateKey) ? dateKey : getTodayDateKey();
  const [y, m, d] = safe.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  dt.setDate(dt.getDate() + deltaDays);
  return toIsoDateKey(dt);
}

function normalizeStoredBill(raw: unknown): StoredBill | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = safeStr(obj.id).trim();
  if (!id) return null;

  const rawCat = safeStr(obj.category);
  if (!isValidBillCategory(rawCat)) return null;
  const category = rawCat;

  const paymentMethod: PaymentMethod = obj.paymentMethod === 'credit' ? 'credit' : 'cash';
  const createdAtMs =
    typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
      ? obj.createdAtMs
      : Date.now();
  const rawDate = safeStr(obj.dateKey);
  const dateKey = ISO_DATE_REGEX.test(rawDate)
    ? rawDate
    : toIsoDateKey(new Date(createdAtMs));

  return {
    id,
    ownerId: safeStr(obj.ownerId),
    category,
    weightGrams: safePositive(obj.weightGrams, 0),
    ratePerKg: safePositive(obj.ratePerKg, 0),
    totalAmount: safePositive(obj.totalAmount, 0),
    paymentMethod,
    customerId: safeStr(obj.customerId),
    customerName: safeStr(obj.customerName),
    dateKey,
    note: safeStr(obj.note),
    createdAtMs,
  };
}

export function loadBillHistory(uid?: string): StoredBill[] {
  const { value, corrupted } = safeGetJson<unknown[]>(
    storageKey(uid),
    [],
    (parsed): parsed is unknown[] => Array.isArray(parsed)
  );

  // Automatic recovery from shadow backup if primary key is corrupted or missing
  let sourceList = value;
  if (corrupted || sourceList.length === 0) {
    const shadow = readShadowBackup();
    const shadowBills = shadow?.bills;
    if (Array.isArray(shadowBills) && shadowBills.length > 0 && (!uid || !shadow?.uid || shadow.uid === uid)) {
      sourceList = shadowBills;
      if (corrupted) {
        safeSetJson(storageKey(uid), shadowBills);
      }
    }
  }

  const out: StoredBill[] = [];
  for (const item of sourceList) {
    const normalized = normalizeStoredBill(item);
    if (normalized) out.push(normalized);
  }
  return out.sort((a, b) => safePositive(b.createdAtMs) - safePositive(a.createdAtMs));
}

export function saveBillHistory(list: StoredBill[], uid?: string): void {
  const safeList = Array.isArray(list) ? list : [];
  safeSetJson(storageKey(uid), safeList);
  // Mirror automatically to secondary shadow backup key
  writeShadowBackup({ uid: uid || 'default', bills: safeList });
}

export function toStoredBill(bill: Bill, fallbackMs?: number): StoredBill {
  const createdAtMs =
    bill.createdAt && typeof bill.createdAt.toMillis === 'function'
      ? bill.createdAt.toMillis()
      : fallbackMs ?? Date.now();
  const dateKey = ISO_DATE_REGEX.test(bill.dateKey)
    ? bill.dateKey
    : toIsoDateKey(new Date(createdAtMs));

  return {
    id: bill.id,
    ownerId: bill.ownerId,
    category: bill.category,
    weightGrams: bill.weightGrams,
    ratePerKg: bill.ratePerKg,
    totalAmount: bill.totalAmount,
    paymentMethod: bill.paymentMethod,
    customerId: bill.customerId,
    customerName: bill.customerName,
    dateKey,
    note: bill.note,
    createdAtMs,
  };
}

/**
 * Merges live Firestore bills into the permanent LocalStorage archive
 * so older past-date bills stay searchable even beyond Firestore's latest 100 docs.
 */
export function mergeAndPersistBillHistory(
  existingArchive: StoredBill[],
  liveBills: Bill[],
  uid?: string
): StoredBill[] {
  const map = new Map<string, StoredBill>();
  for (const item of existingArchive) {
    map.set(item.id, item);
  }
  for (const bill of liveBills) {
    const prev = map.get(bill.id);
    const hasServerTs = Boolean(bill.createdAt && typeof bill.createdAt.toMillis === 'function');
    const ms = hasServerTs
      ? bill.createdAt!.toMillis()
      : prev?.createdAtMs ?? Date.now();
    map.set(bill.id, toStoredBill(bill, ms));
  }
  const merged = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  saveBillHistory(merged, uid);
  return merged;
}

export function upsertStoredBill(bill: Bill, uid?: string): StoredBill[] {
  const current = loadBillHistory(uid);
  const entry = toStoredBill(bill, Date.now());
  const next = [entry, ...current.filter((b) => b.id !== entry.id)].sort(
    (a, b) => b.createdAtMs - a.createdAtMs
  );
  saveBillHistory(next, uid);
  return next;
}

export function removeStoredBill(billId: string, uid?: string): StoredBill[] {
  const current = loadBillHistory(uid);
  const next = current.filter((b) => b.id !== billId);
  saveBillHistory(next, uid);
  return next;
}

export interface DailySalesSummary {
  dateKey: string;
  orderCount: number;
  totalSales: number;
  cashSales: number;
  creditSales: number;
  totalGrams: number;
  byCategoryGrams: Record<string, number>;
}

export function computeDailySalesSummary(
  billsForDate: Array<Pick<Bill, 'category' | 'weightGrams' | 'totalAmount' | 'paymentMethod'>>,
  dateKey: string
): DailySalesSummary {
  const byCategoryGrams: Record<string, number> = {
    chicken: 0,
    boneless: 0,
    chest: 0,
    leg: 0,
    wings: 0,
    qeema: 0,
    kaleji_pota: 0,
    live_chicken: 0,
    desi_murgi: 0,
  };
  let totalSales = 0;
  let cashSales = 0;
  let creditSales = 0;
  let totalGrams = 0;

  for (const bill of billsForDate) {
    const amt = Number.isFinite(bill.totalAmount) ? bill.totalAmount : 0;
    const g = Number.isFinite(bill.weightGrams) ? bill.weightGrams : 0;
    totalSales += amt;
    if (bill.paymentMethod === 'credit') creditSales += amt;
    else cashSales += amt;
    totalGrams += g;
    byCategoryGrams[bill.category] = (byCategoryGrams[bill.category] ?? 0) + g;
  }

  return {
    dateKey,
    orderCount: billsForDate.length,
    totalSales,
    cashSales,
    creditSales,
    totalGrams,
    byCategoryGrams,
  };
}

export function formatExactKg(grams: number): string {
  const kg = Math.max(0, Number.isFinite(grams) ? grams : 0) / 1000;
  return kg.toFixed(2);
}

/**
 * Combines live Firestore bills and LocalStorage archived bills into a single
 * deduplicated list suitable for dashboard date filtering & receipt viewing.
 */
export type DashboardBill = Bill & { createdAtMs?: number };

export function mergeBillsWithArchive(
  liveBills: Bill[],
  archive: StoredBill[]
): DashboardBill[] {
  const map = new Map<string, DashboardBill>();
  for (const archived of archive) {
    map.set(archived.id, {
      ...archived,
      createdAt: null,
    });
  }
  for (const bill of liveBills) {
    const prev = map.get(bill.id);
    const ms =
      bill.createdAt && typeof bill.createdAt.toMillis === 'function'
        ? bill.createdAt.toMillis()
        : prev?.createdAtMs ?? Date.now();
    map.set(bill.id, {
      ...bill,
      createdAtMs: ms,
    });
  }
  return Array.from(map.values()).sort(
    (a, b) => extractBillMillis(b) - extractBillMillis(a)
  );
}
