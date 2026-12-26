import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ContactRound,
  FileText,
  HandCoins,
  MessageCircle,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildWhatsAppChatUrl,
  type DirectoryContact,
  isContactPickerSupported,
  normalizeWhatsAppPhone,
  pickPhoneContacts,
} from '../lib/customerDirectory';
import {
  buildLocalizedReminderText,
  buildLocalizedReminderUrl,
  formatTimeLabel,
  type Lang,
  localizeNote,
  UI_TEXT,
} from '../lib/i18n';
import type { ReceiptSettings } from '../lib/receiptSettings';
import { safePositive } from '../lib/safeStorage';
import {
  type Bill,
  type Customer,
  formatPKR,
  getTodayDateKey,
  type LedgerTransaction,
} from '../types';
import { ReceiptShareModal } from './ReceiptShareModal';

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const older = new Date(`${olderKey}T00:00:00`).getTime();
  const newer = new Date(`${newerKey}T00:00:00`).getTime();
  if (!Number.isFinite(older) || !Number.isFinite(newer)) return 0;
  return Math.max(0, Math.floor((newer - older) / 86400000));
}

function computeOldestUnpaidInfo(
  customer: Customer,
  customerBills: Bill[],
  todayKey: string
): { oldestDateKey: string | null; daysOverdue: number; isOverdue: boolean } {
  const balance = safePositive(customer?.balance, 0);
  if (balance <= 0) {
    return { oldestDateKey: null, daysOverdue: 0, isOverdue: false };
  }
  const creditBills = (Array.isArray(customerBills) ? customerBills : [])
    .filter((b) => b?.paymentMethod === 'credit' && typeof b?.dateKey === 'string')
    .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''));

  if (creditBills.length === 0) {
    return { oldestDateKey: null, daysOverdue: 0, isOverdue: false };
  }

  const totalCreditFromBills = creditBills.reduce((s, b) => s + safePositive(b?.totalAmount), 0);
  const openingPart = Math.max(0, safePositive(customer?.totalCreditGiven) - totalCreditFromBills);
  let remainingPaid = Math.max(0, safePositive(customer?.totalPaid) - openingPart);

  for (const bill of creditBills) {
    const billAmt = safePositive(bill?.totalAmount);
    if (remainingPaid >= billAmt) {
      remainingPaid -= billAmt;
      continue;
    }
    const days = daysBetweenDateKeys(bill.dateKey, todayKey);
    return {
      oldestDateKey: bill.dateKey,
      daysOverdue: days,
      isOverdue: days >= 7,
    };
  }
  return { oldestDateKey: null, daysOverdue: 0, isOverdue: false };
}

interface LedgerScreenProps {
  lang: Lang;
  shopName: string;
  receiptSettings: ReceiptSettings;
  customers: Customer[];
  bills: Bill[];
  directory: DirectoryContact[];
  onCreateCustomer: (input: { name: string; phone: string; openingBalance: number }) => Promise<void>;
  onImportContacts: (entries: Array<{ name: string; phone: string }>) => { added: number; updated: number };
  onSaveDirectoryContact: (entry: { name: string; phone: string }) => void;
  onDeleteDirectoryContact: (id: string) => void;
  onReceivePayment: (customer: Customer, amount: number, note: string) => Promise<void>;
  onDeleteCustomer: (customerId: string) => Promise<void>;
  onRequestPin?: (action: () => Promise<void> | void, title?: string) => void;
  onLoadTransactions: (customerId: string) => Promise<LedgerTransaction[]>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function LedgerScreen({
  lang,
  shopName,
  receiptSettings,
  customers,
  bills,
  directory,
  onCreateCustomer,
  onImportContacts,
  onSaveDirectoryContact,
  onDeleteDirectoryContact,
  onReceivePayment,
  onDeleteCustomer,
  onRequestPin,
  onLoadTransactions,
  onNotify,
}: LedgerScreenProps) {
  const t = UI_TEXT[lang];
  const l = t.ledger;
  const isUr = lang === 'ur';
  const todayKey = useMemo(() => getTodayDateKey(), []);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPickerHint, setShowPickerHint] = useState(false);
  const [importingContacts, setImportingContacts] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [openingInput, setOpeningInput] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [paymentTarget, setPaymentTarget] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const [reminderTarget, setReminderTarget] = useState<Customer | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [txMap, setTxMap] = useState<Record<string, LedgerTransaction[]>>({});
  const [loadingTxId, setLoadingTxId] = useState<string | null>(null);

  const overdueMap = useMemo(() => {
    const billsByCustomer = new Map<string, Bill[]>();
    for (const bill of bills) {
      if (!bill.customerId) continue;
      const arr = billsByCustomer.get(bill.customerId) ?? [];
      arr.push(bill);
      billsByCustomer.set(bill.customerId, arr);
    }
    const map: Record<string, { oldestDateKey: string | null; daysOverdue: number; isOverdue: boolean }> = {};
    for (const c of customers) {
      map[c.id] = computeOldestUnpaidInfo(c, billsByCustomer.get(c.id) ?? [], todayKey);
    }
    return map;
  }, [customers, bills, todayKey]);

  const overdueCount = useMemo(
    () => customers.filter((c) => overdueMap[c.id]?.isOverdue).length,
    [customers, overdueMap]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? customers.filter(
          (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
        )
      : customers;
    // Pin 7+ days overdue accounts at the very top, then sort by balance desc
    return [...list].sort((a, b) => {
      const ao = overdueMap[a.id]?.isOverdue ? 1 : 0;
      const bo = overdueMap[b.id]?.isOverdue ? 1 : 0;
      if (ao !== bo) return bo - ao;
      if (ao === 1 && bo === 1) {
        const diff = (overdueMap[b.id]?.daysOverdue ?? 0) - (overdueMap[a.id]?.daysOverdue ?? 0);
        if (diff !== 0) return diff;
      }
      return b.balance - a.balance;
    });
  }, [customers, searchQuery, overdueMap]);

  const totalPending = useMemo(
    () => (customers || []).reduce((sum, c) => sum + safePositive(c?.balance, 0), 0),
    [customers]
  );

  const handleToggleHistory = async (custId: string) => {
    if (expandedId === custId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(custId);
    setLoadingTxId(custId);
    try {
      const list = await onLoadTransactions(custId);
      setTxMap((prev) => ({ ...prev, [custId]: list }));
    } catch {
      onNotify(l.txErr, 'error');
    } finally {
      setLoadingTxId(null);
    }
  };

  const handleImportFromPhone = async () => {
    if (!isContactPickerSupported()) {
      setShowPickerHint(true);
      setShowAddModal(true);
      onNotify(
        isUr
          ? 'فون کانٹیکٹ امپورٹ اینڈرائیڈ کروم پر چلتا ہے — یہاں نام اور نمبر درج کریں'
          : 'Phone Contact Picker works on Android Chrome — add customer manually here',
        'error'
      );
      return;
    }
    setImportingContacts(true);
    try {
      const picked = await pickPhoneContacts();
      if (picked.length === 0) {
        return;
      }
      const res = onImportContacts(picked);
      const total = res.added + res.updated;
      onNotify(
        isUr
          ? `${total} گاہک فون سے ڈائریکٹری میں محفوظ ہو گئے`
          : `${total} customer${total === 1 ? '' : 's'} saved from phone contacts`,
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setShowPickerHint(true);
      setShowAddModal(true);
      onNotify(
        isUr
          ? 'کانٹیکٹس نہیں کھل سکے — نیچے ہاتھ سے نمبر شامل کریں'
          : 'Could not open phone contacts — add manually below',
        'error'
      );
    } finally {
      setImportingContacts(false);
    }
  };

  // Directory-only contacts (exclude ones already shown in Udhaar Khata above)
  const directoryOnly = useMemo(() => {
    const udhaarPhones = new Set(customers.map((c) => normalizeWhatsAppPhone(c.phone)).filter(Boolean));
    const udhaarNames = new Set(customers.map((c) => c.name.trim().toLowerCase()).filter(Boolean));
    const q = searchQuery.trim().toLowerCase();
    return directory.filter((d) => {
      const pk = normalizeWhatsAppPhone(d.phone);
      const nk = d.name.trim().toLowerCase();
      if ((pk && udhaarPhones.has(pk)) || (nk && udhaarNames.has(nk))) return false;
      if (!q) return true;
      return nk.includes(q) || d.phone.toLowerCase().includes(q);
    });
  }, [customers, directory, searchQuery]);

  const handleAddCustomer = async () => {
    if (!nameInput.trim()) {
      onNotify(t.billing.needNameErr, 'error');
      return;
    }
    const cleanName = nameInput.trim();
    const cleanPhone = phoneInput.trim();
    setSavingCustomer(true);
    try {
      await onCreateCustomer({
        name: cleanName,
        phone: cleanPhone,
        openingBalance: Math.max(0, Number(openingInput) || 0),
      });
      onSaveDirectoryContact({ name: cleanName, phone: cleanPhone });
      setNameInput('');
      setPhoneInput('');
      setOpeningInput('');
      setShowAddModal(false);
      setShowPickerHint(false);
      onNotify(l.custSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.billing.custAddErr, 'error');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSubmitPayment = async () => {
    if (!paymentTarget) return;
    const amt = Math.round(Number(paymentAmount) || 0);
    if (amt <= 0 || amt > paymentTarget.balance) {
      onNotify(l.payInvalidErr, 'error');
      return;
    }
    setSavingPayment(true);
    try {
      await onReceivePayment(paymentTarget, amt, paymentNote.trim());
      if (expandedId === paymentTarget.id) {
        const refreshed = await onLoadTransactions(paymentTarget.id);
        setTxMap((prev) => ({ ...prev, [paymentTarget.id]: refreshed }));
      }
      setPaymentTarget(null);
      setPaymentAmount('');
      setPaymentNote('');
      onNotify(l.paySaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : l.payErr, 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const openReminderParchi = async (cust: Customer) => {
    setReminderTarget(cust);
    if (!txMap[cust.id]) {
      try {
        const list = await onLoadTransactions(cust.id);
        setTxMap((prev) => ({ ...prev, [cust.id]: list }));
      } catch {
        // Statement card still renders cleanly without recent lines
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1A1D08] sm:text-2xl">{l.title}</h2>
          <p className="mt-0.5 text-sm text-[#52563E]">
            <span>{l.totalDue} </span>
            <span className="font-num font-bold text-[#B91C1C]">
              {formatPKR(totalPending)} {t.currency}
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-num font-semibold text-[#1A1D08]">{customers.length}</span>
            <span> {l.customersCount}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportFromPhone}
            disabled={importingContacts}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-[#D4AF37]/70 bg-[#FAF5E0] px-4 py-2.5 text-sm font-bold text-[#373E02] transition-colors hover:bg-[#F3E9BE] active:scale-[0.98] disabled:opacity-60"
          >
            <ContactRound className="h-4 w-4 shrink-0" />
            <span>
              {importingContacts
                ? isUr
                  ? 'لوڈ ہو رہا ہے...'
                  : 'Opening...'
                : isUr
                ? 'فون سے نمبر شامل کریں'
                : 'Import from Phone Contacts'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPickerHint(false);
              setShowAddModal(true);
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#373E02] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#2A3002] active:scale-[0.98]"
          >
            <UserPlus className="h-4 w-4" />
            {l.addCustomerBtn}
          </button>
        </div>
      </div>

      {/* Overdue Alert Summary Banner */}
      {overdueCount > 0 && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-bold text-[#B91C1C]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>
            {isUr
              ? `${overdueCount} گاہک کا ادھار ۷ دن سے زائد پرانا ہے — اوپر پن کر دیا گیا`
              : `${overdueCount} customer${overdueCount > 1 ? 's have' : ' has'} 7+ days overdue Udhaar — pinned at the top`}
          </span>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#52563E]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={l.searchPh}
          className="min-h-[54px] w-full rounded-2xl border border-[#E2E4D8] bg-white pe-4 ps-12 text-base text-[#1A1D08] placeholder:text-[#52563E]/70 focus:border-[#373E02] focus:outline-none"
        />
      </div>

      {/* Customer List */}
      <section className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-base font-bold text-[#1A1D08]">
              {searchQuery ? l.noMatch : l.empty}
            </p>
            <p className="mt-1 text-sm text-[#52563E]">
              {searchQuery ? l.noMatchHint : l.emptyHint}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E4D8]">
            {filtered.map((cust) => {
              const isExpanded = expandedId === cust.id;
              const history = txMap[cust.id] ?? [];
              const hasBalance = cust.balance > 0;
              const overdueInfo = overdueMap[cust.id];
              const isOverdue = Boolean(overdueInfo?.isOverdue);
              return (
                <div
                  key={cust.id}
                  className={`p-4 sm:p-5 ${
                    isOverdue ? 'border-s-4 border-s-[#B91C1C] bg-[#FEF2F2]/50' : ''
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => handleToggleHistory(cust.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-start"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-base font-bold text-[#1A1D08]">
                            {cust.name}
                          </span>
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#B91C1C] px-2 py-0.5 text-[10px] font-extrabold text-white">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {isUr
                                ? `۷ دن سے زائد پرانا ادھار (${overdueInfo.daysOverdue} دن)`
                                : `7+ Days Overdue (${overdueInfo.daysOverdue}d)`}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#52563E]">
                          <span className="font-num">{cust.phone || l.noPhone}</span>
                          {overdueInfo?.oldestDateKey && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={isOverdue ? 'font-bold text-[#B91C1C]' : ''}>
                                {isUr ? 'پرانا بل: ' : 'Oldest: '}
                                <span className="font-num">{overdueInfo.oldestDateKey}</span>
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{l.viewHistory}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        <div className="text-[11px] font-medium text-[#52563E]">
                          {hasBalance ? l.pendingBal : l.settled}
                        </div>
                        <div
                          className={`font-num text-xl font-bold ${
                            hasBalance ? 'text-[#B91C1C]' : 'text-[#373E02]'
                          }`}
                        >
                          {formatPKR(cust.balance)}
                        </div>
                      </div>
                    </button>

                    {/* Action Buttons */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openReminderParchi(cust)}
                        className="inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D4AF37]/70 bg-[#FAF5E0] px-3 text-xs font-bold text-[#373E02] transition-colors hover:bg-[#F3E9BE] active:scale-95"
                        title={isUr ? 'مکمل کھاتہ پرچی' : 'Full Khata Statement'}
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>{isUr ? 'مکمل کھاتہ پرچی' : 'Full Khata Statement'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openReminderParchi(cust)}
                        className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#F3F4EA] px-3 text-sm font-bold text-[#373E02] transition-colors hover:bg-[#d5ece2] active:scale-95"
                        aria-label={`${cust.name} ${l.waModalTitle}`}
                        title={l.waModalTitle}
                      >
                        <MessageCircle className="h-5 w-5 shrink-0" />
                      </button>

                      <button
                        type="button"
                        disabled={!hasBalance}
                        onClick={() => {
                          setPaymentTarget(cust);
                          setPaymentAmount(String(cust.balance));
                          setPaymentNote('');
                        }}
                        className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#373E02] px-4 text-sm font-bold text-white transition-colors hover:bg-[#2A3002] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#E2E4D8] disabled:text-[#52563E] sm:flex-none"
                      >
                        <HandCoins className="h-4 w-4 shrink-0" />
                        {l.receiveBtn}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Transaction History */}
                  {isExpanded && (
                    <div className="mt-4 rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52563E]">
                        <div>
                          <span>{l.totalGiven} </span>
                          <span className="font-num font-bold text-[#B91C1C]">
                            {formatPKR(cust.totalCreditGiven)}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{l.totalPaid} </span>
                          <span className="font-num font-bold text-[#373E02]">
                            {formatPKR(cust.totalPaid)}
                          </span>
                        </div>
                        {cust.balance === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const runDelete = async () => {
                                try {
                                  await onDeleteCustomer(cust.id);
                                  setExpandedId(null);
                                  onNotify(l.custDeleted, 'success');
                                } catch {
                                  onNotify(l.custDeleteErr, 'error');
                                }
                              };
                              if (receiptSettings.pinEnabled && onRequestPin) {
                                onRequestPin(
                                  runDelete,
                                  lang === 'ur'
                                    ? 'کھاتہ حذف کرنے کے لیے پن درج کریں'
                                    : 'Enter PIN to delete customer'
                                );
                              } else {
                                void runDelete();
                              }
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#B91C1C] hover:underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {l.deleteCust}
                          </button>
                        )}
                      </div>

                      {loadingTxId === cust.id ? (
                        <p className="py-3 text-center text-xs text-[#52563E]">{l.loading}</p>
                      ) : history.length === 0 ? (
                        <p className="py-3 text-center text-xs text-[#52563E]">{l.noTx}</p>
                      ) : (
                        <div className="divide-y divide-[#E2E4D8]">
                          {history.map((tx) => (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between py-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-[#1A1D08]">
                                  {localizeNote(tx.note, lang)}
                                </div>
                                <div className="text-[#52563E]">
                                  <span className="font-num">{tx.dateKey}</span>
                                  <span className="mx-1" aria-hidden="true">·</span>
                                  <span className="font-num">
                                    {formatTimeLabel(tx.createdAt, lang)}
                                  </span>
                                </div>
                              </div>
                              <div
                                className={`font-num text-sm font-bold ${
                                  tx.type === 'credit' ? 'text-[#B91C1C]' : 'text-[#373E02]'
                                }`}
                              >
                                {tx.type === 'credit' ? '+' : '-'}
                                {formatPKR(tx.amount)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Customer Directory (Imported / Auto-Saved Regulars) */}
      {directoryOnly.length > 0 && (
        <section className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E4D8] bg-[#FAF5E0]/50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ContactRound className="h-4 w-4 text-[#373E02]" />
              <h3 className="text-sm font-bold text-[#1A1D08]">
                {isUr ? 'محفوظ گاہک ڈائریکٹری' : 'Saved Customer Directory'}
              </h3>
            </div>
            <span className="font-num text-xs font-bold text-[#373E02]">
              {directoryOnly.length}
            </span>
          </div>
          <div className="divide-y divide-[#E2E4D8]">
            {directoryOnly.map((contact) => (
              <div
                key={contact.id}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-[#1A1D08]">
                    {contact.name}
                  </div>
                  <div className="font-num mt-0.5 text-xs text-[#52563E]">
                    {contact.phone || l.noPhone}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {contact.phone && (
                    <a
                      href={buildWhatsAppChatUrl(contact.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F3F4EA] px-3 text-xs font-bold text-[#373E02] hover:bg-[#E6E8D3]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">WhatsApp</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(contact.name);
                      setPhoneInput(contact.phone);
                      setOpeningInput('');
                      setShowPickerHint(false);
                      setShowAddModal(true);
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#E2E4D8] bg-white px-2.5 text-xs font-bold text-[#1A1D08] hover:bg-[#F7F7F2]"
                  >
                    {isUr ? '+ کھاتہ' : '+ Udhaar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteDirectoryContact(contact.id);
                      onNotify(
                        isUr ? 'نمبر ڈائریکٹری سے حذف ہو گیا' : 'Contact removed from directory',
                        'success'
                      );
                    }}
                    aria-label={isUr ? 'حذف کریں' : 'Delete'}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E2E4D8] sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1A1D08]">{l.addModalTitle}</h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setShowPickerHint(false);
                }}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#F7F7F2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {showPickerHint && (
              <div className="mb-3 rounded-2xl border border-[#D4AF37]/50 bg-[#FAF5E0] px-3.5 py-2.5 text-xs font-medium text-[#373E02]">
                {isUr
                  ? 'فون سے براہِ راست نمبر لینا صرف اینڈرائیڈ کروم پر دستیاب ہے۔ یہاں گاہک کا نام اور نمبر ایک بار محفوظ کریں، اگلی بار بل بناتے وقت خودکار نظر آئے گا۔'
                  : 'Phone contact picker is supported on Android Chrome. Save Name & Mobile here once, and it will auto-fill on future bills.'}
              </div>
            )}

            <div className="space-y-3.5">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-[#1A1D08]">
                  {l.nameLabel}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={l.namePh}
                  className="min-h-[50px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-[#1A1D08]">
                  {l.phoneLabel}
                </span>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={25}
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="03001234567"
                  className="font-num min-h-[50px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-start text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-[#1A1D08]">
                  {l.openingLabel}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  placeholder="0"
                  className="font-num min-h-[50px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-start text-base font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={handleAddCustomer}
                disabled={savingCustomer}
                className="mt-2 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-6 text-base font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
              >
                <Check className="h-5 w-5" />
                {savingCustomer ? l.saving : l.saveCust}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receive Payment Modal */}
      {paymentTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E2E4D8] sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#1A1D08]">{l.payModalTitle}</h3>
                <p className="text-xs text-[#52563E]">{paymentTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#F7F7F2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex items-center justify-between rounded-2xl bg-[#FEF2F2] px-4 py-3">
              <span className="text-sm font-semibold text-[#1A1D08]">{l.totalRemaining}</span>
              <span className="font-num text-xl font-bold text-[#B91C1C]">
                {formatPKR(paymentTarget.balance)} {t.currency}
              </span>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-[#1A1D08]">
                  {l.receivedAmtLabel}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={paymentTarget.balance}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="font-num min-h-[56px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-2xl font-bold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentAmount(String(paymentTarget.balance))}
                  className="min-h-[44px] rounded-xl border border-[#E2E4D8] bg-white px-2 text-sm font-semibold text-[#1A1D08] hover:bg-[#F3F4EA]"
                >
                  {l.fullAmt} ({formatPKR(paymentTarget.balance)})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPaymentAmount(String(Math.max(1, Math.round(paymentTarget.balance / 2))))
                  }
                  className="min-h-[44px] rounded-xl border border-[#E2E4D8] bg-white px-2 text-sm font-semibold text-[#1A1D08] hover:bg-[#F3F4EA]"
                >
                  {l.halfAmt} ({formatPKR(Math.round(paymentTarget.balance / 2))})
                </button>
              </div>

              <input
                type="text"
                maxLength={200}
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder={l.payNotePh}
                className="min-h-[48px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
              />

              <button
                type="button"
                onClick={handleSubmitPayment}
                disabled={savingPayment}
                className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-6 text-base font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
              >
                <Check className="h-5 w-5" />
                {savingPayment ? l.savingPay : l.savePay}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Digital Full Khata Statement Parchi Share Modal */}
      {reminderTarget && (
        <ReceiptShareModal
          lang={lang}
          settings={receiptSettings}
          mode="udhaar"
          customer={reminderTarget}
          transactions={txMap[reminderTarget.id] ?? []}
          daysOverdue={overdueMap[reminderTarget.id]?.daysOverdue ?? 0}
          waTextUrl={buildLocalizedReminderUrl(
            reminderTarget,
            shopName,
            lang,
            lang === 'ur' ? receiptSettings.whatsappTemplateUr : receiptSettings.whatsappTemplateEn
          )}
          copyText={buildLocalizedReminderText(
            reminderTarget,
            shopName,
            lang,
            lang === 'ur' ? receiptSettings.whatsappTemplateUr : receiptSettings.whatsappTemplateEn
          )}
          primaryCloseLabel={lang === 'ur' ? 'بند کریں' : 'Close'}
          onClose={() => setReminderTarget(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
