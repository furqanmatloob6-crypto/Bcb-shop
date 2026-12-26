import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Edit3,
  Lock,
  Minus,
  Plus,
  ReceiptText,
  Scale,
  Share2,
  ShoppingBag,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  computeDailySalesSummary,
  type DashboardBill,
  formatExactKg,
  formatTimeFromMs,
  shiftDateKey,
} from '../lib/billHistory';
import type { CustomChickenItem } from '../lib/receiptSettings';
import { safePositive } from '../lib/safeStorage';
import {
  formatDisplayDate,
  formatWeight,
  getMeatLabel,
  type Lang,
  MEAT_LABELS,
  UI_TEXT,
} from '../lib/i18n';
import {
  type AppScreen,
  type DailyRates,
  type ExpenseRecord,
  formatPKR,
  MEAT_CATEGORIES,
  MEAT_CATEGORY_IDS,
  type RateValues,
  type StockPurchase,
  type WastageRecord,
} from '../types';
import { MeatIcon } from './MeatIcon';

interface DashboardScreenProps {
  lang: Lang;
  shopName: string;
  rates: DailyRates;
  customItems?: CustomChickenItem[];
  pinEnabled?: boolean;
  profitUnlocked?: boolean;
  onRequestProfitUnlock?: () => void;
  onRequestPin?: (action: () => Promise<void> | void, title?: string) => void;
  todayKey: string;
  todayBills: DashboardBill[];
  allBills: DashboardBill[];
  todayPurchases: StockPurchase[];
  todayWastages: WastageRecord[];
  todayExpenses: ExpenseRecord[];
  totalPendingCredit: number;
  hasAnyData: boolean;
  onUpdateRates: (next: RateValues) => Promise<void>;
  onNavigate: (screen: AppScreen) => void;
  onViewReceipt: (bill: DashboardBill) => void;
  onDeleteBill: (billId: string) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function DashboardScreen({
  lang,
  shopName,
  rates,
  customItems = [],
  pinEnabled = false,
  profitUnlocked = true,
  onRequestProfitUnlock,
  onRequestPin,
  todayKey,
  todayBills,
  allBills,
  todayPurchases,
  todayWastages,
  todayExpenses,
  totalPendingCredit,
  hasAnyData,
  onUpdateRates,
  onNavigate,
  onViewReceipt,
  onDeleteBill,
  onSeedSampleData,
  onNotify,
}: DashboardScreenProps) {
  const t = UI_TEXT[lang];
  const d = t.dashboard;

  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [editingRates, setEditingRates] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const buildDraftRates = (src: DailyRates): RateValues => {
    const out = {} as RateValues;
    for (const id of MEAT_CATEGORY_IDS) {
      out[id] = src[id];
    }
    return out;
  };
  const [draftRates, setDraftRates] = useState<RateValues>(() => buildDraftRates(rates));

  const isViewingToday = selectedDateKey === todayKey;

  const selectedDateBills = useMemo(
    () => allBills.filter((b) => b.dateKey === selectedDateKey),
    [allBills, selectedDateKey]
  );

  const selectedSummary = useMemo(
    () => computeDailySalesSummary(selectedDateBills, selectedDateKey),
    [selectedDateBills, selectedDateKey]
  );

  const totalSales = (todayBills || []).reduce((sum, b) => sum + safePositive(b?.totalAmount), 0);
  const cashSales = (todayBills || [])
    .filter((b) => b?.paymentMethod === 'cash')
    .reduce((sum, b) => sum + safePositive(b?.totalAmount), 0);
  const creditSales = (todayBills || [])
    .filter((b) => b?.paymentMethod === 'credit')
    .reduce((sum, b) => sum + safePositive(b?.totalAmount), 0);
  const mandiTotal = (todayPurchases || []).reduce((sum, p) => sum + safePositive(p?.totalCost), 0);
  const shopExpenseTotal = (todayExpenses || []).reduce((sum, e) => sum + safePositive(e?.amount), 0);
  const wastageLoss = (todayWastages || []).reduce((sum, w) => sum + safePositive(w?.estimatedLoss), 0);
  const totalExpenses = mandiTotal + shopExpenseTotal;
  const netProfit = totalSales - totalExpenses;

  const openEditor = () => {
    setDraftRates(buildDraftRates(rates));
    setEditingRates(true);
  };

  const handleSaveRates = async () => {
    setSavingRates(true);
    try {
      await onUpdateRates(draftRates);
      setEditingRates(false);
      onNotify(d.ratesSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : d.ratesErr, 'error');
    } finally {
      setSavingRates(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
      onNotify(d.seedSuccess, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : d.seedErr, 'error');
    } finally {
      setSeeding(false);
    }
  };

  const adjustRate = (key: keyof RateValues, delta: number) => {
    setDraftRates((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(50000, prev[key] + delta)),
    }));
  };

  return (
    <div className="space-y-5">
      {/* Greeting / Date Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#52563E]">{formatDisplayDate(todayKey, lang)}</p>
          <h2 className="mt-0.5 text-xl font-bold text-[#1A1D08] sm:text-2xl">{shopName}</h2>
        </div>
        <div className="text-xs text-[#52563E]">
          <span>{d.totalBills} </span>
          <span className="font-num font-semibold text-[#1A1D08]">{todayBills.length}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{d.pendingUdhaar} </span>
          <span className="font-num font-semibold text-[#B91C1C]">
            {formatPKR(totalPendingCredit)}
          </span>
        </div>
      </div>

      {/* Top Editable Banner: Today's Meat Rates per KG */}
      <section
        aria-label={d.ratesTitle}
        className="overflow-hidden rounded-3xl bg-[#373E02] p-4 text-white sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold sm:text-lg">{d.ratesTitle}</h3>
            <p className="mt-0.5 text-xs text-emerald-100">{d.ratesSub}</p>
          </div>
          {!editingRates ? (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25 active:scale-[0.98]"
            >
              <Edit3 className="h-4 w-4" />
              {d.editRates}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditingRates(false)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25"
              aria-label={d.cancel}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!editingRates ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {MEAT_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={openEditor}
                className="flex flex-col items-center justify-center rounded-2xl bg-white px-2 py-2.5 text-center text-[#1A1D08] transition-transform hover:bg-[#FAF5E0] active:scale-[0.98]"
              >
                <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F4EA]">
                  <MeatIcon category={item.id} className="h-5 w-5" />
                </div>
                <span className="w-full truncate text-[11px] font-bold text-[#1A1D08] sm:text-xs">
                  {MEAT_LABELS[item.id].short[lang]}
                </span>
                <div className="mt-0.5 flex items-baseline justify-center gap-1">
                  <span className="font-num text-sm font-extrabold text-[#373E02] sm:text-base">
                    {formatPKR(rates[item.id])}
                  </span>
                  <span className="text-[10px] font-medium text-[#52563E]">/{lang === 'ur' ? 'کلو' : 'kg'}</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {MEAT_CATEGORIES.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 text-[#1A1D08]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F4EA]">
                      <MeatIcon category={item.id} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold sm:text-sm">
                        {MEAT_LABELS[item.id].short[lang]}
                      </div>
                      <div className="text-[10px] text-[#52563E]">
                        {t.perKg}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustRate(item.id, -10)}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-[#F7F7F2] text-[#1A1D08] hover:bg-[#E2E4D8] active:scale-95"
                      aria-label={`${MEAT_LABELS[item.id].short[lang]} ${d.rateMinusAria}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={50000}
                      value={draftRates[item.id]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftRates((prev) => ({
                          ...prev,
                          [item.id]: Number.isFinite(val) ? Math.max(0, Math.min(50000, val)) : 0,
                        }));
                      }}
                      className="font-num min-h-[38px] w-16 rounded-xl border border-[#E2E4D8] bg-white px-1.5 text-center text-sm font-bold text-[#1A1D08] focus:border-[#373E02] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => adjustRate(item.id, 10)}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-[#F3F4EA] text-[#373E02] hover:bg-[#E2E4D8] active:scale-95"
                      aria-label={`${MEAT_LABELS[item.id].short[lang]} ${d.ratePlusAria}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveRates}
              disabled={savingRates}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#D4AF37] px-6 py-3 text-base font-extrabold text-[#373E02] transition-colors hover:bg-[#c9a32f] active:scale-[0.99] disabled:opacity-60"
            >
              <Check className="h-5 w-5" />
              {savingRates ? d.savingRates : d.saveRates}
            </button>
          </div>
        )}
      </section>

      {/* Three Financial Summary Cards (PKR) */}
      <section aria-label={d.salesTitle} className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-3xl border border-[#E2E4D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#52563E]">
            <span className="text-sm font-medium">{d.salesTitle}</span>
            <ArrowUpRight className="h-5 w-5 text-[#373E02]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-num text-3xl font-bold text-[#373E02]">
              {formatPKR(totalSales)}
            </span>
            <span className="text-xs font-medium text-[#52563E]">{t.currency}</span>
          </div>
          <div className="mt-3 border-t border-[#E2E4D8] pt-2.5 text-xs text-[#52563E]">
            <span>{d.cash} </span>
            <span className="font-num font-semibold text-[#1A1D08]">{formatPKR(cashSales)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{d.udhaar} </span>
            <span className="font-num font-semibold text-[#B91C1C]">{formatPKR(creditSales)}</span>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E2E4D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#52563E]">
            <span className="text-sm font-medium">{d.expensesTitle}</span>
            <ArrowDownLeft className="h-5 w-5 text-[#B91C1C]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-num text-3xl font-bold text-[#B91C1C]">
              {formatPKR(totalExpenses)}
            </span>
            <span className="text-xs font-medium text-[#52563E]">{t.currency}</span>
          </div>
          <div className="mt-3 border-t border-[#E2E4D8] pt-2.5 text-xs text-[#52563E]">
            <span>{d.mandi} </span>
            <span className="font-num font-semibold text-[#1A1D08]">{formatPKR(mandiTotal)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{d.shop} </span>
            <span className="font-num font-semibold text-[#1A1D08]">
              {formatPKR(shopExpenseTotal)}
            </span>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E2E4D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#52563E]">
            <span className="text-sm font-medium">{d.profitTitle}</span>
            {pinEnabled && !profitUnlocked ? (
              <Lock className="h-5 w-5 text-[#373E02]" />
            ) : (
              <TrendingUp
                className={`h-5 w-5 ${netProfit >= 0 ? 'text-[#373E02]' : 'text-[#B91C1C]'}`}
              />
            )}
          </div>
          {pinEnabled && !profitUnlocked ? (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="font-num text-3xl font-bold tracking-widest text-[#52563E]">
                ••••
              </span>
              <button
                type="button"
                onClick={onRequestProfitUnlock}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#373E02] px-3 py-1.5 text-xs font-bold text-[#D4AF37] hover:bg-[#2A3002]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{lang === 'ur' ? 'ان لاک' : 'Unlock'}</span>
              </button>
            </div>
          ) : (
            <div className="mt-2 flex items-baseline gap-1.5">
              <span
                className={`font-num text-3xl font-bold ${
                  netProfit >= 0 ? 'text-[#1A1D08]' : 'text-[#B91C1C]'
                }`}
              >
                {netProfit < 0 ? '-' : ''}
                {formatPKR(Math.abs(netProfit))}
              </span>
              <span className="text-xs font-medium text-[#52563E]">{t.currency}</span>
            </div>
          )}
          <div className="mt-3 border-t border-[#E2E4D8] pt-2.5 text-xs text-[#52563E]">
            <span>{d.wastageEst} </span>
            <span className="font-num font-semibold text-[#B91C1C]">
              {pinEnabled && !profitUnlocked
                ? '••••'
                : `${formatPKR(wastageLoss)} ${t.currency}`}
            </span>
          </div>
        </div>
      </section>

      {/* Two Large Prominent Action Buttons */}
      <section aria-label={d.newBillBtn} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="flex min-h-[68px] items-center justify-center gap-3 rounded-2xl bg-[#373E02] px-6 py-4 text-lg font-bold text-white transition-all hover:bg-[#2A3002] active:scale-[0.98]"
        >
          <ReceiptText className="h-6 w-6 shrink-0" />
          <span>{d.newBillBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ledger')}
          className="flex min-h-[68px] items-center justify-center gap-3 rounded-2xl border-2 border-[#373E02] bg-white px-6 py-4 text-lg font-bold text-[#373E02] transition-all hover:bg-[#F3F4EA] active:scale-[0.98]"
        >
          <BookOpen className="h-6 w-6 shrink-0" />
          <span>{d.ledgerBtn}</span>
        </button>
      </section>

      {/* Sample Seed Offer when Shop Is Brand New */}
      {!hasAnyData && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-dashed border-[#373E02]/40 bg-[#F3F4EA]/60 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-[#1A1D08]">{d.seedTitle}</h3>
            <p className="mt-0.5 text-sm text-[#52563E]">{d.seedDesc}</p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#373E02] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#2A3002] disabled:opacity-60"
          >
            <Database className="h-4 w-4" />
            {seeding ? d.seeding : d.seedBtn}
          </button>
        </div>
      )}

      {/* Recent Bills / Sales History with Date Selector & Daily Summary */}
      <section className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E4D8] px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#1A1D08]">{d.recentBills}</h3>
            <p className="mt-0.5 text-xs font-medium text-[#52563E]">
              {formatDisplayDate(selectedDateKey, lang)}
              {isViewingToday && (
                <span className="ms-1.5 inline-block rounded-md bg-[#F3F4EA] px-1.5 py-0.5 text-[10px] font-bold text-[#373E02]">
                  {d.jumpToday}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl bg-[#F3F4EA] px-3 py-1.5 text-sm font-bold text-[#373E02] transition-colors hover:bg-[#373E02] hover:text-white"
          >
            {d.addBillShort}
          </button>
        </div>

        {/* Date Selector / Calendar Filter Bar */}
        <div className="border-b border-[#E2E4D8] bg-[#F7F7F2]/80 px-3 py-3 sm:px-5">
          <div dir="ltr" className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setSelectedDateKey((prev) => shiftDateKey(prev, -1))}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#D4D8C4] bg-white px-3 py-2 text-xs font-bold text-[#373E02] transition-colors hover:bg-[#F3F4EA] active:scale-[0.98]"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span>{d.prevDay}</span>
            </button>

            <div className="relative min-w-[140px] flex-1">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#373E02]" />
              <input
                type="date"
                aria-label={d.pickDateAria}
                value={selectedDateKey}
                max={todayKey}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
                    setSelectedDateKey(val > todayKey ? todayKey : val);
                  }
                }}
                className="font-num min-h-[42px] w-full rounded-xl border border-[#D4D8C4] bg-white pl-9 pr-3 text-center text-sm font-bold text-[#1A1D08] focus:border-[#373E02] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={selectedDateKey >= todayKey}
              onClick={() =>
                setSelectedDateKey((prev) => {
                  const next = shiftDateKey(prev, 1);
                  return next > todayKey ? todayKey : next;
                })
              }
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#D4D8C4] bg-white px-3 py-2 text-xs font-bold text-[#373E02] transition-colors hover:bg-[#F3F4EA] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white"
            >
              <span>{d.nextDay}</span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>

            {!isViewingToday && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#373E02] px-3.5 py-2 text-xs font-bold text-[#D4AF37] transition-colors hover:bg-[#2A3002] active:scale-[0.98]"
              >
                {d.jumpToday}
              </button>
            )}
          </div>
        </div>

        {/* High-Contrast Daily Sales & Meat Sold Summary Card */}
        <div className="border-b border-[#E2E4D8] p-3 sm:p-5">
          <div className="overflow-hidden rounded-2xl border border-[#D4AF37]/50 bg-[#373E02] text-white shadow-sm">
            {/* Summary Title Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/30 bg-[#2A3002] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#D4AF37] sm:text-sm">
                <Scale className="h-4 w-4 shrink-0" />
                <span>{d.dailySummaryTitle}</span>
              </div>
              <span className="font-num text-[11px] font-semibold text-[#F3F4EA]/85">
                {selectedDateKey}
              </span>
            </div>

            {/* Top 3 KPI Metrics */}
            <div className="grid grid-cols-1 divide-y divide-[#D4AF37]/25 sm:grid-cols-3 sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse">
              {/* Total Orders */}
              <div className="flex items-center justify-between px-4 py-3 sm:block">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#F3F4EA]/80">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>{d.totalOrdersLabel}</span>
                </div>
                <div className="mt-0.5 flex items-baseline gap-1.5 sm:mt-1">
                  <span className="font-num text-2xl font-extrabold text-white">
                    {selectedSummary.orderCount}
                  </span>
                  <span className="text-[11px] font-medium text-[#D4AF37]">{d.ordersUnit}</span>
                </div>
              </div>

              {/* Total Overall Meat Sold */}
              <div className="flex items-center justify-between px-4 py-3 sm:block">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#F3F4EA]/80">
                  <Scale className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>{d.totalMeatLabel}</span>
                </div>
                <div className="mt-0.5 flex items-baseline gap-1 sm:mt-1">
                  <span className="font-num text-2xl font-extrabold text-white">
                    {formatExactKg(selectedSummary.totalGrams)}
                  </span>
                  <span className="font-num text-xs font-bold text-[#D4AF37]">KG</span>
                </div>
              </div>

              {/* Total Sales Amount (PKR) */}
              <div className="flex items-center justify-between bg-[#2A3002]/60 px-4 py-3 sm:block">
                <div className="text-[11px] font-medium text-[#F3F4EA]/80">
                  {d.totalSaleLabel}
                </div>
                <div className="mt-0.5 text-end sm:mt-1 sm:text-start">
                  <div className="flex items-baseline justify-end gap-1 sm:justify-start">
                    <span className="font-num text-2xl font-extrabold text-[#D4AF37]">
                      {formatPKR(selectedSummary.totalSales)}
                    </span>
                    <span className="text-[11px] font-semibold text-[#F3F4EA]/90">
                      {t.currency}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#F3F4EA]/75">
                    <span>{d.cash} </span>
                    <span className="font-num font-bold text-white">
                      {formatPKR(selectedSummary.cashSales)}
                    </span>
                    <span className="mx-1.5 opacity-60">·</span>
                    <span>{d.udhaar} </span>
                    <span className="font-num font-bold text-[#FCA5A5]">
                      {formatPKR(selectedSummary.creditSales)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Item-wise Weight Breakdown (All 9 Chicken Specialty + Custom Items) */}
            <div className="grid grid-cols-3 gap-1.5 border-t border-[#D4AF37]/30 bg-[#2A3002]/45 p-3 sm:gap-2 sm:px-4">
              {MEAT_CATEGORIES.map((item) => {
                const grams = selectedSummary.byCategoryGrams[item.id] ?? 0;
                const hasSold = grams > 0;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col rounded-xl border px-2.5 py-2 ${
                      hasSold
                        ? 'border-[#D4AF37]/45 bg-white/10'
                        : 'border-white/10 bg-black/10 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MeatIcon category={item.id} active={hasSold} className="h-4 w-4 shrink-0" />
                      <span className="truncate text-[10px] font-medium text-[#F3F4EA]/90 sm:text-[11px]">
                        {MEAT_LABELS[item.id].short[lang]}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <span
                        className={`font-num text-sm font-extrabold sm:text-base ${
                          hasSold ? 'text-[#D4AF37]' : 'text-white/75'
                        }`}
                      >
                        {formatExactKg(grams)}
                      </span>
                      <span className="font-num text-[10px] font-bold text-[#F3F4EA]/75">KG</span>
                    </div>
                  </div>
                );
              })}
              {customItems
                .filter((c) => (selectedSummary.byCategoryGrams[c.id] ?? 0) > 0)
                .map((c) => {
                  const grams = selectedSummary.byCategoryGrams[c.id] ?? 0;
                  return (
                    <div
                      key={c.id}
                      className="flex flex-col rounded-xl border border-[#D4AF37]/45 bg-white/10 px-2.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MeatIcon category={c.id} active className="h-4 w-4 shrink-0" />
                        <span className="truncate text-[10px] font-medium text-[#F3F4EA]/90 sm:text-[11px]">
                          {lang === 'ur' ? c.nameUr : c.nameEn}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <span className="font-num text-sm font-extrabold text-[#D4AF37] sm:text-base">
                          {formatExactKg(grams)}
                        </span>
                        <span className="font-num text-[10px] font-bold text-[#F3F4EA]/75">KG</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Complete Order List for Selected Date */}
        {selectedDateBills.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-[#52563E]">
              {isViewingToday ? d.noBills : d.noBillsForDate}
            </p>
            <p className="mt-1 text-xs text-[#52563E]">
              {isViewingToday ? d.noBillsHint : d.noBillsForDateHint}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E4D8]">
            {selectedDateBills.map((bill) => {
              const labels = getMeatLabel(bill.category, customItems);
              return (
                <div
                  key={bill.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E4D8] bg-[#F3F4EA]">
                      <MeatIcon category={bill.category} className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#1A1D08]">
                        {labels.short[lang]}
                        <span className="mx-1.5 font-normal text-[#52563E]">·</span>
                        <span className="font-medium text-[#52563E]">
                          {formatWeight(bill.weightGrams, lang)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[#52563E]">
                        <span
                          className={
                            bill.paymentMethod === 'credit'
                              ? 'font-semibold text-[#B91C1C]'
                              : 'font-semibold text-[#373E02]'
                          }
                        >
                          {bill.paymentMethod === 'credit'
                            ? `${d.udhaarLabel} (${bill.customerName})`
                            : d.cashLabel}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-num">
                          {formatTimeFromMs(
                            bill.createdAt && typeof bill.createdAt.toMillis === 'function'
                              ? bill.createdAt.toMillis()
                              : bill.createdAtMs,
                            lang
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <div className="me-1 text-end">
                      <div className="font-num text-base font-bold text-[#1A1D08]">
                        {formatPKR(bill.totalAmount)}
                      </div>
                      <div className="text-[11px] text-[#52563E]">{t.currency}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewReceipt(bill)}
                      className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl text-[#373E02] transition-colors hover:bg-[#F3F4EA]"
                      aria-label={lang === 'ur' ? 'پرچی دیکھیں' : 'View / Share Receipt'}
                      title={lang === 'ur' ? 'پرچی شیئر کریں' : 'Share Receipt'}
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const runDelete = async () => {
                          try {
                            await onDeleteBill(bill.id);
                            onNotify(d.billDeleted, 'success');
                          } catch {
                            onNotify(d.billDeleteErr, 'error');
                          }
                        };
                        if (pinEnabled && onRequestPin) {
                          onRequestPin(
                            runDelete,
                            lang === 'ur' ? 'بل حذف کرنے کے لیے پن درج کریں' : 'Enter PIN to delete bill'
                          );
                        } else {
                          void runDelete();
                        }
                      }}
                      className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl text-[#52563E] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      aria-label={d.deleteBill}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
