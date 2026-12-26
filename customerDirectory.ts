import type { Customer } from '../types';
import {
  readShadowBackup,
  safeGetJson,
  safePositive,
  safeSetJson,
  safeStr,
  writeShadowBackup,
} from './safeStorage';

export interface DirectoryContact {
  id: string;
  name: string;
  phone: string;
  updatedAt: number;
}

export interface MergedCustomerSuggestion {
  key: string;
  name: string;
  phone: string;
  balance: number;
  firestoreId?: string;
  directoryId?: string;
  source: 'udhaar' | 'directory';
}

const STORAGE_PREFIX = 'bcb_customer_directory_';

function storageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'default'}`;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

/**
 * Formats Pakistani or international phone numbers into wa.me-compatible digits (e.g. 923001234567).
 */
export function normalizeWhatsAppPhone(phone: string): string {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0092')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 10) return `92${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('3')) return `92${digits}`;
  return digits;
}

export function buildWhatsAppChatUrl(phone?: string): string {
  const normalized = phone ? normalizeWhatsAppPhone(phone) : '';
  return normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
}

export function loadCustomerDirectory(uid?: string): DirectoryContact[] {
  const { value, corrupted } = safeGetJson<unknown[]>(
    storageKey(uid),
    [],
    (parsed): parsed is unknown[] => Array.isArray(parsed)
  );

  let source = value;
  if (corrupted || source.length === 0) {
    const shadow = readShadowBackup();
    const shadowDir = shadow?.directory;
    if (Array.isArray(shadowDir) && shadowDir.length > 0 && (!uid || !shadow?.uid || shadow.uid === uid)) {
      source = shadowDir;
      if (corrupted) {
        safeSetJson(storageKey(uid), shadowDir);
      }
    }
  }

  return source
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object' && typeof (item as Record<string, unknown>).name === 'string' && String((item as Record<string, unknown>).name).trim())
    )
    .map((item) => ({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id
          : `dir_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: safeStr(item.name).trim(),
      phone: safeStr(item.phone).trim(),
      updatedAt: safePositive(item.updatedAt, Date.now()) || Date.now(),
    }));
}

export function saveCustomerDirectory(list: DirectoryContact[], uid?: string): void {
  const safeList = Array.isArray(list) ? list : [];
  safeSetJson(storageKey(uid), safeList);
  writeShadowBackup({ uid: uid || 'default', directory: safeList });
}

function makeContactId(): string {
  return `dir_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function upsertDirectoryContact(
  list: DirectoryContact[],
  entry: { name: string; phone: string }
): { next: DirectoryContact[]; action: 'added' | 'updated' | 'skipped' } {
  const cleanName = entry.name.trim();
  const cleanPhone = entry.phone.trim();
  if (!cleanName && !cleanPhone) {
    return { next: list, action: 'skipped' };
  }
  const resolvedName = cleanName || cleanPhone;
  const phoneKey = normalizeWhatsAppPhone(cleanPhone);
  const nameKey = resolvedName.toLowerCase();

  const existingIndex = list.findIndex((item) => {
    const itemPhoneKey = normalizeWhatsAppPhone(item.phone);
    if (phoneKey && itemPhoneKey && phoneKey === itemPhoneKey) return true;
    return item.name.trim().toLowerCase() === nameKey;
  });

  if (existingIndex >= 0) {
    const current = list[existingIndex];
    const updated: DirectoryContact = {
      ...current,
      name: resolvedName || current.name,
      phone: cleanPhone || current.phone,
      updatedAt: Date.now(),
    };
    const next = [...list];
    next[existingIndex] = updated;
    return { next, action: 'updated' };
  }

  const created: DirectoryContact = {
    id: makeContactId(),
    name: resolvedName,
    phone: cleanPhone,
    updatedAt: Date.now(),
  };
  return { next: [created, ...list], action: 'added' };
}

export function upsertManyDirectoryContacts(
  list: DirectoryContact[],
  entries: Array<{ name: string; phone: string }>
): { next: DirectoryContact[]; added: number; updated: number } {
  let next = [...list];
  let added = 0;
  let updated = 0;
  for (const entry of entries) {
    const res = upsertDirectoryContact(next, entry);
    next = res.next;
    if (res.action === 'added') added += 1;
    else if (res.action === 'updated') updated += 1;
  }
  return { next, added, updated };
}

export function removeDirectoryContact(
  list: DirectoryContact[],
  id: string
): DirectoryContact[] {
  return list.filter((c) => c.id !== id);
}

/**
 * Merges Firestore Udhaar customers and LocalStorage saved directory contacts
 * into a single deduplicated autocomplete list with pending balance preserved.
 */
export function mergeCustomerSuggestions(
  firestoreCustomers: Customer[],
  directory: DirectoryContact[]
): MergedCustomerSuggestion[] {
  const result: MergedCustomerSuggestion[] = [];
  const seenPhones = new Set<string>();
  const seenNames = new Set<string>();

  for (const c of firestoreCustomers) {
    const pk = normalizeWhatsAppPhone(c.phone);
    const nk = c.name.trim().toLowerCase();
    if (pk) seenPhones.add(pk);
    if (nk) seenNames.add(nk);
    result.push({
      key: `udhaar_${c.id}`,
      name: c.name,
      phone: c.phone,
      balance: c.balance,
      firestoreId: c.id,
      source: 'udhaar',
    });
  }

  for (const d of directory) {
    const pk = normalizeWhatsAppPhone(d.phone);
    const nk = d.name.trim().toLowerCase();
    if ((pk && seenPhones.has(pk)) || (nk && seenNames.has(nk))) {
      // Fill missing phone on an existing Udhaar entry if directory has it
      if (pk) {
        const match = result.find(
          (r) =>
            r.name.trim().toLowerCase() === nk &&
            !normalizeWhatsAppPhone(r.phone)
        );
        if (match) {
          match.phone = d.phone;
          match.directoryId = d.id;
        }
      }
      continue;
    }
    if (pk) seenPhones.add(pk);
    if (nk) seenNames.add(nk);
    result.push({
      key: `dir_${d.id}`,
      name: d.name,
      phone: d.phone,
      balance: 0,
      directoryId: d.id,
      source: 'directory',
    });
  }

  return result.sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance;
    return a.name.localeCompare(b.name);
  });
}

export interface ContactPickerSupportResult {
  supported: boolean;
  pickContacts: () => Promise<Array<{ name: string; phone: string }>>;
}

interface NativeContact {
  name?: string[];
  tel?: string[];
}

interface ContactsNavigator extends Navigator {
  contacts?: {
    select: (
      properties: Array<'name' | 'tel'>,
      options?: { multiple?: boolean }
    ) => Promise<NativeContact[]>;
  };
}

export function isContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as ContactsNavigator;
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

export async function pickPhoneContacts(): Promise<Array<{ name: string; phone: string }>> {
  const nav = navigator as ContactsNavigator;
  if (!nav.contacts || typeof nav.contacts.select !== 'function') {
    throw new Error('CONTACT_PICKER_UNSUPPORTED');
  }
  const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
  const results: Array<{ name: string; phone: string }> = [];
  for (const contact of picked || []) {
    const rawName = (contact.name?.[0] ?? '').trim();
    const rawPhone = (contact.tel?.[0] ?? '').trim();
    if (!rawName && !rawPhone) continue;
    results.push({
      name: rawName || rawPhone,
      phone: rawPhone,
    });
  }
  return results;
}
