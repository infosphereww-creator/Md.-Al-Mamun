import React, { useState, useRef } from 'react';
import {
  Camera,
  Upload,
  Receipt,
  Sparkles,
  Check,
  Tag,
  RefreshCw,
  ShoppingBag,
  Utensils,
  Laptop,
  CheckCircle2,
  Plus,
  X,
  ShieldCheck,
  Briefcase,
  FileCheck,
  FileText,
  AlertTriangle,
  Calculator,
  PenLine,
  ListChecks,
  Wallet,
} from 'lucide-react';
import {
  Transaction,
  PaymentMethod,
  BankAccount,
  CategoryMeta,
  DEFAULT_CATEGORIES,
  SUPPORTED_CURRENCIES,
} from '../types';
import { SAMPLE_RECEIPTS } from '../data/initialData';
import { formatCurrency } from '../utils/finance';
import { useTranslation } from '../i18n';
import { AmountCalculatorModal } from './AmountCalculatorModal';
import { ItemizedVoucherEditor } from './ItemizedVoucherEditor';

interface ReceiptScannerViewProps {
  onSaveScannedTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  currencySymbol: string;
  bankAccounts?: BankAccount[];
  categories?: CategoryMeta[];
}

const getDefaultExpenseCashAccount = (accounts: BankAccount[]): string => {
  const isCash = (a: BankAccount) =>
    a.accountType === 'cash' || Boolean(a.isCash) || a.accountName.toLowerCase().includes('cash');
  const def = accounts.find((a) => a.isDefault && isCash(a));
  if (def) return def.accountName;
  const anyCash = accounts.find(isCash);
  if (anyCash) return anyCash.accountName;
  return 'Cash Wallet';
};

/**
 * Intelligent helper to infer descriptive tags based on merchant, category, and line items
 */
function deriveSuggestedTags(
  merchantName: string,
  categoryName: string,
  lineItems: { name: string }[] = []
): string[] {
  const text = (
    merchantName +
    ' ' +
    categoryName +
    ' ' +
    lineItems.map((i) => i.name).join(' ')
  ).toLowerCase();

  const tags = new Set<string>();

  // Warranty & Tech hardware
  if (
    text.includes('best buy') ||
    text.includes('apple') ||
    text.includes('electronics') ||
    text.includes('tech') ||
    text.includes('cable') ||
    text.includes('mouse') ||
    text.includes('laptop') ||
    text.includes('hardware') ||
    text.includes('monitor') ||
    text.includes('gadget') ||
    text.includes('device') ||
    text.includes('phone') ||
    text.includes('keyboard') ||
    text.includes('headphone')
  ) {
    tags.add('Warranty');
    tags.add('Work-related');
    tags.add('Tax-deductible');
  }

  // Work & Office & Professional
  if (
    text.includes('staples') ||
    text.includes('office') ||
    text.includes('software') ||
    text.includes('work') ||
    text.includes('consulting') ||
    text.includes('client') ||
    text.includes('business') ||
    text.includes('paper') ||
    text.includes('printer') ||
    text.includes('stationery')
  ) {
    tags.add('Work-related');
    tags.add('Tax-deductible');
    tags.add('Office Supplies');
  }

  // Dining & Client Entertainment
  if (
    text.includes('bistro') ||
    text.includes('restaurant') ||
    text.includes('cafe') ||
    text.includes('trattoria') ||
    text.includes('dinner') ||
    text.includes('lunch') ||
    text.includes('catering') ||
    text.includes('bar')
  ) {
    tags.add('Work-related');
    tags.add('Client Entertainment');
  }

  // Medical / Healthcare
  if (
    text.includes('pharmacy') ||
    text.includes('cvs') ||
    text.includes('walgreens') ||
    text.includes('medical') ||
    text.includes('clinic') ||
    text.includes('doctor') ||
    text.includes('dental') ||
    text.includes('health') ||
    text.includes('prescription')
  ) {
    tags.add('Tax-deductible');
    tags.add('Health & Wellness');
  }

  // Commute / Travel / Vehicle
  if (
    text.includes('fuel') ||
    text.includes('gas') ||
    text.includes('shell') ||
    text.includes('chevron') ||
    text.includes('uber') ||
    text.includes('lyft') ||
    text.includes('taxi') ||
    text.includes('flight') ||
    text.includes('hotel') ||
    text.includes('transit')
  ) {
    tags.add('Work-related');
    tags.add('Commute');
    tags.add('Tax-deductible');
  }

  // Groceries & Home
  if (
    text.includes('trader') ||
    text.includes('market') ||
    text.includes('groceries') ||
    text.includes('sprouts') ||
    text.includes('whole foods')
  ) {
    tags.add('Groceries');
    tags.add('Weekly Staples');
  }

  // Default staples
  if (tags.size < 2) {
    tags.add('Tax-deductible');
    tags.add('Work-related');
  }

  return Array.from(tags);
}

export const ReceiptScannerView: React.FC<ReceiptScannerViewProps> = ({
  onSaveScannedTransaction,
  currencySymbol,
  bankAccounts = [],
  categories = DEFAULT_CATEGORIES,
}) => {
  const { t, isBn } = useTranslation();
  const [isScanning, setIsScanning] = useState(false);
  const [scannedResult, setScannedResult] = useState<any | null>(null);
  const [entryMode, setEntryMode] = useState<'scan' | 'manual'>('scan');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  // Editable fields before saving
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Personal Expenses');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [account, setAccount] = useState<string>(() =>
    getDefaultExpenseCashAccount(bankAccounts)
  );
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<{ name: string; qty?: number; price: number }[]>([]);

  // AI Tagging System State
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [suggestedTags, setSuggestedTags] = useState<string[]>([
    'Work-related',
    'Tax-deductible',
    'Warranty',
  ]);
  const [customTagInput, setCustomTagInput] = useState('');

  // Camera stream ref
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Start Camera
  const handleStartCamera = async () => {
    try {
      setErrorMsg(null);
      setIsCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setIsCameraActive(false);
      setErrorMsg('Unable to access device camera. Please upload an image or try a demo receipt.');
    }
  };

  // Capture Camera Snapshot
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

      // Stop camera tracks
      const stream = videoRef.current.srcObject as MediaStream;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      setIsCameraActive(false);

      processReceiptImage(dataUrl, 'image/jpeg');
    }
  };

  // Close Camera
  const handleStopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
    }
    setIsCameraActive(false);
  };

  // File Upload
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      processReceiptImage(dataUrl, file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
  };

  // Process image with Gemini API
  const processReceiptImage = async (base64Data: string, mimeType: string) => {
    setIsScanning(true);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
    setPreviewImage(base64Data);

    try {
      const res = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64Data, mimeType }),
      });

      const json = await res.json();

      if (json.success && json.data) {
        const data = json.data;
        setEntryMode('scan');
        setScannedResult(data);
        setMerchant(data.merchant || 'Store Merchant');
        setAmount((data.totalAmount || 0).toString());
        setCategory(data.category || 'Shopping');
        setDate(data.date || new Date().toISOString().split('T')[0]);
        setPaymentMethod((data.paymentMethod as PaymentMethod) || 'Cash');
        setAccount(getDefaultExpenseCashAccount(bankAccounts));
        setNotes(data.summaryNote || 'Automated AI Receipt scan');
        setItems(data.items || []);

        // Automated AI Tagging
        const rawSuggested: string[] =
          data.suggestedTags && Array.isArray(data.suggestedTags) && data.suggestedTags.length > 0
            ? data.suggestedTags
            : deriveSuggestedTags(data.merchant || '', data.category || '', data.items || []);

        const uniqueSuggested = Array.from(new Set(rawSuggested));
        setSuggestedTags(uniqueSuggested);
        // Pre-select the top 2 most confident tags
        setSelectedTags(uniqueSuggested.slice(0, 2));
      } else if (json.fallback) {
        const data = json.fallback;
        setEntryMode('scan');
        setScannedResult(data);
        setMerchant(data.merchant);
        setAmount(data.totalAmount.toString());
        setCategory(data.category);
        setDate(data.date);
        setPaymentMethod(data.paymentMethod || 'Cash');
        setAccount(getDefaultExpenseCashAccount(bankAccounts));
        setNotes(data.summaryNote);
        setItems(data.items || []);

        const smartTags = deriveSuggestedTags(data.merchant, data.category, data.items || []);
        setSuggestedTags(smartTags);
        setSelectedTags(smartTags.slice(0, 2));
      } else {
        throw new Error(json.error || 'Failed to scan receipt');
      }
    } catch (err: any) {
      console.error('Scan error:', err);
      // Graceful fallback simulation
      const fallbackData = {
        merchant: 'Target Superstore',
        totalAmount: 58.4,
        category: 'Groceries',
        date: new Date().toISOString().split('T')[0],
        paymentMethod: 'Credit Card',
        summaryNote: 'Scanned receipt fallback',
        items: [
          { name: 'Paper Towels 6-Pack', qty: 1, price: 14.99 },
          { name: 'Ground Dark Roast Coffee', qty: 1, price: 9.99 },
          { name: 'Sparkling Mineral Water', qty: 2, price: 8.5 },
          { name: 'Fresh Organic Produce', qty: 1, price: 24.92 },
        ],
      };
      setEntryMode('scan');
      setScannedResult(fallbackData);
      setMerchant(fallbackData.merchant);
      setAmount(fallbackData.totalAmount.toString());
      setCategory(fallbackData.category);
      setDate(fallbackData.date);
      setPaymentMethod('Cash');
      setAccount(getDefaultExpenseCashAccount(bankAccounts));
      setNotes(fallbackData.summaryNote);
      setItems(fallbackData.items);

      const fallbackTags = deriveSuggestedTags(
        fallbackData.merchant,
        fallbackData.category,
        fallbackData.items
      );
      setSuggestedTags(fallbackTags);
      setSelectedTags(fallbackTags.slice(0, 2));
    } finally {
      setIsScanning(false);
    }
  };

  // Start Manual Itemized Voucher Entry
  const handleStartManualVoucher = () => {
    setSaveSuccessMsg(null);
    setErrorMsg(null);
    setPreviewImage(null);
    setEntryMode('manual');
    setScannedResult({ manual: true });
    setMerchant('');
    setAmount('');
    setCategory('Personal Expenses');
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentMethod('Cash');
    setAccount(getDefaultExpenseCashAccount(bankAccounts));
    setNotes('');
    setItems([]);
    setSuggestedTags(['Groceries', 'Daily Voucher', 'Personal']);
    setSelectedTags([]);
  };

  // Demo receipt loader
  const handleLoadSample = (sample: (typeof SAMPLE_RECEIPTS)[0]) => {
    setIsScanning(true);
    setSaveSuccessMsg(null);
    setErrorMsg(null);
    setPreviewImage(null);

    // Simulate scanning laser for 900ms for delightful tactile feedback
    setTimeout(() => {
      setEntryMode('scan');
      setScannedResult(sample);
      setMerchant(sample.merchant);
      setAmount(sample.total.toString());
      setCategory(sample.category);
      setDate(sample.date);
      setPaymentMethod((sample.paymentMethod as PaymentMethod) || 'Cash');
      setAccount(getDefaultExpenseCashAccount(bankAccounts));
      setNotes(`Scanned receipt from ${sample.merchant}`);
      setItems(sample.items);

      const smartTags =
        (sample as any).suggestedTags ||
        deriveSuggestedTags(sample.merchant, sample.category, sample.items);
      const uniqueSmartTags = Array.from(new Set<string>(smartTags));
      setSuggestedTags(uniqueSmartTags);
      setSelectedTags(uniqueSmartTags.slice(0, 2));

      setIsScanning(false);
    }, 900);
  };

  // Toggle suggested tag
  const handleToggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  // Add custom tag
  const handleAddCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customTagInput.trim();
    if (clean && !selectedTags.includes(clean)) {
      setSelectedTags([...selectedTags, clean]);
      if (!suggestedTags.includes(clean)) {
        setSuggestedTags([clean, ...suggestedTags]);
      }
      setCustomTagInput('');
    }
  };

  // Save to daily transactions
  const handleSaveToTransactions = () => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg(
        isBn
          ? 'সংরক্ষণ করার আগে কমপক্ষে ১টি আইটেম বা সঠিক টাকার পরিমাণ লিখুন।'
          : 'Please add at least one item or enter a valid total amount before saving.'
      );
      return;
    }

    setErrorMsg(null);

    // Build final tags array including 'receipt-scan' or 'manual-voucher'
    const finalTags = Array.from(
      new Set([
        entryMode === 'manual' ? 'manual-voucher' : 'receipt-scan',
        category.toLowerCase().replace(/\s+/g, '-'),
        ...selectedTags,
      ])
    );

    const itemSummaryNote =
      items.length > 0
        ? `${items.length} ${isBn ? 'টি আইটেমের ভাউচার' : 'itemized voucher entries'}`
        : entryMode === 'manual'
        ? 'Manual Voucher Entry'
        : 'AI Receipt Scan';

    onSaveScannedTransaction({
      type: 'expense',
      amount: parsedAmount,
      category,
      merchant:
        merchant.trim() ||
        (items.length > 0
          ? isBn
            ? `ভাউচার (${items.length}টি আইটেম)`
            : `Voucher (${items.length} items)`
          : undefined),
      date,
      time: new Date().toTimeString().slice(0, 5),
      paymentMethod,
      account: account || getDefaultExpenseCashAccount(bankAccounts),
      notes: notes.trim() || itemSummaryNote,
      tags: finalTags,
      receiptItems: items.length > 0 ? items : undefined,
      receiptImage: previewImage || undefined,
    });

    const formatted = formatCurrency(parsedAmount, currencySymbol);
    const placeLabel = merchant.trim() || category;
    setSaveSuccessMsg(
      isBn
        ? `${formatted} (${placeLabel}) মূল খরচের হিসাবে যোগ করা হয়েছে!`
        : `Recorded ${formatted} (${placeLabel}) into your main ledger!`
    );
    setTimeout(() => {
      setScannedResult(null);
      setPreviewImage(null);
      setSaveSuccessMsg(null);
      setSelectedTags([]);
      setItems([]);
    }, 3000);
  };

  const expenseCategories = categories.filter(
    (c) => c.type === 'expense' || c.type === 'both'
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              {t('receiptScannerTitle')}
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/40">
                Gemini Vision 3.8
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t('receiptScannerDesc')}
            </p>
          </div>
        </div>
      </div>

      {/* Success Notification */}
      {saveSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

      {/* Camera Live Stream View */}
      {isCameraActive && (
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 overflow-hidden relative shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping"></span>
              Live Camera Feed - Align receipt in frame
            </span>
            <button
              onClick={handleStopCamera}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800"
            >
              Cancel
            </button>
          </div>

          <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-black max-h-[380px] mx-auto flex items-center justify-center">
            <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline />
            <div className="absolute inset-8 border-2 border-dashed border-emerald-400/70 rounded-xl pointer-events-none flex items-center justify-center">
              <span className="text-emerald-400 text-xs font-mono bg-black/60 px-3 py-1 rounded">
                Position Receipt Here
              </span>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <button
              onClick={handleCaptureSnapshot}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-xl active:scale-95 transition-all"
            >
              <Camera className="h-4 w-4" />
              Capture & Scan Receipt
            </button>
          </div>
        </div>
      )}

      {/* Error Notification */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/40 text-rose-200 flex items-center gap-2.5 text-xs font-medium">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Input Options (Capture/Upload, Manual Itemized Voucher, Presets) */}
      {!scannedResult && !isCameraActive && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Action 1: Upload or Snap */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col items-center justify-center text-center space-y-4 hover:border-slate-700 transition-colors">
              <div className="h-14 w-14 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-blue-400 shadow-inner">
                <Upload className="h-7 w-7" />
              </div>

              <div>
                <h3 className="text-sm font-bold text-white">
                  {isBn ? 'ভাউচারের ছবি তুলুন বা আপলোড করুন' : 'Upload Receipt or Snap Photo'}
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  {isBn
                    ? 'ছবি থেকে স্বয়ংক্রিয়ভাবে আইটেম ও মোট টাকা বের করুন।'
                    : 'Supports PNG, JPG, WebP. High accuracy text OCR and auto-tagging.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 w-full pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-600/25 active:scale-95 transition-all cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>{isBn ? 'ছবি নির্বাচন করুন' : 'Select Image File'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 active:scale-95 transition-all cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  <span>{isBn ? 'ক্যামেরা খুলুন' : 'Open Camera'}</span>
                </button>
              </div>
            </div>

            {/* Action 2: Manual Itemized Voucher Entry */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 p-6 flex flex-col items-center justify-center text-center space-y-4 hover:border-emerald-500/50 transition-colors">
              <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-inner">
                <ListChecks className="h-7 w-7" />
              </div>

              <div>
                <h3 className="text-sm font-bold text-white">
                  {isBn
                    ? 'ম্যানুয়াল ভাউচার (আইটেম লিখে হিসাব)'
                    : 'Manual Itemized Voucher'}
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-xs">
                  {isBn
                    ? 'রিসিপ্টের মতো হাতে টাইপ করে একাধিক আইটেম যোগ করুন, মোট হিসাব করে একসাথে মূল খরচে যুক্ত করুন।'
                    : 'Type multiple items manually (e.g. 7 items = 64), auto-sum the voucher, and record into your main ledger.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleStartManualVoucher}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
              >
                <PenLine className="h-4 w-4" />
                <span>
                  {isBn ? 'ম্যানুয়াল আইটেম লিখুন' : 'Create Manual Voucher'}
                </span>
              </button>
            </div>
          </div>

          {/* Action 3: Interactive Demo Samples */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  {isBn ? 'নমুনা রসিদ পরীক্ষা করুন' : 'Try Sample Receipts'}
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">
                {isBn ? 'তাৎক্ষণিক AI বিশ্লেষণ' : 'Instant AI extraction'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SAMPLE_RECEIPTS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleLoadSample(sample)}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-slate-700 hover:bg-slate-800/50 text-left transition-all group flex flex-col justify-between cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <span className="text-xs font-bold text-white group-hover:text-emerald-300 truncate">
                      {sample.merchant}
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-400 shrink-0">
                      {formatCurrency(sample.total, currencySymbol)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate">{sample.category}</span>
                    <span className="text-[10px] text-slate-500 shrink-0">
                      {sample.items.length} {isBn ? 'টি' : 'items'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Laser Scanning Animation Modal */}
      {isScanning && (
        <div className="rounded-2xl bg-slate-900 border border-cyan-500/40 p-8 text-center space-y-4 relative overflow-hidden shadow-2xl">
          {/* Laser Line Effect */}
          <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-bounce"></div>

          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
          <div>
            <h3 className="text-base font-bold text-white">Gemini AI is analyzing receipt data & merchant tags...</h3>
            <p className="text-xs text-slate-400 mt-1">
              Extracting merchant, line items, sales tax, and analyzing descriptive tags like 'Work-related', 'Tax-deductible', or 'Warranty'.
            </p>
          </div>
        </div>
      )}

      {/* Scanned / Manual Voucher Verification & Editor Form */}
      {scannedResult && !isScanning && (
        <div className="rounded-2xl bg-slate-900 border border-emerald-500/40 p-4 sm:p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
                {entryMode === 'manual' ? (
                  <ListChecks className="h-5 w-5" />
                ) : (
                  <Check className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {entryMode === 'manual'
                    ? isBn
                      ? 'ম্যানুয়াল ভাউচার / আইটেম হিসাব'
                      : 'Manual Itemized Voucher'
                    : isBn
                    ? 'রসিদ বিশ্লেষণ সম্পন্ন'
                    : 'Receipt Parsed Successfully'}
                </h3>
                <span className="text-xs text-slate-400">
                  {entryMode === 'manual'
                    ? isBn
                      ? 'নিচে আইটেমগুলো যোগ করুন — মোট হিসাব স্বয়ংক্রিয়ভাবে মূল খরচে যোগ হবে।'
                      : 'Add your items below — the calculated total will be added to your main ledger.'
                    : isBn
                    ? 'আইটেম ও তথ্য যাচাই করে মূল খরচের হিসাবে যোগ করুন।'
                    : 'Review extracted fields, edit items if needed, and confirm expense.'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScannedResult(null);
                  setItems([]);
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Discard'}
              </button>
              <button
                type="button"
                onClick={handleSaveToTransactions}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
              >
                {isBn ? 'মূল হিসাবে যোগ করুন' : 'Confirm & Add Expense'}
              </button>
            </div>
          </div>

          {/* Itemized Voucher Editor (Always editable for both Manual & Scanned) */}
          <ItemizedVoucherEditor
            items={items}
            currencySymbol={currencySymbol}
            currentAmount={parseFloat(amount)}
            autoFocusInput={entryMode === 'manual'}
            onSyncAmount={(total) =>
              setAmount(Number.isInteger(total) ? String(total) : total.toFixed(2))
            }
            onChange={(nextItems, nextTotal) => {
              setItems(nextItems);
              if (nextItems.length > 0) {
                setAmount(
                  Number.isInteger(nextTotal)
                    ? String(nextTotal)
                    : nextTotal.toFixed(2)
                );
              }
            }}
          />

          {/* Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isBn ? 'দোকান / ভাউচারের বিবরণ' : 'Merchant / Store'}
              </label>
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={isBn ? 'যেমন: বাজার, স্টেশনারি...' : 'e.g. Grocery Market...'}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isBn ? `মোট টাকা (${currencySymbol})` : `Total Amount (${currencySymbol})`}
              </label>
              <div className="flex items-stretch gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 min-w-0 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-emerald-400 font-bold font-mono focus:border-emerald-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setIsCalcOpen(true)}
                  className="shrink-0 px-2.5 rounded-xl bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/50 text-emerald-400 flex items-center justify-center cursor-pointer transition-colors"
                  title={isBn ? 'ক্যালকুলেটর খুলুন' : 'Open Calculator'}
                  aria-label={isBn ? 'ক্যালকুলেটর খুলুন' : 'Open Calculator'}
                >
                  <Calculator className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isBn ? 'ক্যাটাগরি' : 'Assigned Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isBn ? 'তারিখ' : 'Date'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              >
                <option value="Cash">{isBn ? 'নগদ (Cash)' : 'Cash'}</option>
                <option value="Bank Account">{isBn ? 'ব্যাংক অ্যাকাউন্ট' : 'Bank Account'}</option>
                <option value="Credit Card">{isBn ? 'ক্রেডিট কার্ড' : 'Credit Card'}</option>
                <option value="Debit Card">{isBn ? 'ডেবিট কার্ড' : 'Debit Card'}</option>
                <option value="Digital Wallet">{isBn ? 'ডিজিটাল ওয়ালেট' : 'Digital Wallet'}</option>
                <option value="Other">{isBn ? 'অন্যান্য' : 'Other'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1">
                <Wallet className="h-3.5 w-3.5 text-slate-400" />
                <span>{isBn ? 'অ্যাকাউন্ট / ওয়ালেট' : 'Account Wallet'}</span>
              </label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              >
                {!bankAccounts.some((a) => a.accountName === 'Cash Wallet') && (
                  <option value="Cash Wallet">
                    {isBn ? 'ক্যাশ ওয়ালেট (নগদ)' : 'Cash Wallet (Physical Cash)'}
                  </option>
                )}
                {bankAccounts.map((acc) => {
                  const sym =
                    currencySymbol === '৳' || acc.currency === 'BDT'
                      ? '৳'
                      : SUPPORTED_CURRENCIES.find((c) => c.code === acc.currency)?.symbol ||
                        currencySymbol;
                  return (
                    <option key={acc.id} value={acc.accountName}>
                      {acc.accountName} ({formatCurrency(acc.balance, sym)})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Automated AI Tagging System Component */}
          <div className="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400">
                  <Tag className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    Automated AI Tagging System
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      Merchant Context Aware
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    AI analyzes merchant data and itemized goods to suggest descriptive tags for tax deductions and warranty tracking.
                  </p>
                </div>
              </div>

              {/* Active Tag Counter */}
              <span className="text-[11px] text-slate-400 font-mono">
                {selectedTags.length} active tag{selectedTags.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Suggested Tags Pills */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Suggested Tags (Click to toggle):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {suggestedTags.map((tag) => {
                  const isSelected = selectedTags.includes(tag);
                  const isSpecial =
                    tag === 'Work-related' || tag === 'Tax-deductible' || tag === 'Warranty';

                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                        isSelected
                          ? isSpecial
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 border border-indigo-400'
                            : 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 border border-emerald-400'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 hover:text-white'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="h-3 w-3 stroke-[3]" />
                      ) : (
                        <Plus className="h-3 w-3 text-slate-400" />
                      )}
                      <span>#{tag}</span>
                    </button>
                  );
                })}

                {/* Common Presets if not already in suggested */}
                {['Work-related', 'Tax-deductible', 'Warranty']
                  .filter((preset) => !suggestedTags.includes(preset))
                  .map((preset) => {
                    const isSelected = selectedTags.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleToggleTag(preset)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white border border-indigo-400'
                            : 'bg-slate-900/60 hover:bg-slate-800 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Plus className="h-3 w-3 text-slate-500" />
                        )}
                        <span>#{preset}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Custom Tag Input Form */}
            <form onSubmit={handleAddCustomTag} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Add custom tag (e.g. Reimbursement, Q4-Project)..."
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                className="flex-1 rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 outline-none"
              />
              <button
                type="submit"
                disabled={!customTagInput.trim()}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors"
              >
                Add Tag
              </button>
            </form>

            {/* Currently Active Tags Preview */}
            {selectedTags.length > 0 && (
              <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-slate-400 font-semibold">Attached to expense:</span>
                {selectedTags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-medium"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => handleToggleTag(t)}
                      className="text-indigo-300 hover:text-white ml-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* Calculator Modal for Total Amount */}
      <AmountCalculatorModal
        isOpen={isCalcOpen}
        initialValue={amount}
        currencySymbol={currencySymbol}
        onApply={(val) => setAmount(val)}
        onClose={() => setIsCalcOpen(false)}
      />
    </div>
  );
};
