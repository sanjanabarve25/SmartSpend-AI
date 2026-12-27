import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FilePlus2,
  FileWarning,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Scissors,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRESET_SAMPLE_RECEIPTS } from '../data/mockData';
import {
  AssistantLanguage,
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  ExtractedSnapshot,
  ExtractionConfidence,
  LineItem,
  PresetSampleReceipt,
  ReceiptAsset,
} from '../types';
import { convertToINR, formatCurrency, formatExchangeBadge } from '../utils/currency';
import { computeReceiptFingerprint, evaluateFraudRisk } from '../utils/intelligenceEngine';
import {
  computeLineItemTotals,
  evaluateExpensePolicies,
} from '../utils/policyEngine';
import {
  getSpeechRecognitionCtor,
  parseVoiceExpenseCommand,
  VOICE_DEMO_PRESETS,
} from '../utils/voiceParser';
import { ReceiptViewer } from '../components/ReceiptViewer';
import { PolicyImpactCard } from '../components/PolicyImpactCard';
import { PolicyGuardrailsStrip } from '../components/PolicyGuardrailsStrip';

const PIPELINE_STEPS = [
  'Validating file format & perceptual receipt hash',
  'Running optical character recognition (OCR)',
  'Extracting structured merchant, invoice #, tax & line items',
  'Checking field confidence, duplicates & fraud risk',
];

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.pdf'];

function inferCategoryFromFilename(name: string): ExpenseCategory {
  const lower = name.toLowerCase();
  if (lower.includes('cab') || lower.includes('uber') || lower.includes('flight') || lower.includes('rail')) {
    return 'Travel';
  }
  if (lower.includes('hotel') || lower.includes('stay') || lower.includes('marriott')) {
    return 'Accommodation';
  }
  if (lower.includes('fiber') || lower.includes('bill') || lower.includes('airtel')) {
    return 'Utilities';
  }
  if (lower.includes('office') || lower.includes('stationery') || lower.includes('amazon')) {
    return 'Office Supplies';
  }
  if (lower.includes('pharma') || lower.includes('apollo') || lower.includes('med')) {
    return 'Healthcare';
  }
  return 'Food';
}

export const UploadExpensePage: React.FC = () => {
  const {
    currentUser,
    expenses,
    categories,
    policyRules,
    uploadInitialMode,
    assistantLanguage,
    createExpense,
    setActiveView,
    setSelectedExpenseId,
  } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [entryTab, setEntryTab] = useState<'ocr' | 'voice' | 'manual'>(uploadInitialMode);
  const [mode, setMode] = useState<'dropzone' | 'processing' | 'verify'>(
    uploadInitialMode === 'manual' ? 'verify' : 'dropzone'
  );
  const [pipelineStepIdx, setPipelineStepIdx] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Voice entry state
  const [voiceLang, setVoiceLang] = useState<AssistantLanguage>(assistantLanguage);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');
  const [inputSource, setInputSource] = useState<'ocr' | 'voice' | 'manual'>(
    uploadInitialMode
  );

  // Verification / Form state
  const [submissionIdempotencyKey, setSubmissionIdempotencyKey] = useState<string>(
    () => `idem-init-${Date.now()}`
  );
  const [receiptAsset, setReceiptAsset] = useState<ReceiptAsset | undefined>(undefined);
  const [originalExtracted, setOriginalExtracted] = useState<ExtractedSnapshot | undefined>(
    undefined
  );
  const [confidence, setConfidence] = useState<ExtractionConfidence | undefined>(undefined);
  const [confirmedLowConfidence, setConfirmedLowConfidence] = useState<Record<string, boolean>>(
    {}
  );

  const [merchant, setMerchant] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [totalAmount, setTotalAmount] = useState<string>('0');
  const [taxAmount, setTaxAmount] = useState<string>('0');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [aiSuggestedCategory, setAiSuggestedCategory] = useState<ExpenseCategory>('Food');
  const [description, setDescription] = useState('');
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setEntryTab(uploadInitialMode);
    if (uploadInitialMode === 'manual') {
      handleStartManualEntry();
    } else {
      setMode('dropzone');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadInitialMode]);

  const startSimulatedPipeline = (onComplete: () => void) => {
    setMode('processing');
    setPipelineStepIdx(0);
    window.setTimeout(() => setPipelineStepIdx(1), 380);
    window.setTimeout(() => setPipelineStepIdx(2), 780);
    window.setTimeout(() => setPipelineStepIdx(3), 1180);
    window.setTimeout(() => {
      onComplete();
      setMode('verify');
    }, 1580);
  };

  const handlePresetSample = (sample: PresetSampleReceipt) => {
    setUploadError('');
    setFormError('');
    setInputSource('ocr');
    setSubmissionIdempotencyKey(`idem-${sample.id}-${Date.now()}`);
    startSimulatedPipeline(() => {
      const receiptHash = computeReceiptFingerprint({
        fileName: sample.fileName,
        fileSizeBytes: sample.fileSizeBytes,
        merchant: sample.extracted.merchant,
        date: sample.extracted.date,
        totalAmount: sample.extracted.totalAmount,
        billNumber: sample.extracted.billNumber,
      });
      const asset: ReceiptAsset = {
        fileName: sample.fileName,
        fileType: 'sample',
        sampleKey: sample.id,
        fileSizeBytes: sample.fileSizeBytes,
        receiptHash,
        billNumber: sample.extracted.billNumber,
      };
      setReceiptAsset(asset);
      setOriginalExtracted(sample.extracted);
      setConfidence(sample.confidence);
      setConfirmedLowConfidence({});
      setMerchant(sample.extracted.merchant);
      setBillNumber(sample.extracted.billNumber ?? '');
      setDate(sample.extracted.date);
      setTotalAmount(String(sample.extracted.totalAmount));
      setTaxAmount(String(sample.extracted.taxAmount));
      setCurrency(sample.extracted.currency);
      setCategory(sample.extracted.category);
      setAiSuggestedCategory(sample.extracted.category);
      setDescription(sample.description);
      setLineItems(
        sample.extracted.lineItems.map((li) => ({
          ...li,
          category: sample.extracted.category,
          reimbursable: true,
        }))
      );
    });
  };

  const handleRealFile = (file: File) => {
    setUploadError('');
    setFormError('');
    setInputSource('ocr');
    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXT.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_MIME.includes(file.type);

    if (!hasValidExt && !hasValidMime) {
      setUploadError(
        `Unsupported file type "${file.name}". Please upload a JPG, JPEG, PNG, or PDF receipt.`
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError(
        `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(
          2
        )} MB, exceeding the 10 MB limit.`
      );
      return;
    }

    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const guessedCategory = inferCategoryFromFilename(file.name);
    const reader = new FileReader();

    reader.onload = () => {
      const previewDataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      const cleanedMerchant =
        baseName.length > 2
          ? baseName.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 32)
          : 'Uploaded Vendor';

      const syntheticAmount = guessedCategory === 'Travel' ? 1850 : 920;
      const syntheticTax = Number((syntheticAmount * 0.05).toFixed(2));
      const today = new Date().toISOString().slice(0, 10);
      const genBill = `INV-${Math.floor(1000 + Math.random() * 8999)}`;

      const extracted: ExtractedSnapshot = {
        merchant: cleanedMerchant,
        date: today,
        totalAmount: syntheticAmount,
        taxAmount: syntheticTax,
        currency: 'INR',
        category: guessedCategory,
        billNumber: genBill,
        lineItems: [
          {
            id: `li-${Date.now()}`,
            description: `${guessedCategory} Receipt Item`,
            quantity: 1,
            unitPrice: Number((syntheticAmount - syntheticTax).toFixed(2)),
            total: Number((syntheticAmount - syntheticTax).toFixed(2)),
          },
        ],
      };

      const synthConfidence: ExtractionConfidence = {
        merchant: 89,
        date: 92,
        totalAmount: isPdf ? 95 : 82,
        taxAmount: 87,
        currency: 98,
        category: 91,
      };

      const receiptHash = computeReceiptFingerprint({
        fileName: file.name,
        fileSizeBytes: file.size,
        merchant: extracted.merchant,
        date: extracted.date,
        totalAmount: extracted.totalAmount,
        billNumber: genBill,
      });

      startSimulatedPipeline(() => {
        setSubmissionIdempotencyKey(`idem-file-${file.name}-${Date.now()}`);
        setReceiptAsset({
          fileName: file.name,
          fileType: isPdf ? 'pdf' : 'image',
          previewDataUrl: isPdf ? undefined : previewDataUrl,
          fileSizeBytes: file.size,
          receiptHash,
          billNumber: genBill,
        });
        setOriginalExtracted(extracted);
        setConfidence(synthConfidence);
        setConfirmedLowConfidence({});
        setMerchant(extracted.merchant);
        setBillNumber(genBill);
        setDate(extracted.date);
        setTotalAmount(String(extracted.totalAmount));
        setTaxAmount(String(extracted.taxAmount));
        setCurrency(extracted.currency);
        setCategory(extracted.category);
        setAiSuggestedCategory(extracted.category);
        setDescription(`Expense claim from ${file.name}`);
        setLineItems(
          extracted.lineItems.map((li) => ({
            ...li,
            category: extracted.category,
            reimbursable: true,
          }))
        );
      });
    };

    if (isPdf) {
      const fakeEvent = { target: { result: undefined } };
      reader.onload?.(fakeEvent as unknown as ProgressEvent<FileReader>);
    } else {
      reader.readAsDataURL(file);
    }
  };

  function handleStartManualEntry() {
    setUploadError('');
    setFormError('');
    setInputSource('manual');
    setSubmissionIdempotencyKey(`idem-manual-${Date.now()}`);
    setReceiptAsset(undefined);
    setOriginalExtracted(undefined);
    setConfidence(undefined);
    setConfirmedLowConfidence({});
    setMerchant('');
    setBillNumber('');
    setDate(new Date().toISOString().slice(0, 10));
    setTotalAmount('0');
    setTaxAmount('0');
    setCurrency('INR');
    setCategory('Food');
    setAiSuggestedCategory('Food');
    setDescription('');
    setLineItems([
      {
        id: `li-${Date.now()}`,
        description: '',
        quantity: 1,
        unitPrice: 0,
        total: 0,
        category: 'Food',
        reimbursable: true,
      },
    ]);
    setMode('verify');
  }

  const handleVoiceParse = (transcriptOverride?: string) => {
    const text = (transcriptOverride ?? voiceTranscript).trim();
    if (!text) {
      setVoiceStatus('Speak or type an expense command first (or click a demo sample).');
      return;
    }
    const parsed = parseVoiceExpenseCommand(text, voiceLang, categories);
    setInputSource('voice');
    setSubmissionIdempotencyKey(`idem-voice-${Date.now()}`);
    setReceiptAsset(undefined);
    setOriginalExtracted(undefined);
    setConfidence({
      merchant: parsed.confidence.merchant,
      date: parsed.confidence.date,
      totalAmount: parsed.confidence.amount,
      taxAmount: 90,
      currency: 99,
      category: parsed.confidence.category,
    });
    setConfirmedLowConfidence({});
    setMerchant(parsed.merchant);
    setBillNumber('');
    setDate(parsed.date);
    setTotalAmount(String(parsed.amount || 0));
    setTaxAmount(String(Math.round(parsed.amount * 0.05 * 100) / 100));
    setCurrency('INR');
    setCategory(parsed.category);
    setAiSuggestedCategory(parsed.category);
    setDescription(parsed.description);
    setLineItems([
      {
        id: `li-voice-${Date.now()}`,
        description: `${parsed.category} (${parsed.merchant})`,
        quantity: 1,
        unitPrice: parsed.amount || 0,
        total: parsed.amount || 0,
        category: parsed.category,
        reimbursable: true,
      },
    ]);
    setMode('verify');
  };

  const handleToggleMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceStatus(
        'Live Web Speech microphone is unavailable in this browser—use the quick sample voice buttons or type your command below.'
      );
      return;
    }
    if (isListening) {
      setIsListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = voiceLang === 'hi' ? 'hi-IN' : voiceLang === 'mr' ? 'mr-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      setVoiceStatus(`Listening (${rec.lang})... Speak your expense now.`);
      rec.onresult = (evt) => {
        const transcript = evt.results?.[0]?.[0]?.transcript ?? '';
        setVoiceTranscript(transcript);
        setIsListening(false);
        setVoiceStatus('Captured speech transcript. Click "Parse Voice Command" to review.');
      };
      rec.onerror = () => {
        setIsListening(false);
        setVoiceStatus('Microphone capture ended. You can edit the text or pick a preset.');
      };
      rec.onend = () => setIsListening(false);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceStatus('Unable to start browser microphone. Use text or demo voice presets.');
    }
  };

  const numericTotal = parseFloat(totalAmount) || 0;
  const numericTax = parseFloat(taxAmount) || 0;

  const splitSummary = useMemo(
    () => computeLineItemTotals(lineItems, numericTotal, category),
    [lineItems, numericTotal, category]
  );

  const hasActiveLineItemTotals = lineItems.some((li) => li.total > 0);
  const effectiveReimbursableTotal = hasActiveLineItemTotals
    ? splitSummary.reimbursableTotal
    : numericTotal;
  const effectiveGrossTotal = hasActiveLineItemTotals
    ? splitSummary.grossTotal
    : numericTotal;
  const effectiveNonReimbursable = hasActiveLineItemTotals
    ? splitSummary.nonReimbursableTotal
    : 0;

  const unconfirmedLowFields = useMemo(() => {
    if (!confidence) return [];
    const checks: Array<{ key: keyof ExtractionConfidence; label: string; score: number }> = [
      { key: 'merchant', label: 'Merchant', score: confidence.merchant },
      { key: 'date', label: 'Date', score: confidence.date },
      { key: 'totalAmount', label: 'Total Amount', score: confidence.totalAmount },
      { key: 'taxAmount', label: 'Tax Amount', score: confidence.taxAmount },
    ];
    return checks.filter((c) => c.score < 85 && !confirmedLowConfidence[c.key]);
  }, [confidence, confirmedLowConfidence]);

  const liveFlags = useMemo(() => {
    if (!merchant.trim() || effectiveReimbursableTotal <= 0) return [];
    return evaluateExpensePolicies(
      {
        employeeId: currentUser.id,
        merchant,
        date,
        totalAmount: effectiveReimbursableTotal,
        currency,
        category,
        hasReceipt: Boolean(receiptAsset),
        receiptHash: receiptAsset?.receiptHash,
        billNumber: billNumber.trim() || undefined,
        lineItems,
      },
      expenses,
      policyRules
    );
  }, [
    currentUser.id,
    merchant,
    date,
    effectiveReimbursableTotal,
    currency,
    category,
    receiptAsset,
    billNumber,
    lineItems,
    expenses,
    policyRules,
  ]);

  const liveFraudPreview = useMemo(() => {
    if (!merchant.trim() || effectiveReimbursableTotal <= 0) return null;
    const candidate: ExpenseRecord = {
      id: 'DRAFT-PREVIEW',
      employeeId: currentUser.id,
      employeeName: currentUser.name,
      department: currentUser.department,
      merchant,
      date,
      totalAmount: effectiveReimbursableTotal,
      taxAmount: numericTax,
      currency,
      amountInINR: convertToINR(effectiveReimbursableTotal, currency),
      category,
      aiSuggestedCategory,
      description,
      lineItems,
      status: 'Draft',
      receipt: receiptAsset,
      aiExtractedOriginal: originalExtracted,
      flags: liveFlags,
      approvalHistory: [],
      createdAt: '',
      updatedAt: '',
    };
    return evaluateFraudRisk(candidate, expenses);
  }, [
    currentUser,
    merchant,
    date,
    effectiveReimbursableTotal,
    numericTax,
    currency,
    category,
    aiSuggestedCategory,
    description,
    lineItems,
    receiptAsset,
    originalExtracted,
    liveFlags,
    expenses,
  ]);

  const confirmField = (key: string) => {
    setConfirmedLowConfidence((prev) => ({ ...prev, [key]: true }));
  };

  const handleAddLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      {
        id: `li-${Date.now()}-${prev.length}`,
        description: '',
        quantity: 1,
        unitPrice: 0,
        total: 0,
        category,
        reimbursable: true,
      },
    ]);
  };

  const handleUpdateLineItem = (
    id: string,
    field: 'description' | 'quantity' | 'unitPrice' | 'category' | 'reimbursable',
    value: string | boolean
  ) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item };
        if (field === 'description' && typeof value === 'string') {
          next.description = value;
        } else if (field === 'quantity' && typeof value === 'string') {
          next.quantity = Math.max(1, Number(value) || 1);
          next.total = Number((next.quantity * next.unitPrice).toFixed(2));
        } else if (field === 'unitPrice' && typeof value === 'string') {
          next.unitPrice = Math.max(0, Number(value) || 0);
          next.total = Number((next.quantity * next.unitPrice).toFixed(2));
        } else if (field === 'category' && typeof value === 'string') {
          next.category = value as ExpenseCategory;
        } else if (field === 'reimbursable' && typeof value === 'boolean') {
          next.reimbursable = value;
        }
        return next;
      })
    );
  };

  const handleSplitLineItem = (id: string) => {
    setLineItems((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const halfTotal = Number((target.total / 2).toFixed(2));
      const remTotal = Number((target.total - halfTotal).toFixed(2));
      const firstHalf: LineItem = {
        ...target,
        description: `${target.description || 'Item'} (Part A)`,
        quantity: 1,
        unitPrice: halfTotal,
        total: halfTotal,
        category: target.category ?? category,
        reimbursable: target.reimbursable ?? true,
      };
      const secondHalf: LineItem = {
        id: `li-split-${Date.now()}`,
        description: `${target.description || 'Item'} (Part B — Split)`,
        quantity: 1,
        unitPrice: remTotal,
        total: remTotal,
        category: target.category ?? category,
        reimbursable: true,
      };
      const next = [...prev];
      next.splice(idx, 1, firstHalf, secondHalf);
      return next;
    });
  };

  const handleRemoveLineItem = (id: string) => {
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const computeUserCorrectedFields = (): string[] => {
    if (!originalExtracted) return [];
    const corrected: string[] = [];
    if (merchant.trim() !== originalExtracted.merchant) corrected.push('merchant');
    if (date !== originalExtracted.date) corrected.push('date');
    if (Math.abs(effectiveReimbursableTotal - originalExtracted.totalAmount) > 0.01) {
      corrected.push('totalAmount');
    }
    if (Math.abs(numericTax - originalExtracted.taxAmount) > 0.01) {
      corrected.push('taxAmount');
    }
    if (currency !== originalExtracted.currency) corrected.push('currency');
    if (category !== originalExtracted.category) corrected.push('category');
    return corrected;
  };

  const handleSave = (targetStatus: 'Draft' | 'Pending Approval') => {
    setFormError('');
    if (!merchant.trim()) {
      setFormError('Merchant name is required.');
      return;
    }
    if (!date) {
      setFormError('Transaction date is required.');
      return;
    }
    if (effectiveReimbursableTotal <= 0) {
      setFormError('Reimbursable claim amount must be greater than zero.');
      return;
    }
    if (targetStatus === 'Pending Approval' && unconfirmedLowFields.length > 0) {
      setFormError(
        `Manual review required: please edit or confirm low-confidence field(s): ${unconfirmedLowFields
          .map((f) => f.label)
          .join(', ')}.`
      );
      return;
    }

    const primaryCat =
      splitSummary.categoryTotals.length > 0
        ? splitSummary.categoryTotals[0].category
        : category;

    const created = createExpense({
      idempotencyKey: submissionIdempotencyKey || undefined,
      inputSource,
      merchant: merchant.trim(),
      billNumber: billNumber.trim() || undefined,
      date,
      totalAmount: effectiveReimbursableTotal,
      receiptGrossAmount: effectiveGrossTotal,
      nonReimbursableAmount: effectiveNonReimbursable,
      taxAmount: numericTax,
      currency,
      category: primaryCat,
      aiSuggestedCategory,
      description: description.trim() || `${primaryCat} expense at ${merchant.trim()}`,
      lineItems: lineItems.filter((l) => l.description.trim() || l.total > 0),
      status: targetStatus,
      receipt: receiptAsset,
      aiExtractedOriginal: originalExtracted,
      confidence,
      userCorrectedFields: computeUserCorrectedFields(),
    });

    setSelectedExpenseId(created.id);
    setActiveView('expenses');
  };

  const averageConfidence = useMemo(() => {
    if (!confidence) return null;
    const vals = [
      confidence.merchant,
      confidence.date,
      confidence.totalAmount,
      confidence.taxAmount,
      confidence.currency,
      confidence.category,
    ];
    return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
  }, [confidence]);

  const getLowConfidenceReason = (fieldKey: keyof ExtractionConfidence): string => {
    if (fieldKey === 'date') return 'Thermal fade / ambiguous date format';
    if (fieldKey === 'totalAmount') return 'Glare or faint total digits';
    if (fieldKey === 'taxAmount') return 'Partial GST/tax line legibility';
    return 'Faint vendor header print';
  };

  const renderConfidenceBadge = (
    fieldKey: keyof ExtractionConfidence,
    score?: number
  ) => {
    if (score === undefined) return null;
    const isLow = score < 85;
    const isConfirmed = Boolean(confirmedLowConfidence[fieldKey]);

    if (isLow && !isConfirmed) {
      return (
        <span
          title={getLowConfidenceReason(fieldKey)}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 rounded px-2 py-0.5"
        >
          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
          <span className="font-mono tabular-nums">{score}%</span>
          <span>Uncertain</span>
        </span>
      );
    }
    if (isLow && isConfirmed) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded px-2 py-0.5">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          <span className="tabular-nums">Verified ({score}%)</span>
        </span>
      );
    }
    return (
      <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
        {score}% confidence
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Receipt OCR, Voice Entry & Verification
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Capture expenses via OCR receipt scan, natural voice command (English / हिन्दी / मराठी), or manual entry.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setEntryTab('ocr');
              setMode('dropzone');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              entryTab === 'ocr' && mode !== 'verify'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" /> Receipt OCR
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryTab('voice');
              setMode('dropzone');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              entryTab === 'voice' && mode !== 'verify'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Mic className="w-3.5 h-3.5" /> Voice Entry
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryTab('manual');
              handleStartManualEntry();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              entryTab === 'manual' || (mode === 'verify' && inputSource === 'manual')
                ? 'bg-slate-900 dark:bg-slate-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" /> Manual
          </button>
        </div>
      </div>

      {(mode === 'dropzone' || mode === 'verify') && <PolicyGuardrailsStrip compact />}

      {/* Voice Entry Mode */}
      {mode === 'dropzone' && entryTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Voice-Based Expense Capture
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Speak naturally in English, Hindi, or Marathi—our parser extracts amount, merchant, category, and date.
                </p>
              </div>
              <select
                aria-label="Voice recognition language"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as AssistantLanguage)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
              >
                <option value="en">English (en-IN)</option>
                <option value="hi">हिन्दी (hi-IN)</option>
                <option value="mr">मराठी (mr-IN)</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isListening
                    ? 'bg-rose-600 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
                aria-label={isListening ? 'Stop microphone' : 'Start microphone'}
              >
                {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              </button>
              <div className="text-center sm:text-left">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isListening ? 'Recording Voice Command...' : 'Tap Microphone to Dictate Expense'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {voiceStatus || 'Example: "Spent ₹650 on team lunch at ABC Restaurant today"'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Voice Transcript (Editable)
              </label>
              <textarea
                rows={3}
                value={voiceTranscript}
                onChange={(e) => setVoiceTranscript(e.target.value)}
                placeholder="Type or speak e.g.: 'Paid ₹1,250 for Uber cab to airport yesterday' or 'ताज कॅफे मध्ये 850 रुपये जेवणावर खर्च झाले'"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleVoiceParse()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
              >
                <Sparkles className="w-4 h-4" />
                Parse Voice Command & Review
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              One-Click Multilingual Voice Samples
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Test instant NLP extraction in English, Hindi, and Marathi without a microphone.
            </p>
            <div className="space-y-2.5 pt-1">
              {VOICE_DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setVoiceLang(preset.language);
                    setVoiceTranscript(preset.transcript);
                    handleVoiceParse(preset.transcript);
                  }}
                  className="w-full text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    “{preset.transcript}”
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* OCR Dropzone Mode */}
      {mode === 'dropzone' && entryTab === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleRealFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                  : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleRealFile(file);
                  e.target.value = '';
                }}
              />
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Drop receipt image or PDF here, or click to browse
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Supports JPG, JPEG, PNG, and PDF files up to 10 MB · Auto perceptual hash duplicate check
              </p>
            </div>

            {uploadError && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                <FileWarning className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Prefer voice or manual input?
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Policy enforces mandatory receipts above ₹500.00.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEntryTab('voice')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 rounded-lg"
                >
                  <Mic className="w-3.5 h-3.5" /> Voice Entry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryTab('manual');
                    handleStartManualEntry();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> Manual
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                One-Click Demo Receipts
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Simulate OCR confidence scoring, &lt;85% HITL verification, policy caps, and duplicate receipt hash detection.
            </p>

            <div className="space-y-3">
              {PRESET_SAMPLE_RECEIPTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handlePresetSample(sample)}
                  className="w-full text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 transition-colors"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {sample.label}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {sample.subtitle}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Animated Multi-Step Pipeline */}
      {mode === 'processing' && (
        <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Analyzing Receipt with SmartSpend OCR
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extracting structured fields, perceptual hash, and fraud score
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {PIPELINE_STEPS.map((step, idx) => {
              const isDone = idx < pipelineStepIdx;
              const isCurrent = idx === pipelineStepIdx;
              return (
                <div
                  key={step}
                  className={`flex items-center gap-3 p-3 rounded-lg border text-xs font-medium ${
                    isDone
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : isCurrent
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                  )}
                  <span>{step}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 3: Split-View Human-in-the-Loop Verification */}
      {mode === 'verify' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Receipt Preview & Confidence & Live Fraud Score */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {inputSource === 'voice'
                    ? 'Voice Capture Transcript'
                    : 'Source Receipt Document'}
                </h2>
                {receiptAsset?.receiptHash && (
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {receiptAsset.receiptHash}
                  </span>
                )}
              </div>
              {inputSource === 'voice' && voiceTranscript ? (
                <div className="p-4 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-slate-800 dark:text-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <Mic className="w-3.5 h-3.5" /> Parsed Speech Command ({voiceLang.toUpperCase()})
                  </div>
                  <p className="italic">“{voiceTranscript}”</p>
                </div>
              ) : (
                <ReceiptViewer receipt={receiptAsset} />
              )}
            </div>

            {confidence && averageConfidence !== null && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Detected AI Extraction Confidence
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {unconfirmedLowFields.length > 0
                        ? `${unconfirmedLowFields.length} field(s) below 85% require confirmation`
                        : 'All extracted fields verified above threshold'}
                    </p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-sm font-bold ${
                      unconfirmedLowFields.length > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {averageConfidence}% avg
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  {[
                    { key: 'merchant' as const, label: 'Merchant', val: confidence.merchant },
                    { key: 'date' as const, label: 'Date', val: confidence.date },
                    { key: 'totalAmount' as const, label: 'Total', val: confidence.totalAmount },
                    { key: 'taxAmount' as const, label: 'Tax', val: confidence.taxAmount },
                    { key: 'currency' as const, label: 'Currency', val: confidence.currency },
                    { key: 'category' as const, label: 'Category', val: confidence.category },
                  ].map((item) => {
                    const needsReview = item.val < 85 && !confirmedLowConfidence[item.key];
                    return (
                      <div
                        key={item.key}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          needsReview
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                          {item.label}
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {item.val}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {liveFraudPreview && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Pre-Submit AI Fraud Risk Score
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      liveFraudPreview.level === 'High'
                        ? 'text-rose-700 dark:text-rose-400'
                        : liveFraudPreview.level === 'Medium'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {liveFraudPreview.score}/100 ({liveFraudPreview.level})
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {liveFraudPreview.reasons[0]}
                </p>
              </div>
            )}
          </div>

          {/* Right Pane: Editable Structured Fields */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {inputSource === 'voice'
                    ? 'Verify Voice-Parsed Expense'
                    : confidence
                    ? 'Verify Extracted Receipt Fields'
                    : 'Manual Expense Details'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fields below 85% confidence require manual confirmation before submission.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEntryTab('ocr');
                  setMode('dropzone');
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Switch Input Source
              </button>
            </div>

            {unconfirmedLowFields.length > 0 && (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">
                    Submission Blocked — Human Verification Required
                  </p>
                  <p className="mt-0.5">
                    {unconfirmedLowFields.map((f) => `${f.label} (${f.score}%)`).join(', ')} scored below 85% confidence. Edit or click Confirm to proceed.
                  </p>
                </div>
              </div>
            )}

            <PolicyImpactCard
              employeeId={currentUser.id}
              merchant={merchant}
              date={date}
              totalAmount={effectiveReimbursableTotal}
              currency={currency}
              category={category}
              hasReceipt={Boolean(receiptAsset)}
              lineItems={lineItems}
              existingExpenses={expenses}
              policyRules={policyRules}
              liveFlags={liveFlags}
              onInspectMatchedClaim={(matchedId) => setSelectedExpenseId(matchedId)}
            />

            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-800 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Merchant / Vendor
                  </label>
                  <div className="flex items-center gap-2">
                    {renderConfidenceBadge('merchant', confidence?.merchant)}
                    {confidence && confidence.merchant < 85 && !confirmedLowConfidence.merchant && (
                      <button
                        type="button"
                        onClick={() => confirmField('merchant')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 underline"
                      >
                        <Check className="w-3 h-3" /> Confirm
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={merchant}
                  onChange={(e) => {
                    setMerchant(e.target.value);
                    confirmField('merchant');
                  }}
                  placeholder="e.g., ABC Restaurant"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Invoice / Bill Number (Optional · Duplicate Check)
                </label>
                <input
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="e.g., INV-ABC-8821"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Date
                  </label>
                  <div className="flex items-center gap-1.5">
                    {renderConfidenceBadge('date', confidence?.date)}
                    {confidence && confidence.date < 85 && !confirmedLowConfidence.date && (
                      <button
                        type="button"
                        onClick={() => confirmField('date')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 underline"
                      >
                        <Check className="w-3 h-3" /> Confirm
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    confirmField('date');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Category
                  </label>
                  {confidence && (
                    <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                      AI Suggested: {aiSuggestedCategory}
                    </span>
                  )}
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Total Amount
                  </label>
                  <div className="flex items-center gap-1.5">
                    {renderConfidenceBadge('totalAmount', confidence?.totalAmount)}
                    {confidence &&
                      confidence.totalAmount < 85 &&
                      !confirmedLowConfidence.totalAmount && (
                        <button
                          type="button"
                          onClick={() => confirmField('totalAmount')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 underline"
                        >
                          <Check className="w-3 h-3" /> Confirm
                        </button>
                      )}
                  </div>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalAmount}
                  onChange={(e) => {
                    setTotalAmount(e.target.value);
                    confirmField('totalAmount');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Tax
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={taxAmount}
                    onChange={(e) => {
                      setTaxAmount(e.target.value);
                      confirmField('taxAmount');
                    }}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>

              {currency !== 'INR' && (
                <div className="sm:col-span-2 flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    FX Conversion: <span className="font-mono">{formatExchangeBadge(currency)}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    INR Equivalent: {formatCurrency(convertToINR(numericTotal, currency), 'INR')}
                  </span>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Purpose / Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the purpose for this transaction"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {/* Line Items with Splitting & Non-Reimbursable Tagging */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Line-Item Split & Reimbursable Allocation ({lineItems.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Assign categories per line, split mixed items, or mark personal items as non-reimbursable.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Line Item
                </button>
              </div>

              <div className="space-y-2">
                {lineItems.map((item) => {
                  const isReimbursable = item.reimbursable !== false;
                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-lg border text-xs space-y-2 ${
                        isReimbursable
                          ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 opacity-90'
                      }`}
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateLineItem(item.id, 'description', e.target.value)
                          }
                          placeholder="Item description"
                          className="col-span-12 sm:col-span-5 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                        <select
                          aria-label="Line item category"
                          value={item.category ?? category}
                          onChange={(e) =>
                            handleUpdateLineItem(item.id, 'category', e.target.value)
                          }
                          className="col-span-5 sm:col-span-3 px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800"
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateLineItem(item.id, 'quantity', e.target.value)
                          }
                          aria-label="Quantity"
                          className="col-span-3 sm:col-span-1 px-2 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.unitPrice}
                          onChange={(e) =>
                            handleUpdateLineItem(item.id, 'unitPrice', e.target.value)
                          }
                          aria-label="Unit Price"
                          className="col-span-4 sm:col-span-3 px-2 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateLineItem(item.id, 'reimbursable', !isReimbursable)
                            }
                            className={`px-2 py-1 rounded border text-[11px] font-medium ${
                              isReimbursable
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {isReimbursable
                              ? 'Reimbursable'
                              : 'Personal / Non-Reimbursable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSplitLineItem(item.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                          >
                            <Scissors className="w-3 h-3" /> Split 50/50
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isReimbursable
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'line-through text-slate-400'
                            }`}
                          >
                            {formatCurrency(item.total, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveLineItem(item.id)}
                            aria-label="Remove line item"
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasActiveLineItemTotals && (
                <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Receipt Gross</span>
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatCurrency(effectiveGrossTotal, currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Personal Excluded</span>
                    <span className="font-mono font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      -{formatCurrency(effectiveNonReimbursable, currency)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 dark:text-slate-400 block">Net Claim</span>
                    <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                      {formatCurrency(effectiveReimbursableTotal, currency)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => handleSave('Draft')}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={unconfirmedLowFields.length > 0}
                onClick={() => handleSave('Pending Approval')}
                className={`px-5 py-2 text-xs font-medium rounded-lg ${
                  unconfirmedLowFields.length > 0
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                {currentUser.role === 'personal' ? 'Save Personal Expense' : 'Submit Expense Claim'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
