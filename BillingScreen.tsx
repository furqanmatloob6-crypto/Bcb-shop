import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  BookOpenCheck,
  Check,
  ClipboardPaste,
  Loader2,
  Mic,
  Pencil,
  Plus,
  Receipt,
  Scale,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildWhatsAppChatUrl,
  type DirectoryContact,
  mergeCustomerSuggestions,
  type MergedCustomerSuggestion,
} from '../lib/customerDirectory';
import {
  buildLocalizedReceiptText,
  formatWeight,
  getMeatLabel,
  type Lang,
  MEAT_LABELS,
  UI_TEXT,
} from '../lib/i18n';
import {
  parseOrderWithGemini,
  type ParsedOrderResult,
  parseSmartOrder,
} from '../lib/orderParser';
import type { ReceiptLineItem, ReceiptSettings } from '../lib/receiptSettings';
import { safeDiv, safeInt, safePositive } from '../lib/safeStorage';
import {
  type Bill,
  type Customer,
  type DailyRates,
  formatPKR,
  MEAT_CATEGORIES,
  MEAT_MAP,
  type MeatCategory,
  type PaymentMethod,
} from '../types';
import { MeatIcon } from './MeatIcon';
import { ReceiptShareModal } from './ReceiptShareModal';

interface BillingScreenProps {
  lang: Lang;
  shopName: string;
  receiptSettings: ReceiptSettings;
  rates: DailyRates;
  customers: Customer[];
  directory: DirectoryContact[];
  onSaveBill: (input: {
    category: MeatCategory | string;
    weightGrams: number;
    ratePerKg: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    customerId?: string;
    customerName?: string;
    note?: string;
  }) => Promise<Bill>;
  onDeleteBill?: (billId: string) => Promise<void>;
  onQuickAddCustomer: (input: { name: string; phone: string }) => Promise<Customer>;
  onSaveDirectoryContact: (entry: { name: string; phone: string }) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

type CalcMode = 'weight' | 'amount';

const WEIGHT_PRESETS = [250, 500, 750, 1000, 1500, 2000];
const AMOUNT_PRESETS = [300, 500, 1000, 1500, 2000, 3000];

interface SavedReceiptBundle {
  bill: Bill;
  items: ReceiptLineItem[];
  discount: number;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  previousBalance: number;
  generatedAt: Date;
}

interface AutoPlacedVoiceOrder {
  billIds: string[];
  bundle: SavedReceiptBundle;
  itemsSummary: string;
  customerLabel: string;
  transcript: string;
  source: 'gemini' | 'offline';
}

const VOICE_SILENCE_MS = 1800;

function formatKgCompact(grams: number): string {
  const kg = safeDiv(grams, 1000, 0);
  return `${kg.toFixed(3).replace(/\.?0+$/, '')} KG`;
}

export function BillingScreen({
  lang,
  shopName,
  receiptSettings,
  rates,
  customers,
  directory,
  onSaveBill,
  onDeleteBill,
  onQuickAddCustomer,
  onSaveDirectoryContact,
  onNotify,
}: BillingScreenProps) {
  const t = UI_TEXT[lang];
  const b = t.billing;
  const isUr = lang === 'ur';

  const customItems = useMemo(
    () => receiptSettings.customItems ?? [],
    [receiptSettings.customItems]
  );
  const hiddenSet = useMemo(
    () => new Set(receiptSettings.hiddenItemIds ?? []),
    [receiptSettings.hiddenItemIds]
  );

  const visibleItems = useMemo(() => {
    const builtIn = MEAT_CATEGORIES.map((m) => ({
      id: m.id as string,
      nameEn: MEAT_LABELS[m.id].short.en,
      nameUr: MEAT_LABELS[m.id].short.ur,
      rate: safePositive(rates?.[m.id], m.defaultRate) || m.defaultRate,
    }));
    const custom = customItems.map((c) => ({
      id: c.id,
      nameEn: c.nameEn,
      nameUr: c.nameUr,
      rate: safePositive(c.defaultRate, 500) || 500,
    }));
    const merged = [...builtIn, ...custom];
    const filtered = merged.filter((item) => !hiddenSet.has(item.id));
    return filtered.length > 0 ? filtered : merged;
  }, [rates, customItems, hiddenSet]);

  const [category, setCategory] = useState<string>('chicken');

  useEffect(() => {
    if (visibleItems.length > 0 && !visibleItems.some((i) => i.id === category)) {
      setCategory(visibleItems[0].id);
    }
  }, [visibleItems, category]);
  const [calcMode, setCalcMode] = useState<CalcMode>('weight');
  const [kgInput, setKgInput] = useState('1');
  const [gramInput, setGramInput] = useState('0');
  const [amountInput, setAmountInput] = useState('1000');

  const [cartItems, setCartItems] = useState<ReceiptLineItem[]>([]);
  const [discountInput, setDiscountInput] = useState('0');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [cashCustName, setCashCustName] = useState('');
  const [cashCustPhone, setCashCustPhone] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownBlurTimer = useRef<number | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [showAddCust, setShowAddCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [addingCust, setAddingCust] = useState(false);

  const [savedBundle, setSavedBundle] = useState<SavedReceiptBundle | null>(null);

  // Hands-free Auto-Bilingual Voice-to-Bill (ur-PK + 1.8s silence auto-place) state
  const [isListening, setIsListening] = useState(false);
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [isUndoingAutoOrder, setIsUndoingAutoOrder] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [autoPlacedOrder, setAutoPlacedOrder] = useState<AutoPlacedVoiceOrder | null>(null);
  const [waveformLevels, setWaveformLevels] = useState<number[]>([22, 36, 52, 30, 44, 60, 28, 48, 34, 24]);

  const recognitionRef = useRef<{
    stop: () => void;
    abort: () => void;
  } | null>(null);
  const latestTranscriptRef = useRef('');
  const cancelledVoiceRef = useRef(false);
  const didTriggerAutoParseRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const waveformTimerRef = useRef<number | null>(null);

  // Paste WhatsApp Order modal state
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');

  useEffect(() => {
    if (!isListening) {
      if (waveformTimerRef.current) {
        window.clearInterval(waveformTimerRef.current);
        waveformTimerRef.current = null;
      }
      return;
    }
    waveformTimerRef.current = window.setInterval(() => {
      setWaveformLevels(
        Array.from({ length: 10 }, () => Math.floor(20 + Math.random() * 80))
      );
    }, 180);
    return () => {
      if (waveformTimerRef.current) {
        window.clearInterval(waveformTimerRef.current);
        waveformTimerRef.current = null;
      }
    };
  }, [isListening]);

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      if (waveformTimerRef.current) {
        window.clearInterval(waveformTimerRef.current);
      }
    };
  }, []);

  const getItemRate = (catId: string): number => {
    if (catId in MEAT_MAP) {
      const m = catId as MeatCategory;
      return safePositive(rates?.[m], MEAT_MAP[m].defaultRate) || MEAT_MAP[m].defaultRate;
    }
    const found = customItems.find((c) => c.id === catId);
    return found ? safePositive(found.defaultRate, 500) || 500 : 620;
  };
  const ratePerKg = getItemRate(category);

  const computed = useMemo(() => {
    if (calcMode === 'weight') {
      const kg = safePositive(kgInput, 0);
      const gm = safePositive(gramInput, 0);
      const totalGrams = Math.round(kg * 1000 + gm);
      const totalAmount = Math.round(safeDiv(totalGrams, 1000, 0) * ratePerKg);
      return { totalGrams: safePositive(totalGrams), totalAmount: safePositive(totalAmount) };
    }
    const amt = Math.round(safePositive(amountInput, 0));
    const totalGrams = Math.round(safeDiv(amt, ratePerKg, 0) * 1000);
    return { totalGrams: safePositive(totalGrams), totalAmount: amt };
  }, [calcMode, kgInput, gramInput, amountInput, ratePerKg]);

  const activeItems: ReceiptLineItem[] = useMemo(() => {
    if (cartItems.length > 0) return cartItems;
    if (computed.totalGrams > 0 && computed.totalAmount > 0) {
      return [
        {
          category,
          weightGrams: computed.totalGrams,
          ratePerKg,
          totalAmount: computed.totalAmount,
        },
      ];
    }
    return [];
  }, [cartItems, category, computed, ratePerKg]);

  const grossTotal = useMemo(
    () => (activeItems || []).reduce((sum, item) => sum + safePositive(item?.totalAmount, 0), 0),
    [activeItems]
  );
  const discountAmount = Math.max(0, Math.min(grossTotal, safeInt(discountInput, 0)));
  const netTotal = Math.max(0, grossTotal - discountAmount);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const allSuggestions = useMemo(
    () => mergeCustomerSuggestions(customers, directory),
    [customers, directory]
  );

  const filteredSuggestions = useMemo(() => {
    const q = cashCustName.trim().toLowerCase();
    if (!q) return allSuggestions.slice(0, 12);
    return allSuggestions
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [allSuggestions, cashCustName]);

  const handleSelectSuggestion = (item: MergedCustomerSuggestion) => {
    if (dropdownBlurTimer.current) {
      window.clearTimeout(dropdownBlurTimer.current);
      dropdownBlurTimer.current = null;
    }
    setCashCustName(item.name);
    setCashCustPhone(item.phone);
    setSelectedCustomerId(item.firestoreId ?? '');
    setDropdownOpen(false);
  };

  const applyParsedResult = (
    parsed: ParsedOrderResult,
    sourceLabel: string
  ): boolean => {
    const resolvedName = (parsed.spokenCustomerName || parsed.matchedCustomer?.name || '').trim();
    if (parsed.items.length === 0 && !resolvedName && !parsed.isUdhaar) {
      onNotify(
        isUr
          ? 'کوئی گوشت یا وزن نہیں ملا — مثال: "شاہد بھائی کا آدھا پاؤ بون لیس"'
          : 'No meat items found — try e.g. "Shahid bhai ka aadha paav boneless"',
        'error'
      );
      return false;
    }

    if (parsed.items.length > 0) {
      setCartItems((prev) => [...prev, ...parsed.items]);
      const last = parsed.items[parsed.items.length - 1];
      setCategory(last.category);
    }

    if (parsed.matchedCustomer) {
      setCashCustName(parsed.matchedCustomer.name);
      setCashCustPhone(parsed.matchedCustomer.phone);
      setSelectedCustomerId(parsed.matchedCustomer.firestoreId ?? '');
    } else if (resolvedName) {
      setCashCustName(resolvedName);
      setCashCustPhone('');
      setSelectedCustomerId('');
    }

    if (parsed.isUdhaar) {
      setPaymentMethod('credit');
    }

    const parts: string[] = [];
    if (parsed.items.length > 0) {
      parts.push(
        isUr
          ? `${parsed.items.length} آئٹم شامل`
          : `${parsed.items.length} item${parsed.items.length > 1 ? 's' : ''} added`
      );
    }
    if (resolvedName) {
      parts.push(resolvedName);
    }
    if (parsed.isUdhaar) {
      parts.push(isUr ? 'ادھار' : 'Udhaar');
    }
    onNotify(`${sourceLabel}: ${parts.join(' · ')}`, 'success');
    return true;
  };

  const applyParsedOrder = (rawText: string, sourceLabel: string): boolean => {
    const parsed = parseSmartOrder(rawText, rates, allSuggestions);
    return applyParsedResult(parsed, sourceLabel);
  };

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const autoParseAndPlaceVoiceOrder = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    setIsParsingVoice(true);
    setSaving(true);
    try {
      const parsed = await parseOrderWithGemini(cleaned, rates, allSuggestions);
      const spokenName = (parsed.spokenCustomerName || parsed.matchedCustomer?.name || '').trim();
      const matchedCust = parsed.matchedCustomer;
      const targetPayment: PaymentMethod = parsed.isUdhaar ? 'credit' : 'cash';

      if (parsed.items.length === 0) {
        if (spokenName || parsed.isUdhaar) {
          if (matchedCust) {
            setCashCustName(matchedCust.name);
            setCashCustPhone(matchedCust.phone);
            setSelectedCustomerId(matchedCust.firestoreId ?? '');
          } else if (spokenName) {
            setCashCustName(spokenName);
            setCashCustPhone('');
            setSelectedCustomerId('');
          }
          if (parsed.isUdhaar) setPaymentMethod('credit');
        }
        onNotify(
          isUr
            ? 'کوئی گوشت یا وزن نہیں ملا — مثال: "شاہد بھائی کا آدھا پاؤ بون لیس"'
            : 'No meat items found — try "Shahid bhai ka aadha paav boneless"',
          'error'
        );
        return;
      }

      // Populate form fields cleanly with spoken values (never drop a new spoken name)
      setCartItems(parsed.items);
      setDiscountInput('0');
      setCategory(parsed.items[parsed.items.length - 1].category);
      setPaymentMethod(targetPayment);
      setCashCustName(matchedCust ? matchedCust.name : spokenName);
      setCashCustPhone(matchedCust ? matchedCust.phone : '');
      setSelectedCustomerId(matchedCust?.firestoreId ?? '');

      // Udhaar bills require a customer name so khata stays accurate
      if (targetPayment === 'credit' && !spokenName) {
        onNotify(
          isUr
            ? 'ادھار بل کے لیے گاہک کا نام درج کر کے محفوظ کریں'
            : 'Udhaar items loaded — enter customer name to save',
          'error'
        );
        return;
      }

      let linkedCustomer = matchedCust?.firestoreId
        ? customers.find((c) => c.id === matchedCust.firestoreId)
        : undefined;

      if (targetPayment === 'credit' && !linkedCustomer && spokenName) {
        linkedCustomer = await onQuickAddCustomer({
          name: spokenName,
          phone: matchedCust?.phone ?? '',
        });
        setSelectedCustomerId(linkedCustomer.id);
      }

      const finalCustName =
        linkedCustomer?.name ||
        spokenName ||
        (isUr ? 'نقد گاہک' : 'Walk-in Customer');
      const finalCustPhone = matchedCust?.phone || linkedCustomer?.phone || '';
      const prevBal =
        targetPayment === 'credit' && linkedCustomer ? linkedCustomer.balance : 0;

      // Save real customer names/phones into permanent directory
      if (
        (spokenName &&
          spokenName !== 'Walk-in Customer' &&
          spokenName !== 'نقد گاہک') ||
        finalCustPhone
      ) {
        onSaveDirectoryContact({
          name: finalCustName,
          phone: finalCustPhone,
        });
      }

      // Auto-place each item as saved bill record(s)
      const savedBills: Bill[] = [];
      for (const line of parsed.items) {
        const saved = await onSaveBill({
          category: line.category,
          weightGrams: line.weightGrams,
          ratePerKg: line.ratePerKg,
          totalAmount: Math.max(1, line.totalAmount),
          paymentMethod: targetPayment,
          customerId: linkedCustomer?.id,
          customerName: linkedCustomer?.name || spokenName || undefined,
          note: note.trim(),
        });
        savedBills.push(saved);
      }

      const itemsSummary = parsed.items
        .map(
          (line) =>
            `${formatKgCompact(line.weightGrams)} ${getMeatLabel(line.category, customItems).short[lang]}`
        )
        .join(', ');

      const customerLabel = spokenName || (isUr ? 'نقد گاہک' : 'Walk-in Customer');
      const bundle: SavedReceiptBundle = {
        bill: savedBills[0],
        items: [...parsed.items],
        discount: 0,
        customerName: finalCustName,
        customerPhone: finalCustPhone,
        paymentMethod: targetPayment,
        previousBalance: prevBal,
        generatedAt: new Date(),
      };

      setAutoPlacedOrder({
        billIds: savedBills.map((s) => s.id),
        bundle,
        itemsSummary,
        customerLabel,
        transcript: cleaned,
        source: parsed.source ?? 'offline',
      });
      setNote('');

      const udhaarTag =
        targetPayment === 'credit' ? (isUr ? ' · ادھار' : ' · Udhaar') : '';
      const toastMsg = isUr
        ? `آرڈر درج ہو گیا: ${itemsSummary} — ${customerLabel}${udhaarTag}`
        : `Order Placed: ${itemsSummary} — ${customerLabel}${udhaarTag}`;
      onNotify(toastMsg, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : b.billErr, 'error');
    } finally {
      setIsParsingVoice(false);
      setSaving(false);
    }
  };

  const handleEditAutoPlacedOrder = async () => {
    if (!autoPlacedOrder) return;
    setIsUndoingAutoOrder(true);
    try {
      if (onDeleteBill && autoPlacedOrder.billIds.length > 0) {
        for (const id of autoPlacedOrder.billIds) {
          await onDeleteBill(id);
        }
      }
      setAutoPlacedOrder(null);
      onNotify(
        isUr
          ? 'آرڈر ترمیم کے لیے کھول دیا گیا — تبدیلی کر کے بل محفوظ کریں'
          : 'Order reopened for editing — make changes and tap Save Bill',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : b.billErr, 'error');
    } finally {
      setIsUndoingAutoOrder(false);
    }
  };

  const triggerSilenceAutoPlace = () => {
    if (didTriggerAutoParseRef.current || cancelledVoiceRef.current) return;
    clearSilenceTimer();
    const pendingText = latestTranscriptRef.current.trim();
    if (!pendingText) return;
    didTriggerAutoParseRef.current = true;
    latestTranscriptRef.current = '';
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    setIsListening(false);
    void autoParseAndPlaceVoiceOrder(pendingText);
  };

  const handleCancelVoice = () => {
    cancelledVoiceRef.current = true;
    didTriggerAutoParseRef.current = true;
    clearSilenceTimer();
    latestTranscriptRef.current = '';
    setVoiceTranscript('');
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors
    }
    setIsListening(false);
  };

  const handleToggleVoice = () => {
    if (isListening) {
      handleCancelVoice();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: {
          results: ArrayLike<{
            isFinal: boolean;
            0: { transcript: string };
          }>;
        }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: {
          results: ArrayLike<{
            isFinal: boolean;
            0: { transcript: string };
          }>;
        }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      onNotify(
        isUr
          ? 'آواز سے بل کروم (Android / Desktop) میں چلتا ہے — پیسٹ باکس استعمال کریں'
          : 'Voice-to-Bill works in Chrome — use Paste Order box instead',
        'error'
      );
      setShowPasteModal(true);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      // Single unified bilingual Urdu/Roman-Urdu/English recognition
      recognition.lang = 'ur-PK';
      recognition.continuous = true;
      recognition.interimResults = true;
      latestTranscriptRef.current = '';
      cancelledVoiceRef.current = false;
      didTriggerAutoParseRef.current = false;
      clearSilenceTimer();

      setVoiceTranscript('');
      setAutoPlacedOrder(null);
      setIsListening(true);

      recognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const chunk = res?.[0]?.transcript ?? '';
          if (res?.isFinal) {
            finalTranscript += `${chunk} `;
          } else {
            interimTranscript += `${chunk} `;
          }
        }
        const combined = `${finalTranscript}${interimTranscript}`.replace(/\s+/g, ' ').trim();
        if (!combined) return;
        latestTranscriptRef.current = combined;
        setVoiceTranscript(combined);

        // Reset 1.8s silence timer every time new speech arrives
        clearSilenceTimer();
        silenceTimerRef.current = window.setTimeout(() => {
          triggerSilenceAutoPlace();
        }, VOICE_SILENCE_MS);
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech') {
          onNotify(isUr ? 'کوئی آواز سنائی نہیں دی، دوبارہ بولیں' : 'No speech heard, try again', 'error');
        } else if (event.error === 'not-allowed') {
          cancelledVoiceRef.current = true;
          clearSilenceTimer();
          setIsListening(false);
          onNotify(
            isUr ? 'مائیکروفون کی اجازت دیں' : 'Please allow microphone permission',
            'error'
          );
        } else if (event.error !== 'aborted') {
          onNotify(isUr ? 'آواز نہیں سمجھی جا سکی' : 'Voice recognition error', 'error');
        }
      };

      recognition.onend = () => {
        clearSilenceTimer();
        setIsListening(false);
        const text = latestTranscriptRef.current.trim();
        if (!cancelledVoiceRef.current && !didTriggerAutoParseRef.current && text) {
          didTriggerAutoParseRef.current = true;
          latestTranscriptRef.current = '';
          void autoParseAndPlaceVoiceOrder(text);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      clearSilenceTimer();
      setIsListening(false);
      onNotify(
        isUr ? 'مائیکروفون شروع نہ ہو سکا' : 'Could not start microphone',
        'error'
      );
    }
  };

  const handlePasteWhatsAppOrder = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = (await navigator.clipboard.readText()).trim();
        if (text) {
          const ok = applyParsedOrder(text, isUr ? 'واٹس ایپ آرڈر' : 'WhatsApp Order');
          if (ok) return;
          setPasteText(text);
          setShowPasteModal(true);
          return;
        }
      }
    } catch {
      // Clipboard blocked or unsupported — open quick paste box
    }
    setPasteText('');
    setShowPasteModal(true);
  };

  const handleAddToCart = () => {
    if (computed.totalGrams <= 0 || computed.totalAmount <= 0) {
      onNotify(b.invalidWeightErr, 'error');
      return;
    }
    setCartItems((prev) => [
      ...prev,
      {
        category,
        weightGrams: computed.totalGrams,
        ratePerKg,
        totalAmount: computed.totalAmount,
      },
    ]);
    const itemLabel = getMeatLabel(category, customItems).short;
    onNotify(
      isUr
        ? `${itemLabel.ur} بل لسٹ میں شامل ہو گیا`
        : `${itemLabel.en} added to bill`,
      'success'
    );
  };

  const handleRemoveCartItem = (index: number) => {
    setCartItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuickAddCustomer = async () => {
    if (!newCustName.trim()) {
      onNotify(b.needNameErr, 'error');
      return;
    }
    setAddingCust(true);
    try {
      const created = await onQuickAddCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
      });
      onSaveDirectoryContact({ name: created.name, phone: created.phone });
      setSelectedCustomerId(created.id);
      setCashCustName(created.name);
      setCashCustPhone(created.phone);
      setNewCustName('');
      setNewCustPhone('');
      setShowAddCust(false);
      onNotify(b.custAdded, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : b.custAddErr, 'error');
    } finally {
      setAddingCust(false);
    }
  };

  const handleSave = async () => {
    if (activeItems.length === 0 || netTotal <= 0) {
      onNotify(b.invalidWeightErr, 'error');
      return;
    }

    const typedName = cashCustName.trim();
    const typedPhone = cashCustPhone.trim();

    if (paymentMethod === 'credit' && !selectedCustomer && !typedName) {
      onNotify(b.needCustomerErr, 'error');
      return;
    }

    setSaving(true);
    try {
      // If Udhaar bill uses a directory-only contact (or freshly typed name), create/link them seamlessly
      let linkedCustomer = selectedCustomer;
      if (paymentMethod === 'credit' && !linkedCustomer && typedName) {
        linkedCustomer = await onQuickAddCustomer({
          name: typedName,
          phone: typedPhone,
        });
        setSelectedCustomerId(linkedCustomer.id);
      }

      const finalCustName =
        paymentMethod === 'credit'
          ? linkedCustomer!.name
          : typedName || (isUr ? 'نقد گاہک' : 'Walk-in Customer');
      const finalCustPhone =
        paymentMethod === 'credit'
          ? typedPhone || linkedCustomer!.phone
          : typedPhone;
      const prevBal =
        paymentMethod === 'credit' && linkedCustomer ? linkedCustomer.balance : 0;

      // Auto-save / update customer in permanent Customer Directory whenever a real name or phone is used
      if (
        (finalCustName &&
          finalCustName !== 'Walk-in Customer' &&
          finalCustName !== 'نقد گاہک') ||
        finalCustPhone
      ) {
        onSaveDirectoryContact({
          name: finalCustName,
          phone: finalCustPhone,
        });
      }

      // Distribute discount proportionally across items so Firestore sales math stays exact
      let remainingDiscount = discountAmount;
      const savedBills: Bill[] = [];
      for (let i = 0; i < activeItems.length; i += 1) {
        const line = activeItems[i];
        const share =
          i === activeItems.length - 1
            ? remainingDiscount
            : Math.min(
                remainingDiscount,
                grossTotal > 0 ? Math.round((line.totalAmount / grossTotal) * discountAmount) : 0
              );
        remainingDiscount -= share;
        const discountedTotal = Math.max(1, line.totalAmount - share);

        const saved = await onSaveBill({
          category: line.category,
          weightGrams: line.weightGrams,
          ratePerKg: line.ratePerKg,
          totalAmount: discountedTotal,
          paymentMethod,
          customerId: linkedCustomer?.id,
          customerName: linkedCustomer?.name || typedName || undefined,
          note: note.trim(),
        });
        savedBills.push(saved);
      }

      setSavedBundle({
        bill: savedBills[0],
        items: [...activeItems],
        discount: discountAmount,
        customerName: finalCustName,
        customerPhone: finalCustPhone,
        paymentMethod,
        previousBalance: prevBal,
        generatedAt: new Date(),
      });
      setAutoPlacedOrder(null);
      setNote('');
      onNotify(b.billSaved, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : b.billErr, 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetForNext = () => {
    setSavedBundle(null);
    setAutoPlacedOrder(null);
    setVoiceTranscript('');
    setCartItems([]);
    setDiscountInput('0');
    setKgInput('1');
    setGramInput('0');
    setAmountInput('1000');
    setPaymentMethod('cash');
    setSelectedCustomerId('');
    setCashCustName('');
    setCashCustPhone('');
    setDropdownOpen(false);
    setNote('');
  };

  const receiptText = savedBundle
    ? buildLocalizedReceiptText(savedBundle.bill, shopName, lang, customItems)
    : '';
  const receiptWaHref = savedBundle
    ? `${buildWhatsAppChatUrl(savedBundle.customerPhone)}?text=${encodeURIComponent(receiptText)}`
    : '#';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1A1D08] sm:text-2xl">{b.title}</h2>
          <p className="mt-0.5 text-sm text-[#52563E]">{b.subtitle}</p>
        </div>
      </div>

      {/* Smart Automation Bar: Hands-Free Auto-Bilingual Voice-to-Bill & Paste WhatsApp Order */}
      <section
        aria-label={isUr ? 'سمارٹ بلنگ ٹولز' : 'Smart billing automation'}
        className="space-y-3 rounded-3xl border border-[#D4AF37]/50 bg-[#FAF5E0]/60 p-3 sm:p-4"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          {/* Single Unified Auto-Bilingual Microphone Button */}
          <button
            type="button"
            disabled={isParsingVoice}
            onClick={handleToggleVoice}
            className={`flex min-h-[58px] items-center justify-center gap-3 rounded-2xl px-4 py-3 text-base font-extrabold shadow-sm transition-all active:scale-[0.98] disabled:opacity-75 sm:col-span-7 ${
              isListening
                ? 'bg-[#B91C1C] text-white ring-4 ring-[#B91C1C]/25'
                : 'bg-[#373E02] text-[#D4AF37] hover:bg-[#2A3002]'
            }`}
          >
            {isParsingVoice ? (
              <>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                <span>{isUr ? 'آرڈر درج کیا جا رہا ہے...' : 'Placing order...'}</span>
              </>
            ) : isListening ? (
              <>
                <Mic className="h-6 w-6 shrink-0 animate-pulse" />
                <span>{isUr ? 'سن رہا ہے... (روک کر خاموش ہوں)' : 'Listening... (pause to place)'}</span>
              </>
            ) : (
              <>
                <Mic className="h-6 w-6 shrink-0" />
                <span>{isUr ? 'بول کر بل بنائیں' : 'Voice-to-Bill'}</span>
              </>
            )}
          </button>

          {/* Paste WhatsApp Order Button */}
          <button
            type="button"
            onClick={handlePasteWhatsAppOrder}
            className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border-2 border-[#373E02]/30 bg-white px-4 py-3 text-sm font-bold text-[#373E02] transition-colors hover:border-[#373E02] hover:bg-[#F3F4EA] active:scale-[0.98] sm:col-span-5"
          >
            <ClipboardPaste className="h-5 w-5 shrink-0" />
            <span>{isUr ? 'واٹس ایپ آرڈر پیسٹ کریں' : 'Paste WhatsApp Order'}</span>
          </button>
        </div>

        {/* Live Audio Waveform & Auto-Silence Transcript Box while Listening */}
        {isListening && (
          <div className="overflow-hidden rounded-2xl border-2 border-[#B91C1C]/40 bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#B91C1C]">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#B91C1C]" />
                <span>
                  {isUr
                    ? 'بولیں — خاموش ہونے پر آرڈر خودکار درج ہو جائے گا'
                    : 'Speak now — order auto-places after 1.8s pause'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex h-6 items-center gap-1" aria-hidden="true">
                  {waveformLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-[#B91C1C] transition-all duration-150"
                      style={{ height: `${Math.max(20, lvl)}%` }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCancelVoice}
                  aria-label={isUr ? 'منسوخ' : 'Cancel'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E4D8] text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 min-h-[52px] rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] p-3 text-sm font-semibold text-[#1A1D08]">
              {voiceTranscript || (
                <span className="font-normal text-[#52563E]">
                  {isUr
                    ? 'مثال: "شاہد بھائی کا آدھا پاؤ بون لیس" یا "ڈیڑھ پاؤ قیمہ اور 2 کلو چکن عمران کو دینا"...'
                    : 'Try: "Shahid bhai ka aadha paav boneless" or "dedh pao qeema Imran ke liye"...'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Hint (when idle & no confirmation banner) */}
        {!isListening && !autoPlacedOrder && (
          <div className="flex items-center gap-1.5 px-1 text-xs text-[#52563E]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#8A6D14]" />
            <span>
              {voiceTranscript
                ? `${isUr ? 'سنا گیا: ' : 'Heard: '}"${voiceTranscript}"`
                : isUr
                ? 'اردو یا انگلش ملا کر بولیں — مثال: "شاہد بھائی کا آدھا پاؤ بون لیس"'
                : 'Speak mixed Urdu or English — e.g. "Shahid bhai ka aadha paav boneless"'}
            </span>
          </div>
        )}

        {/* Auto-Placed Voice Order Confirmation Banner (with quick Edit & View Receipt) */}
        {autoPlacedOrder && (
          <div
            role="status"
            aria-live="polite"
            className="overflow-hidden rounded-2xl border-2 border-[#373E02] bg-white shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#373E02] px-4 py-2.5 text-white">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#D4AF37] sm:text-sm">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  {isUr ? 'آرڈر درج ہو گیا!' : 'Order Placed!'}
                </span>
              </div>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-[#F5E7B2]">
                {autoPlacedOrder.source === 'gemini'
                  ? isUr
                    ? 'اسمارٹ AI'
                    : 'Smart AI'
                  : isUr
                  ? 'آف لائن پارسر'
                  : 'Offline Parser'}
              </span>
            </div>

            <div className="space-y-3 p-3.5 sm:p-4">
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-[#1A1D08] sm:text-base">
                  {autoPlacedOrder.itemsSummary} — {autoPlacedOrder.customerLabel}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#52563E]">
                  <span
                    className={`rounded-md px-2 py-0.5 font-bold ${
                      autoPlacedOrder.bundle.paymentMethod === 'credit'
                        ? 'bg-[#FEF2F2] text-[#B91C1C]'
                        : 'bg-[#F3F4EA] text-[#373E02]'
                    }`}
                  >
                    {autoPlacedOrder.bundle.paymentMethod === 'credit'
                      ? isUr
                        ? 'ادھار'
                        : 'Udhaar'
                      : isUr
                      ? 'نقد'
                      : 'Cash'}
                  </span>
                  <span className="font-num font-extrabold text-[#373E02]">
                    Rs.{' '}
                    {formatPKR(
                      autoPlacedOrder.bundle.items.reduce(
                        (s, item) => s + safePositive(item.totalAmount, 0),
                        0
                      )
                    )}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF5E0]/70 px-3 py-2 text-xs text-[#52563E]">
                <span className="font-bold text-[#373E02]">
                  {isUr ? 'سنا گیا: ' : 'Heard: '}
                </span>
                “{autoPlacedOrder.transcript}”
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <button
                  type="button"
                  onClick={() => setSavedBundle(autoPlacedOrder.bundle)}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#373E02] px-4 text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002] sm:col-span-5"
                >
                  <Receipt className="h-4 w-4 shrink-0" />
                  <span>{isUr ? 'پرچی دیکھیں' : 'View Receipt'}</span>
                </button>
                <button
                  type="button"
                  disabled={isUndoingAutoOrder}
                  onClick={handleEditAutoPlacedOrder}
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#373E02]/30 bg-white px-3 text-sm font-bold text-[#373E02] hover:bg-[#F3F4EA] disabled:opacity-60 sm:col-span-4"
                >
                  <Pencil className="h-4 w-4 shrink-0" />
                  <span>
                    {isUndoingAutoOrder
                      ? isUr
                        ? 'کھول رہا ہے...'
                        : 'Opening...'
                      : isUr
                      ? 'ترمیم / Edit'
                      : 'Edit'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={resetForNext}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3 text-xs font-bold text-[#52563E] hover:bg-[#E2E4D8] sm:col-span-3"
                >
                  {isUr ? 'نیا بل' : 'Next Bill'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Compact 3-Column Chicken Specialty Tile Grid */}
      <section aria-label={b.meatLabel}>
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          {visibleItems.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`relative flex min-h-[96px] flex-col items-center justify-center rounded-2xl border-2 px-1.5 py-2.5 text-center transition-all active:scale-[0.97] sm:min-h-[104px] sm:px-2.5 ${
                  active
                    ? 'border-[#D4AF37] bg-[#373E02] text-white shadow-sm'
                    : 'border-[#E2E4D8] bg-white text-[#1A1D08] hover:border-[#373E02]/45 hover:bg-[#FAF5E0]/40'
                }`}
              >
                {active && (
                  <span className="absolute end-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D4AF37] text-[#373E02]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
                <div
                  className={`mb-1 flex h-8 w-8 items-center justify-center rounded-xl ${
                    active ? 'bg-white/10' : 'bg-[#F3F4EA]'
                  }`}
                >
                  <MeatIcon category={item.id} active={active} className="h-6 w-6" />
                </div>
                <div
                  className={`w-full truncate text-[11px] font-extrabold leading-tight sm:text-xs ${
                    active ? 'text-white' : 'text-[#1A1D08]'
                  }`}
                >
                  {item.nameEn}
                </div>
                <div
                  dir="rtl"
                  className={`w-full truncate font-sans text-[10px] font-semibold leading-snug sm:text-[11px] ${
                    active ? 'text-[#F5E7B2]' : 'text-[#52563E]'
                  }`}
                >
                  {item.nameUr}
                </div>
                <div
                  className={`font-num mt-0.5 text-[11px] font-extrabold leading-tight sm:text-xs ${
                    active ? 'text-[#D4AF37]' : 'text-[#373E02]'
                  }`}
                >
                  Rs. {formatPKR(item.rate)}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Dual-Mode Calculator */}
        <section className="rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6 lg:col-span-7">
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F7F7F2] p-1.5">
            <button
              type="button"
              onClick={() => setCalcMode('weight')}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
                calcMode === 'weight'
                  ? 'bg-[#373E02] text-white'
                  : 'text-[#52563E] hover:text-[#1A1D08]'
              }`}
            >
              <Scale className="h-4 w-4 shrink-0" />
              {b.byWeight}
            </button>
            <button
              type="button"
              onClick={() => setCalcMode('amount')}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
                calcMode === 'amount'
                  ? 'bg-[#373E02] text-white'
                  : 'text-[#52563E] hover:text-[#1A1D08]'
              }`}
            >
              <Banknote className="h-4 w-4 shrink-0" />
              {b.byAmount}
            </button>
          </div>

          {calcMode === 'weight' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[#1A1D08]">
                    {b.kgLabel}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={500}
                    step="0.5"
                    value={kgInput}
                    onChange={(e) => setKgInput(e.target.value)}
                    placeholder="0"
                    className="font-num min-h-[56px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-2xl font-bold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[#1A1D08]">
                    {b.gramLabel}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={999}
                    step="50"
                    value={gramInput}
                    onChange={(e) => setGramInput(e.target.value)}
                    placeholder="0"
                    className="font-num min-h-[56px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-2xl font-bold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {WEIGHT_PRESETS.map((grams) => {
                  const selected = computed.totalGrams === grams;
                  return (
                    <button
                      key={grams}
                      type="button"
                      onClick={() => {
                        setKgInput(String(Math.floor(grams / 1000)));
                        setGramInput(String(grams % 1000));
                      }}
                      className={`min-h-[46px] whitespace-nowrap rounded-xl border px-2 text-sm font-semibold transition-colors active:scale-95 ${
                        selected
                          ? 'border-[#373E02] bg-[#F3F4EA] text-[#373E02]'
                          : 'border-[#E2E4D8] bg-white text-[#1A1D08] hover:bg-[#F7F7F2]'
                      }`}
                    >
                      {formatWeight(grams, lang)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[#1A1D08]">
                  {b.amountLabel}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={5000000}
                  step="50"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={b.amountPlaceholder}
                  className="font-num min-h-[60px] w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-3xl font-bold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                {AMOUNT_PRESETS.map((amt) => {
                  const selected = Number(amountInput) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(String(amt))}
                      className={`min-h-[46px] whitespace-nowrap rounded-xl border px-2 text-sm font-semibold transition-colors active:scale-95 ${
                        selected
                          ? 'border-[#373E02] bg-[#F3F4EA] text-[#373E02]'
                          : 'border-[#E2E4D8] bg-white text-[#1A1D08] hover:bg-[#F7F7F2]'
                      }`}
                    >
                      <span className="font-num">{formatPKR(amt)}</span> {t.currency}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Current Item Readout + Add to Multi-Item Bill */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F3F4EA] p-4">
            <div>
              <div className="text-xs font-medium text-[#373E02]">
                {getMeatLabel(category, customItems).name[lang]} · {t.perKg}{' '}
                <span className="font-num">{formatPKR(ratePerKg)}</span>
              </div>
              <div className="mt-0.5 text-base font-bold text-[#1A1D08]">
                {b.weightReadout} {formatWeight(computed.totalGrams, lang)}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-end">
                <div className="text-[11px] font-medium text-[#52563E]">
                  {isUr ? 'آئٹم رقم' : 'Item Total'}
                </div>
                <div className="font-num text-2xl font-bold text-[#373E02]">
                  Rs. {formatPKR(computed.totalAmount)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={computed.totalGrams <= 0 || computed.totalAmount <= 0}
                className="inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#373E02] px-3.5 text-xs font-bold text-[#F5E7B2] transition-colors hover:bg-[#2a2f02] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {isUr ? 'بل میں شامل کریں' : 'Add Item'}
              </button>
            </div>
          </div>

          {/* Multi-Item List */}
          {cartItems.length > 0 && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2]">
              <div className="flex items-center justify-between border-b border-[#E2E4D8] px-4 py-2.5 text-xs font-bold text-[#1A1D08]">
                <span>
                  {isUr ? 'شامل شدہ آئٹمز' : 'Added Bill Items'} ({cartItems.length})
                </span>
                <button
                  type="button"
                  onClick={() => setCartItems([])}
                  className="text-[#B91C1C] hover:underline"
                >
                  {isUr ? 'سب صاف کریں' : 'Clear all'}
                </button>
              </div>
              <div className="divide-y divide-[#E2E4D8]">
                {cartItems.map((item, idx) => (
                  <div
                    key={`${item.category}-${idx}`}
                    className="flex items-center justify-between gap-2 bg-white px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#1A1D08]">
                        {getMeatLabel(item.category, customItems).short[lang]}
                      </div>
                      <div className="text-xs text-[#52563E]">
                        {formatWeight(item.weightGrams, lang)} ×{' '}
                        <span className="font-num">{formatPKR(item.ratePerKg)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-num font-bold text-[#1A1D08]">
                        Rs. {formatPKR(item.totalAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCartItem(idx)}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#52563E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        aria-label={isUr ? 'ہٹائیں' : 'Remove'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Payment Method, Customer Info, Discount & Save Bill */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6 lg:col-span-5">
          <div className="space-y-4">
            <div>
              <h3 className="mb-2.5 text-base font-bold text-[#1A1D08]">{b.paymentTitle}</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-base font-bold transition-all active:scale-[0.98] ${
                    paymentMethod === 'cash'
                      ? 'border-[#373E02] bg-[#F3F4EA] text-[#373E02]'
                      : 'border-[#E2E4D8] bg-white text-[#52563E]'
                  }`}
                >
                  <Banknote className="h-5 w-5 shrink-0" />
                  <span>{b.cashBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('credit')}
                  className={`flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-base font-bold transition-all active:scale-[0.98] ${
                    paymentMethod === 'credit'
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#E2E4D8] bg-white text-[#52563E]'
                  }`}
                >
                  <BookOpenCheck className="h-5 w-5 shrink-0" />
                  <span>{b.creditBtn}</span>
                </button>
              </div>
            </div>

            {/* Smart Customer Auto-Complete (Cash & Udhaar) */}
            <div
              className={`space-y-2.5 rounded-2xl border p-3.5 ${
                paymentMethod === 'credit'
                  ? 'border-[#B91C1C]/25 bg-[#FEF2F2]/60'
                  : 'border-[#E2E4D8] bg-[#F7F7F2]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1A1D08]">
                  {paymentMethod === 'credit'
                    ? isUr
                      ? 'ادھار گاہک تلاش / منتخب کریں'
                      : 'Search / Select Udhaar Customer'
                    : isUr
                    ? 'گاہک تلاش / نام (اختیاری)'
                    : 'Customer Name & Search (Optional)'}
                </span>
                {paymentMethod === 'credit' && (
                  <button
                    type="button"
                    onClick={() => setShowAddCust((v) => !v)}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#373E02] hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {showAddCust ? b.closeBtn : b.newCustBtn}
                  </button>
                )}
              </div>

              {paymentMethod === 'credit' && showAddCust ? (
                <div className="space-y-2.5 rounded-xl border border-[#E2E4D8] bg-white p-3">
                  <input
                    type="text"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder={b.custNamePh}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E4D8] px-3 text-sm focus:border-[#373E02] focus:outline-none"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="03001234567"
                    className="font-num min-h-[44px] w-full rounded-xl border border-[#E2E4D8] px-3 text-start text-sm focus:border-[#373E02] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddCustomer}
                    disabled={addingCust}
                    className="min-h-[44px] w-full rounded-xl bg-[#373E02] text-sm font-bold text-white hover:bg-[#2A3002] disabled:opacity-60"
                  >
                    {addingCust ? b.addingCust : b.saveCustBtn}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {/* Auto-Complete Customer Name Field */}
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52563E]" />
                    <input
                      type="text"
                      maxLength={80}
                      value={cashCustName}
                      onFocus={() => {
                        if (dropdownBlurTimer.current) {
                          window.clearTimeout(dropdownBlurTimer.current);
                          dropdownBlurTimer.current = null;
                        }
                        setDropdownOpen(true);
                      }}
                      onBlur={() => {
                        dropdownBlurTimer.current = window.setTimeout(() => {
                          setDropdownOpen(false);
                        }, 180);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCashCustName(val);
                        setSelectedCustomerId('');
                        setDropdownOpen(true);
                      }}
                      placeholder={
                        isUr
                          ? 'نام یا 1–2 حروف لکھیں (مثلاً: Sha / علی)...'
                          : 'Tap or type 1–2 letters (e.g. Sha, Ali)...'
                      }
                      aria-label={isUr ? 'گاہک کا نام' : 'Customer Name'}
                      aria-autocomplete="list"
                      aria-expanded={dropdownOpen && filteredSuggestions.length > 0}
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-white pe-9 ps-9 text-sm font-semibold text-[#1A1D08] placeholder:font-normal placeholder:text-[#52563E]/70 focus:border-[#373E02] focus:outline-none"
                    />
                    {cashCustName && (
                      <button
                        type="button"
                        onClick={() => {
                          setCashCustName('');
                          setCashCustPhone('');
                          setSelectedCustomerId('');
                        }}
                        aria-label={isUr ? 'صاف کریں' : 'Clear'}
                        className="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#52563E] hover:bg-[#F7F7F2]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}

                    {/* Matching Saved Customers Dropdown */}
                    {dropdownOpen && filteredSuggestions.length > 0 && (
                      <div
                        role="listbox"
                        className="absolute inset-x-0 top-[calc(100%+4px)] z-30 max-h-60 overflow-y-auto rounded-2xl border border-[#D4AF37]/60 bg-white shadow-xl"
                      >
                        {filteredSuggestions.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            role="option"
                            aria-selected={
                              Boolean(selectedCustomerId && selectedCustomerId === item.firestoreId)
                            }
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestion(item);
                            }}
                            onClick={() => handleSelectSuggestion(item)}
                            className="flex w-full items-center justify-between gap-2 border-b border-[#E2E4D8] px-3.5 py-2.5 text-start transition-colors last:border-b-0 hover:bg-[#FAF5E0]/70 active:bg-[#FAF5E0]"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[#1A1D08]">
                                {item.name}
                              </div>
                              <div className="font-num mt-0.5 text-xs text-[#52563E]">
                                {item.phone || (isUr ? 'نمبر درج نہیں' : 'No phone')}
                              </div>
                            </div>
                            <div className="shrink-0 text-end">
                              {item.balance > 0 ? (
                                <span className="inline-block rounded-lg bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                                  <span className="font-num">Rs. {formatPKR(item.balance)}</span>
                                </span>
                              ) : (
                                <span className="inline-block rounded-lg bg-[#F3F4EA] px-2 py-0.5 text-[10px] font-bold text-[#373E02]">
                                  {item.source === 'udhaar'
                                    ? isUr
                                      ? 'حساب صاف'
                                      : 'Clear'
                                    : isUr
                                    ? 'محفوظ'
                                    : 'Saved'}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Linked Customer Phone Field */}
                  <div className="sm:col-span-2">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#52563E]">
                      <span>{isUr ? 'واٹس ایپ / موبائل نمبر' : 'WhatsApp / Mobile Number'}</span>
                      {selectedCustomer && selectedCustomer.balance > 0 && (
                        <span className="font-bold text-[#B91C1C]">
                          {isUr ? 'سابقہ ادھار: ' : 'Pending Udhaar: '}
                          <span className="font-num">Rs. {formatPKR(selectedCustomer.balance)}</span>
                        </span>
                      )}
                    </div>
                    <input
                      type="tel"
                      dir="ltr"
                      maxLength={25}
                      value={cashCustPhone}
                      onChange={(e) => setCashCustPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="font-num min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-white px-3 text-start text-sm font-semibold focus:border-[#373E02] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Discount & Gross/Net Preview */}
            <div className="space-y-2 rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#52563E]">{isUr ? 'کل رقم (Gross Total)' : 'Gross Total'}</span>
                <span className="font-num font-bold text-[#1A1D08]">
                  Rs. {formatPKR(grossTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#52563E]">{isUr ? 'رعایت (Discount)' : 'Discount (Rs)'}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={grossTotal}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="font-num min-h-[40px] w-28 rounded-xl border border-[#E2E4D8] bg-white px-3 text-end text-sm font-bold text-[#1A1D08] focus:border-[#373E02] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between border-t border-[#E2E4D8] pt-2 text-base font-bold">
                <span className="text-[#1A1D08]">{isUr ? 'واجب الادا (NET)' : 'NET TOTAL'}</span>
                <span className="font-num text-xl text-[#373E02]">
                  Rs. {formatPKR(netTotal)}
                </span>
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#52563E]">{b.noteLabel}</span>
              <input
                type="text"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={b.notePh}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || activeItems.length === 0 || netTotal <= 0}
            className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-6 py-4 text-lg font-bold text-white transition-all hover:bg-[#2A3002] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-6 w-6 shrink-0" />
            <span>
              {saving
                ? b.savingBill
                : `${b.saveBill} · Rs. ${formatPKR(netTotal)}`}
            </span>
          </button>
        </section>
      </div>

      {/* Quick Paste WhatsApp Order Modal */}
      {showPasteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#1A1D08]">
                <ClipboardPaste className="h-5 w-5 text-[#373E02]" />
                <span>{isUr ? 'واٹس ایپ آرڈر پیسٹ کریں' : 'Paste WhatsApp Order'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#52563E] hover:bg-[#F7F7F2]"
                aria-label={isUr ? 'بند کریں' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-2.5 text-xs text-[#52563E]">
              {isUr
                ? 'گاہک کا واٹس ایپ میسج یہاں پیسٹ کریں — تمام آئٹمز خودکار بل میں شامل ہو جائیں گے۔'
                : 'Paste the customer message below. All meat items and weights will be added automatically with today’s rates.'}
            </p>
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Chicken 2kg, Boneless 1.5kg, Qeema 500g\nShahid Bhai - Udhaar'}
              className="w-full rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!pasteText.trim()) return;
                const ok = applyParsedOrder(pasteText, isUr ? 'واٹس ایپ آرڈر' : 'WhatsApp Order');
                if (ok) {
                  setPasteText('');
                  setShowPasteModal(false);
                }
              }}
              className="mt-3 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-sm font-bold text-[#D4AF37] hover:bg-[#2A3002]"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isUr ? 'بل میں شامل کریں' : 'Parse & Add to Bill'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Digital BCB Parchi Receipt Share Modal */}
      {savedBundle && (
        <ReceiptShareModal
          lang={lang}
          settings={receiptSettings}
          mode="bill"
          bill={savedBundle.bill}
          items={savedBundle.items}
          discount={savedBundle.discount}
          customerName={savedBundle.customerName}
          customerPhone={savedBundle.customerPhone}
          paymentMethod={savedBundle.paymentMethod}
          previousBalance={savedBundle.previousBalance}
          generatedAt={savedBundle.generatedAt}
          waTextUrl={receiptWaHref}
          copyText={receiptText}
          primaryCloseLabel={b.nextBill}
          onClose={resetForNext}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
