import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  BookOpen,
  Calculator,
  Home,
  Package,
  Settings,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { BcbLogoBadge } from './components/BcbLogoBadge';
import { BillingScreen } from './components/BillingScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { LedgerScreen } from './components/LedgerScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PinPromptModal } from './components/PinPromptModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptShareModal } from './components/ReceiptShareModal';
import { SettingsScreen } from './components/SettingsScreen';
import { StockExpensesScreen } from './components/StockExpensesScreen';
import {
  type DashboardBill,
  loadBillHistory,
  mergeAndPersistBillHistory,
  mergeBillsWithArchive,
  removeStoredBill,
  saveBillHistory,
  type StoredBill,
  upsertStoredBill,
} from './lib/billHistory';
import {
  type DirectoryContact,
  loadCustomerDirectory,
  removeDirectoryContact,
  saveCustomerDirectory,
  upsertDirectoryContact,
  upsertManyDirectoryContacts,
} from './lib/customerDirectory';
import {
  createBill,
  createCustomer,
  createExpenseRecord,
  createStockPurchase,
  createWastageRecord,
  deleteBill,
  deleteCustomer,
  deleteExpenseRecord,
  deleteStockPurchase,
  deleteWastageRecord,
  ensureShopBootstrap,
  loadCustomerTransactions,
  receiveCustomerPayment,
  seedSampleShopData,
  updateDailyRates,
} from './lib/db';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  applyDocumentLang,
  buildLocalizedReceiptText,
  getInitialLang,
  type Lang,
  saveLang,
  UI_TEXT,
} from './lib/i18n';
import {
  DEFAULT_RECEIPT_SETTINGS,
  loadReceiptSettings,
  type ReceiptSettings,
  saveReceiptSettings,
} from './lib/receiptSettings';
import {
  registerStorageQuotaHandler,
  safePositive,
  sanitizeCustomerListForBackup,
  sanitizeRatesForBackup,
  writeShadowBackup,
} from './lib/safeStorage';
import {
  buildBackupJson,
  buildSalesCsv,
  downloadTextFile,
  type FullShopBackup,
} from './lib/shopBackup';
import {
  type AppScreen,
  type Bill,
  type Customer,
  type DailyRates,
  DEFAULT_RATE_VALUES,
  type ExpenseRecord,
  getTodayDateKey,
  normalizeDailyRates,
  type StockPurchase,
  type UserProfile,
  type WastageRecord,
} from './types';

function toMillis(ts?: { toMillis?: () => number } | null): number {
  if (!ts || typeof ts.toMillis !== 'function') return Date.now();
  return ts.toMillis();
}

const DEFAULT_RATES: DailyRates = {
  ownerId: '',
  ...DEFAULT_RATE_VALUES,
};

export default function App() {
  const [lang, setLang] = useState<Lang>(() => getInitialLang());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [rates, setRates] = useState<DailyRates>(DEFAULT_RATES);
  const [bills, setBills] = useState<Bill[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [purchases, setPurchases] = useState<StockPurchase[]>([]);
  const [wastages, setWastages] = useState<WastageRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [bootstrapping, setBootstrapping] = useState(false);

  const [screen, setScreen] = useState<AppScreen>('dashboard');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const [receiptSettings, setReceiptSettings] = useState<ReceiptSettings>(DEFAULT_RECEIPT_SETTINGS);
  const [directory, setDirectory] = useState<DirectoryContact[]>([]);
  const [archivedBills, setArchivedBills] = useState<StoredBill[]>([]);
  const [dashboardReceipt, setDashboardReceipt] = useState<DashboardBill | null>(null);
  const [profitUnlocked, setProfitUnlocked] = useState(false);
  const [pinRequest, setPinRequest] = useState<{
    title?: string;
    action: () => Promise<void> | void;
  } | null>(null);

  const t = UI_TEXT[lang];
  const dir = lang === 'ur' ? 'rtl' : 'ltr';

  const navItems: { id: AppScreen; label: string; icon: typeof Home }[] = useMemo(
    () => [
      { id: 'dashboard', label: t.nav.dashboard, icon: Home },
      { id: 'billing', label: t.nav.billing, icon: Calculator },
      { id: 'ledger', label: t.nav.ledger, icon: BookOpen },
      { id: 'stock', label: t.nav.stock, icon: Package },
      { id: 'settings', label: t.nav.settings, icon: Settings },
    ],
    [t]
  );

  useEffect(() => {
    applyDocumentLang(lang);
    saveLang(lang);
  }, [lang]);

  const handleChangeLang = useCallback((next: Lang) => {
    setLang(next);
    setAuthError(null);
  }, []);

  const todayKey = useMemo(() => getTodayDateKey(), []);

  const notify = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Warn shopkeeper cleanly if device localStorage runs full (QuotaExceededError)
  useEffect(() => {
    registerStorageQuotaHandler(() => {
      notify(
        lang === 'ur'
          ? 'موبائل کی میموری فل ہو گئی ہے — برائے مہربانی بیک اپ محفوظ کریں'
          : 'Device storage is full! Please export a backup.',
        'error'
      );
    });
    return () => registerStorageQuotaHandler(null);
  }, [lang, notify]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setRates(DEFAULT_RATES);
        setBills([]);
        setCustomers([]);
        setPurchases([]);
        setWastages([]);
        setExpenses([]);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? '';
  const userEmail = user?.email ?? '';
  const userDisplayName = user?.displayName ?? '';

  useEffect(() => {
    setReceiptSettings(loadReceiptSettings(uid || undefined));
    setDirectory(loadCustomerDirectory(uid || undefined));
    setArchivedBills(loadBillHistory(uid || undefined));
  }, [uid]);

  const handleSaveDirectoryContact = useCallback(
    (entry: { name: string; phone: string }) => {
      setDirectory((prev) => {
        const { next, action } = upsertDirectoryContact(prev, entry);
        if (action !== 'skipped') {
          saveCustomerDirectory(next, uid || undefined);
        }
        return next;
      });
    },
    [uid]
  );

  const handleImportDirectoryContacts = useCallback(
    (entries: Array<{ name: string; phone: string }>) => {
      let stats = { added: 0, updated: 0 };
      setDirectory((prev) => {
        const res = upsertManyDirectoryContacts(prev, entries);
        stats = { added: res.added, updated: res.updated };
        saveCustomerDirectory(res.next, uid || undefined);
        return res.next;
      });
      return stats;
    },
    [uid]
  );

  const handleDeleteDirectoryContact = useCallback(
    (id: string) => {
      setDirectory((prev) => {
        const next = removeDirectoryContact(prev, id);
        saveCustomerDirectory(next, uid || undefined);
        return next;
      });
    },
    [uid]
  );

  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    setBootstrapping(true);

    ensureShopBootstrap(uid, userEmail, userDisplayName)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setRates(res.rates);
      })
      .catch(() => {
        if (!active) return;
        notify(UI_TEXT[getInitialLang()].error.loadShop, 'error');
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });

    const unsubRate = onSnapshot(
      doc(db, 'users', uid, 'rates', 'today'),
      (snap) => {
        if (snap.exists()) {
          const nextRates = normalizeDailyRates(snap.data() as Partial<DailyRates>, uid);
          setRates(nextRates);
          writeShadowBackup({ uid, rates: sanitizeRatesForBackup(nextRates) });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/rates/today`)
    );

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubBills = onSnapshot(
      query(collection(db, 'users', uid, 'bills'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setBills(list);
        setArchivedBills((prev) => mergeAndPersistBillHistory(prev, list, uid || undefined));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bills`)
    );

    const unsubCustomers = onSnapshot(
      query(collection(db, 'users', uid, 'customers'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
        setCustomers(list);
        writeShadowBackup({ uid, customers: sanitizeCustomerListForBackup(list) });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/customers`)
    );

    const unsubPurchases = onSnapshot(
      query(collection(db, 'users', uid, 'purchases'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StockPurchase, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setPurchases(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/purchases`)
    );

    const unsubWastages = onSnapshot(
      query(collection(db, 'users', uid, 'wastages'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WastageRecord, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setWastages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/wastages`)
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'users', uid, 'expenses'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setExpenses(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/expenses`)
    );

    return () => {
      active = false;
      unsubRate();
      unsubProfile();
      unsubBills();
      unsubCustomers();
      unsubPurchases();
      unsubWastages();
      unsubExpenses();
    };
  }, [authReady, uid, userEmail, userDisplayName, notify]);

  const allBills = useMemo(
    () => mergeBillsWithArchive(bills, archivedBills),
    [bills, archivedBills]
  );
  const todayBills = useMemo(
    () => allBills.filter((b) => b.dateKey === todayKey),
    [allBills, todayKey]
  );
  const todayPurchases = useMemo(
    () => purchases.filter((p) => p.dateKey === todayKey),
    [purchases, todayKey]
  );
  const todayWastages = useMemo(
    () => wastages.filter((w) => w.dateKey === todayKey),
    [wastages, todayKey]
  );
  const todayExpenses = useMemo(
    () => expenses.filter((e) => e.dateKey === todayKey),
    [expenses, todayKey]
  );
  const totalPendingCredit = useMemo(
    () => (customers || []).reduce((s, c) => s + safePositive(c?.balance, 0), 0),
    [customers]
  );

  const hasAnyData =
    bills.length > 0 ||
    customers.length > 0 ||
    purchases.length > 0 ||
    wastages.length > 0 ||
    expenses.length > 0;

  const shopName = receiptSettings.shopName || profile?.shopName || t.defaultShopName;

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError(t.auth.signInErr);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setProfitUnlocked(false);
      setScreen('dashboard');
    } catch {
      notify(t.settings.logoutErr, 'error');
    }
  };

  const openSettings = () => {
    setScreen('settings');
  };

  const handleSaveSettings = (next: ReceiptSettings) => {
    const saved = saveReceiptSettings(uid || undefined, next);
    setReceiptSettings(saved);
    if (!saved.pinEnabled) {
      setProfitUnlocked(true);
    }
  };

  const handleRequestPin = useCallback(
    (action: () => Promise<void> | void, title?: string) => {
      if (!receiptSettings.pinEnabled || !receiptSettings.pinHash) {
        void action();
        return;
      }
      setPinRequest({ action, title });
    },
    [receiptSettings.pinEnabled, receiptSettings.pinHash]
  );

  const handleDownloadBackupJson = useCallback(() => {
    const json = buildBackupJson({
      shopName,
      rates,
      bills: archivedBills,
      customers,
      directory,
      settings: receiptSettings,
    });
    downloadTextFile(
      `bcb-shop-backup-${todayKey}.json`,
      json,
      'application/json;charset=utf-8'
    );
    notify(
      lang === 'ur' ? 'بیک اپ فائل ڈاؤن لوڈ ہو گئی' : 'Backup file downloaded (.json)',
      'success'
    );
  }, [shopName, rates, archivedBills, customers, directory, receiptSettings, todayKey, lang, notify]);

  const handleExportExcelCsv = useCallback(() => {
    const csv = buildSalesCsv(allBills, customers, receiptSettings.customItems);
    downloadTextFile(
      `bcb-sales-udhaar-${todayKey}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    notify(
      lang === 'ur' ? 'ایکسل فائل ڈاؤن لوڈ ہو گئی' : 'Excel CSV exported (.csv)',
      'success'
    );
  }, [allBills, customers, receiptSettings.customItems, todayKey, lang, notify]);

  const handleRestoreBackup = useCallback(
    async (backup: FullShopBackup) => {
      // Restore settings locally
      const cleanSettings = saveReceiptSettings(uid || undefined, backup.settings);
      setReceiptSettings(cleanSettings);
      if (!cleanSettings.pinEnabled) setProfitUnlocked(true);

      // Merge archived bills
      const billMap = new Map<string, StoredBill>();
      for (const b of archivedBills) billMap.set(b.id, b);
      for (const b of backup.bills) billMap.set(b.id, b);
      const mergedBills = Array.from(billMap.values()).sort(
        (a, b) => b.createdAtMs - a.createdAtMs
      );
      saveBillHistory(mergedBills, uid || undefined);
      setArchivedBills(mergedBills);

      // Merge directory contacts
      if (backup.directory.length > 0) {
        setDirectory((prev) => {
          const res = upsertManyDirectoryContacts(
            prev,
            backup.directory.map((d) => ({ name: d.name, phone: d.phone }))
          );
          saveCustomerDirectory(res.next, uid || undefined);
          return res.next;
        });
      }

      // Sync restored rates & any missing customers into Firestore when signed in
      if (uid) {
        await updateDailyRates(uid, backup.rates).catch(() => undefined);
        const existingNames = new Set(customers.map((c) => c.name.trim().toLowerCase()));
        for (const c of backup.customers) {
          if (!existingNames.has(c.name.trim().toLowerCase())) {
            await createCustomer(uid, {
              name: c.name,
              phone: c.phone,
              openingBalance: c.balance,
            }).catch(() => undefined);
          }
        }
      }
    },
    [uid, archivedBills, customers]
  );

  if (!authReady) {
    return (
      <div dir={dir} className="flex min-h-dvh items-center justify-center bg-[#373E02] text-white">
        <div className="flex flex-col items-center text-center px-6">
          <BcbLogoBadge size="xl" />
          <div className="mt-4 text-2xl font-extrabold tracking-tight text-white">{t.brand}</div>
          <div dir="ltr" className="mt-1 text-xs font-medium tracking-wide text-[#D4AF37]">
            {t.brandSubtitle}
          </div>
          <p className="mt-3 text-sm text-[#F3F4EA]/75">{t.preparing}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        lang={lang}
        onChangeLang={handleChangeLang}
        onSignIn={handleSignIn}
        loading={authLoading}
        error={authError}
      />
    );
  }

  return (
    <div dir={dir} className="min-h-dvh bg-[#F7F7F2] text-[#1A1D08]">
      {/* Sticky Dark Olive & Gold Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/40 bg-[#373E02] text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 md:h-[68px] md:gap-6">
          {/* Zone 1: Circular BCB Badge + App Name & Subtitle */}
          <button
            type="button"
            onClick={() => setScreen('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-start md:shrink-0"
          >
            <BcbLogoBadge size="sm" />
            <div className="min-w-0">
              <div className="truncate whitespace-nowrap text-sm font-extrabold leading-tight tracking-tight text-white sm:text-lg">
                {t.brand}
              </div>
              <div
                dir="ltr"
                className="truncate whitespace-nowrap text-[9.5px] font-medium leading-tight tracking-wide text-[#D4AF37] sm:text-[11px]"
              >
                {t.brandSubtitle}
              </div>
            </div>
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-2 text-sm font-bold transition-colors ${
                    active ? 'text-[#D4AF37]' : 'text-[#F3F4EA]/80 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#D4AF37]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install + Language Switcher + Shop Settings */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:flex">
              <PWAInstallButton lang={lang} />
            </div>
            <LanguageSwitcher lang={lang} onChange={handleChangeLang} darkHeader />
            <button
              type="button"
              onClick={openSettings}
              className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D4AF37]/45 bg-[#2A3002] px-2.5 py-1.5 text-xs font-bold text-[#D4AF37] transition-colors hover:bg-[#D4AF37] hover:text-[#2A3002] sm:px-3"
              aria-label={t.nav.settings}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.nav.shopBtn}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-5 sm:px-6 md:pb-12 md:pt-7">
        {bootstrapping && !profile ? (
          <div className="py-16 text-center text-sm text-[#52563E]">{t.loadingShop}</div>
        ) : screen === 'dashboard' ? (
          <DashboardScreen
            lang={lang}
            shopName={shopName}
            rates={rates}
            customItems={receiptSettings.customItems}
            pinEnabled={receiptSettings.pinEnabled}
            profitUnlocked={profitUnlocked}
            onRequestProfitUnlock={() =>
              handleRequestPin(
                () => setProfitUnlocked(true),
                lang === 'ur' ? 'خالص منافع دیکھنے کے لیے پن درج کریں' : 'Enter PIN to view Net Profit'
              )
            }
            onRequestPin={handleRequestPin}
            todayKey={todayKey}
            todayBills={todayBills}
            allBills={allBills}
            todayPurchases={todayPurchases}
            todayWastages={todayWastages}
            todayExpenses={todayExpenses}
            totalPendingCredit={totalPendingCredit}
            hasAnyData={hasAnyData}
            onUpdateRates={(next) => updateDailyRates(uid, next)}
            onNavigate={setScreen}
            onViewReceipt={(bill) => setDashboardReceipt(bill)}
            onDeleteBill={async (id) => {
              await deleteBill(uid, id);
              setArchivedBills(removeStoredBill(id, uid || undefined));
            }}
            onSeedSampleData={() => seedSampleShopData(uid)}
            onNotify={notify}
          />
        ) : screen === 'billing' ? (
          <BillingScreen
            lang={lang}
            shopName={shopName}
            receiptSettings={receiptSettings}
            rates={rates}
            customers={customers}
            directory={directory}
            onSaveBill={async (input) => {
              const saved = await createBill(uid, input);
              setArchivedBills(upsertStoredBill(saved, uid || undefined));
              return saved;
            }}
            onDeleteBill={async (id) => {
              await deleteBill(uid, id);
              setArchivedBills(removeStoredBill(id, uid || undefined));
            }}
            onQuickAddCustomer={(input) => createCustomer(uid, input)}
            onSaveDirectoryContact={handleSaveDirectoryContact}
            onNotify={notify}
          />
        ) : screen === 'ledger' ? (
          <LedgerScreen
            lang={lang}
            shopName={shopName}
            receiptSettings={receiptSettings}
            customers={customers}
            bills={bills}
            directory={directory}
            onCreateCustomer={async (input) => {
              await createCustomer(uid, input);
            }}
            onImportContacts={handleImportDirectoryContacts}
            onSaveDirectoryContact={handleSaveDirectoryContact}
            onDeleteDirectoryContact={handleDeleteDirectoryContact}
            onReceivePayment={(cust, amount, note) =>
              receiveCustomerPayment(uid, cust, amount, note)
            }
            onDeleteCustomer={(id) => deleteCustomer(uid, id)}
            onRequestPin={handleRequestPin}
            onLoadTransactions={(id) => loadCustomerTransactions(uid, id)}
            onNotify={notify}
          />
        ) : screen === 'settings' ? (
          <SettingsScreen
            lang={lang}
            userEmail={user.email ?? ''}
            settings={receiptSettings}
            billsCount={allBills.length}
            customersCount={customers.length}
            onSaveSettings={handleSaveSettings}
            onDownloadBackupJson={handleDownloadBackupJson}
            onRestoreBackup={handleRestoreBackup}
            onExportExcelCsv={handleExportExcelCsv}
            onSignOut={handleSignOut}
            onNotify={notify}
          />
        ) : (
          <StockExpensesScreen
            lang={lang}
            rates={rates}
            purchases={todayPurchases}
            wastages={todayWastages}
            expenses={todayExpenses}
            onAddPurchase={(input) => createStockPurchase(uid, input)}
            onDeletePurchase={async (id) => {
              await deleteStockPurchase(uid, id);
              notify(t.stock.purchaseDeleted, 'success');
            }}
            onAddWastage={(input) => createWastageRecord(uid, input)}
            onDeleteWastage={async (id) => {
              await deleteWastageRecord(uid, id);
              notify(t.stock.wastageDeleted, 'success');
            }}
            onAddExpense={(input) => createExpenseRecord(uid, input)}
            onDeleteExpense={async (id) => {
              await deleteExpenseRecord(uid, id);
              notify(t.stock.expenseDeleted, 'success');
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (h-16 / 64px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2E4D8] bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`relative flex h-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                  active ? 'text-[#373E02]' : 'text-[#52563E]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-[3px] w-10 rounded-b-full bg-[#D4AF37]" />
                )}
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 1.9} />
                <span className={`text-[11px] whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Status Banner */}
      <OfflineIndicator lang={lang} />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border px-5 py-3 text-center text-sm font-bold leading-snug shadow-lg md:bottom-6 ${
            toast.tone === 'success'
              ? 'border-[#D4AF37]/60 bg-[#373E02] text-[#D4AF37]'
              : 'border-[#B91C1C]/30 bg-[#B91C1C] text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* 4-Digit Security PIN Prompt Modal */}
      {pinRequest && receiptSettings.pinEnabled && receiptSettings.pinHash && (
        <PinPromptModal
          lang={lang}
          pinHash={receiptSettings.pinHash}
          title={pinRequest.title}
          onSuccess={() => {
            const pending = pinRequest.action;
            setPinRequest(null);
            void pending();
          }}
          onClose={() => setPinRequest(null)}
        />
      )}

      {/* Share Receipt Modal for Saved Bills on Dashboard */}
      {dashboardReceipt && (
        <ReceiptShareModal
          lang={lang}
          settings={receiptSettings}
          mode="bill"
          bill={dashboardReceipt}
          customerName={dashboardReceipt.customerName || undefined}
          paymentMethod={dashboardReceipt.paymentMethod}
          generatedAt={
            dashboardReceipt.createdAt && typeof dashboardReceipt.createdAt.toDate === 'function'
              ? dashboardReceipt.createdAt.toDate()
              : dashboardReceipt.createdAtMs
                ? new Date(dashboardReceipt.createdAtMs)
                : new Date(`${dashboardReceipt.dateKey}T12:00:00`)
          }
          waTextUrl={`https://wa.me/?text=${encodeURIComponent(
            buildLocalizedReceiptText(
              dashboardReceipt,
              shopName,
              lang,
              receiptSettings.customItems
            )
          )}`}
          copyText={buildLocalizedReceiptText(
            dashboardReceipt,
            shopName,
            lang,
            receiptSettings.customItems
          )}
          primaryCloseLabel={lang === 'ur' ? 'بند کریں' : 'Close'}
          onClose={() => setDashboardReceipt(null)}
          onNotify={notify}
        />
      )}
    </div>
  );
}
