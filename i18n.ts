import type {
  Bill,
  Customer,
  ExpenseCategory,
  MeatCategory,
  WastageReason,
} from '../types';
import { formatPKR, getTodayDateKey } from '../types';
import type { CustomChickenItem } from './receiptSettings';

import { safeGetRaw, safeSetRaw } from './safeStorage';

export type Lang = 'ur' | 'en';

const STORAGE_KEY = 'halal_gosht_lang';

export function getInitialLang(): Lang {
  const saved = safeGetRaw(STORAGE_KEY);
  return saved === 'en' ? 'en' : 'ur';
}

export function saveLang(lang: Lang): void {
  safeSetRaw(STORAGE_KEY, lang === 'en' ? 'en' : 'ur');
}

export function applyDocumentLang(lang: Lang): void {
  const dir = lang === 'ur' ? 'rtl' : 'ltr';
  document.documentElement.dir = dir;
  document.documentElement.lang = lang;
  document.title = 'BCB Shop Manager';
}

export const MEAT_LABELS: Record<
  MeatCategory,
  { name: Record<Lang, string>; short: Record<Lang, string>; desc: Record<Lang, string> }
> = {
  chicken: {
    name: { ur: 'چکن (مکس)', en: 'Chicken (Mix)' },
    short: { ur: 'چکن (مکس)', en: 'Chicken (Mix)' },
    desc: { ur: 'مکمل تازہ سالن کٹ', en: 'Whole dressed / curry cut' },
  },
  boneless: {
    name: { ur: 'بون لیس', en: 'Boneless' },
    short: { ur: 'بون لیس', en: 'Boneless' },
    desc: { ur: 'بغیر ہڈی صاف گوشت', en: 'Clean boneless fillet' },
  },
  chest: {
    name: { ur: 'سینہ', en: 'Chest (Seena)' },
    short: { ur: 'سینہ', en: 'Chest (Seena)' },
    desc: { ur: 'تازہ سینہ پیس کٹ', en: 'Fresh chicken breast cut' },
  },
  leg: {
    name: { ur: 'لیگ پیس', en: 'Leg Piece' },
    short: { ur: 'لیگ پیس', en: 'Leg Piece' },
    desc: { ur: 'تازہ ٹانگ / ران پیس', en: 'Drumstick / leg piece' },
  },
  wings: {
    name: { ur: 'ونگز', en: 'Wings' },
    short: { ur: 'ونگز', en: 'Wings' },
    desc: { ur: 'تازہ چکن ونگز (پر)', en: 'Fresh chicken wings' },
  },
  qeema: {
    name: { ur: 'چکن قیمہ', en: 'Chicken Qeema' },
    short: { ur: 'چکن قیمہ', en: 'Chicken Qeema' },
    desc: { ur: 'باریک مشین کا قیمہ', en: 'Fresh minced chicken' },
  },
  kaleji_pota: {
    name: { ur: 'کلیجی پوٹا', en: 'Kaleji Pota' },
    short: { ur: 'کلیجی پوٹا', en: 'Kaleji Pota' },
    desc: { ur: 'تازہ کلیجی اور پوٹا', en: 'Fresh liver & gizzard' },
  },
  live_chicken: {
    name: { ur: 'زندہ مرغی', en: 'Live Chicken' },
    short: { ur: 'زندہ مرغی', en: 'Live Chicken' },
    desc: { ur: 'تازہ زندہ برائلر وزن', en: 'Live broiler weight' },
  },
  desi_murgi: {
    name: { ur: 'دیسی مرغی', en: 'Desi Murgi' },
    short: { ur: 'دیسی مرغی', en: 'Desi Murgi' },
    desc: { ur: 'خالص دیسی مرغی', en: 'Pure desi rooster / hen' },
  },
};

export function getMeatLabel(
  category: MeatCategory | string,
  customItems?: CustomChickenItem[]
): { name: Record<Lang, string>; short: Record<Lang, string>; desc: Record<Lang, string> } {
  if (category in MEAT_LABELS) {
    return MEAT_LABELS[category as MeatCategory];
  }
  if (customItems && customItems.length > 0) {
    const custom = customItems.find((item) => item.id === category);
    if (custom) {
      return {
        name: { ur: custom.nameUr || custom.nameEn, en: custom.nameEn || custom.nameUr },
        short: { ur: custom.nameUr || custom.nameEn, en: custom.nameEn || custom.nameUr },
        desc: { ur: 'اپنا آئٹم', en: 'Custom item' },
      };
    }
  }
  if (category === 'beef') {
    return {
      name: { ur: 'بیف (بڑا گوشت)', en: 'Beef' },
      short: { ur: 'بیف', en: 'Beef' },
      desc: { ur: 'پرانا ریکارڈ', en: 'Legacy record' },
    };
  }
  return MEAT_LABELS.chicken;
}

export const WASTAGE_LABELS: Record<WastageReason, Record<Lang, string>> = {
  cleaning: { ur: 'صفائی و چربی', en: 'Safai & Fat' },
  bones: { ur: 'ہڈی و چھانٹ', en: 'Bones & Trim' },
  skin: { ur: 'کھال و پر', en: 'Skin & Feathers' },
  spoilage: { ur: 'خراب گوشت', en: 'Spoiled Meat' },
  other: { ur: 'دیگر ضیاع', en: 'Other Wastage' },
};

export const EXPENSE_LABELS: Record<
  ExpenseCategory,
  { label: Record<Lang, string>; defaultTitle: Record<Lang, string> }
> = {
  ice: {
    label: { ur: 'برف', en: 'Ice' },
    defaultTitle: { ur: 'برف کی سلی', en: 'Ice block' },
  },
  bags: {
    label: { ur: 'شاپنگ بیگ', en: 'Shopper Bags' },
    defaultTitle: { ur: 'شاپر اور پیکنگ بیگ', en: 'Shopper & packing bags' },
  },
  electricity: {
    label: { ur: 'بجلی', en: 'Bijli' },
    defaultTitle: { ur: 'بجلی بل / جنریٹر', en: 'Bijli bill / generator' },
  },
  wages: {
    label: { ur: 'تنخواہ / مزدوری', en: 'Staff Wages' },
    defaultTitle: { ur: 'ملازم کی دیہاڑی', en: 'Staff daily wage' },
  },
  rent: {
    label: { ur: 'کرایہ', en: 'Shop Rent' },
    defaultTitle: { ur: 'دکان کرایہ', en: 'Shop rent' },
  },
  other: {
    label: { ur: 'دیگر خرچہ', en: 'Other' },
    defaultTitle: { ur: 'متفرق خرچہ', en: 'Other shop kharcha' },
  },
};

const AUTO_NOTE_TRANSLATIONS: Record<string, string> = {
  'نقد فروخت': 'Cash sale',
  'سابقہ بقایا کھاتہ': 'Old Udhaar balance',
  'نقد وصولی': 'Cash received',
  'صبح کا آرڈر': 'Morning order',
  'صبح کی تازہ گاڑی': 'Fresh morning delivery',
  'صفائی کے دوران چربی اور پر': 'Fat & feathers from safai',
  'صبح کی دو سلیاں': 'Two ice blocks',
  'درمیانے شاپر': 'Medium shopper bags',
};

export function localizeNote(note: string, lang: Lang): string {
  if (!note) return '';
  if (lang === 'ur') return note;
  if (AUTO_NOTE_TRANSLATIONS[note]) return AUTO_NOTE_TRANSLATIONS[note];
  if (note.startsWith('ادھار بل (')) {
    return note.replace('ادھار بل (', 'Udhaar Bill (');
  }
  return note;
}

export function formatWeight(grams: number, lang: Lang): string {
  const g = Math.max(0, Math.round(Number.isFinite(grams) ? grams : 0));
  if (g >= 1000) {
    const kg = Math.floor(g / 1000);
    const rem = g % 1000;
    if (rem === 0) return lang === 'ur' ? `${kg} کلو` : `${kg} kg`;
    return lang === 'ur' ? `${kg} کلو ${rem} گرام` : `${kg} kg ${rem} g`;
  }
  return lang === 'ur' ? `${g} گرام` : `${g} g`;
}

export function formatDisplayDate(dateKey: string | undefined, lang: Lang): string {
  const key = dateKey ?? getTodayDateKey();
  try {
    const d = new Date(`${key}T12:00:00`);
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(d);
  } catch {
    return key;
  }
}

export function formatTimeLabel(
  ts: { toDate?: () => Date } | null | undefined,
  lang: Lang
): string {
  if (!ts || typeof ts.toDate !== 'function') {
    return lang === 'ur' ? 'ابھی' : 'Just now';
  }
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

export function applyReminderTemplate(
  template: string,
  vars: { name: string; balance: string; shop: string }
): string {
  return template
    .replace(/\{name\}/gi, vars.name)
    .replace(/\{balance\}/gi, vars.balance)
    .replace(/\{shop\}/gi, vars.shop);
}

export function buildLocalizedReminderText(
  customer: Customer,
  shopName: string,
  lang: Lang,
  customTemplate?: string
): string {
  const vars = {
    name: customer.name,
    balance: formatPKR(customer.balance),
    shop: shopName,
  };
  if (customTemplate && customTemplate.trim()) {
    return applyReminderTemplate(customTemplate.trim(), vars);
  }
  if (lang === 'en') {
    return `Assalam-o-Alaikum ${vars.name} Bhai,\nGentle reminder from ${vars.shop}: Your Udhaar balance is Rs ${vars.balance}. Please pay when convenient. Shukriya!`;
  }
  return `السلام علیکم ${vars.name} صاحب،\n${vars.shop} کی جانب سے یاد دہانی: آپ کے ادھار کھاتے میں ${vars.balance} روپے بقایا ہیں۔ برائے مہربانی سہولت کے مطابق ادائیگی کر دیں۔ شکریہ!`;
}

export function buildLocalizedReminderUrl(
  customer: Customer,
  shopName: string,
  lang: Lang,
  customTemplate?: string
): string {
  const digits = customer.phone.replace(/[^0-9]/g, '');
  let phone = '';
  if (digits) {
    if (digits.startsWith('92')) phone = digits;
    else if (digits.startsWith('0092')) phone = digits.slice(2);
    else if (digits.startsWith('0') && digits.length >= 10) phone = `92${digits.slice(1)}`;
    else if (digits.length === 10 && digits.startsWith('3')) phone = `92${digits}`;
    else phone = digits;
  }
  const encoded = encodeURIComponent(
    buildLocalizedReminderText(customer, shopName, lang, customTemplate)
  );
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildLocalizedReceiptText(
  bill: Bill,
  shopName: string,
  lang: Lang,
  customItems?: CustomChickenItem[]
): string {
  const meat = getMeatLabel(bill.category, customItems).name[lang];
  if (lang === 'en') {
    const method = bill.paymentMethod === 'cash' ? 'Cash' : `Udhaar (${bill.customerName})`;
    return `${shopName}\nMeat Receipt\nItem: ${meat}\nWeight: ${formatWeight(bill.weightGrams, 'en')}\nRate: Rs ${formatPKR(bill.ratePerKg)}/kg\nTotal: Rs ${formatPKR(bill.totalAmount)}\nPayment: ${method}\nShukriya, come again!`;
  }
  const method = bill.paymentMethod === 'cash' ? 'نقد ادائیگی' : `ادھار (${bill.customerName})`;
  return `${shopName}\nرسید برائے گوشت\nقسم: ${meat}\nوزن: ${formatWeight(bill.weightGrams, 'ur')}\nریٹ: ${formatPKR(bill.ratePerKg)} روپے/کلو\nکل رقم: ${formatPKR(bill.totalAmount)} روپے\nادائیگی: ${method}\nشکریہ، دوبارہ تشریف لائیں!`;
}

export const UI_TEXT = {
  ur: {
    brand: 'BCB Shop Manager',
    brandSubtitle: 'THE BCB SHOP • Bismillah Chicken & Beef Shop',
    defaultShopName: 'THE BCB SHOP',
    currency: 'روپے',
    perKg: 'فی کلو',
    preparing: 'تیار ہو رہا ہے...',
    loadingShop: 'آپ کی دکان کا ڈیٹا لوڈ ہو رہا ہے...',
    nav: {
      dashboard: 'ڈیش بورڈ',
      billing: 'فوری بل',
      ledger: 'ادھار کھاتہ',
      stock: 'اسٹاک',
      settings: 'سیٹنگز',
      shopBtn: 'سیٹنگز',
    },
    auth: {
      kicker: 'پاکستانی گوشت فروشوں کا ڈیجیٹل رجسٹر',
      subtitle:
        'روزانہ کے ریٹ، تیز وزن سے قیمت کیلکولیٹر، گاہکوں کا ادھار کھاتہ، واٹس ایپ یاد دہانی اور منڈی خریداری کا سارا حساب ایک ہی صاف اور آسان اردو ایپ میں۔',
      f1Title: 'فوری بلنگ',
      f1Desc: 'وزن اور رقم دونوں سے',
      f2Title: 'ادھار کھاتہ',
      f2Desc: 'واٹس ایپ یاد دہانی',
      f3Title: 'اسٹاک و خرچہ',
      f3Desc: 'منڈی، ضیاع، منافع',
      signInBtn: 'گوگل سے لاگ ان کریں',
      signingIn: 'لاگ ان ہو رہا ہے...',
      signInErr: 'گوگل لاگ ان مکمل نہ ہو سکا۔ برائے مہربانی دوبارہ کوشش کریں۔',
      privacy: 'آپ کا کھاتہ اور گاہکوں کا ریکارڈ مکمل طور پر محفوظ اور صرف آپ تک محدود ہے۔',
      previewTitle: 'آج کے گوشت کے ریٹ (نمونہ)',
      previewUnit: 'فی کلو · روپے',
    },
    dashboard: {
      totalBills: 'کل بل:',
      pendingUdhaar: 'بقایا ادھار:',
      ratesTitle: 'آج کے گوشت کے ریٹ (فی کلو)',
      ratesSub: 'بلنگ میں یہی ریٹ خودکار لاگو ہوں گے',
      editRates: 'ریٹ تبدیل کریں',
      cancel: 'منسوخ کریں',
      saveRates: 'نئے ریٹ محفوظ کریں',
      savingRates: 'محفوظ ہو رہا ہے...',
      ratesSaved: 'آج کے ریٹ کامیابی سے محفوظ ہو گئے',
      ratesErr: 'ریٹ محفوظ نہ ہو سکے',
      salesTitle: 'آج کی کل فروخت',
      cash: 'نقد:',
      udhaar: 'ادھار:',
      expensesTitle: 'آج کے کل اخراجات',
      mandi: 'منڈی:',
      shop: 'دکان:',
      profitTitle: 'خالص منافع',
      wastageEst: 'ضیاع اندازہ:',
      newBillBtn: 'نیا بل بنائیں',
      ledgerBtn: 'ادھار کھاتہ',
      seedTitle: 'پہلی بار ایپ استعمال کر رہے ہیں؟',
      seedDesc: 'تمام اسکرینز کو فوری دیکھنے کے لیے چند پاکستانی نمونہ ریکارڈ شامل کریں۔',
      seedBtn: 'نمونہ ڈیٹا شامل کریں',
      seeding: 'شامل ہو رہا ہے...',
      seedSuccess: 'نمونہ ڈیٹا شامل کر دیا گیا',
      seedErr: 'ڈیٹا شامل کرنے میں خرابی آئی',
      recentBills: 'آج کے تازہ بل / سیلز ہسٹری',
      addBillShort: '+ نیا بل',
      noBills: 'آج ابھی تک کوئی بل نہیں بنا',
      noBillsHint: 'اوپر "نیا بل بنائیں" بٹن دبا کر پہلا بل درج کریں۔',
      noBillsForDate: 'اس تاریخ کا کوئی بل موجود نہیں',
      noBillsForDateHint: 'دوسری تاریخ منتخب کریں یا آج کے ریکارڈ پر واپس جائیں۔',
      prevDay: 'پچھلا دن',
      nextDay: 'اگلا دن',
      jumpToday: 'آج',
      pickDateAria: 'تاریخ منتخب کریں',
      dailySummaryTitle: 'فروخت کا خلاصہ',
      totalOrdersLabel: 'کل آرڈرز',
      totalMeatLabel: 'کل گوشت فروخت',
      totalSaleLabel: 'کل فروخت رقم',
      ordersUnit: 'آرڈرز',
      cashLabel: 'نقد',
      udhaarLabel: 'ادھار',
      deleteBill: 'بل حذف کریں',
      billDeleted: 'بل حذف کر دیا گیا',
      billDeleteErr: 'بل حذف نہیں ہو سکا',
      rateMinusAria: 'ریٹ 10 روپے کم کریں',
      ratePlusAria: 'ریٹ 10 روپے بڑھائیں',
    },
    billing: {
      title: 'فوری بل اور وزن کیلکولیٹر',
      subtitle: 'گوشت منتخب کریں اور وزن یا روپے لکھ کر فوراً بل محفوظ کریں',
      byWeight: 'وزن سے حساب',
      byAmount: 'رقم سے حساب',
      kgLabel: 'کلو (KG)',
      gramLabel: 'گرام (Grams)',
      amountLabel: 'رقم درج کریں (پاکستانی روپے)',
      amountPlaceholder: 'مثلاً 1000',
      weightReadout: 'وزن:',
      totalReadout: 'کل بل رقم',
      paymentTitle: 'ادائیگی کا طریقہ',
      cashBtn: 'نقد (کیش)',
      creditBtn: 'ادھار (کھاتہ)',
      selectCustomer: 'گاہک منتخب کریں',
      selectPlaceholder: '-- گاہک منتخب کریں --',
      newCustBtn: 'نیا گاہک',
      closeBtn: 'بند کریں',
      custNamePh: 'گاہک کا نام',
      saveCustBtn: 'گاہک محفوظ کریں',
      addingCust: 'شامل ہو رہا ہے...',
      custAdded: 'نیا گاہک کھاتے میں شامل ہو گیا',
      custAddErr: 'گاہک شامل نہ ہو سکا',
      noCustomers: 'ابھی کوئی گاہک درج نہیں۔ "نیا گاہک" پر کلک کر کے شامل کریں۔',
      balanceShort: 'بقایا:',
      noteLabel: 'نوٹ (اختیاری)',
      notePh: 'مثلاً: چھوٹی بوٹی، سینہ پیس، بغیر چربی',
      saveBill: 'بل محفوظ کریں',
      savingBill: 'بل محفوظ ہو رہا ہے...',
      billSaved: 'بل کامیابی سے محفوظ ہو گیا',
      billErr: 'بل محفوظ کرنے میں خرابی آئی',
      invalidWeightErr: 'وزن یا رقم درست درج کریں',
      needCustomerErr: 'ادھار بل کے لیے گاہک منتخب کریں',
      needNameErr: 'گاہک کا نام درج کریں',
      receiptTitle: 'بل محفوظ ہو گیا',
      meatLabel: 'گوشت',
      rateLabel: 'فی کلو ریٹ',
      paymentLabel: 'ادائیگی',
      totalLabel: 'کل رقم',
      waReceipt: 'واٹس ایپ رسید',
      copyBtn: 'کاپی کریں',
      copiedToast: 'رسید کاپی ہو گئی',
      copyErr: 'کاپی کرنے میں مسئلہ آیا',
      nextBill: 'اگلا نیا بل بنائیں',
    },
    ledger: {
      title: 'گاہک ادھار کھاتہ',
      totalDue: 'کل واجب الادا:',
      customersCount: 'گاہک',
      addCustomerBtn: 'نیا گاہک شامل کریں',
      searchPh: 'گاہک کا نام یا فون نمبر تلاش کریں...',
      noMatch: 'کوئی گاہک نہیں ملا',
      noMatchHint: 'دوسرا نام یا نمبر لکھ کر تلاش کریں',
      empty: 'ابھی کوئی ادھار کھاتہ موجود نہیں',
      emptyHint: 'نیا گاہک شامل کر کے ادھار اور وصولی کا حساب رکھیں',
      noPhone: 'نمبر درج نہیں',
      viewHistory: 'تفصیل دیکھیں',
      pendingBal: 'بقایا ادھار',
      settled: 'حساب صاف',
      whatsappShort: 'واٹس ایپ',
      receiveBtn: 'وصولی کریں',
      totalGiven: 'کل ادھار:',
      totalPaid: 'کل وصول:',
      deleteCust: 'کھاتہ حذف کریں',
      custDeleted: 'گاہک کھاتے سے حذف کر دیا گیا',
      custDeleteErr: 'حذف کرنے میں خرابی آئی',
      loading: 'لوڈ ہو رہا ہے...',
      noTx: 'کوئی تازہ لین دین درج نہیں',
      txErr: 'لین دین کی تفصیل لوڈ نہ ہو سکی',
      addModalTitle: 'نیا گاہک شامل کریں',
      nameLabel: 'گاہک کا نام',
      namePh: 'مثلاً: محمد علی صاحب',
      phoneLabel: 'موبائل / واٹس ایپ نمبر',
      openingLabel: 'سابقہ بقایا رقم (روپے، اختیاری)',
      saveCust: 'گاہک محفوظ کریں',
      saving: 'محفوظ ہو رہا ہے...',
      custSaved: 'نیا گاہک کھاتے میں شامل کر دیا گیا',
      payModalTitle: 'وصولی درج کریں',
      totalRemaining: 'کل بقایا رقم',
      receivedAmtLabel: 'وصول شدہ رقم (روپے)',
      fullAmt: 'مکمل رقم',
      halfAmt: 'آدھی رقم',
      payNotePh: 'نوٹ (مثلاً: نقد / جاز کیش / ایزی پیسہ)',
      savePay: 'وصولی محفوظ کریں',
      savingPay: 'درج ہو رہا ہے...',
      paySaved: 'وصولی کامیابی سے درج ہو گئی',
      payInvalidErr: 'وصولی کی رقم بقایا سے زیادہ یا صفر نہیں ہو سکتی',
      payErr: 'وصولی درج نہ ہو سکی',
      waModalTitle: 'واٹس ایپ ادائیگی یاد دہانی',
      openWa: 'واٹس ایپ کھولیں',
      copyMsg: 'پیغام کاپی کریں',
      msgCopied: 'واٹس ایپ پیغام کاپی ہو گیا',
      copyErr: 'کاپی نہیں ہو سکا',
    },
    stock: {
      title: 'اسٹاک، ضیاع اور اخراجات',
      subtitle: 'تھوک منڈی خریداری، صفائی کی چھانٹ اور روزانہ دکان کے اخراجات',
      tabPurchase: 'منڈی خریداری',
      tabWastage: 'صفائی و ضیاع',
      tabExpenses: 'دکان کے اخراجات',
      addPurchaseTitle: 'نئی منڈی خریداری درج کریں',
      supplierLabel: 'منڈی / سپلائر کا نام',
      supplierPh: 'مثلاً: لاہور پولٹری منڈی',
      defaultSupplier: 'لاہور پولٹری منڈی',
      weightKg: 'وزن (کلو)',
      wholesaleRate: 'تھوک ریٹ (فی کلو)',
      notePh: 'نوٹ (اختیاری)',
      totalCost: 'کل لاگت',
      savePurchase: 'خریداری محفوظ کریں',
      saving: 'محفوظ ہو رہا ہے...',
      purchaseSaved: 'منڈی خریداری محفوظ ہو گئی',
      purchaseErr: 'سپلائر، وزن اور ریٹ درست درج کریں',
      purchaseListTitle: 'آج کی منڈی خریداری',
      totalWeight: 'کل وزن:',
      noPurchases: 'آج ابھی کوئی منڈی خریداری درج نہیں کی گئی',
      purchaseDeleted: 'خریداری حذف کر دی گئی',
      addWastageTitle: 'صفائی و چھانٹ ضیاع درج کریں',
      weightGrams: 'وزن (گرام)',
      estLossLabel: 'نقصان کا اندازہ (روپے)',
      detailsPh: 'تفصیل (اختیاری)',
      saveWastage: 'ضیاع محفوظ کریں',
      wastageSaved: 'صفائی و ضیاع درج کر دیا گیا',
      wastageErr: 'ضیاع کا وزن گرام میں درج کریں',
      wastageListTitle: 'آج کا کل ضیاع',
      noWastage: 'آج ابھی کوئی ضیاع یا چھانٹ درج نہیں کی گئی',
      wastageDeleted: 'ضیاع ریکارڈ حذف کر دیا گیا',
      addExpenseTitle: 'روزانہ کا خرچہ درج کریں',
      expTitleLabel: 'خرچے کی تفصیل',
      expTitlePh: 'مثلاً: شاپنگ بیگ پیکٹ',
      amountLabel: 'رقم (روپے)',
      amountPh: 'مثلاً: 500',
      saveExpense: 'خرچہ محفوظ کریں',
      expenseSaved: 'دکان کا خرچہ درج ہو گیا',
      expenseErr: 'خرچے کا نام اور رقم درج کریں',
      expenseListTitle: 'آج کے دکان اخراجات',
      totalEntries: 'کل اندراجات:',
      noExpenses: 'آج ابھی کوئی دکان کا خرچہ درج نہیں کیا گیا',
      expenseDeleted: 'خرچہ حذف کر دیا گیا',
      saveFail: 'محفوظ کرنے میں خرابی آئی',
      deleteAria: 'حذف کریں',
    },
    settings: {
      title: 'دکان کی معلومات',
      shopNameLabel: 'دکان کا نام',
      phoneLabel: 'دکان کا فون نمبر (اختیاری)',
      saveBtn: 'معلومات محفوظ کریں',
      saving: 'محفوظ ہو رہا ہے...',
      saved: 'دکان کی تفصیل محفوظ ہو گئی',
      saveErr: 'محفوظ کرنے میں مسئلہ آیا',
      logout: 'لاگ آؤٹ کریں',
      logoutErr: 'لاگ آؤٹ کرنے میں مسئلہ آیا',
      closeAria: 'بند کریں',
    },
    error: {
      loadShop: 'دکان کی معلومات لوڈ کرنے میں مسئلہ آیا',
    },
  },
  en: {
    brand: 'BCB Shop Manager',
    brandSubtitle: 'THE BCB SHOP • Bismillah Chicken & Beef Shop',
    defaultShopName: 'THE BCB SHOP',
    currency: 'PKR',
    perKg: 'per kg',
    preparing: 'Starting up...',
    loadingShop: 'Loading your shop data...',
    nav: {
      dashboard: 'Home',
      billing: 'New Bill',
      ledger: 'Udhaar Khata',
      stock: 'Stock',
      settings: 'Settings',
      shopBtn: 'Settings',
    },
    auth: {
      kicker: 'Simple Digital Register for Butcher Shops',
      subtitle:
        "Track Today's Rate, quick weight-to-price billing, customer Udhaar Khata, WhatsApp reminders, Mandi Purchase, and daily bachat in one easy app.",
      f1Title: 'New Bill',
      f1Desc: 'By weight or PKR',
      f2Title: 'Udhaar Khata',
      f2Desc: 'WhatsApp reminder',
      f3Title: 'Stock & Kharcha',
      f3Desc: 'Mandi, Safai, Bachat',
      signInBtn: 'Sign in with Google',
      signingIn: 'Signing in...',
      signInErr: 'Google sign-in did not complete. Please try again.',
      privacy: 'Your shop register and customer records stay private and saved only for you.',
      previewTitle: "Today's Rate (Sample)",
      previewUnit: 'per kg · PKR',
    },
    dashboard: {
      totalBills: 'Total Bills:',
      pendingUdhaar: 'Pending Udhaar:',
      ratesTitle: "Today's Rate (per KG)",
      ratesSub: 'Used automatically when making a new bill',
      editRates: 'Edit Rates',
      cancel: 'Cancel',
      saveRates: "Save Today's Rates",
      savingRates: 'Saving...',
      ratesSaved: "Today's rates saved",
      ratesErr: 'Could not save rates',
      salesTitle: "Today's Sale",
      cash: 'Cash:',
      udhaar: 'Udhaar:',
      expensesTitle: "Today's Kharcha",
      mandi: 'Mandi:',
      shop: 'Shop:',
      profitTitle: 'Total Bachat (Net Profit)',
      wastageEst: 'Wastage/Safai:',
      newBillBtn: 'New Bill',
      ledgerBtn: 'Udhaar Khata',
      seedTitle: 'First time using this app?',
      seedDesc: 'Add a few sample meat shop entries to test all screens right away.',
      seedBtn: 'Load Sample Data',
      seeding: 'Adding...',
      seedSuccess: 'Sample data added',
      seedErr: 'Could not add sample data',
      recentBills: "Today's Recent Bills / Sales History",
      addBillShort: '+ New Bill',
      noBills: 'No bills saved today yet',
      noBillsHint: 'Tap "New Bill" above to save your first sale.',
      noBillsForDate: 'No bills found for this date',
      noBillsForDateHint: 'Pick another date or jump back to Today.',
      prevDay: 'Previous Day',
      nextDay: 'Next Day',
      jumpToday: 'Today',
      pickDateAria: 'Select date',
      dailySummaryTitle: 'Daily Sales Summary',
      totalOrdersLabel: 'Total Orders',
      totalMeatLabel: 'Total Meat Sold',
      totalSaleLabel: 'Total Sales',
      ordersUnit: 'orders',
      cashLabel: 'Cash',
      udhaarLabel: 'Udhaar',
      deleteBill: 'Delete bill',
      billDeleted: 'Bill deleted',
      billDeleteErr: 'Could not delete bill',
      rateMinusAria: 'Decrease rate by 10 PKR',
      ratePlusAria: 'Increase rate by 10 PKR',
    },
    billing: {
      title: 'New Bill & Rate Calculator',
      subtitle: 'Pick meat, enter weight or PKR, and save your bill fast',
      byWeight: 'By Weight (KG)',
      byAmount: 'By Amount (PKR)',
      kgLabel: 'Kilo (KG)',
      gramLabel: 'Grams (g)',
      amountLabel: 'Enter Amount (PKR)',
      amountPlaceholder: 'e.g. 1000',
      weightReadout: 'Weight:',
      totalReadout: 'Total Bill',
      paymentTitle: 'Payment Method',
      cashBtn: 'Cash',
      creditBtn: 'Udhaar (Khata)',
      selectCustomer: 'Select Customer',
      selectPlaceholder: '-- Choose customer --',
      newCustBtn: 'New Customer',
      closeBtn: 'Close',
      custNamePh: 'Customer name',
      saveCustBtn: 'Save Customer',
      addingCust: 'Saving...',
      custAdded: 'New customer added to Khata',
      custAddErr: 'Could not add customer',
      noCustomers: 'No customers yet. Tap "New Customer" to add one.',
      balanceShort: 'Due:',
      noteLabel: 'Note (Optional)',
      notePh: 'e.g. Small pieces, chest piece, no fat',
      saveBill: 'Save Bill',
      savingBill: 'Saving bill...',
      billSaved: 'Bill saved successfully',
      billErr: 'Could not save bill',
      invalidWeightErr: 'Please enter a valid weight or amount',
      needCustomerErr: 'Please select a customer for Udhaar bill',
      needNameErr: 'Please enter customer name',
      receiptTitle: 'Bill Saved',
      meatLabel: 'Item',
      rateLabel: 'Rate per KG',
      paymentLabel: 'Payment',
      totalLabel: 'Total',
      waReceipt: 'WhatsApp Receipt',
      copyBtn: 'Copy',
      copiedToast: 'Receipt copied',
      copyErr: 'Could not copy receipt',
      nextBill: 'Make Next Bill',
    },
    ledger: {
      title: 'Udhaar Khata',
      totalDue: 'Total Pending Udhaar:',
      customersCount: 'customers',
      addCustomerBtn: 'Add Customer',
      searchPh: 'Search customer name or phone...',
      noMatch: 'No customer found',
      noMatchHint: 'Try another name or phone number',
      empty: 'No Udhaar accounts yet',
      emptyHint: 'Add a regular customer to track Udhaar and payments',
      noPhone: 'No phone number',
      viewHistory: 'View history',
      pendingBal: 'Pending Udhaar',
      settled: 'Clear',
      whatsappShort: 'WhatsApp',
      receiveBtn: 'Receive Payment',
      totalGiven: 'Total Udhaar:',
      totalPaid: 'Total Paid:',
      deleteCust: 'Delete Account',
      custDeleted: 'Customer removed',
      custDeleteErr: 'Could not remove customer',
      loading: 'Loading...',
      noTx: 'No entries yet',
      txErr: 'Could not load history',
      addModalTitle: 'Add New Customer',
      nameLabel: 'Customer Name',
      namePh: 'e.g. Muhammad Ali',
      phoneLabel: 'Mobile / WhatsApp Number',
      openingLabel: 'Old Udhaar Balance (PKR, optional)',
      saveCust: 'Save Customer',
      saving: 'Saving...',
      custSaved: 'Customer added to Udhaar Khata',
      payModalTitle: 'Receive Payment',
      totalRemaining: 'Pending Udhaar',
      receivedAmtLabel: 'Amount Received (PKR)',
      fullAmt: 'Full Amount',
      halfAmt: 'Half Amount',
      payNotePh: 'Note (e.g. Cash / JazzCash / Easypaisa)',
      savePay: 'Save Payment',
      savingPay: 'Saving...',
      paySaved: 'Payment received & saved',
      payInvalidErr: 'Enter a valid amount up to the pending Udhaar',
      payErr: 'Could not save payment',
      waModalTitle: 'WhatsApp Payment Reminder',
      openWa: 'Open WhatsApp',
      copyMsg: 'Copy Message',
      msgCopied: 'Reminder message copied',
      copyErr: 'Could not copy message',
    },
    stock: {
      title: 'Stock, Wastage & Kharcha',
      subtitle: 'Wholesale Mandi Purchase, Wastage/Safai weight, and daily shop expenses',
      tabPurchase: 'Mandi Purchase',
      tabWastage: 'Wastage/Safai',
      tabExpenses: 'Shop Kharcha',
      addPurchaseTitle: 'Add Mandi Purchase',
      supplierLabel: 'Mandi / Supplier Name',
      supplierPh: 'e.g. Lahore Poultry Mandi',
      defaultSupplier: 'Lahore Poultry Mandi',
      weightKg: 'Weight (KG)',
      wholesaleRate: 'Mandi Rate (per KG)',
      notePh: 'Note (optional)',
      totalCost: 'Total Cost',
      savePurchase: 'Save Purchase',
      saving: 'Saving...',
      purchaseSaved: 'Mandi purchase saved',
      purchaseErr: 'Enter valid supplier, weight, and rate',
      purchaseListTitle: "Today's Mandi Purchase",
      totalWeight: 'Total Weight:',
      noPurchases: 'No Mandi Purchase added today',
      purchaseDeleted: 'Purchase deleted',
      addWastageTitle: 'Add Wastage / Safai',
      weightGrams: 'Weight (Grams)',
      estLossLabel: 'Loss Estimate (PKR)',
      detailsPh: 'Details (optional)',
      saveWastage: 'Save Wastage',
      wastageSaved: 'Wastage/Safai saved',
      wastageErr: 'Enter valid weight in grams',
      wastageListTitle: "Today's Wastage/Safai",
      noWastage: 'No wastage recorded today',
      wastageDeleted: 'Wastage entry deleted',
      addExpenseTitle: 'Add Shop Kharcha',
      expTitleLabel: 'Expense Name',
      expTitlePh: 'e.g. Shopper bags packet',
      amountLabel: 'Amount (PKR)',
      amountPh: 'e.g. 500',
      saveExpense: 'Save Kharcha',
      expenseSaved: 'Shop kharcha saved',
      expenseErr: 'Enter expense name and amount',
      expenseListTitle: "Today's Shop Kharcha",
      totalEntries: 'Entries:',
      noExpenses: 'No shop kharcha added today',
      expenseDeleted: 'Kharcha deleted',
      saveFail: 'Could not save entry',
      deleteAria: 'Delete',
    },
    settings: {
      title: 'Shop Info',
      shopNameLabel: 'Shop Name',
      phoneLabel: 'Shop Phone (optional)',
      saveBtn: 'Save Shop Info',
      saving: 'Saving...',
      saved: 'Shop info saved',
      saveErr: 'Could not save shop info',
      logout: 'Log Out',
      logoutErr: 'Could not log out',
      closeAria: 'Close',
    },
    error: {
      loadShop: 'Could not load shop data',
    },
  },
} as const;
