import React, { useState, useMemo, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowRight,
  Sparkles,
  Info,
  Check,
  RefreshCw,
  Table,
  Columns,
  Layers,
} from 'lucide-react';
import { Transaction, TransactionType, PaymentMethod, CategoryMeta, DEFAULT_CATEGORIES } from '../types';
import { formatCurrency } from '../utils/finance';

interface CSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (newTransactions: Transaction[]) => void;
  existingTransactions: Transaction[];
  currencySymbol: string;
  categories?: CategoryMeta[];
}

type AppFieldKey =
  | 'date'
  | 'amount'
  | 'merchant'
  | 'category'
  | 'type'
  | 'paymentMethod'
  | 'account'
  | 'notes';

interface FieldMappingConfig {
  label: string;
  required: boolean;
  description: string;
  autoKeywords: string[];
}

const APP_FIELDS: Record<AppFieldKey, FieldMappingConfig> = {
  date: {
    label: 'Transaction Date',
    required: true,
    description: 'Date in YYYY-MM-DD or MM/DD/YYYY format',
    autoKeywords: ['date', 'trans date', 'posting date', 'transaction date', 'time', 'timestamp'],
  },
  amount: {
    label: 'Transaction Amount',
    required: true,
    description: 'Monetary figure (e.g. 45.50 or -$20)',
    autoKeywords: ['amount', 'total', 'debit', 'cost', 'charge', 'price', 'value', 'sum'],
  },
  merchant: {
    label: 'Merchant / Description',
    required: false,
    description: 'Payee, store, or vendor name',
    autoKeywords: ['merchant', 'description', 'payee', 'vendor', 'name', 'store', 'memo'],
  },
  category: {
    label: 'Category',
    required: false,
    description: 'Budget category (e.g. Groceries, Dining)',
    autoKeywords: ['category', 'group', 'classification', 'expense type'],
  },
  type: {
    label: 'Type (Expense / Income)',
    required: false,
    description: 'Explicit expense or income tag',
    autoKeywords: ['type', 'transaction type', 'credit/debit', 'dr/cr'],
  },
  paymentMethod: {
    label: 'Payment Method',
    required: false,
    description: 'Card, Cash, Bank Transfer, PayPal',
    autoKeywords: ['payment method', 'method', 'tender', 'card type', 'payment type'],
  },
  account: {
    label: 'Account Name',
    required: false,
    description: 'Originating bank account or card account',
    autoKeywords: ['account', 'account name', 'bank', 'card name'],
  },
  notes: {
    label: 'Notes / Memo',
    required: false,
    description: 'Detailed statement note or reference number',
    autoKeywords: ['notes', 'memo', 'details', 'comment', 'reference'],
  },
};

/**
 * Robust CSV Line Parser that handles quotes, escaped commas, and trimmed entries.
 */
function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const entries: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"' || char === "'") {
        if (inQuotes && line[i + 1] === char) {
          current += char;
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        entries.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    entries.push(current.trim());
    return entries;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(parseLine).filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''));

  return { headers, rows };
}

/**
 * Normalizes different date formats to ISO YYYY-MM-DD
 */
function normalizeDateStr(raw: string): string {
  if (!raw) return new Date().toISOString().split('T')[0];
  const clean = raw.trim().replace(/^"/, '').replace(/"$/, '');

  // If already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // If MM/DD/YYYY or M/D/YYYY
  const mdy = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (mdy) {
    const month = String(mdy[1]).padStart(2, '0');
    const day = String(mdy[2]).padStart(2, '0');
    let year = mdy[3];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  // Attempt standard Date parse
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return new Date().toISOString().split('T')[0];
}

const SAMPLE_CSV_DATA = `Date,Merchant,Amount,Category,Payment Method,Notes
2026-10-15,Whole Foods Market,68.40,Groceries,Credit Card,Weekly organic groceries
2026-10-14,Blue Bottle Coffee,7.50,Food & Dining,Apple Pay,Single origin morning espresso
2026-10-13,Chevron Fuel Station,45.00,Transportation,Debit Card,Commute gas refill
2026-10-12,Home Depot Hardware,89.90,Shopping,Credit Card,Garden hose and plant potting
2026-10-11,Spotify Premium,11.99,Entertainment,Credit Card,Monthly streaming subscription
2026-10-10,Client Freelance Retainer,850.00,Income,Bank Transfer,UI Design milestone payment`;

export const CSVImportModal: React.FC<CSVImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  existingTransactions,
  currencySymbol,
  categories = DEFAULT_CATEGORIES,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Wizard steps: 1 = upload, 2 = map columns & preview, 3 = review & confirm
  const [step, setStep] = useState<1 | 2>(1);

  const [rawCSVText, setRawCSVText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);

  // Column mapping: maps AppFieldKey to CSV column index (or -1 if unmapped)
  const [columnMapping, setColumnMapping] = useState<Record<AppFieldKey, number>>({
    date: -1,
    amount: -1,
    merchant: -1,
    category: -1,
    type: -1,
    paymentMethod: -1,
    account: -1,
    notes: -1,
  });

  // Default values for unmapped columns
  const [defaultCategory, setDefaultCategory] = useState<string>('General Expense');
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState<PaymentMethod>('Credit Card');
  const [defaultAccount, setDefaultAccount] = useState<string>('Imported CSV Statement');
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);

  // Auto detect columns heuristic
  const autoDetectMapping = (csvHeaders: string[]) => {
    const newMapping: Record<AppFieldKey, number> = {
      date: -1,
      amount: -1,
      merchant: -1,
      category: -1,
      type: -1,
      paymentMethod: -1,
      account: -1,
      notes: -1,
    };

    (Object.keys(APP_FIELDS) as AppFieldKey[]).forEach((fieldKey) => {
      const config = APP_FIELDS[fieldKey];
      const matchIndex = csvHeaders.findIndex((h) => {
        const lowerH = h.toLowerCase().trim();
        return config.autoKeywords.some((keyword) => lowerH.includes(keyword) || keyword.includes(lowerH));
      });
      if (matchIndex !== -1) {
        newMapping[fieldKey] = matchIndex;
      }
    });

    setColumnMapping(newMapping);
  };

  const handleProcessCSV = (text: string, name: string) => {
    setRawCSVText(text);
    setFileName(name);
    const { headers: parsedHeaders, rows: parsedRows } = parseCSV(text);

    if (parsedHeaders.length === 0 || parsedRows.length === 0) {
      alert('The provided file appears to be empty or not formatted as valid CSV.');
      return;
    }

    setHeaders(parsedHeaders);
    setRawRows(parsedRows);
    autoDetectMapping(parsedHeaders);
    setStep(2);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleProcessCSV(content, file.name);
    };
    reader.readAsText(file);
  };

  const handleLoadSampleCSV = () => {
    handleProcessCSV(SAMPLE_CSV_DATA, 'Sample_Bank_Statement.csv');
  };

  // Parsed and validated items
  const parsedRecords = useMemo(() => {
    if (columnMapping.date === -1 || columnMapping.amount === -1) {
      return [];
    }

    const existingSignatures = new Set(
      existingTransactions.map((t) => `${t.date}_${t.amount.toFixed(2)}_${(t.merchant || '').toLowerCase()}`)
    );

    return rawRows.map((row, index) => {
      const rawDate = row[columnMapping.date] || '';
      const rawAmountStr = row[columnMapping.amount] || '0';
      const rawMerchant = columnMapping.merchant !== -1 ? row[columnMapping.merchant] : '';
      const rawCategory = columnMapping.category !== -1 ? row[columnMapping.category] : '';
      const rawType = columnMapping.type !== -1 ? row[columnMapping.type] : '';
      const rawPayment = columnMapping.paymentMethod !== -1 ? row[columnMapping.paymentMethod] : '';
      const rawAccount = columnMapping.account !== -1 ? row[columnMapping.account] : '';
      const rawNotes = columnMapping.notes !== -1 ? row[columnMapping.notes] : '';

      // Amount parsing
      const cleanedAmount = rawAmountStr.replace(/[^0-9.-]/g, '');
      let parsedAmount = parseFloat(cleanedAmount);
      let inferredType: TransactionType = 'expense';

      if (!isNaN(parsedAmount)) {
        if (rawType) {
          const tLower = rawType.toLowerCase();
          if (tLower.includes('income') || tLower.includes('credit') || tLower.includes('deposit')) {
            inferredType = 'income';
          }
        } else if (parsedAmount < 0) {
          inferredType = 'expense';
          parsedAmount = Math.abs(parsedAmount);
        } else if (rawCategory && rawCategory.toLowerCase().includes('income')) {
          inferredType = 'income';
        }
      } else {
        parsedAmount = 0;
      }

      const normalizedDate = normalizeDateStr(rawDate);
      const merchantName = rawMerchant ? rawMerchant.trim() : 'CSV Transaction';
      const sig = `${normalizedDate}_${parsedAmount.toFixed(2)}_${merchantName.toLowerCase()}`;
      const isDuplicate = existingSignatures.has(sig);

      // Best effort matching category
      let finalCategory = defaultCategory;
      if (rawCategory) {
        const found = categories.find(
          (c) => c.name.toLowerCase() === rawCategory.toLowerCase().trim()
        );
        if (found) {
          finalCategory = found.name;
        } else {
          finalCategory = rawCategory.trim();
        }
      }

      const isValid = !isNaN(parsedAmount) && parsedAmount > 0;

      return {
        id: `tx_import_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${index}`,
        type: inferredType,
        amount: parsedAmount,
        category: finalCategory,
        date: normalizedDate,
        paymentMethod: (rawPayment as PaymentMethod) || defaultPaymentMethod,
        account: rawAccount ? rawAccount.trim() : defaultAccount,
        merchant: merchantName,
        notes: rawNotes ? rawNotes.trim() : `Imported from ${fileName}`,
        tags: ['csv-import', finalCategory.toLowerCase().replace(/\s+/g, '-')],
        createdAt: Date.now() - index * 1000,
        isValid,
        isDuplicate,
      };
    });
  }, [
    columnMapping,
    rawRows,
    existingTransactions,
    defaultCategory,
    defaultPaymentMethod,
    defaultAccount,
    categories,
    fileName,
  ]);

  const validRecordsToImport = useMemo(() => {
    return parsedRecords.filter((r) => r.isValid && (!skipDuplicates || !r.isDuplicate));
  }, [parsedRecords, skipDuplicates]);

  const duplicateCount = useMemo(() => {
    return parsedRecords.filter((r) => r.isDuplicate).length;
  }, [parsedRecords]);

  const invalidCount = useMemo(() => {
    return parsedRecords.filter((r) => !r.isValid).length;
  }, [parsedRecords]);

  const handleExecuteImport = () => {
    if (validRecordsToImport.length === 0) return;

    // Strip internal validation props
    const finalTransactions: Transaction[] = validRecordsToImport.map((r) => ({
      id: r.id,
      type: r.type,
      amount: r.amount,
      category: r.category,
      date: r.date,
      paymentMethod: r.paymentMethod,
      account: r.account,
      merchant: r.merchant,
      notes: r.notes,
      tags: r.tags,
      createdAt: r.createdAt,
    }));

    onImport(finalTransactions);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in">
      <div className="relative w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Import Transactions from CSV
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Universal Column Mapper
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Upload bank statements or financial exports (Chase, Amex, Mint, YNAB) and map columns to DailySpend
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* STEP 1: Upload or Try Sample */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="border-2 border-dashed border-slate-700 hover:border-emerald-500/70 rounded-2xl p-8 text-center bg-slate-950/60 transition-colors flex flex-col items-center justify-center space-y-4">
                <div className="h-16 w-16 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-emerald-400 shadow-inner">
                  <Upload className="h-8 w-8" />
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white">Select a CSV File from your computer</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">
                    Accepts transaction history files from banks, credit cards, or bookkeeping tools. Max 2,000 rows.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Choose CSV File</span>
                  </button>

                  <button
                    onClick={handleLoadSampleCSV}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 active:scale-95 transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    <span>Try Sample Bank Statement CSV</span>
                  </button>
                </div>
              </div>

              {/* Supported Formats Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center gap-2 text-slate-200 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Major Bank Statements</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Works seamlessly with Chase, Bank of America, Wells Fargo, and Capital One.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center gap-2 text-slate-200 font-semibold">
                    <Columns className="h-4 w-4 text-indigo-400" />
                    <span>Auto-Column Mapping</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Smart heuristic engine detects Date, Amount, Payee, and Category headers automatically.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center gap-2 text-slate-200 font-semibold">
                    <Layers className="h-4 w-4 text-amber-400" />
                    <span>Duplicate Guard</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Prevents recording identical transactions already logged in your ledger.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Column Mapping & Live Preview */}
          {step === 2 && (
            <div className="space-y-6">
              {/* File Info Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-bold text-white font-mono">{fileName}</span>
                  <span className="text-xs text-slate-400">
                    ({rawRows.length} rows, {headers.length} columns detected)
                  </span>
                </div>

                <button
                  onClick={() => setStep(1)}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 self-start sm:self-auto"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Choose different file</span>
                </button>
              </div>

              {/* Column Mapping Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Columns className="h-4 w-4 text-emerald-400" />
                    Map CSV Columns to Application Data Fields
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    * Date and Amount are required fields
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {(Object.keys(APP_FIELDS) as AppFieldKey[]).map((fieldKey) => {
                    const config = APP_FIELDS[fieldKey];
                    const selectedIdx = columnMapping[fieldKey];

                    return (
                      <div
                        key={fieldKey}
                        className={`p-3 rounded-xl border text-xs space-y-1.5 transition-all ${
                          selectedIdx !== -1
                            ? 'bg-slate-950/80 border-emerald-500/40'
                            : config.required
                            ? 'bg-rose-950/20 border-rose-500/40'
                            : 'bg-slate-950/40 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-200">
                            {config.label}
                            {config.required && <span className="text-rose-400 ml-1">*</span>}
                          </span>
                          {selectedIdx !== -1 && (
                            <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-0.5">
                              <Check className="h-3 w-3" /> Mapped
                            </span>
                          )}
                        </div>

                        <select
                          value={selectedIdx}
                          onChange={(e) =>
                            setColumnMapping({
                              ...columnMapping,
                              [fieldKey]: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-2 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
                        >
                          <option value={-1}>-- Not Mapped (Use Default) --</option>
                          {headers.map((h, idx) => (
                            <option key={idx} value={idx}>
                              Column {idx + 1}: {h}
                            </option>
                          ))}
                        </select>
                        <span className="text-[10px] text-slate-500 block truncate">
                          {config.description}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Defaults for Unmapped Fields & Duplicate Settings */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-3">
                <span className="text-xs font-bold text-white block">
                  Default Fallback Settings for Unmapped Fields:
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Default Category
                    </label>
                    <select
                      value={defaultCategory}
                      onChange={(e) => setDefaultCategory(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Default Payment Method
                    </label>
                    <select
                      value={defaultPaymentMethod}
                      onChange={(e) => setDefaultPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
                    >
                      <option value="Credit Card">Credit Card</option>
                      <option value="Debit Card">Debit Card</option>
                      <option value="Bank Account">Bank Account</option>
                      <option value="Cash">Cash</option>
                      <option value="UPI / PayPal">UPI / PayPal</option>
                      <option value="Digital Wallet">Digital Wallet</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Target Account
                    </label>
                    <input
                      type="text"
                      value={defaultAccount}
                      onChange={(e) => setDefaultAccount(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>

                {/* Duplicate Toggle */}
                <div className="pt-2 flex items-center justify-between border-t border-slate-800/80">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="h-4 w-4 rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-0"
                    />
                    <span>
                      Skip detected duplicate transactions ({duplicateCount} duplicate
                      {duplicateCount === 1 ? '' : 's'} identified)
                    </span>
                  </label>

                  {invalidCount > 0 && (
                    <span className="text-[11px] text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {invalidCount} row{invalidCount === 1 ? '' : 's'} have invalid dates or zero amounts
                    </span>
                  )}
                </div>
              </div>

              {/* Live Preview Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <Table className="h-4 w-4 text-indigo-400" />
                    Parsed Transactions Preview (Showing up to 8 rows)
                  </h4>
                  <span className="text-xs text-slate-400">
                    Ready to import:{' '}
                    <strong className="text-emerald-400 font-mono">
                      {validRecordsToImport.length}
                    </strong>{' '}
                    transactions
                  </span>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900/90 border-b border-slate-800 text-slate-400 text-[11px] font-semibold">
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Merchant / Description</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3">Amount</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Account</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {parsedRecords.slice(0, 8).map((rec, i) => {
                        const willImport = rec.isValid && (!skipDuplicates || !rec.isDuplicate);

                        return (
                          <tr
                            key={i}
                            className={`hover:bg-slate-900/40 transition-colors ${
                              !willImport ? 'opacity-40 bg-slate-950' : ''
                            }`}
                          >
                            <td className="py-2 px-3 whitespace-nowrap">
                              {rec.isDuplicate ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  Duplicate
                                </span>
                              ) : rec.isValid ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  Valid
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                  Invalid
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-300 font-mono whitespace-nowrap">
                              {rec.date}
                            </td>
                            <td className="py-2 px-3 text-white font-semibold truncate max-w-[180px]">
                              {rec.merchant}
                            </td>
                            <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                              {rec.category}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold whitespace-nowrap">
                              <span
                                className={rec.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}
                              >
                                {rec.type === 'income' ? '+' : '-'}
                                {formatCurrency(rec.amount, currencySymbol)}
                              </span>
                            </td>
                            <td className="py-2 px-3 uppercase text-[10px] font-bold text-slate-400">
                              {rec.type}
                            </td>
                            <td className="py-2 px-3 text-slate-400 text-[11px] truncate max-w-[120px]">
                              {rec.account}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/80">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
          >
            Cancel
          </button>

          {step === 2 && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 hidden sm:inline">
                {validRecordsToImport.length} valid row{validRecordsToImport.length === 1 ? '' : 's'}{' '}
                ready
              </span>

              <button
                onClick={handleExecuteImport}
                disabled={
                  validRecordsToImport.length === 0 ||
                  columnMapping.date === -1 ||
                  columnMapping.amount === -1
                }
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Import {validRecordsToImport.length} Transactions</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
