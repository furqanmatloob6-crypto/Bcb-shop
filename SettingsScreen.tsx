import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  ImagePlus,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  applyReminderTemplate,
  type Lang,
  MEAT_LABELS,
  UI_TEXT,
} from '../lib/i18n';
import {
  DEFAULT_WA_TEMPLATE_EN,
  DEFAULT_WA_TEMPLATE_UR,
  type ReceiptSettings,
} from '../lib/receiptSettings';
import {
  compressImageToDataUrl,
  type FullShopBackup,
  hashPin,
  makeCustomItemId,
  validateAndParseBackupJson,
  verifyPin,
} from '../lib/shopBackup';
import { formatPKR, MEAT_CATEGORIES } from '../types';
import { MeatIcon } from './MeatIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { ReceiptCard } from './ReceiptCard';

type SettingsSection =
  | 'profile'
  | 'payments'
  | 'items'
  | 'security'
  | 'backup'
  | 'whatsapp';

interface SettingsScreenProps {
  lang: Lang;
  userEmail: string;
  settings: ReceiptSettings;
  billsCount: number;
  customersCount: number;
  onSaveSettings: (next: ReceiptSettings) => void;
  onDownloadBackupJson: () => void;
  onRestoreBackup: (backup: FullShopBackup) => Promise<void>;
  onExportExcelCsv: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function SettingsScreen({
  lang,
  userEmail,
  settings,
  billsCount,
  customersCount,
  onSaveSettings,
  onDownloadBackupJson,
  onRestoreBackup,
  onExportExcelCsv,
  onSignOut,
  onNotify,
}: SettingsScreenProps) {
  const isUr = lang === 'ur';
  const t = UI_TEXT[lang];

  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');
  const [draft, setDraft] = useState<ReceiptSettings>(settings);
  const [saving, setSaving] = useState(false);

  // Add Custom Chicken Item inputs
  const [newItemEn, setNewItemEn] = useState('');
  const [newItemUr, setNewItemUr] = useState('');
  const [newItemRate, setNewItemRate] = useState('');

  // Security / PIN setup inputs
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  // Restore Backup state
  const [pendingBackup, setPendingBackup] = useState<FullShopBackup | null>(null);
  const [restoring, setRestoring] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const sections: { id: SettingsSection; label: string; icon: typeof Store }[] = useMemo(
    () => [
      { id: 'profile', label: isUr ? 'دکان پروفائل' : 'Shop Profile', icon: Store },
      { id: 'payments', label: isUr ? 'پیمنٹ اور QR' : 'Payments & QR', icon: Wallet },
      { id: 'items', label: isUr ? 'چکن آئٹمز' : 'Chicken Items', icon: Eye },
      { id: 'security', label: isUr ? 'پن لاک' : 'PIN Lock', icon: ShieldCheck },
      { id: 'backup', label: isUr ? 'بیک اپ / ایکسل' : 'Backup & Excel', icon: Database },
      { id: 'whatsapp', label: isUr ? 'واٹس ایپ پیغام' : 'WA Template', icon: MessageCircle },
    ],
    [isUr]
  );

  const persistDraft = (next: ReceiptSettings, successMsg?: string) => {
    setDraft(next);
    onSaveSettings(next);
    if (successMsg) onNotify(successMsg, 'success');
  };

  const handleSaveAll = () => {
    setSaving(true);
    try {
      onSaveSettings(draft);
      onNotify(
        isUr ? 'تمام سیٹنگز کامیابی سے محفوظ ہو گئیں' : 'All settings saved successfully',
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    field: 'logoDataUrl' | 'paymentQrDataUrl',
    maxDim: number
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, maxDim);
      const next = { ...draft, [field]: dataUrl };
      persistDraft(
        next,
        field === 'logoDataUrl'
          ? isUr
            ? 'دکان کا لوگو اپ لوڈ اور محفوظ ہو گیا'
            : 'Shop logo uploaded & saved'
          : isUr
          ? 'پیمنٹ QR کوڈ اپ لوڈ اور محفوظ ہو گیا'
          : 'Payment QR code uploaded & saved'
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'INVALID_IMAGE_TYPE') {
        onNotify(
          isUr ? 'صرف PNG, JPG یا WebP تصویر اپ لوڈ کریں' : 'Please upload a PNG, JPG, or WebP image',
          'error'
        );
      } else if (code === 'IMAGE_TOO_LARGE') {
        onNotify(
          isUr ? 'تصویر 8MB سے چھوٹی ہونی چاہیے' : 'Image must be smaller than 8 MB',
          'error'
        );
      } else {
        onNotify(isUr ? 'تصویر اپ لوڈ نہ ہو سکی' : 'Could not process image', 'error');
      }
    }
  };

  const handleToggleItemVisibility = (itemId: string) => {
    const isHidden = draft.hiddenItemIds.includes(itemId);
    const totalVisibleBuiltInAndCustom =
      MEAT_CATEGORIES.length +
      draft.customItems.length -
      draft.hiddenItemIds.length;
    if (!isHidden && totalVisibleBuiltInAndCustom <= 1) {
      onNotify(
        isUr ? 'کم از کم ایک چکن آئٹم ظاہر رہنا ضروری ہے' : 'At least one item must stay visible',
        'error'
      );
      return;
    }
    const hiddenItemIds = isHidden
      ? draft.hiddenItemIds.filter((id) => id !== itemId)
      : [...draft.hiddenItemIds, itemId];
    const next = { ...draft, hiddenItemIds };
    persistDraft(next);
  };

  const handleAddCustomItem = () => {
    const en = newItemEn.trim().slice(0, 40);
    const ur = newItemUr.trim().slice(0, 40);
    const rate = Math.round(Number(newItemRate) || 0);
    if (!en && !ur) {
      onNotify(
        isUr ? 'آئٹم کا انگلش یا اردو نام درج کریں' : 'Enter English or Urdu item name',
        'error'
      );
      return;
    }
    if (rate <= 0 || rate > 50000) {
      onNotify(
        isUr ? 'درست فی کلو ریٹ درج کریں (1 تا 50,000)' : 'Enter a valid rate per KG (1 - 50,000)',
        'error'
      );
      return;
    }
    const created = {
      id: makeCustomItemId(en || ur),
      nameEn: en || ur,
      nameUr: ur || en,
      defaultRate: rate,
    };
    const next = { ...draft, customItems: [...draft.customItems, created] };
    persistDraft(
      next,
      isUr
        ? `${created.nameUr} بلنگ لسٹ میں شامل ہو گیا`
        : `${created.nameEn} added to New Bill grid`
    );
    setNewItemEn('');
    setNewItemUr('');
    setNewItemRate('');
  };

  const handleDeleteCustomItem = (id: string) => {
    const next = {
      ...draft,
      customItems: draft.customItems.filter((item) => item.id !== id),
      hiddenItemIds: draft.hiddenItemIds.filter((hid) => hid !== id),
    };
    persistDraft(next, isUr ? 'کسٹم آئٹم حذف ہو گیا' : 'Custom item deleted');
  };

  const handleEnableOrUpdatePin = async () => {
    const pin = newPinInput.trim();
    const confirm = confirmPinInput.trim();
    if (!/^\d{4}$/.test(pin)) {
      onNotify(isUr ? '4 ہندسوں کا درست پن درج کریں (مثلاً 1234)' : 'Enter exactly 4 digits for PIN', 'error');
      return;
    }
    if (pin !== confirm) {
      onNotify(isUr ? 'دونوں پن کوڈ ایک جیسے ہونے چاہئیں' : 'PIN and Confirm PIN do not match', 'error');
      return;
    }
    setPinBusy(true);
    try {
      if (draft.pinEnabled && draft.pinHash) {
        const ok = await verifyPin(currentPinInput.trim(), draft.pinHash);
        if (!ok) {
          onNotify(isUr ? 'موجودہ پن کوڈ غلط ہے' : 'Current PIN is incorrect', 'error');
          return;
        }
      }
      const pinHash = await hashPin(pin);
      const next = { ...draft, pinEnabled: true, pinHash };
      persistDraft(
        next,
        isUr ? '4 ہندسوں کا سیکیورٹی پن فعال ہو گیا' : '4-digit PIN lock enabled'
      );
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePin = async () => {
    if (!draft.pinEnabled) return;
    setPinBusy(true);
    try {
      const ok = await verifyPin(currentPinInput.trim(), draft.pinHash);
      if (!ok) {
        onNotify(
          isUr ? 'پن بند کرنے کے لیے موجودہ درست پن درج کریں' : 'Enter your current PIN to disable lock',
          'error'
        );
        return;
      }
      const next = { ...draft, pinEnabled: false, pinHash: '' };
      persistDraft(next, isUr ? 'پن لاک بند کر دیا گیا' : 'PIN lock disabled');
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
    } finally {
      setPinBusy(false);
    }
  };

  const handleBackupFilePicked = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateAndParseBackupJson(text);
      setPendingBackup(parsed);
    } catch {
      onNotify(
        isUr
          ? 'غلط یا خراب بیک اپ فائل — درست .json فائل منتخب کریں'
          : 'Invalid backup file — please pick a valid BCB .json backup',
        'error'
      );
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      await onRestoreBackup(pendingBackup);
      setDraft(pendingBackup.settings);
      setPendingBackup(null);
      onNotify(
        isUr
          ? 'بیک اپ سے تمام ریکارڈ کامیابی سے بحال ہو گئے!'
          : 'All records restored from backup successfully!',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : isUr
          ? 'بیک اپ بحال نہ ہو سکا'
          : 'Could not restore backup',
        'error'
      );
    } finally {
      setRestoring(false);
    }
  };

  const sampleWaPreviewUr = applyReminderTemplate(draft.whatsappTemplateUr, {
    name: 'محمد عمران',
    balance: '3,400',
    shop: draft.shopName,
  });
  const sampleWaPreviewEn = applyReminderTemplate(draft.whatsappTemplateEn, {
    name: 'Muhammad Imran',
    balance: '3,400',
    shop: draft.shopName,
  });

  const insertPlaceholder = (token: string, target: 'ur' | 'en') => {
    if (target === 'ur') {
      setDraft((prev) => ({ ...prev, whatsappTemplateUr: `${prev.whatsappTemplateUr} ${token}` }));
    } else {
      setDraft((prev) => ({ ...prev, whatsappTemplateEn: `${prev.whatsappTemplateEn} ${token}` }));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1A1D08] sm:text-2xl">
            {isUr ? 'دکان کی مکمل سیٹنگز' : 'Shop Settings & Control Center'}
          </h2>
          <p className="mt-0.5 text-sm text-[#52563E]">
            {isUr
              ? 'پروفائل، آن لائن پیمنٹ، آئٹمز، پن سیکیورٹی، بیک اپ اور واٹس ایپ پیغام ایک جگہ'
              : 'Manage profile, online payments, chicken items, PIN lock, backup & WhatsApp template'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-5 py-2.5 text-sm font-extrabold text-[#D4AF37] shadow-sm transition-colors hover:bg-[#2A3002] active:scale-[0.98] disabled:opacity-60"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{saving ? (isUr ? 'محفوظ ہو رہا ہے...' : 'Saving...') : isUr ? 'تبدیلیاں محفوظ کریں' : 'Save Settings'}</span>
        </button>
      </div>

      {/* Section Navigation Chips */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-center transition-all active:scale-[0.97] ${
                active
                  ? 'border-[#D4AF37] bg-[#373E02] text-[#D4AF37] shadow-sm'
                  : 'border-[#E2E4D8] bg-white text-[#52563E] hover:border-[#373E02]/40 hover:text-[#1A1D08]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="w-full truncate text-[11px] font-bold leading-tight">
                {sec.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: SHOP & RECEIPT PROFILE */}
      {activeSection === 'profile' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E2E4D8] pb-3">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-[#373E02]" />
                <h3 className="text-base font-bold text-[#1A1D08]">
                  {isUr ? '1. دکان اور رسید پروفائل' : '1. Shop & Receipt Profile'}
                </h3>
              </div>
            </div>

            {/* Logo Upload */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E2E4D8] bg-[#FAF5E0]/50 p-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#D4AF37] bg-[#373E02] text-xs font-extrabold text-[#D4AF37]">
                {draft.logoDataUrl ? (
                  <img
                    src={draft.logoDataUrl}
                    alt="Shop logo"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  'BCB'
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-sm font-bold text-[#1A1D08]">
                  {isUr ? 'دکان کا لوگو (رسید پر پرنٹ ہوگا)' : 'Shop Logo (printed on receipts)'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleImageUpload(e.target.files?.[0], 'logoDataUrl', 240)}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#373E02] px-3 py-1.5 text-xs font-bold text-[#D4AF37] hover:bg-[#2A3002]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {isUr ? 'لوگو اپ لوڈ کریں' : 'Upload Logo'}
                  </button>
                  {draft.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        persistDraft(
                          { ...draft, logoDataUrl: '' },
                          isUr ? 'ڈیفالٹ BCB لوگو بحال ہو گیا' : 'Reset to default BCB logo'
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E2E4D8] bg-white px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {isUr ? 'ڈیفالٹ لوگو' : 'Reset'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Editable Profile Fields */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'دکان کا نام (Shop Name)' : 'Shop Name'}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.shopName}
                  onChange={(e) => setDraft((p) => ({ ...p, shopName: e.target.value }))}
                  className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm font-semibold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'ٹیگ لائن (Tagline)' : 'Tagline'}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={draft.tagline}
                  onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
                  className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'مالک کا نام (Owner Name)' : 'Owner Name'}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.ownerName}
                  onChange={(e) => setDraft((p) => ({ ...p, ownerName: e.target.value }))}
                  className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'کال نمبر (Call Number)' : 'Call Number'}
                </span>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={25}
                  value={draft.callNumber}
                  onChange={(e) => setDraft((p) => ({ ...p, callNumber: e.target.value }))}
                  className="font-num min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-start text-sm font-semibold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'واٹس ایپ نمبر (WhatsApp Number)' : 'WhatsApp Number'}
                </span>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={25}
                  value={draft.whatsappNumber}
                  onChange={(e) => setDraft((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  className="font-num min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-start text-sm font-semibold focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'پتہ (Shop Address)' : 'Shop Address'}
                </span>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.address}
                  onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                  className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'رسید کے نیچے شکریہ نوٹ (Footer Note)' : 'Receipt Footer Note'}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.footerUrdu}
                  onChange={(e) => setDraft((p) => ({ ...p, footerUrdu: e.target.value }))}
                  className="min-h-[46px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleSaveAll}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002]"
            >
              <Check className="h-4 w-4" />
              {isUr ? 'پروفائل محفوظ کریں' : 'Save Shop Profile'}
            </button>
          </section>

          {/* Live Compact Receipt Preview */}
          <section className="flex flex-col items-center rounded-3xl border border-[#E2E4D8] bg-[#F7F7F2] p-4 lg:col-span-5">
            <div className="mb-3 text-xs font-extrabold text-[#373E02]">
              {isUr ? 'لائیو رسید پری ویو' : 'Live Receipt Preview'}
            </div>
            <ReceiptCard
              settings={draft}
              mode="bill"
              compact
              customerName="Sample Customer"
              items={[
                { category: 'chicken', weightGrams: 1000, ratePerKg: 620, totalAmount: 620 },
                { category: 'boneless', weightGrams: 500, ratePerKg: 980, totalAmount: 490 },
              ]}
              paymentMethod="cash"
            />
          </section>
        </div>
      )}

      {/* SECTION 2: ONLINE PAYMENT ACCOUNTS & QR */}
      {activeSection === 'payments' && (
        <section className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E4D8] pb-3">
            <Wallet className="h-5 w-5 text-[#373E02]" />
            <h3 className="text-base font-bold text-[#1A1D08]">
              {isUr ? '2. آن لائن پیمنٹ اکاؤنٹس اور QR کوڈ' : '2. Online Payment Accounts & QR Code'}
            </h3>
          </div>
          <p className="text-xs text-[#52563E]">
            {isUr
              ? 'یہ تفصیلات اور QR کوڈ گاہک کی ڈیجیٹل رسید کے نیچے خودکار شامل ہوں گے تاکہ وہ آسانی سے آن لائن ادائیگی کر سکیں۔'
              : 'Shown automatically on digital receipts so customers can easily send online payments.'}
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3.5">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'ایزی پیسہ / جاز کیش نمبر اور نام' : 'Easypaisa / JazzCash Number & Title'}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.easypaisaJazzcash}
                  onChange={(e) => setDraft((p) => ({ ...p, easypaisaJazzcash: e.target.value }))}
                  placeholder={isUr ? 'مثلاً: 0300-1234567 (Matloob Ahmed)' : 'e.g. 0300-1234567 (Matloob Ahmed)'}
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-3.5 text-sm font-semibold text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'بینک / راست آئی ڈی (Bank / Raast Details)' : 'Bank / Raast Details'}
                </span>
                <textarea
                  rows={3}
                  maxLength={200}
                  value={draft.bankRaastDetails}
                  onChange={(e) => setDraft((p) => ({ ...p, bankRaastDetails: e.target.value }))}
                  placeholder={
                    isUr
                      ? 'مثلاً: Meezan Bank • IBAN / Account No • Raast ID'
                      : 'e.g. Meezan Bank • Title: Matloob Ahmed • Account / Raast ID'
                  }
                  className="w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5 text-sm text-[#1A1D08] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <button
                type="button"
                onClick={handleSaveAll}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002]"
              >
                <Check className="h-4 w-4" />
                {isUr ? 'پیمنٹ تفصیلات محفوظ کریں' : 'Save Payment Details'}
              </button>
            </div>

            {/* QR Code Upload Box */}
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#D4AF37]/70 bg-[#FAF5E0]/50 p-5 text-center">
              {draft.paymentQrDataUrl ? (
                <img
                  src={draft.paymentQrDataUrl}
                  alt="Payment QR Code"
                  className="h-40 w-40 rounded-xl border border-[#E2E4D8] bg-white object-contain p-2 shadow-sm"
                />
              ) : (
                <div className="flex h-32 w-32 flex-col items-center justify-center rounded-2xl bg-white text-[#52563E] shadow-sm">
                  <QrCode className="h-12 w-12 text-[#373E02]" />
                  <span className="mt-1 text-[10px] font-bold">
                    {isUr ? 'کوئی QR اپ لوڈ نہیں' : 'No QR Uploaded'}
                  </span>
                </div>
              )}

              <input
                ref={qrInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleImageUpload(e.target.files?.[0], 'paymentQrDataUrl', 320)}
              />

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => qrInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#373E02] px-4 text-xs font-bold text-[#D4AF37] hover:bg-[#2A3002]"
                >
                  <ImagePlus className="h-4 w-4" />
                  {isUr ? 'QR تصویر اپ لوڈ کریں' : 'Upload Payment QR'}
                </button>
                {draft.paymentQrDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      persistDraft(
                        { ...draft, paymentQrDataUrl: '' },
                        isUr ? 'QR کوڈ ہٹا دیا گیا' : 'Payment QR removed'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#E2E4D8] bg-white px-3 text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {isUr ? 'ہٹائیں' : 'Remove'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 3: MANAGE CHICKEN ITEMS (ADD CUSTOM / HIDE OUT-OF-STOCK) */}
      {activeSection === 'items' && (
        <section className="space-y-5 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E4D8] pb-3">
            <Eye className="h-5 w-5 text-[#373E02]" />
            <h3 className="text-base font-bold text-[#1A1D08]">
              {isUr ? '3. چکن آئٹمز شامل یا چھپائیں' : '3. Manage Chicken Items (Add / Hide)'}
            </h3>
          </div>

          {/* Add New Custom Chicken Item Form */}
          <div className="rounded-2xl border border-[#D4AF37]/60 bg-[#FAF5E0]/55 p-4">
            <div className="mb-3 flex items-center gap-1.5 text-sm font-extrabold text-[#373E02]">
              <Plus className="h-4 w-4" />
              <span>{isUr ? 'نیا کسٹم چکن آئٹم شامل کریں' : 'Add Custom Chicken Item'}</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                maxLength={40}
                value={newItemEn}
                onChange={(e) => setNewItemEn(e.target.value)}
                placeholder={isUr ? 'انگلش نام (مثلاً: Neck / Paya)' : 'English Name (e.g. Chicken Neck)'}
                className="min-h-[46px] rounded-xl border border-[#E2E4D8] bg-white px-3 text-sm font-semibold focus:border-[#373E02] focus:outline-none sm:col-span-4"
              />
              <input
                type="text"
                dir="rtl"
                maxLength={40}
                value={newItemUr}
                onChange={(e) => setNewItemUr(e.target.value)}
                placeholder="اردو نام (مثلاً: گردن / پائے)"
                className="min-h-[46px] rounded-xl border border-[#E2E4D8] bg-white px-3 text-sm font-semibold focus:border-[#373E02] focus:outline-none sm:col-span-4"
              />
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={50000}
                value={newItemRate}
                onChange={(e) => setNewItemRate(e.target.value)}
                placeholder={isUr ? 'ریٹ / کلو' : 'Rate/KG'}
                className="font-num min-h-[46px] rounded-xl border border-[#E2E4D8] bg-white px-3 text-center text-sm font-bold focus:border-[#373E02] focus:outline-none sm:col-span-2"
              />
              <button
                type="button"
                onClick={handleAddCustomItem}
                className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl bg-[#373E02] px-4 text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002] sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                {isUr ? 'شامل کریں' : 'Add'}
              </button>
            </div>
          </div>

          {/* Toggle Visibility List: Built-in 9 + Custom */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#52563E]">
              {isUr
                ? 'جو آئٹم دکان پر ختم ہو (Out of Stock)، اس کا بٹن بند کر دیں تاکہ وہ "فوری بل" اسکرین پر نہ دکھے۔'
                : 'Toggle any item off when out of stock to hide it from the New Bill grid.'}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {MEAT_CATEGORIES.map((item) => {
                const hidden = draft.hiddenItemIds.includes(item.id);
                const lbl = MEAT_LABELS[item.id];
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors ${
                      hidden ? 'border-[#E2E4D8] bg-[#F7F7F2] opacity-70' : 'border-[#E2E4D8] bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F4EA]">
                        <MeatIcon category={item.id} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-[#1A1D08]">
                          {lbl.short.en}
                        </div>
                        <div className="truncate text-[11px] text-[#52563E]">
                          {lbl.short.ur}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleItemVisibility(item.id)}
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                        hidden
                          ? 'bg-[#E2E4D8] text-[#52563E]'
                          : 'bg-[#373E02] text-[#D4AF37]'
                      }`}
                    >
                      {hidden ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>{isUr ? 'چھپا' : 'Hidden'}</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isUr ? 'ظاہر' : 'Shown'}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}

              {draft.customItems.map((item) => {
                const hidden = draft.hiddenItemIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                      hidden ? 'border-[#E2E4D8] bg-[#F7F7F2] opacity-70' : 'border-[#D4AF37]/60 bg-[#FAF5E0]/45'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#373E02]">
                        <MeatIcon category={item.id} active className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-[#1A1D08]">
                          {item.nameEn}
                        </div>
                        <div className="truncate text-[11px] text-[#52563E]">
                          {item.nameUr} · <span className="font-num font-bold">Rs.{formatPKR(item.defaultRate)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleItemVisibility(item.id)}
                        className={`inline-flex min-h-[34px] items-center rounded-xl px-2 text-[11px] font-bold ${
                          hidden ? 'bg-[#E2E4D8] text-[#52563E]' : 'bg-[#373E02] text-[#D4AF37]'
                        }`}
                        aria-label={hidden ? 'Show item' : 'Hide item'}
                      >
                        {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomItem(item.id)}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-xl text-[#B91C1C] hover:bg-[#FEF2F2]"
                        aria-label={isUr ? 'آئٹم حذف کریں' : 'Delete custom item'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 4: SECURITY & 4-DIGIT PIN LOCK */}
      {activeSection === 'security' && (
        <section className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E4D8] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#373E02]" />
              <h3 className="text-base font-bold text-[#1A1D08]">
                {isUr ? '4. سیکیورٹی اور 4 ہندسوں کا پن لاک' : '4. Security & 4-Digit PIN Lock'}
              </h3>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-extrabold ${
                draft.pinEnabled
                  ? 'bg-[#373E02] text-[#D4AF37]'
                  : 'bg-[#F3F4EA] text-[#52563E]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              {draft.pinEnabled
                ? isUr
                  ? 'پن لاک آن ہے'
                  : 'PIN Lock ON'
                : isUr
                ? 'پن لاک آف ہے'
                : 'PIN Lock OFF'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#52563E]">
            {isUr
              ? 'جب پن لاک فعال ہو تو کوئی بھی ملازم بغیر 4 ہندسوں کے پن کے محفوظ بل یا گاہک کا کھاتہ حذف نہیں کر سکتا اور نہ ہی خالص منافع (Total Profit) دیکھ سکتا ہے۔'
              : 'When enabled, staff must enter the 4-digit PIN before deleting any saved bill/customer record or viewing total profit reports.'}
          </p>

          <div className="grid grid-cols-1 gap-3.5 sm:max-w-md">
            {draft.pinEnabled && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'موجودہ 4 ہندسوں کا پن' : 'Current 4-Digit PIN'}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="font-num min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-lg font-extrabold tracking-[0.4em] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {draft.pinEnabled
                    ? isUr
                      ? 'نیا پن (تبدیلی کے لیے)'
                      : 'New PIN'
                    : isUr
                    ? '4 ہندسوں کا پن بنائیں'
                    : 'Set 4-Digit PIN'}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="font-num min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-lg font-extrabold tracking-[0.4em] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1A1D08]">
                  {isUr ? 'پن کی تصدیق کریں' : 'Confirm PIN'}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="font-num min-h-[48px] w-full rounded-xl border border-[#E2E4D8] bg-[#F7F7F2] px-4 text-center text-lg font-extrabold tracking-[0.4em] focus:border-[#373E02] focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={pinBusy}
                onClick={handleEnableOrUpdatePin}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#373E02] px-4 text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {draft.pinEnabled
                  ? isUr
                    ? 'پن تبدیل کریں'
                    : 'Update PIN'
                  : isUr
                  ? 'پن لاک فعال کریں'
                  : 'Enable PIN Lock'}
              </button>
              {draft.pinEnabled && (
                <button
                  type="button"
                  disabled={pinBusy}
                  onClick={handleDisablePin}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-[#B91C1C]/35 bg-[#FEF2F2] px-4 text-sm font-bold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-60"
                >
                  {isUr ? 'پن لاک بند کریں' : 'Disable PIN'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 5: BACKUP, RESTORE & EXCEL EXPORT */}
      {activeSection === 'backup' && (
        <section className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E4D8] pb-3">
            <Database className="h-5 w-5 text-[#373E02]" />
            <h3 className="text-base font-bold text-[#1A1D08]">
              {isUr ? '5. بیک اپ، بحالی اور ایکسل ایکسپورٹ' : '5. Backup, Restore & Excel Export'}
            </h3>
          </div>

          <div className="rounded-2xl bg-[#F3F4EA] px-4 py-3 text-xs font-semibold text-[#373E02]">
            {isUr
              ? `موجودہ محفوظ ریکارڈ: ${billsCount} بل · ${customersCount} ادھار گاہک`
              : `Current records ready to export: ${billsCount} bills · ${customersCount} Udhaar accounts`}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Download Backup (.json) */}
            <button
              type="button"
              onClick={onDownloadBackupJson}
              className="flex min-h-[110px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#373E02] bg-[#373E02] p-4 text-center text-[#D4AF37] transition-all hover:bg-[#2A3002] active:scale-[0.98]"
            >
              <Download className="h-6 w-6" />
              <div className="text-sm font-extrabold">
                {isUr ? 'بیک اپ ڈاؤن لوڈ (.json)' : 'Download Backup (.json)'}
              </div>
              <div className="text-[11px] text-[#F5E7B2]/85">
                {isUr ? 'تمام بل، گاہک، ریٹ اور سیٹنگز' : 'All bills, customers, rates & settings'}
              </div>
            </button>

            {/* Restore Backup (.json) */}
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleBackupFilePicked(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="flex min-h-[110px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#D4AF37] bg-[#FAF5E0] p-4 text-center text-[#373E02] transition-all hover:bg-[#F3E9BE] active:scale-[0.98]"
            >
              <Upload className="h-6 w-6" />
              <div className="text-sm font-extrabold">
                {isUr ? 'بیک اپ بحال کریں' : 'Restore Backup'}
              </div>
              <div className="text-[11px] text-[#52563E]">
                {isUr ? 'پرانی .json فائل اپ لوڈ کریں' : 'Upload saved .json backup file'}
              </div>
            </button>

            {/* Export Sales to Excel (.csv) */}
            <button
              type="button"
              onClick={onExportExcelCsv}
              className="flex min-h-[110px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#0F4C3A]/35 bg-[#EAF5F0] p-4 text-center text-[#0F4C3A] transition-all hover:bg-[#D8EFE5] active:scale-[0.98]"
            >
              <FileSpreadsheet className="h-6 w-6" />
              <div className="text-sm font-extrabold">
                {isUr ? 'ایکسل ایکسپورٹ (.csv)' : 'Export Sales to Excel (.csv)'}
              </div>
              <div className="text-[11px] text-[#0F4C3A]/80">
                {isUr ? 'اردو سپورٹ کے ساتھ مکمل شیٹ' : 'Clean UTF-8 spreadsheet of sales & Udhaar'}
              </div>
            </button>
          </div>

          {/* Pending Restore Confirmation Box */}
          {pendingBackup && (
            <div className="space-y-3 rounded-2xl border-2 border-[#B91C1C]/40 bg-[#FEF2F2] p-4">
              <div className="text-sm font-extrabold text-[#B91C1C]">
                {isUr ? 'بیک اپ بحال کرنے کی تصدیق کریں' : 'Confirm Backup Restore'}
              </div>
              <div className="text-xs text-[#1A1D08]">
                {isUr
                  ? `اس فائل میں ${pendingBackup.bills.length} بل، ${pendingBackup.customers.length} گاہک اور ${pendingBackup.directory.length} ڈائریکٹری نمبر موجود ہیں۔ بحال کرنے سے آپ کا ڈیٹا اپ ڈیٹ ہو جائے گا۔`
                  : `Found ${pendingBackup.bills.length} bills, ${pendingBackup.customers.length} customers, and ${pendingBackup.directory.length} directory contacts in this backup file.`}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={handleConfirmRestore}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {restoring
                    ? isUr
                      ? 'بحال ہو رہا ہے...'
                      : 'Restoring...'
                    : isUr
                    ? 'ہاں، بحال کریں'
                    : 'Yes, Restore Now'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#E2E4D8] bg-white px-4 text-xs font-bold text-[#52563E]"
                >
                  {isUr ? 'منسوخ' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 6: CUSTOM WHATSAPP UDHAAR MESSAGE TEMPLATE */}
      {activeSection === 'whatsapp' && (
        <section className="space-y-4 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E4D8] pb-3">
            <MessageCircle className="h-5 w-5 text-[#25D366]" />
            <h3 className="text-base font-bold text-[#1A1D08]">
              {isUr
                ? '6. کسٹم واٹس ایپ ادھار پیغام ٹیمپلیٹ'
                : '6. Custom WhatsApp Udhaar Message Template'}
            </h3>
          </div>

          <p className="text-xs text-[#52563E]">
            {isUr
              ? 'نیچے دیے گئے لفظ خودکار تبدیل ہو جائیں گے: {name} گاہک کا نام، {balance} بقایا رقم، {shop} دکان کا نام۔'
              : 'Use these placeholders anywhere: {name} for customer name, {balance} for pending amount, {shop} for shop name.'}
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Urdu Template */}
            <div className="space-y-2 rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#373E02]">
                  {isUr ? 'اردو پیغام' : 'Urdu Template'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, whatsappTemplateUr: DEFAULT_WA_TEMPLATE_UR }))
                  }
                  className="text-[11px] font-bold text-[#52563E] hover:text-[#373E02] hover:underline"
                >
                  {isUr ? 'ڈیفالٹ' : 'Reset'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['{name}', '{balance}', '{shop}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertPlaceholder(tok, 'ur')}
                    className="font-num rounded-lg border border-[#D4AF37]/60 bg-white px-2 py-0.5 text-[11px] font-bold text-[#373E02] hover:bg-[#FAF5E0]"
                  >
                    + {tok}
                  </button>
                ))}
              </div>
              <textarea
                dir="rtl"
                rows={4}
                maxLength={600}
                value={draft.whatsappTemplateUr}
                onChange={(e) => setDraft((p) => ({ ...p, whatsappTemplateUr: e.target.value }))}
                className="w-full rounded-xl border border-[#E2E4D8] bg-white p-3 text-sm leading-relaxed text-[#1A1D08] focus:border-[#373E02] focus:outline-none"
              />
              <div dir="rtl" className="rounded-xl bg-[#EAF5F0] p-2.5 text-xs leading-relaxed text-[#0F4C3A]">
                <div className="mb-1 text-[10px] font-extrabold opacity-75">
                  {isUr ? 'نمونہ:' : 'Preview:'}
                </div>
                <div className="whitespace-pre-line">{sampleWaPreviewUr}</div>
              </div>
            </div>

            {/* English Template */}
            <div className="space-y-2 rounded-2xl border border-[#E2E4D8] bg-[#F7F7F2] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#373E02]">
                  {isUr ? 'انگلش پیغام' : 'English Template'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, whatsappTemplateEn: DEFAULT_WA_TEMPLATE_EN }))
                  }
                  className="text-[11px] font-bold text-[#52563E] hover:text-[#373E02] hover:underline"
                >
                  {isUr ? 'ڈیفالٹ' : 'Reset'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['{name}', '{balance}', '{shop}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertPlaceholder(tok, 'en')}
                    className="font-num rounded-lg border border-[#D4AF37]/60 bg-white px-2 py-0.5 text-[11px] font-bold text-[#373E02] hover:bg-[#FAF5E0]"
                  >
                    + {tok}
                  </button>
                ))}
              </div>
              <textarea
                dir="ltr"
                rows={4}
                maxLength={600}
                value={draft.whatsappTemplateEn}
                onChange={(e) => setDraft((p) => ({ ...p, whatsappTemplateEn: e.target.value }))}
                className="w-full rounded-xl border border-[#E2E4D8] bg-white p-3 text-sm leading-relaxed text-[#1A1D08] focus:border-[#373E02] focus:outline-none"
              />
              <div dir="ltr" className="rounded-xl bg-[#EAF5F0] p-2.5 text-xs leading-relaxed text-[#0F4C3A]">
                <div className="mb-1 text-[10px] font-extrabold opacity-75">Preview:</div>
                <div className="whitespace-pre-line">{sampleWaPreviewEn}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveAll}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#373E02] text-sm font-extrabold text-[#D4AF37] hover:bg-[#2A3002]"
          >
            <Check className="h-4 w-4" />
            {isUr ? 'واٹس ایپ ٹیمپلیٹ محفوظ کریں' : 'Save WhatsApp Templates'}
          </button>
        </section>
      )}

      {/* Account, PWA Install & Sign Out Footer Card */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E2E4D8] bg-white p-4 sm:px-6">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#52563E]">
            {isUr ? 'لاگ ان اکاؤنٹ' : 'Signed-in Account'}
          </div>
          <div className="font-num truncate text-sm font-bold text-[#1A1D08]">
            {userEmail || '—'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-auto">
            <PWAInstallButton lang={lang} variant="menu" />
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2]"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.settings.logout}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
