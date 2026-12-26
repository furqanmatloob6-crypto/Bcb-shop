import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MeatItemType =
  | 'chicken'
  | 'boneless'
  | 'chest'
  | 'leg'
  | 'wings'
  | 'qeema'
  | 'kaleji_pota'
  | 'live_chicken'
  | 'desi_murgi';
type PaymentType = 'cash' | 'udhaar';

interface ParseOrderRequestBody {
  transcript?: unknown;
  customerNames?: unknown;
  rates?: unknown;
}

interface ParsedItem {
  itemType: MeatItemType;
  weightKg: number;
  amountPkr: number;
}

interface ParsedOrderResponse {
  customerName: string;
  paymentType: PaymentType;
  items: ParsedItem[];
}

const VALID_ITEM_TYPES = new Set<MeatItemType>([
  'chicken',
  'boneless',
  'chest',
  'leg',
  'wings',
  'qeema',
  'kaleji_pota',
  'live_chicken',
  'desi_murgi',
]);

const DEFAULT_RATES: Record<MeatItemType, number> = {
  chicken: 620,
  boneless: 980,
  chest: 780,
  leg: 680,
  wings: 480,
  qeema: 850,
  kaleji_pota: 420,
  live_chicken: 430,
  desi_murgi: 1250,
};

function clampRate(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(50000, Math.max(1, Math.round(n)));
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ORDER_SCHEMA = {
  type: 'object',
  properties: {
    customerName: {
      type: 'string',
      description:
        'Spoken customer name extracted from start, middle, or end of the sentence (e.g. "Shahid bhai ka aadha paav boneless" or "aadha paav boneless hai Shahid bhai ka" -> "Shahid Bhai"). If it matches a Saved Customer Name (fuzzy/transliterated), return that EXACT saved name. If it is a NEW spoken customer name not in the list, return the cleaned spoken name with respectful title preserved (e.g. "Shahid Bhai", "Imran Sahab", "Ayesha Baji", "Tariq Uncle"), stripping filler words (ka, ke, ki, ko, hai, dena, likh do, ke naam). Return "" ONLY if NO customer name was spoken at all.',
    },
    paymentType: {
      type: 'string',
      enum: ['cash', 'udhaar'],
      description:
        'Set to "udhaar" if words like udhaar, udhar, khata, baqi, baki, credit, ادھار, کھاتہ, باقی appear. Otherwise "cash".',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          itemType: {
            type: 'string',
            enum: [
              'chicken',
              'boneless',
              'chest',
              'leg',
              'wings',
              'qeema',
              'kaleji_pota',
              'live_chicken',
              'desi_murgi',
            ],
            description:
              'Exact chicken specialty item: chicken/murgi/broiler/mix -> chicken; boneless/bina haddi -> boneless; chest/seena/sina/breast -> chest; leg/leg piece/tang/ran -> leg; wings/wing/par -> wings; qeema/keema/chicken qeema -> qeema; kaleji/pota/kaleji pota/gizzard/liver -> kaleji_pota; live/live chicken/zinda/zinda murgi -> live_chicken; desi/desi murgi/desi chicken -> desi_murgi.',
          },
          weightKg: {
            type: 'number',
            description:
              'Exact weight in KG using Pakistani micro-weights: aadha paav/adha pao/125g=0.125, paav/pao/ek pao/250g=0.25, dedh pao/375g=0.375, aadha kilo/500g=0.5, teen pao/750g=0.75, ek kilo=1, sava/sawa kilo=1.25, dedh kilo=1.5, paune do=1.75, dhai kilo=2.5. For rupee-based orders ("500 rupay ka chicken"), compute weightKg = amountPkr / itemRatePerKg rounded to 3 decimal places.',
          },
          amountPkr: {
            type: 'number',
            description:
              'Total price in Pakistani Rupees (rounded integer). For rupee-based orders keep the spoken PKR amount; for weight-based orders compute Math.round(weightKg * itemRatePerKg).',
          },
        },
        required: ['itemType', 'weightKg', 'amountPkr'],
      },
    },
  },
  required: ['customerName', 'paymentType', 'items'],
} as const;

function sanitizeGeminiOutput(
  raw: unknown,
  rates: Record<MeatItemType, number>,
  customerNames: string[]
): ParsedOrderResponse {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawCust = typeof obj.customerName === 'string' ? obj.customerName.trim() : '';

  // Verify returned customerName matches saved list closely (case-insensitive)
  let customerName = '';
  if (rawCust) {
    const exact = customerNames.find(
      (n) => n.trim().toLowerCase() === rawCust.toLowerCase()
    );
    customerName = exact ?? rawCust.slice(0, 80);
  }

  const paymentType: PaymentType = obj.paymentType === 'udhaar' ? 'udhaar' : 'cash';

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: ParsedItem[] = [];
  for (const entry of rawItems.slice(0, 30)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const itemType = item.itemType as MeatItemType;
    if (!VALID_ITEM_TYPES.has(itemType)) continue;

    const rate = rates[itemType] || DEFAULT_RATES[itemType];
    const parsedWeight = Number(item.weightKg);
    const parsedAmount = Number(item.amountPkr);

    let weightKg = Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 0;
    let amountPkr = Number.isFinite(parsedAmount) && parsedAmount > 0 ? Math.round(parsedAmount) : 0;

    if (weightKg <= 0 && amountPkr > 0) {
      weightKg = Math.round((amountPkr / rate) * 1000) / 1000;
    } else if (amountPkr <= 0 && weightKg > 0) {
      amountPkr = Math.max(1, Math.round(weightKg * rate));
    } else if (weightKg > 0 && amountPkr > 0) {
      // If model's amount is within 5% of rate math, snap cleanly to exact integer rupees;
      // otherwise preserve explicit rupee-based order amount (e.g. "500 rupay ka chicken").
      const expected = Math.round(weightKg * rate);
      if (Math.abs(amountPkr - expected) <= Math.max(2, expected * 0.02)) {
        amountPkr = expected;
      }
    }

    if (weightKg <= 0 || weightKg > 500 || amountPkr <= 0 || amountPkr > 50000000) {
      continue;
    }

    items.push({
      itemType,
      weightKg: Math.round(weightKg * 1000) / 1000,
      amountPkr,
    });
  }

  return { customerName, paymentType, items };
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/parse-order', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as ParseOrderRequestBody;
      const transcript =
        typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 1000) : '';

      if (!transcript) {
        res.status(400).json({ error: 'Transcript is required.' });
        return;
      }

      const customerNames = Array.isArray(body.customerNames)
        ? body.customerNames
            .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
            .map((n) => n.trim().slice(0, 80))
            .slice(0, 200)
        : [];

      const rawRates =
        body.rates && typeof body.rates === 'object'
          ? (body.rates as Record<string, unknown>)
          : {};
      const rates: Record<MeatItemType, number> = {
        chicken: clampRate(rawRates.chicken, DEFAULT_RATES.chicken),
        boneless: clampRate(rawRates.boneless, DEFAULT_RATES.boneless),
        chest: clampRate(rawRates.chest, DEFAULT_RATES.chest),
        leg: clampRate(rawRates.leg, DEFAULT_RATES.leg),
        wings: clampRate(rawRates.wings, DEFAULT_RATES.wings),
        qeema: clampRate(rawRates.qeema, DEFAULT_RATES.qeema),
        kaleji_pota: clampRate(rawRates.kaleji_pota, DEFAULT_RATES.kaleji_pota),
        live_chicken: clampRate(rawRates.live_chicken, DEFAULT_RATES.live_chicken),
        desi_murgi: clampRate(rawRates.desi_murgi, DEFAULT_RATES.desi_murgi),
      };

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const systemInstruction = `You are a high-accuracy hands-free order parser for a noisy Pakistani chicken specialty butcher shop (BCB Shop).
Extract the customer name, payment method, and chicken order items from the shopkeeper's mixed Urdu / Roman-Urdu / English speech transcript.

STRICT TERMINOLOGY RULES:
- Chicken item mapping (use EXACT enum values; match SPECIFIC cuts before general "chicken"):
  * "qeema": qeema, keema, kima, mince, chicken qeema, قیمہ, قيمه, قیمے
  * "kaleji_pota": kaleji, pota, kaleji pota, gizzard, liver, giblets, کلیجی, پوٹا, کلیجی پوٹا
  * "desi_murgi": desi, desi murgi, desi murghi, desi chicken, دیسی, دیسی مرغی, دیسی چکن
  * "live_chicken": live, live chicken, zinda, zinda murgi, zinda murghi, زندہ, زندہ مرغی, زندہ چکن
  * "boneless": boneless, bone less, bina haddi, بون لیس, بونلیس, بغیر ہڈی
  * "chest": chest, seena, sina, breast, سینہ, سینے, بریسٹ
  * "leg": leg, leg piece, drumstick, tang, taang, ran, raan, لیگ, لیگ پیس, ٹانگ, ران
  * "wings": wings, wing, par, ونگز, ونگ, پر
  * "chicken": chicken, murgi, murghi, broiler, mix, چکن, مرغی, برائلر, مرغ, مکس
- Complete Pakistani micro-weight conversions to weightKg (CHECK COMPOUND PHRASES FIRST):
  * aadha paav / adha pao / aadha pao / half pao / آدھا پاؤ / آدھا پاو / 125 gram = 0.125
  * paav / pao / paao / ek pao / aik pao / 1 pao / پاؤ / پاو / 250 gram = 0.25
  * dedh paav / dedh pao / derh pao / ڈیڑھ پاؤ / ڈیڑھ پاو / 375 gram = 0.375
  * aadha kilo / adha kilo / half kg / آدھا کلو / نصف / 500 gram = 0.5
  * teen pao / teen paav / tin pao / 3 pao / تین پاؤ / تین پاو / paune ek / پونے ایک / 750 gram = 0.75
  * ek kilo / 1 kilo / 1kg / ایک کلو = 1
  * sava kilo / sawa kilo / سوا کلو = 1.25
  * dedh kilo / derh kilo / ڈیڑھ کلو = 1.5
  * paune do / pone do / پونے دو = 1.75
  * do kilo / 2kg / دو کلو = 2
  * sawa do / sava do / سوا دو = 2.25
  * dhai kilo / ڈھائی کلو = 2.5
  * grams (g / gm / gram / گرام) converted to KG (e.g. 125g=0.125, 250g=0.25, 375g=0.375, 500g=0.5, 750g=0.75)
- By-Rupees orders:
  * If spoken like "500 rupay ka chicken", "1000 rs beef", "750 روپے کا قیمہ", set amountPkr to that spoken rupee amount and calculate weightKg = amountPkr / itemRatePerKg (rounded to 3 decimal places).
- Payment type:
  * "udhaar" if words like udhaar, udhar, khata, baqi, baki, credit, ادھار, اُدھار, کھاتہ, باقی appear.
  * Otherwise "cash".
- Customer name extraction (START, MIDDLE, OR END of sentence):
  * Look carefully across the ENTIRE sentence for customer names:
    - Start: "Shahid bhai ka aadha paav boneless" -> "Shahid Bhai"
    - Middle: "2 kilo chicken Imran ko aur qeema" -> "Imran"
    - End: "aadha paav boneless hai Shahid bhai ka" -> "Shahid Bhai"
    - Possessive / honorific patterns: [Name] ka/ke/ki/ko/ke naam, bhai/sahab/sahib/uncle/baji (کا، کے، کی، کو، کے نام، بھائی، صاحب، انکل، باجی).
  * First, fuzzy match against the Saved Customer Names list (handling Urdu <-> English spellings like شاہد/Shahid, عمران/Imran, طارق/Tariq, سلمان/Salman, علی/Ali). If matched, return the EXACT saved name string.
  * If a name WAS spoken but is NOT in the Saved Customer Names list, ALWAYS return that exact spoken name cleaned in Title Case with respectful title preserved (e.g. "Shahid Bhai", "Imran Sahab", "Tariq Uncle", "Ayesha Baji") — strip trailing filler words (ka, ke, ki, ko, hai, hain, dena, de do, likh do, ke naam, ہے، دیں، لکھ دو).
  * Return "" ONLY when NO customer name was spoken anywhere in the sentence.
- Return only structured JSON matching the schema.`;

      const promptInput = JSON.stringify({
        transcript,
        todayRatesPerKgPkr: rates,
        savedCustomerNames: customerNames,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: promptInput,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ORDER_SCHEMA as unknown as Record<string, unknown>,
        },
      });

      const jsonText = interaction.output_text?.trim() || '';
      if (!jsonText) {
        res.status(502).json({ error: 'Empty response from Gemini API.' });
        return;
      }

      const parsedJson = JSON.parse(jsonText);
      const sanitized = sanitizeGeminiOutput(parsedJson, rates, customerNames);

      res.json({
        source: 'gemini',
        ...sanitized,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('[/api/parse-order] error:', message);
      res.status(502).json({
        error: 'Could not parse order with Gemini right now.',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`BCB Shop Manager server listening on http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
