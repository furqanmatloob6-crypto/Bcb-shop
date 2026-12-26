import type { MergedCustomerSuggestion } from './customerDirectory';
import type { ReceiptLineItem } from './receiptSettings';
import type { DailyRates, MeatCategory } from '../types';
import { MEAT_MAP } from '../types';

const URDU_DIGITS_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function normalizeUrduDigits(text: string): string {
  return text.replace(/[۰-۹٠-٩]/g, (d) => URDU_DIGITS_MAP[d] ?? d);
}

/**
 * Splits a multi-item voice transcript or WhatsApp message into candidate item segments.
 * Handles commas, newlines, Urdu comma (،), semicolons, "aur"/"اور"/"and", and "+".
 */
function splitOrderSegments(raw: string): string[] {
  const cleaned = normalizeUrduDigits(raw)
    .replace(/\r/g, '\n')
    .replace(/[،;•|/]/g, ',')
    .replace(/\s+(?:aur|and|اور)\s+/gi, ',')
    .replace(/\+/g, ',');

  const lines = cleaned
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const meatBoundary =
    /(?=(?:\b(?:chicken\s*qeema|kaleji\s*pota|desi\s*murghi|desi\s*murgi|desi\s*chicken|live\s*chicken|zinda\s*murghi|zinda\s*murgi|leg\s*piece|boneless|bone\s*less|bina\s*haddi|chest|seena|sina|breast|drumstick|leg|tang|taang|ran|raan|wings|wing|qeema|keema|kima|mince|kaleji|pota|gizzard|liver|live|zinda|desi|chicken|murghi|murgi|broiler|mix)\b|چکن\s*قیمہ|کلیجی\s*پوٹا|دیسی\s*مرغی|زندہ\s*مرغی|لیگ\s*پیس|بون\s*لیس|سینہ|سینے|ٹانگ|ران|ونگز|کلیجی|پوٹا|زندہ|دیسی|مرغی|چکن|برائلر|قیمہ|قيمه))/gi;

  const result: string[] = [];
  for (const line of lines) {
    const hasRupeePhrase = /(?:rupay|rupees|rupee|rs\.?|pkr|روپے|روپیہ)/i.test(line);
    if (hasRupeePhrase) {
      const parts = line
        .split(
          /(?=(?:\d+\s*(?:rupay|rupees|rupee|rs\.?|pkr|روپے|روپیہ))|\b(?:aadha\s*paav|aadha\s*pao|adha\s*pao|dedh\s*paav|dedh\s*pao|paav|pao|paao|aadha|adha|dedh|derh|dhai|dhaai|sava|sawa|teen\s*pao|paune)\b)/gi
        )
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 1) {
        result.push(...parts);
        continue;
      }
      result.push(line);
      continue;
    }

    const parts = line
      .split(meatBoundary)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      result.push(...parts);
    } else {
      result.push(line);
    }
  }
  return result;
}

/**
 * Matches all 9 chicken specialty categories from Urdu, Roman-Urdu, or English butcher terminology.
 * Checks SPECIFIC cuts BEFORE general "chicken"/"murgi" so e.g. "desi murgi" -> desi_murgi,
 * "chicken qeema" -> qeema, "live chicken" -> live_chicken, "kaleji pota" -> kaleji_pota.
 */
function detectMeatCategory(segment: string): MeatCategory | null {
  const s = segment.toLowerCase();

  if (/(qeema|keema|kima|qima|mince|قیمہ|قيمه|قیمے)/.test(s)) {
    return 'qeema';
  }
  if (/(kaleji|pota|gizzard|liver|giblet|کلیجی|پوٹا)/.test(s)) {
    return 'kaleji_pota';
  }
  if (/(desi\s*murgi|desi\s*murghi|desi\s*chicken|\bdesi\b|دیسی\s*مرغی|دیسی\s*چکن|\bدیسی\b)/.test(s)) {
    return 'desi_murgi';
  }
  if (/(live\s*chicken|zinda\s*murgi|zinda\s*murghi|zinda\s*chicken|\blive\b|\bzinda\b|زندہ\s*مرغی|زندہ\s*چکن|زندہ)/.test(s)) {
    return 'live_chicken';
  }
  if (/(boneless|bone\s*less|bina\s*haddi|بون\s*لیس|بونلیس|بغیر\s*ہڈی)/.test(s)) {
    return 'boneless';
  }
  if (/(\bchest\b|\bseena\b|\bsina\b|\bbreast\b|سینہ|سینے|بریسٹ)/.test(s)) {
    return 'chest';
  }
  if (/(leg\s*piece|\bleg\b|drumstick|\btang\b|\btaang\b|\bran\b|\braan\b|لیگ\s*پیس|لیگ|ٹانگ|ران)/.test(s)) {
    return 'leg';
  }
  if (/(\bwings\b|\bwing\b|\bpar\b|ونگز|ونگ|\bپر\b)/.test(s)) {
    return 'wings';
  }
  if (/(chicken|chiken|chkn|murghi|murgi|broiler|\bmix\b|چکن|مرغی|برائلر|مرغ|مکس)/.test(s)) {
    return 'chicken';
  }
  return null;
}

function parseAmountPkr(segment: string): number | null {
  const s = normalizeUrduDigits(segment).toLowerCase();
  const match = s.match(
    /(\d+(?:\.\d+)?)\s*(?:rupay|rupees|rupee|rupiya|rupya|rs\.?|pkr|روپے|روپیہ|روپیه)/i
  );
  if (match) {
    const val = Math.round(parseFloat(match[1]));
    if (val > 0 && val <= 5000000) return val;
  }
  const prefixMatch = s.match(/(?:rs\.?|pkr)\s*(\d+(?:\.\d+)?)/i);
  if (prefixMatch) {
    const val = Math.round(parseFloat(prefixMatch[1]));
    if (val > 0 && val <= 5000000) return val;
  }
  return null;
}

/**
 * Complete Pakistani micro-weight dictionary converted into exact grams.
 * Compound phrases are ALWAYS checked BEFORE base words so:
 *  - "aadha paav" / "adha pao" / "125 gram" -> 125g (0.125 KG)
 *  - "dedh paav" / "dedh pao" / "375 gram" -> 375g (0.375 KG)
 *  - "paav" / "pao" / "ek pao" / "250 gram" -> 250g (0.25 KG)
 *  - "aadha kilo" / "500 gram" -> 500g (0.5 KG)
 *  - "teen pao" / "750 gram" -> 750g (0.75 KG)
 *  - "sava kilo" / "sawa kilo" -> 1250g (1.25 KG)
 *  - "dedh kilo" -> 1500g (1.5 KG)
 *  - "paune do" -> 1750g (1.75 KG)
 *  - "sawa do" -> 2250g (2.25 KG)
 *  - "dhai kilo" -> 2500g (2.5 KG)
 */
export function parseWeightGrams(segment: string): number | null {
  const s = normalizeUrduDigits(segment).toLowerCase();

  // 1. Micro-weights & compound paav phrases FIRST!
  if (
    /(aadha\s*paav|aadha\s*pao|adha\s*paav|adha\s*pao|adhe\s*pao|half\s*paav|half\s*pao|آدھا\s*پاؤ|آدھا\s*پاو|ادھا\s*پاؤ|ادھا\s*پاو|125\s*(?:g|gm|gms|gram|grams|گرام)?)/.test(
      s
    ) &&
    /(aadha|adha|adhe|half|آدھا|ادھا|125)/.test(s)
  ) {
    if (/(aadha\s*paav|aadha\s*pao|adha\s*paav|adha\s*pao|adhe\s*pao|half\s*paav|half\s*pao|آدھا\s*پاؤ|آدھا\s*پاو|ادھا\s*پاؤ|ادھا\s*پاو)/.test(s)) {
      return 125;
    }
    if (/\b125\s*(?:g|gm|gms|gram|grams|گرام)(?![a-z])/i.test(s)) {
      return 125;
    }
  }
  if (/(dedh\s*paav|dedh\s*pao|derh\s*paav|derh\s*pao|ڈیڑھ\s*پاؤ|ڈیڑھ\s*پاو|ڈیرھ\s*پاؤ)/.test(s)) {
    return 375;
  }
  if (/(teen\s*paav|teen\s*pao|tin\s*pao|3\s*pao|3\s*paav|تین\s*پاؤ|تین\s*پاو)/.test(s)) {
    return 750;
  }

  // 2. Multi-word kilo fractions
  if (/(paune\s*do|pone\s*do|پونے\s*دو)/.test(s)) return 1750;
  if (/(paune\s*teen|pone\s*teen|پونے\s*تین)/.test(s)) return 2750;
  if (/(paune\s*ek|pone\s*ek|پونے\s*ایک)/.test(s)) return 750;
  if (/(sawa\s*do|sava\s*do|سوا\s*دو)/.test(s)) return 2250;
  if (/(sawa\s*teen|sava\s*teen|سوا\s*تین)/.test(s)) return 3250;
  if (/(sawa\s*(?:ek\s*)?kilo|sava\s*(?:ek\s*)?kilo|sawa\s*kg|sava\s*kg|سوا\s*کلو)/.test(s))
    return 1250;
  if (/(dhai|dhaai|2\.5\s*k|ڈھائی|ڈھائ)/.test(s)) return 2500;
  if (/(dedh|derh|daidh|dehr|1\.5\s*k|ڈیڑھ|ڈیرھ)/.test(s)) return 1500;
  if (/(aadha\s*kilo|adha\s*kilo|aadha\s*kg|adha\s*kg|half\s*kilo|half\s*kg|آدھا\s*کلو|آدھے\s*کلو|نصف\s*کلو)/.test(s))
    return 500;
  if (/(ek\s*paav|aik\s*paav|ek\s*pao|aik\s*pao|1\s*paav|1\s*pao|ایک\s*پاؤ|ایک\s*پاو)/.test(s))
    return 250;

  // 3. Base single-word Urdu weights
  if (/(\bpaav\b|\bpao\b|\bpaao\b|پاؤ|پاو)/.test(s)) return 250;
  if (/(aadha|adha|adhe|half|آدھا|آدھے|نصف)/.test(s)) return 500;

  // 4. Written word numbers before kilo
  if (/(?:^|\s)(?:ek|aik|one|ایک)\s*(?:kilo|kg|کلو)/.test(s)) return 1000;
  if (/(?:^|\s)(?:do|two|دو)\s*(?:kilo|kg|کلو)/.test(s)) return 2000;
  if (/(?:^|\s)(?:teen|tin|three|تین)\s*(?:kilo|kg|کلو)/.test(s)) return 3000;
  if (/(?:^|\s)(?:chaar|char|four|چار)\s*(?:kilo|kg|کلو)/.test(s)) return 4000;
  if (/(?:^|\s)(?:paanch|panch|five|پانچ)\s*(?:kilo|kg|کلو)/.test(s)) return 5000;

  // 5. Numeric KG + optional grams ("1.5 kg", "2kg", "1 kg 250 g", "375 gram", "125g")
  const kgMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|کلو)/i);
  const gmMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:gm|gms|gram|grams|g|گرام)(?![a-z])/i);

  if (kgMatch || gmMatch) {
    const kg = kgMatch ? parseFloat(kgMatch[1]) : 0;
    const gm = gmMatch ? parseFloat(gmMatch[1]) : 0;
    const total = Math.round(kg * 1000 + gm);
    if (total > 0 && total <= 500000) return total;
  }

  // 6. Bare number right next to meat item ("boneless 125", "chicken 2", "qeema 500")
  const bareMatch = s.match(/\b(\d+(?:\.\d+)?)\b/);
  if (bareMatch) {
    const num = parseFloat(bareMatch[1]);
    if (num > 0) {
      if (num >= 50 && num <= 50000) return Math.round(num);
      if (num < 50) return Math.round(num * 1000);
    }
  }

  return null;
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function findMatchingCustomer(
  text: string,
  suggestions: MergedCustomerSuggestion[]
): MergedCustomerSuggestion | null {
  const lower = text.toLowerCase();
  const sorted = [...suggestions].sort((a, b) => b.name.length - a.name.length);

  for (const cust of sorted) {
    const nameLower = cust.name.trim().toLowerCase();
    if (nameLower.length >= 2 && lower.includes(nameLower)) {
      return cust;
    }
  }

  const tokens = lower.split(/[^a-z0-9\u0600-\u06FF]+/).filter((w) => w.length >= 3);
  for (const cust of sorted) {
    const firstWord = cust.name
      .trim()
      .toLowerCase()
      .split(/\s+/)[0]
      .replace(/[()]/g, '');
    if (firstWord.length < 3) continue;
    if (tokens.includes(firstWord)) {
      return cust;
    }
  }

  for (const cust of sorted) {
    const firstWord = cust.name
      .trim()
      .toLowerCase()
      .split(/\s+/)[0]
      .replace(/[()]/g, '');
    if (firstWord.length < 4 || !/^[a-z]+$/.test(firstWord)) continue;
    for (const tok of tokens) {
      if (tok.length < 4 || !/^[a-z]+$/.test(tok)) continue;
      if (Math.abs(tok.length - firstWord.length) > 2) continue;
      if (editDistance(tok, firstWord) <= 1) {
        return cust;
      }
    }
  }

  return null;
}

const NON_NAME_WORDS = new Set([
  'aadha', 'adha', 'adhe', 'half', 'paav', 'pao', 'paao', 'kilo', 'kg', 'kgs', 'gram', 'grams', 'gm',
  'dedh', 'derh', 'dhai', 'dhaai', 'sava', 'sawa', 'teen', 'tin', 'paune', 'pone', 'ek', 'aik', 'do',
  'chicken', 'murgi', 'murghi', 'broiler', 'mix', 'boneless', 'chest', 'seena', 'sina', 'breast',
  'leg', 'piece', 'drumstick', 'tang', 'taang', 'ran', 'raan', 'wings', 'wing', 'par',
  'qeema', 'keema', 'mince', 'kaleji', 'pota', 'gizzard', 'liver', 'live', 'zinda', 'desi',
  'beef', 'gosht', 'bada', 'bara', 'bachia', 'bachhiya', 'udhaar', 'udhar', 'khata', 'baqi', 'baki', 'credit',
  'cash', 'naqad', 'rupay', 'rupees', 'rupee', 'rs', 'pkr', 'bill', 'order', 'aur', 'and', 'hai', 'hain',
  'dena', 'dedo', 'de', 'dal', 'likh', 'bana', 'please', 'ka', 'ke', 'ki', 'ko', 'naam', 'mein', 'me',
  'آدھا', 'پاؤ', 'پاو', 'کلو', 'گرام', 'ڈیڑھ', 'ڈھائی', 'سوا', 'تین', 'پونے', 'ایک', 'دو',
  'چکن', 'مرغی', 'برائلر', 'مکس', 'بون', 'لیس', 'سینہ', 'سینے', 'لیگ', 'پیس', 'ٹانگ', 'ران', 'ونگز', 'پر',
  'قیمہ', 'کلیجی', 'پوٹا', 'زندہ', 'دیسی', 'بیف', 'گوشت', 'بڑا', 'بچھیا',
  'ادھار', 'کھاتہ', 'باقی', 'نقد', 'روپے', 'بل', 'اور', 'ہے', 'ہیں', 'دینا', 'لکھ', 'بنا',
  'کا', 'کے', 'کی', 'کو', 'نام', 'میں',
]);

function titleCaseName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (/^[a-zA-Z]/.test(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(' ');
}

/**
 * Extracts a spoken customer name from ANY position in a Pakistani Urdu / Roman-Urdu sentence:
 *  - Start: "Shahid bhai ka aadha paav boneless" -> "Shahid Bhai"
 *  - Middle: "2 kilo chicken Imran ko aur qeema" -> "Imran"
 *  - End: "aadha paav boneless hai Shahid bhai ka" -> "Shahid Bhai"
 * Preserves respectful titles (Bhai, Sahab, Uncle, Baji) and strips fillers (ka, ke, ki, ko, hai, dena).
 */
export function extractSpokenCustomerName(rawText: string): string {
  const cleaned = normalizeUrduDigits(rawText)
    .replace(/[،,.;:!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Pattern A: [Name] (bhai|sahab|sahib|uncle|baji) [optional: ka/ke/ki/ko/ke naam]
  const honorificPatterns = [
    /(?:^|\s)((?:[A-Za-z]{2,}\s+)?[A-Za-z]{2,}\s+(?:bhai|sahab|sahib|uncle|baji))(?:\s+(?:ke\s+naam|ka|ke|ki|ko|hai|hain|dena|likh\s*do|de\s*do))?(?=\s|$)/i,
    /(?:^|\s)((?:[\u0600-\u06FF]{2,}\s+)?[\u0600-\u06FF]{2,}\s+(?:بھائی|صاحب|انکل|باجی))(?:\s+(?:کے\s+نام|کا|کے|کی|کو|ہے|ہیں|دینا|لکھ\s*دو|دے\s*دو))?(?=\s|$)/,
  ];

  for (const rx of honorificPatterns) {
    const m = cleaned.match(rx);
    if (m?.[1]) {
      const candidateTokens = m[1]
        .trim()
        .split(/\s+/)
        .filter((w) => {
          const lw = w.toLowerCase();
          if (['bhai', 'sahab', 'sahib', 'uncle', 'baji', 'بھائی', 'صاحب', 'انکل', 'باجی'].includes(lw)) {
            return true;
          }
          return !NON_NAME_WORDS.has(lw);
        });
      // Must contain at least one actual name token BEFORE the honorific
      if (candidateTokens.length >= 2) {
        return titleCaseName(candidateTokens.join(' '));
      }
    }
  }

  // Pattern B: [Name] (ke naam | ka | ke | ki | ko) where [Name] is not a meat/weight/filler word
  const possessivePatterns = [
    /(?:^|\s)([A-Za-z]{3,})(?:\s+(?:ke\s+naam|ka|ke|ki|ko))(?:\s|$)/gi,
    /(?:^|\s)([\u0600-\u06FF]{2,})(?:\s+(?:کے\s+نام|کا|کے|کی|کو))(?:\s|$)/g,
  ];

  for (const rx of possessivePatterns) {
    let m: RegExpExecArray | null;
    while ((m = rx.exec(cleaned)) !== null) {
      const token = m[1]?.trim();
      if (!token) continue;
      if (NON_NAME_WORDS.has(token.toLowerCase())) continue;
      return titleCaseName(token);
    }
  }

  return '';
}

export interface ParsedOrderResult {
  items: ReceiptLineItem[];
  matchedCustomer: MergedCustomerSuggestion | null;
  spokenCustomerName: string; // Preserves new spoken name even if not yet saved
  isUdhaar: boolean;
  rawText: string;
  source?: 'gemini' | 'offline';
}

/**
 * Offline regex parser with full Pakistani butcher micro-weight & name dictionary.
 */
export function parseSmartOrder(
  rawText: string,
  rates: DailyRates,
  suggestions: MergedCustomerSuggestion[]
): ParsedOrderResult {
  const normalized = normalizeUrduDigits(rawText).trim();
  const lower = normalized.toLowerCase();

  const isUdhaar = /(udhaar|udhar|credit|khata|baqi|baki|ادھار|اُدھار|کھاتہ|کھاتے|باقی)/.test(
    lower
  );

  // First try matching saved customer directory; if not found, extract raw spoken customer name
  const matchedCustomer = findMatchingCustomer(normalized, suggestions);
  const spokenCustomerName = matchedCustomer
    ? matchedCustomer.name
    : extractSpokenCustomerName(normalized);

  const segments = splitOrderSegments(normalized);
  const items: ReceiptLineItem[] = [];

  for (const seg of segments) {
    const category = detectMeatCategory(seg);
    if (!category) continue;

    const ratePerKg = rates[category] || MEAT_MAP[category].defaultRate;
    const explicitRupees = parseAmountPkr(seg);

    if (explicitRupees && explicitRupees > 0) {
      const weightGrams = Math.max(1, Math.round((explicitRupees / ratePerKg) * 1000));
      items.push({
        category,
        weightGrams,
        ratePerKg,
        totalAmount: explicitRupees,
      });
      continue;
    }

    const weightGrams = parseWeightGrams(seg) ?? 1000;
    const totalAmount = Math.max(1, Math.round((weightGrams / 1000) * ratePerKg));

    items.push({
      category,
      weightGrams,
      ratePerKg,
      totalAmount,
    });
  }

  return {
    items,
    matchedCustomer,
    spokenCustomerName,
    isUdhaar,
    rawText: normalized,
    source: 'offline',
  };
}

interface ServerParseResponse {
  source?: string;
  customerName?: string;
  paymentType?: 'cash' | 'udhaar';
  items?: Array<{
    itemType: MeatCategory;
    weightKg: number;
    amountPkr: number;
  }>;
}

/**
 * Sends full spoken transcript, saved customer names, and today's rates to the server-side
 * Gemini parser (/api/parse-order). Automatically falls back to the offline Pakistani
 * regex parser if offline, slow, or error.
 */
export async function parseOrderWithGemini(
  rawText: string,
  rates: DailyRates,
  suggestions: MergedCustomerSuggestion[],
  timeoutMs = 8000
): Promise<ParsedOrderResult> {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return {
      items: [],
      matchedCustomer: null,
      spokenCustomerName: '',
      isUdhaar: false,
      rawText: '',
      source: 'offline',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch('/api/parse-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: cleaned,
        customerNames: suggestions.map((s) => s.name),
        rates: {
          chicken: rates.chicken || MEAT_MAP.chicken.defaultRate,
          boneless: rates.boneless || MEAT_MAP.boneless.defaultRate,
          chest: rates.chest || MEAT_MAP.chest.defaultRate,
          leg: rates.leg || MEAT_MAP.leg.defaultRate,
          wings: rates.wings || MEAT_MAP.wings.defaultRate,
          qeema: rates.qeema || MEAT_MAP.qeema.defaultRate,
          kaleji_pota: rates.kaleji_pota || MEAT_MAP.kaleji_pota.defaultRate,
          live_chicken: rates.live_chicken || MEAT_MAP.live_chicken.defaultRate,
          desi_murgi: rates.desi_murgi || MEAT_MAP.desi_murgi.defaultRate,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return parseSmartOrder(cleaned, rates, suggestions);
    }

    const data = (await res.json()) as ServerParseResponse;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const items: ReceiptLineItem[] = [];

    for (const entry of rawItems) {
      if (!entry || !(entry.itemType in MEAT_MAP)) {
        continue;
      }
      const ratePerKg = rates[entry.itemType] || MEAT_MAP[entry.itemType].defaultRate;
      const weightGrams = Math.max(1, Math.round(Number(entry.weightKg) * 1000));
      const totalAmount =
        Number.isFinite(Number(entry.amountPkr)) && Number(entry.amountPkr) > 0
          ? Math.round(Number(entry.amountPkr))
          : Math.max(1, Math.round((weightGrams / 1000) * ratePerKg));

      items.push({
        category: entry.itemType,
        weightGrams,
        ratePerKg,
        totalAmount,
      });
    }

    let matchedCustomer: MergedCustomerSuggestion | null = null;
    const nameFromAi = typeof data.customerName === 'string' ? data.customerName.trim() : '';
    if (nameFromAi) {
      matchedCustomer =
        suggestions.find((s) => s.name.trim().toLowerCase() === nameFromAi.toLowerCase()) ??
        findMatchingCustomer(nameFromAi, suggestions);
    }

    // Preserve exact spoken name even if NOT yet in saved customers (NEVER overwrite with Walk-in!)
    const spokenCustomerName = matchedCustomer
      ? matchedCustomer.name
      : nameFromAi || extractSpokenCustomerName(cleaned);

    return {
      items,
      matchedCustomer,
      spokenCustomerName,
      isUdhaar: data.paymentType === 'udhaar',
      rawText: cleaned,
      source: 'gemini',
    };
  } catch {
    return parseSmartOrder(cleaned, rates, suggestions);
  } finally {
    window.clearTimeout(timer);
  }
}
