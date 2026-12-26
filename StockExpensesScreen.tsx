import { useEffect, useState } from 'react';
import {
  Check,
  PackagePlus,
  Scissors,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  EXPENSE_LABELS,
  formatTimeLabel,
  formatWeight,
  getMeatLabel,
  type Lang,
  localizeNote,
  MEAT_LABELS,
  UI_TEXT,
  WASTAGE_LABELS,
} from '../lib/i18n';
import { MeatIcon } from './MeatIcon';
import { safeInt, safePositive } from '../lib/safeStorage';
import {
  type DailyRates,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  formatPKR,
  MEAT_CATEGORIES,
  MEAT_MAP,
  type MeatCategory,
  type StockPurchase,
  WASTAGE_REASONS,
  type WastageReason,
  type WastageRecord,
} from '../types';

type StockTab = 'purchase' | 'wastage' | 'expenses';

interface StockExpensesScreenProps {
  lang: Lang;
  rates: DailyRates;
  purchases: StockPurchase[];
  wastages: WastageRecord[];
  expenses: ExpenseRecord[];
  onAddPurchase: (input: {
    category: MeatCategory;
    supplierName: string;
    weightGrams: number;
    ratePerKg: number;
    note: string;
  }) => Promise<void>;
  onDeletePurchase: (id: string) => Promise<void>;
  onAddWastage: (input: {
    category: MeatCategory;
    reason: WastageReason;
    weightGrams: number;
    estimatedLoss: number;
    note: string;
  }) => Promise<void>;
  onDeleteWastage: (id: string) => Promise<void>;
  onAddExpense: (input: {
    category: ExpenseCategory;
    title: string;
    amount: number;
    note: string;
  }) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function StockExpensesScreen({
  lang,
  rates,
  purchases,
  wastages,
  expenses,
  onAddPurchase,
  onDeletePurchase,
  onAddWastage,
  onDeleteWastage,
  onAddExpense,
  onDeleteExpense,
  onNotify,
}: StockExpensesScreenProps) {
  const t = UI_TEXT[lang];
  const s = t.stock;

  const [activeTab, setActiveTab] = useState<StockTab>('purchase');

  // Purchase form
  const [pCategory, setPCategory] = useState<MeatCategory>('chicken');
  const [supplier, setSupplier] = useState<string>(s.defaultSupplier);
  const [pWeightKg, setPWeightKg] = useState('10');
  const [pRate, setPRate] = useState(String(Math.max(100, rates.chicken - 90)));
  const [pNote, setPNote] = useState('');
  const [savingP, setSavingP] = useState(false);

  // Wastage form
  const [wCategory, setWCategory] = useState<MeatCategory>('chicken');
  const [wReason, setWReason] = useState<WastageReason>('cleaning');
  const [wGrams, setWGrams] = useState('500');
  const [wLossOverride, setWLossOverride] = useState('');
  const [wNote, setWNote] = useState('');
  const [savingW, setSavingW] = useState(false);

  // Expense form
  const [eCategory, setECategory] = useState<ExpenseCategory>('bags');
  const [eTitle, setETitle] = useState<string>(EXPENSE_LABELS.bags.defaultTitle[lang]);
  const [eAmount, setEAmount] = useState('');
  const [eNote, setENote] = useState('');
  const [savingE, setSavingE] = useState(false);

  useEffect(() => {
    setSupplier((prev) =>
      prev === UI_TEXT.ur.stock.defaultSupplier || prev === UI_TEXT.en.stock.defaultSupplier
        ? UI_TEXT[lang].stock.defaultSupplier
        : prev
    );
    setETitle((prev) => {
      const other: Lang = lang === 'ur' ? 'en' : 'ur';
      return prev === EXPENSE_LABELS[eCategory].defaultTitle[other]
        ? EXPENSE_LABELS[eCategory].defaultTitle[lang]
        : prev;
    });
  }, [lang, eCategory]);

  const totalPurchaseGrams = (purchases || []).reduce((sum, p) => sum + safePositive(p?.weightGrams), 0);
  const totalPurchaseCost = (purchases || []).reduce((sum, p) => sum + safePositive(p?.totalCost), 0);

  const totalWastageGrams = (wastages || []).reduce((sum, w) => sum + safePositive(w?.weightGrams), 0);
  const totalWastageLoss = (wastages || []).reduce((sum, w) => sum + safePositive(w?.estimatedLoss), 0);

  const totalExpenseAmt = (expenses || []).reduce((sum, e) => sum + safePositive(e?.amount), 0);

  const computedPurchaseTotal = safeInt(
    safePositive(pWeightKg, 0) * safePositive(pRate, 0),
    0
  );
  const autoWastageLoss = safeInt(
    (safePositive(wGrams, 0) / 1000) * (safePositive(rates?.[wCategory], MEAT_MAP[wCategory]?.defaultRate ?? 620) || 620),
    0
  );

  const handleSavePurchase = async () => {
    const grams = Math.round((Number(pWeightKg) || 0) * 1000);
    const rate = Math.round(Number(pRate) || 0);
    if (!supplier.trim() || grams <= 0 || rate <= 0) {
      onNotify(s.purchaseErr, 'error');
      return;
    }
    setSavingP(true);
    try {
      await onAddPurchase({
        category: pCategory,
        supplierName: supplier.trim(),
        weightGrams: grams,
        ratePerKg: rate,
        note: pNote.trim(),
      });
      setPNote('');
      onNotify(s.purchaseSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : s.saveFail, 'error');
    } finally {
      setSavingP(false);
    }
  };

  const handleSaveWastage = async () => {
    const grams = Math.round(Number(wGrams) || 0);
    if (grams <= 0) {
      onNotify(s.wastageErr, 'error');
      return;
    }
    const loss =
      wLossOverride.trim() !== '' ? Math.max(0, Number(wLossOverride) || 0) : autoWastageLoss;
    setSavingW(true);
    try {
      await onAddWastage({
        category: wCategory,
        reason: wReason,
        weightGrams: grams,
        estimatedLoss: loss,
        note: wNote.trim(),
      });
      setWLossOverride('');
      setWNote('');
      onNotify(s.wastageSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : s.saveFail, 'error');
    } finally {
      setSavingW(false);
    }
  };

  const handleSaveExpense = async () => {
    const amount = Math.round(Number(eAmount) || 0);
    if (!eTitle.trim() || amount <= 0) {
      onNotify(s.expenseErr, 'error');
      return;
    }
    setSavingE(true);
    try {
      await onAddExpense({
        category: eCategory,
        title: eTitle.trim(),
        amount,
        note: eNote.trim(),
      });
      setEAmount('');
      setENote('');
      onNotify(s.expenseSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : s.saveFail, 'error');
    } finally {
      setSavingE(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#1A1D08] sm:text-2xl">{s.title}</h2>
        <p className="mt-0.5 text-sm text-[#52563E]">{s.subtitle}</p>
      </div>

      {/* Three Clean Navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#E2E4D8] bg-white p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('purchase')}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
            activeTab === 'purchase'
              ? 'bg-[#373E02] text-white'
              : 'text-[#52563E] hover:bg-[#F7F7F2] hover:text-[#1A1D08]'
          }`}
        >
          <PackagePlus className="h-4 w-4 shrink-0" />
          <span className="truncate">{s.tabPurchase}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('wastage')}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
            activeTab === 'wastage'
              ? 'bg-[#373E02] text-white'
              : 'text-[#52563E] hover:bg-[#F7F7F2] hover:text-[#1A1D08]'
          }`}
        >
          <Scissors className="h-4 w-4 shrink-0" />
          <span className="truncate">{s.tabWastage}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('expenses')}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
            activeTab === 'expenses'
              ? 'bg-[#373E02] text-white'
              : 'text-[#52563E] hover:bg-[#F7F7F2] hover:text-[#1A1D08]'
          }`}
        >
          <Wallet className="h-4 w-4 shrink-0" />
          <span className="truncate">{s.tabExpenses}</span>
        </button>
      </div>

      {/* Tab 1: Wholesale Mandi Purchase */}
      {activeTab === 'purchase' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-5 lg:col-span-5">
            <h3 className="text-base font-bold text-[#1A1D08]">{s.addPurchaseTitle}</h3>

            <div className="grid grid-cols-3 gap-1.5">
              {MEAT_CATEGORIES.map((m) => {
                const active = pCategory === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPCategory(m.id);
                      setPRate(String(Math.max(100, rates[m.id] - 90)));
                    }}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 text-center text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-[#D4AF37] bg-[#373E02] text-white'
                        : 'border-[#E2E4D8] bg-white text-[#52563E] hover:bg-[#F7F7F2]'
                    }`}
                  >
                    <MeatIcon category={m.id} active={active} className="h-5 w-5" />
                    <span className="w-full truncate">{MEAT_LABELS[m.id].short[lang]}</span>
                  </button>
                );
              })}
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                {s.supplierLabel}
              </span>
              <input
                type="text"
                maxLength={100}
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder={s.supplierPh}
                className="min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                  {s.weightKg}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  step="0.5"
                  value={pWeightKg}
                  onChange={(e) => setPWeightKg(e.target.value)}
                  className="font-num min-h-[50px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3 text-center text-lg font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                  {s.wholesaleRate}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={pRate}
                  onChange={(e) => setPRate(e.target.value)}
                  className="font-num min-h-[50px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3 text-center text-lg font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            <input
              type="text"
              maxLength={200}
              value={pNote}
              onChange={(e) => setPNote(e.target.value)}
              placeholder={s.notePh}
              className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
            />

            <div className="flex items-center justify-between rounded-2xl bg-[#F7F7F2] px-4 py-3 text-sm">
              <span className="text-[#52563E]">{s.totalCost}</span>
              <span className="font-num text-xl font-bold text-[#B91C1C]">
                {formatPKR(computedPurchaseTotal)} {t.currency}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSavePurchase}
              disabled={savingP}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-base font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
            >
              <Check className="h-5 w-5" />
              {savingP ? s.saving : s.savePurchase}
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E2E4D8] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#1A1D08]">{s.purchaseListTitle}</h3>
                <div className="mt-0.5 text-xs text-[#52563E]">
                  {s.totalWeight} {formatWeight(totalPurchaseGrams, lang)}
                </div>
              </div>
              <div className="font-num text-lg font-bold text-[#B91C1C]">
                {formatPKR(totalPurchaseCost)} {t.currency}
              </div>
            </div>
            {purchases.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#52563E]">{s.noPurchases}</p>
            ) : (
              <div className="divide-y divide-[#E2E4D8]">
                {purchases.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#1A1D08]">
                        {getMeatLabel(p.category).short[lang]} · {p.supplierName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#52563E]">
                        {formatWeight(p.weightGrams, lang)} ×{' '}
                        <span className="font-num">{formatPKR(p.ratePerKg)}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-num">{formatTimeLabel(p.createdAt, lang)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-num text-base font-bold text-[#B91C1C]">
                        {formatPKR(p.totalCost)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeletePurchase(p.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        aria-label={s.deleteAria}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Cleaning Wastage & Scrap Weight */}
      {activeTab === 'wastage' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-5 lg:col-span-5">
            <h3 className="text-base font-bold text-[#1A1D08]">{s.addWastageTitle}</h3>

            <div className="grid grid-cols-3 gap-1.5">
              {MEAT_CATEGORIES.map((m) => {
                const active = wCategory === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setWCategory(m.id)}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 text-center text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-[#D4AF37] bg-[#373E02] text-white'
                        : 'border-[#E2E4D8] bg-white text-[#52563E] hover:bg-[#F7F7F2]'
                    }`}
                  >
                    <MeatIcon category={m.id} active={active} className="h-5 w-5" />
                    <span className="w-full truncate">{MEAT_LABELS[m.id].short[lang]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {WASTAGE_REASONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setWReason(r.id)}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    wReason === r.id
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#E2E4D8] bg-white text-[#52563E]'
                  }`}
                >
                  {WASTAGE_LABELS[r.id][lang]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                  {s.weightGrams}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step="50"
                  value={wGrams}
                  onChange={(e) => setWGrams(e.target.value)}
                  className="font-num min-h-[50px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3 text-center text-lg font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                  {s.estLossLabel}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={wLossOverride}
                  onChange={(e) => setWLossOverride(e.target.value)}
                  placeholder={String(autoWastageLoss)}
                  className="font-num min-h-[50px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3 text-center text-lg font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            <input
              type="text"
              maxLength={200}
              value={wNote}
              onChange={(e) => setWNote(e.target.value)}
              placeholder={s.detailsPh}
              className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              onClick={handleSaveWastage}
              disabled={savingW}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-base font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
            >
              <Check className="h-5 w-5" />
              {savingW ? s.saving : s.saveWastage}
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E2E4D8] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#1A1D08]">{s.wastageListTitle}</h3>
                <div className="mt-0.5 text-xs text-[#52563E]">
                  {s.totalWeight} {formatWeight(totalWastageGrams, lang)}
                </div>
              </div>
              <div className="font-num text-lg font-bold text-[#B91C1C]">
                {formatPKR(totalWastageLoss)} {t.currency}
              </div>
            </div>
            {wastages.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#52563E]">{s.noWastage}</p>
            ) : (
              <div className="divide-y divide-[#E2E4D8]">
                {wastages.map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#1A1D08]">
                        {getMeatLabel(w.category).short[lang]} · {WASTAGE_LABELS[w.reason][lang]}
                      </div>
                      <div className="mt-0.5 text-xs text-[#52563E]">
                        {formatWeight(w.weightGrams, lang)}
                        {w.note ? ` · ${localizeNote(w.note, lang)}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-num text-base font-bold text-[#B91C1C]">
                        {formatPKR(w.estimatedLoss)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteWastage(w.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        aria-label={s.deleteAria}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Daily Shop Expenses */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-5 lg:col-span-5">
            <h3 className="text-base font-bold text-[#1A1D08]">{s.addExpenseTitle}</h3>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {EXPENSE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setECategory(c.id);
                    setETitle(EXPENSE_LABELS[c.id].defaultTitle[lang]);
                  }}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold transition-colors ${
                    eCategory === c.id
                      ? 'border-[#373E02] bg-[#F3F4EA] text-[#373E02]'
                      : 'border-[#E2E4D8] bg-white text-[#52563E]'
                  }`}
                >
                  {EXPENSE_LABELS[c.id].label[lang]}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                {s.expTitleLabel}
              </span>
              <input
                type="text"
                maxLength={100}
                value={eTitle}
                onChange={(e) => setETitle(e.target.value)}
                placeholder={s.expTitlePh}
                className="min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#1A1D08]">
                {s.amountLabel}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={eAmount}
                onChange={(e) => setEAmount(e.target.value)}
                placeholder={s.amountPh}
                className="font-num min-h-[54px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-2xl font-bold focus:border-[#373E02] focus:bg-white focus:outline-none"
              />
            </label>

            <input
              type="text"
              maxLength={200}
              value={eNote}
              onChange={(e) => setENote(e.target.value)}
              placeholder={s.notePh}
              className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm focus:border-[#373E02] focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              onClick={handleSaveExpense}
              disabled={savingE}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-base font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
            >
              <Check className="h-5 w-5" />
              {savingE ? s.saving : s.saveExpense}
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E2E4D8] bg-white lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E2E4D8] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#1A1D08]">{s.expenseListTitle}</h3>
                <div className="mt-0.5 text-xs text-[#52563E]">
                  {s.totalEntries} {expenses.length}
                </div>
              </div>
              <div className="font-num text-lg font-bold text-[#B91C1C]">
                {formatPKR(totalExpenseAmt)} {t.currency}
              </div>
            </div>
            {expenses.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#52563E]">{s.noExpenses}</p>
            ) : (
              <div className="divide-y divide-[#E2E4D8]">
                {expenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#1A1D08]">{e.title}</div>
                      <div className="mt-0.5 text-xs text-[#52563E]">
                        {EXPENSE_LABELS[e.category].label[lang]}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-num">{formatTimeLabel(e.createdAt, lang)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-num text-base font-bold text-[#B91C1C]">
                        {formatPKR(e.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(e.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        aria-label={s.deleteAria}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
