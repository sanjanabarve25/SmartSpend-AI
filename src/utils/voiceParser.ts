import { AssistantLanguage, ExpenseCategory } from '../types';

export interface VoiceParseResult {
  transcript: string;
  language: AssistantLanguage;
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  description: string;
  confidence: {
    merchant: number;
    amount: number;
    category: number;
    date: number;
  };
}

export interface VoicePresetSample {
  id: string;
  language: AssistantLanguage;
  label: string;
  transcript: string;
}

export const VOICE_DEMO_PRESETS: VoicePresetSample[] = [
  {
    id: 'vp-en',
    language: 'en',
    label: 'English: Lunch at Taj Cafe',
    transcript: 'Spent 650 rupees on lunch at Taj Cafe today for client sync',
  },
  {
    id: 'vp-hi',
    language: 'hi',
    label: 'Hindi (हिन्दी): Cab & Travel',
    transcript: 'कल एयरपोर्ट के लिए उबर कैब पर 820 रुपये खर्च किए',
  },
  {
    id: 'vp-mr',
    language: 'mr',
    label: 'Marathi (मराठी): Broadband Utility',
    transcript: 'आज एअरटेल फायबर बिलासाठी 1499 रुपये भरले',
  },
];

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

function normalizeDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
}

function inferDateFromTranscript(lower: string): { date: string; confidence: number } {
  const now = new Date();
  if (
    lower.includes('yesterday') ||
    lower.includes('kal') ||
    lower.includes('कल') ||
    lower.includes('काल')
  ) {
    const yest = new Date(now.getTime() - 86400000);
    return { date: yest.toISOString().slice(0, 10), confidence: 92 };
  }
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return { date: isoMatch[1], confidence: 95 };
  }
  return {
    date: now.toISOString().slice(0, 10),
    confidence:
      lower.includes('today') ||
      lower.includes('aaj') ||
      lower.includes('आज')
        ? 96
        : 84,
  };
}

function inferCategoryFromTranscript(
  lower: string,
  availableCategories: string[]
): { category: ExpenseCategory; confidence: number } {
  const rules: Array<{ keywords: string[]; category: ExpenseCategory }> = [
    {
      keywords: [
        'lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'chai', 'food', 'meal', 'restaurant', 'cafe', 'swiggy', 'zomato',
        'खाना', 'खाने', 'चाय', 'कॉफी', 'नाश्ता', 'khana', 'जेवण', 'जेवणासाठी', 'नाष्टा',
      ],
      category: 'Food',
    },
    {
      keywords: [
        'cab', 'uber', 'ola', 'taxi', 'flight', 'indigo', 'vistara', 'train', 'metro', 'bus', 'travel', 'auto', 'airport',
        'कैब', 'उबर', 'ट्रेन', 'फ्लाइट', 'सफर', 'यात्रा', 'प्रवास', 'कॅब', 'एअरपोर्ट',
      ],
      category: 'Travel',
    },
    {
      keywords: [
        'hotel', 'stay', 'room', 'marriott', 'lodge', 'accommodation',
        'होटल', 'रूम', 'ठहरने', 'हॉटेल',
      ],
      category: 'Accommodation',
    },
    {
      keywords: [
        'wifi', 'fiber', 'broadband', 'airtel', 'jio', 'electricity', 'bill', 'internet', 'recharge', 'mobile',
        'बिल', 'बिलासाठी', 'रिचार्ज', 'इंटरनेट', 'फायबर', 'बिजली', 'वीज',
      ],
      category: 'Utilities',
    },
    {
      keywords: ['netflix', 'spotify', 'adobe', 'aws', 'subscription', 'plan', 'सदस्यता'],
      category: 'Subscriptions',
    },
    {
      keywords: ['medicine', 'doctor', 'pharmacy', 'hospital', 'health', 'दवा', 'औषध'],
      category: 'Healthcare',
    },
    {
      keywords: ['stationery', 'keyboard', 'mouse', 'laptop', 'office', 'amazon', 'supplies', 'प्रिंट'],
      category: 'Office Supplies',
    },
  ];

  for (const r of rules) {
    if (r.keywords.some((kw) => lower.includes(kw))) {
      const matched = availableCategories.find(
        (c) => c.toLowerCase() === r.category.toLowerCase()
      );
      return { category: matched ?? r.category, confidence: 93 };
    }
  }
  return { category: (availableCategories[0] as ExpenseCategory) || 'Food', confidence: 76 };
}

function extractMerchant(raw: string): { merchant: string; confidence: number } {
  const lower = raw.toLowerCase();

  const knownMerchants: Array<{ match: string; name: string }> = [
    { match: 'taj cafe', name: 'Taj Cafe' },
    { match: 'ताज कैफे', name: 'Taj Cafe' },
    { match: 'abc restaurant', name: 'ABC Restaurant' },
    { match: 'uber', name: 'Uber Business' },
    { match: 'उबर', name: 'Uber Business' },
    { match: 'ola', name: 'Ola Cabs' },
    { match: 'airtel', name: 'Airtel Fiber' },
    { match: 'एअरटेल', name: 'Airtel Fiber' },
    { match: 'jio', name: 'JioFiber' },
    { match: 'swiggy', name: 'Swiggy' },
    { match: 'zomato', name: 'Zomato' },
    { match: 'indigo', name: 'IndiGo Airlines' },
    { match: 'vistara', name: 'Vistara Airlines' },
    { match: 'amazon', name: 'Amazon Business' },
    { match: 'netflix', name: 'Netflix' },
    { match: 'starbucks', name: 'Starbucks' },
    { match: 'blue tokai', name: 'Blue Tokai Coffee' },
  ];

  for (const km of knownMerchants) {
    if (lower.includes(km.match)) {
      return { merchant: km.name, confidence: 94 };
    }
  }

  // English "at <Merchant>" or "to <Merchant>"
  const atMatch = raw.match(/\b(?:at|to|from)\s+([A-Z][a-zA-Z0-9&'\s]{2,26})(?=\s+(?:today|yesterday|for|on|\d)|$)/i);
  if (atMatch?.[1]) {
    const cleaned = atMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    return { merchant: cleaned, confidence: 86 };
  }

  return { merchant: 'Voice Entry Merchant', confidence: 72 };
}

export function parseVoiceExpenseCommand(
  rawTranscript: string,
  language: AssistantLanguage,
  availableCategories: string[]
): VoiceParseResult {
  const normalized = normalizeDigits(rawTranscript).trim();
  const lower = normalized.toLowerCase();

  const amountMatch = lower.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : 0;
  const amountConfidence = amount > 0 ? 94 : 58;

  const { category, confidence: catConf } = inferCategoryFromTranscript(
    lower,
    availableCategories
  );
  const { date, confidence: dateConf } = inferDateFromTranscript(lower);
  const { merchant, confidence: merchConf } = extractMerchant(normalized);

  return {
    transcript: rawTranscript.trim(),
    language,
    merchant,
    amount,
    category,
    date,
    description: rawTranscript.trim(),
    confidence: {
      merchant: merchConf,
      amount: amountConfidence,
      category: catConf,
      date: dateConf,
    },
  };
}

export function getSpeechRecognitionCtor():
  | (new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    })
  | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as ReturnType<
    typeof getSpeechRecognitionCtor
  >;
}
