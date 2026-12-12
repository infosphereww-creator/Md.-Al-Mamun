import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  TrendingDown,
  TrendingUp,
  Calendar,
  CreditCard,
  Building2,
  Tag,
  FileText,
  Plus,
  Trash2,
  Sparkles,
  Repeat,
  RotateCw,
  Clock,
  CheckCircle,
  Coins,
  Landmark,
  Smartphone,
  Zap,
  Star,
  SlidersHorizontal,
  Calculator,
  ListChecks,
} from 'lucide-react';
import {
  Transaction,
  TransactionType,
  PaymentMethod,
  DEFAULT_CATEGORIES,
  BankAccount,
  CategoryMeta,
  SubCategory,
  RecurrenceFrequency,
  RecurrenceStatus,
  RecurringConfig,
  SUPPORTED_CURRENCIES,
  ReceiptLineItem,
} from '../types';
import { CategoryIcon } from './CategoryIcon';
import { calculateNextDueDate, getFrequencyLabel } from '../utils/recurring';
import { formatCurrency } from '../utils/finance';
import { useTranslation } from '../i18n';
import { AmountCalculatorModal } from './AmountCalculatorModal';
import { ItemizedVoucherEditor, calculateItemsTotal } from './ItemizedVoucherEditor';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  bankAccounts: BankAccount[];
  onAddAccount?: (acc: BankAccount) => void;
  currencySymbol: string;
  initialData?: Transaction | null;
  defaultType?: TransactionType;
  categories?: CategoryMeta[];
  onAddSubCategory?: (categoryName: string, subCategoryName: string) => void;
}

const isCashAccountItem = (acc: BankAccount): boolean =>
  acc.accountType === 'cash' ||
  Boolean(acc.isCash) ||
  acc.accountName.toLowerCase().includes('cash');

const getDefaultCashAccountName = (accounts: BankAccount[]): string => {
  const defaultCash = accounts.find((a) => a.isDefault && isCashAccountItem(a));
  if (defaultCash) return defaultCash.accountName;
  const anyCash = accounts.find(isCashAccountItem);
  if (anyCash) return anyCash.accountName;
  return 'Cash Wallet';
};

const getDefaultBankAccountName = (accounts: BankAccount[]): string => {
  const bankCandidates = accounts.filter(
    (a) => !isCashAccountItem(a) && a.accountType !== 'credit'
  );
  const defaultBank = bankCandidates.find((a) => a.isDefault);
  if (defaultBank) return defaultBank.accountName;
  const checkingBank = bankCandidates.find((a) => a.accountType === 'checking');
  if (checkingBank) return checkingBank.accountName;
  const savingsBank = bankCandidates.find((a) => a.accountType === 'savings');
  if (savingsBank) return savingsBank.accountName;
  if (bankCandidates[0]) return bankCandidates[0].accountName;
  return accounts[0]?.accountName || 'Cash Wallet';
};

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  bankAccounts,
  onAddAccount,
  currencySymbol,
  initialData,
  defaultType = 'expense',
  categories = DEFAULT_CATEGORIES,
  onAddSubCategory,
}) => {
  const { t, isBn } = useTranslation();
  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<string>('Personal Expenses');
  const [subCategory, setSubCategory] = useState<string>('Education Expenses');
  const [showInlineNewSub, setShowInlineNewSub] = useState(false);
  const [inlineNewSubName, setInlineNewSubName] = useState('');
  const [merchant, setMerchant] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState<string>(
    new Date().toTimeString().split(' ')[0].substring(0, 5)
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    defaultType === 'income' ? 'Bank Account' : 'Cash'
  );
  const [account, setAccount] = useState<string>(
    defaultType === 'income'
      ? getDefaultBankAccountName(bankAccounts)
      : getDefaultCashAccountName(bankAccounts)
  );
  const [showInlineNewAccount, setShowInlineNewAccount] = useState(false);
  const [inlineAccMode, setInlineAccMode] = useState<'cash' | 'bank'>(
    defaultType === 'income' ? 'bank' : 'cash'
  );
  const [inlineAccName, setInlineAccName] = useState('');
  const [inlineAccBalance, setInlineAccBalance] = useState('');
  const [inlineAccInstitution, setInlineAccInstitution] = useState('Chase Bank');
  const [notes, setNotes] = useState<string>('');
  const [tagInput, setTagInput] = useState<string>('');
  const [tags, setTags] = useState<string[]>([]);

  // Recurring Transaction States
  const [isRecurring, setIsRecurring] = useState<boolean>(false);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState<number>(1);
  const [hasEndDate, setHasEndDate] = useState<boolean>(false);
  const [endDate, setEndDate] = useState<string>('');
  const [autoCreate, setAutoCreate] = useState<boolean>(true);
  const [recurrenceStatus, setRecurrenceStatus] = useState<RecurrenceStatus>('active');
  const [isCalcOpen, setIsCalcOpen] = useState<boolean>(false);
  const [receiptItems, setReceiptItems] = useState<ReceiptLineItem[]>([]);
  const [showItemizedBuilder, setShowItemizedBuilder] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<{
    amount: number;
    type: TransactionType;
  } | null>(null);
  const [savedCount, setSavedCount] = useState<number>(0);

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const formScrollRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setType(initialData.type);
      setAmount(initialData.amount.toString());
      setCategory(initialData.category);
      setSubCategory(initialData.subCategory || '');
      setMerchant(initialData.merchant || '');
      setDate(initialData.date);
      setTime(initialData.time || '12:00');
      setPaymentMethod(initialData.paymentMethod);
      setAccount(initialData.account);
      setNotes(initialData.notes || '');
      setTags(initialData.tags || []);
      setReceiptItems(initialData.receiptItems || []);
      setShowItemizedBuilder(Boolean(initialData.receiptItems && initialData.receiptItems.length > 0));
      setIsCalcOpen(false);
      setSavedBanner(null);
      setSavedCount(0);

      // Populate recurring states
      if (initialData.isRecurring && initialData.recurrence) {
        setIsRecurring(true);
        setRecurrenceFrequency(initialData.recurrence.frequency || 'monthly');
        setDayOfMonth(
          initialData.recurrence.dayOfMonth ||
            (initialData.date ? parseInt(initialData.date.split('-')[2], 10) : 1)
        );
        setHasEndDate(Boolean(initialData.recurrence.endDate));
        setEndDate(initialData.recurrence.endDate || '');
        setAutoCreate(initialData.recurrence.autoCreate !== false);
        setRecurrenceStatus(initialData.recurrence.status || 'active');
      } else {
        setIsRecurring(false);
        setRecurrenceFrequency('monthly');
        const defaultDay = initialData.date ? parseInt(initialData.date.split('-')[2], 10) : 1;
        setDayOfMonth(defaultDay || 1);
        setHasEndDate(false);
        setEndDate('');
        setAutoCreate(true);
        setRecurrenceStatus('active');
      }
    } else {
      const targetType = defaultType || 'expense';
      setType(targetType);
      setAmount('');
      const defaultCat =
        targetType === 'income'
          ? categories.find((c) => c.type === 'income' || c.type === 'both') || categories[0]
          : categories.find((c) => c.name === 'Personal Expenses') || categories[0];
      setCategory(defaultCat?.name || (targetType === 'income' ? 'Salary & Wages' : 'Personal Expenses'));
      setSubCategory(defaultCat?.subCategories?.[0]?.name || '');
      setMerchant('');
      const todayStr = new Date().toISOString().split('T')[0];
      setDate(todayStr);
      if (targetType === 'income') {
        setPaymentMethod('Bank Account');
        setAccount(getDefaultBankAccountName(bankAccounts));
        setInlineAccMode('bank');
      } else {
        setPaymentMethod('Cash');
        setAccount(getDefaultCashAccountName(bankAccounts));
        setInlineAccMode('cash');
      }
      setNotes('');
      setTags([]);
      setReceiptItems([]);
      setShowItemizedBuilder(false);
      setIsCalcOpen(false);
      setSavedBanner(null);
      setSavedCount(0);

      // Reset recurring
      setIsRecurring(false);
      setRecurrenceFrequency('monthly');
      setDayOfMonth(new Date().getDate());
      setHasEndDate(false);
      setEndDate('');
      setAutoCreate(true);
      setRecurrenceStatus('active');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, isOpen, defaultType]);

  useEffect(() => {
    if (!savedBanner) return;
    const timer = setTimeout(() => setSavedBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [savedBanner]);

  if (!isOpen) return null;

  const filteredCategories = categories.filter(
    (c) => c.type === 'both' || c.type === type
  );

  const selectedCategoryMeta = categories.find((c) => c.name === category);
  const currentSubCategories = selectedCategoryMeta?.subCategories || [];

  const handleAddTag = (t: string) => {
    const cleaned = t.trim().replace(/^#/, '');
    if (cleaned && !tags.includes(cleaned)) {
      setTags([...tags, cleaned]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleCreateInlineSub = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inlineNewSubName.trim();
    if (!trimmed) return;
    if (onAddSubCategory) {
      onAddSubCategory(category, trimmed);
    }
    setSubCategory(trimmed);
    setInlineNewSubName('');
    setShowInlineNewSub(false);
  };

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    setPaymentMethod(method);
    if (method === 'Cash') {
      setAccount(getDefaultCashAccountName(bankAccounts));
    } else if (method === 'Bank Account' || method === 'Debit Card') {
      setAccount(getDefaultBankAccountName(bankAccounts));
    } else if (method === 'Credit Card') {
      const creditAcc = bankAccounts.find((a) => a.accountType === 'credit');
      if (creditAcc) setAccount(creditAcc.accountName);
    }
  };

  const handleSelectAccount = (accName: string) => {
    setAccount(accName);
    const matched = bankAccounts.find((a) => a.accountName === accName);
    if (matched) {
      if (matched.accountType === 'cash' || matched.isCash || matched.accountName.toLowerCase().includes('cash')) {
        setPaymentMethod('Cash');
      } else if (matched.accountType === 'checking' || matched.accountType === 'savings') {
        setPaymentMethod('Bank Account');
      } else if (matched.accountType === 'credit') {
        setPaymentMethod('Credit Card');
      }
    }
  };

  const handleCreateInlineAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const isCashNew = inlineAccMode === 'cash';
    const name = inlineAccName.trim() || (isCashNew ? 'Pocket Cash Wallet' : `${inlineAccInstitution} Checking`);
    const balance = parseFloat(inlineAccBalance) || 0;

    const newAcc: BankAccount = {
      id: isCashNew ? `acc_cash_${Date.now()}` : `acc_bank_${Date.now()}`,
      institutionName: isCashNew ? 'Physical Cash' : inlineAccInstitution.trim() || 'Bank Account',
      accountName: name,
      accountType: isCashNew ? 'cash' : 'checking',
      accountNumberLast4: isCashNew ? 'CASH' : '9988',
      balance,
      currency:
        SUPPORTED_CURRENCIES.find((c) => c.symbol === currencySymbol)?.code ||
        'BDT',
      lastSyncedAt: new Date().toISOString(),
      status: 'connected',
      logoColor: isCashNew ? '#10B981' : '#117ACA',
      isCash: isCashNew,
      isDefault: isCashNew,
    };

    if (onAddAccount) {
      onAddAccount(newAcc);
    }
    setAccount(newAcc.accountName);
    if (isCashNew) {
      setPaymentMethod('Cash');
    } else {
      setPaymentMethod('Bank Account');
    }
    setInlineAccName('');
    setInlineAccBalance('');
    setShowInlineNewAccount(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) return;

    let recurrenceConfig: RecurringConfig | undefined;
    if (isRecurring) {
      const nextDue = calculateNextDueDate(
        date,
        recurrenceFrequency,
        recurrenceFrequency === 'monthly' ? dayOfMonth : undefined
      );

      recurrenceConfig = {
        isRecurring: true,
        frequency: recurrenceFrequency,
        interval: 1,
        startDate: date,
        endDate: hasEndDate && endDate ? endDate : undefined,
        dayOfMonth: recurrenceFrequency === 'monthly' ? dayOfMonth : undefined,
        nextDueDate: nextDue,
        lastGeneratedDate: date,
        status: recurrenceStatus,
        autoCreate: autoCreate,
      };
    }

    onSave({
      type,
      amount: parsedAmount,
      category,
      subCategory: subCategory.trim() || undefined,
      merchant: merchant.trim() || undefined,
      date,
      time,
      paymentMethod,
      account,
      notes: notes.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
      receiptItems: receiptItems.length > 0 ? receiptItems : undefined,
      receiptImage: initialData?.receiptImage,
      isRecurring: isRecurring,
      recurrence: recurrenceConfig,
    });

    if (initialData) {
      onClose();
      return;
    }

    // Stay on entry modal, reset entry fields, and move focus back to Amount input
    setSavedBanner({ amount: parsedAmount, type });
    setSavedCount((c) => c + 1);
    setAmount('');
    setMerchant('');
    setNotes('');
    setTags([]);
    setTagInput('');
    setReceiptItems([]);
    setShowItemizedBuilder(false);
    setIsRecurring(false);
    setTime(new Date().toTimeString().split(' ')[0].substring(0, 5));

    formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    requestAnimationFrame(() => {
      amountInputRef.current?.focus();
    });
    setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
  };

  const popularTags = ['groceries', 'dining', 'bills', 'work', 'subscription', 'fuel', 'health'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            {initialData ? t('editEntry') : t('addDailyEntry')}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          ref={formScrollRef}
          onSubmit={handleSubmit}
          className="overflow-y-auto px-6 py-4 space-y-4 flex-1"
        >
          {savedBanner && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold animate-in fade-in">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {isBn
                    ? `${formatCurrency(savedBanner.amount, currencySymbol)} সংরক্ষণ হয়েছে! পরবর্তী টাকার পরিমাণ লিখুন।`
                    : `Recorded ${formatCurrency(savedBanner.amount, currencySymbol)}! Ready for your next amount.`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSavedBanner(null)}
                className="text-emerald-300/70 hover:text-white shrink-0 cursor-pointer"
                aria-label={t('close')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {/* Income vs Expense Toggle */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                if (type !== 'expense') {
                  const expCat =
                    categories.find((c) => c.name === 'Personal Expenses') ||
                    categories.find((c) => c.type === 'expense' || c.type === 'both') ||
                    categories[0];
                  setCategory(expCat?.name || 'Personal Expenses');
                  setSubCategory(expCat?.subCategories?.[0]?.name || '');
                  if (!initialData) {
                    setPaymentMethod('Cash');
                    setAccount(getDefaultCashAccountName(bankAccounts));
                    setInlineAccMode('cash');
                  }
                }
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                type === 'expense'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingDown className="h-4 w-4 text-rose-400" />
              {t('expense')}
            </button>
            <button
              type="button"
              onClick={() => {
                setType('income');
                if (type !== 'income') {
                  const incCat =
                    categories.find((c) => c.type === 'income' || c.type === 'both') ||
                    categories[0];
                  setCategory(incCat?.name || 'Salary');
                  setSubCategory(incCat?.subCategories?.[0]?.name || '');
                  if (!initialData) {
                    setPaymentMethod('Bank Account');
                    setAccount(getDefaultBankAccountName(bankAccounts));
                    setInlineAccMode('bank');
                  }
                }
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                type === 'income'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              {t('income')}
            </button>
          </div>

          {/* Amount Display with Right-Side Calculator */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              {t('amountLabel')} ({currencySymbol}) *
            </label>
            <div className="flex items-stretch gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-2xl font-bold text-slate-400">
                  {currencySymbol}
                </span>
                <input
                  ref={amountInputRef}
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-4 py-3 text-2xl font-extrabold text-white placeholder-slate-600 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 font-mono outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsCalcOpen(true)}
                className="shrink-0 px-3.5 rounded-xl bg-slate-800/90 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/50 text-emerald-400 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer"
                title={isBn ? 'ক্যালকুলেটর দিয়ে হিসাব করুন' : 'Open Calculator'}
                aria-label={isBn ? 'ক্যালকুলেটর খুলুন' : 'Open Calculator'}
              >
                <Calculator className="h-5 w-5" />
                <span className="text-[9px] font-bold leading-none text-slate-300">
                  {isBn ? 'হিসাব' : 'Calc'}
                </span>
              </button>
            </div>
            {/* Quick Amount presets & Itemized Voucher Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">{t('quickLabel')}</span>
                {[5, 10, 25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset.toString())}
                    className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-300 font-mono cursor-pointer"
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowItemizedBuilder((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                  showItemizedBuilder || receiptItems.length > 0
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {isBn
                    ? showItemizedBuilder
                      ? 'আইটেম তালিকা লুকান'
                      : 'আইটেম লিখে হিসাব করুন'
                    : showItemizedBuilder
                    ? 'Hide Items'
                    : 'Itemized List'}
                </span>
                {receiptItems.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-200 font-mono text-[10px]">
                    {receiptItems.length} ({formatCurrency(calculateItemsTotal(receiptItems), currencySymbol)})
                  </span>
                )}
              </button>
            </div>

            {showItemizedBuilder && (
              <div className="mt-3 animate-in fade-in">
                <ItemizedVoucherEditor
                  items={receiptItems}
                  currencySymbol={currencySymbol}
                  currentAmount={parseFloat(amount)}
                  onSyncAmount={(total) =>
                    setAmount(Number.isInteger(total) ? String(total) : total.toFixed(2))
                  }
                  onChange={(nextItems, nextTotal) => {
                    setReceiptItems(nextItems);
                    if (nextItems.length > 0) {
                      setAmount(
                        Number.isInteger(nextTotal)
                          ? String(nextTotal)
                          : nextTotal.toFixed(2)
                      );
                    }
                  }}
                />
              </div>
            )}
          </div>

          {/* Category Picker */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">
              {t('categoryLabel')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const isSelected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategory(cat.name);
                      const targetMeta = categories.find((c) => c.name === cat.name);
                      setSubCategory(targetMeta?.subCategories?.[0]?.name || '');
                    }}
                    className={`flex items-center gap-2 p-2 rounded-xl text-left border text-xs transition-all ${
                      isSelected
                        ? 'bg-slate-800 border-emerald-500 ring-1 ring-emerald-500 text-white font-semibold'
                        : 'bg-slate-950/60 border-slate-800/80 text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <CategoryIcon category={cat.name} size={15} showBg={isSelected} />
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-Category Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-400">
                {t('subCategoryLabel')}
              </label>
              <button
                type="button"
                onClick={() => setShowInlineNewSub(!showInlineNewSub)}
                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>{t('addSubCategory')}</span>
              </button>
            </div>

            {/* Inline quick create sub-category */}
            {showInlineNewSub && (
              <div className="mb-2 p-2 rounded-xl bg-slate-950 border border-slate-800 flex gap-2 animate-in fade-in">
                <input
                  type="text"
                  value={inlineNewSubName}
                  onChange={(e) => setInlineNewSubName(e.target.value)}
                  placeholder={`${t('addSubCategory')}...`}
                  className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleCreateInlineSub}
                  className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  {t('add')}
                </button>
              </div>
            )}

            {currentSubCategories.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                {currentSubCategories.map((sub: SubCategory) => {
                  const isSubSelected = subCategory === sub.name;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSubCategory(isSubSelected ? '' : sub.name)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                        isSubSelected
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold shadow-sm'
                          : 'bg-slate-950/70 border border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                {isBn
                  ? `${category}-এর কোনো সাব-ক্যাটাগরি নেই।`
                  : `No sub-categories defined for ${category}. Click "+ Add Sub-category" above to create one.`}
              </p>
            )}
          </div>

          {/* Merchant / Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              {t('merchantLabel')}
            </label>
            <input
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder={t('merchantPlaceholder')}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>

          {/* Date & Time Row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" /> {t('dateLabel')}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {t('timeLabel')}
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          {/* Modernized Payment Method & Account Section */}
          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80">
            {/* Payment Method Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{t('paymentMethodLabel')}</span>
                </label>
                {type === 'income' ? (
                  <span className="text-[10px] text-sky-400/90 font-medium flex items-center gap-1">
                    <Landmark className="h-3 w-3" />
                    <span>{t('bankDefaultHint')}</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-400/90 font-medium flex items-center gap-1">
                    <Coins className="h-3 w-3" />
                    <span>{t('cashDefaultHint')}</span>
                  </span>
                )}
              </div>

              {/* Modern Payment Method Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { id: 'Cash', label: isBn ? 'নগদ (Cash)' : 'Cash', icon: Coins, isDefault: type === 'expense', color: 'emerald' },
                  { id: 'Bank Account', label: isBn ? 'ব্যাংক' : 'Bank Account', icon: Landmark, isDefault: type === 'income', color: 'blue' },
                  { id: 'Credit Card', label: isBn ? 'ক্রেডিট কার্ড' : 'Credit Card', icon: CreditCard, color: 'rose' },
                  { id: 'Debit Card', label: isBn ? 'ডেবিট কার্ড' : 'Debit Card', icon: CreditCard, color: 'cyan' },
                  { id: 'UPI / PayPal', label: 'UPI / PayPal', icon: Zap, color: 'amber' },
                  { id: 'Digital Wallet', label: isBn ? 'ডিজিটাল ওয়ালেট' : 'Digital Wallet', icon: Smartphone, color: 'purple' },
                  { id: 'Other', label: isBn ? 'অন্যান্য' : 'Other', icon: Tag, color: 'slate' },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectPaymentMethod(m.id as PaymentMethod)}
                      className={`relative flex items-center gap-2 p-2 rounded-xl text-left text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? m.id === 'Cash'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/50 shadow-sm shadow-emerald-950/40 ring-1 ring-emerald-500/30'
                            : m.id === 'Bank Account'
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-500/50 shadow-sm shadow-sky-950/40 ring-1 ring-sky-500/30'
                            : 'bg-slate-800 text-white border border-slate-700 shadow-sm ring-1 ring-slate-600'
                          : 'bg-slate-900/60 hover:bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected
                            ? m.id === 'Cash'
                              ? 'text-emerald-400'
                              : m.id === 'Bank Account'
                              ? 'text-sky-400'
                              : 'text-indigo-400'
                            : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{m.label}</span>
                      {m.isDefault && (
                        <span
                          className={`ml-auto text-[9px] font-black uppercase tracking-wider px-1 rounded border ${
                            m.id === 'Bank Account'
                              ? 'text-sky-400 bg-sky-500/15 border-sky-500/30'
                              : 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
                          }`}
                        >
                          {t('defaultBadge')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Account Wallet Selector with Inline Add New */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t('accountWalletLabel')}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowInlineNewAccount(!showInlineNewAccount)}
                  className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  <span>{t('addBankOrCash')}</span>
                </button>
              </div>

              {/* Inline Quick Add Account / Cash Form */}
              {showInlineNewAccount && (
                <div className="mb-2.5 p-3 rounded-xl bg-slate-900 border border-emerald-500/30 space-y-2.5 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5 text-emerald-400" />
                      Quick Add Payment Method / Account
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInlineNewAccount(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setInlineAccMode('cash');
                        if (!inlineAccName) setInlineAccName('Cash Wallet');
                      }}
                      className={`py-1 rounded-md text-center transition-all ${
                        inlineAccMode === 'cash'
                          ? 'bg-emerald-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      💵 Cash Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInlineAccMode('bank');
                        if (!inlineAccName) setInlineAccName('Chase Checking');
                      }}
                      className={`py-1 rounded-md text-center transition-all ${
                        inlineAccMode === 'bank'
                          ? 'bg-blue-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🏛️ Bank Account
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={inlineAccName}
                      onChange={(e) => setInlineAccName(e.target.value)}
                      placeholder={inlineAccMode === 'cash' ? 'Cash Wallet Name...' : 'Bank Account Name...'}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={inlineAccBalance}
                      onChange={(e) => setInlineAccBalance(e.target.value)}
                      placeholder={`Initial Balance (${currencySymbol})...`}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none font-mono"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowInlineNewAccount(false)}
                      className="px-2.5 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateInlineAccount}
                      className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shadow-sm cursor-pointer"
                    >
                      Save & Select
                    </button>
                  </div>
                </div>
              )}

              {/* Styled Account Selection */}
              <div className="relative">
                <select
                  value={account}
                  onChange={(e) => handleSelectAccount(e.target.value)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2 text-xs text-white focus:border-emerald-500 outline-none cursor-pointer appearance-none pr-8"
                >
                  {!bankAccounts.some((a) => a.accountName === 'Cash Wallet') && (
                    <option value="Cash Wallet">{t('cashWalletPhysical')}</option>
                  )}
                  {bankAccounts.map((acc) => {
                    const isAccCash = acc.accountType === 'cash' || acc.isCash;
                    const accountCurrencySymbol =
                      currencySymbol === '৳' || acc.currency === 'BDT'
                        ? '৳'
                        : SUPPORTED_CURRENCIES.find((c) => c.code === acc.currency)?.symbol ||
                          currencySymbol;
                    return (
                      <option key={acc.id} value={acc.accountName}>
                        {isAccCash ? '💵 ' : '🏛️ '}
                        {acc.accountName} • {acc.institutionName} (
                        {formatCurrency(acc.balance, accountCurrencySymbol)})
                      </option>
                    );
                  })}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          </div>

          {/* Recurring Transaction Setting */}
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/30 to-slate-950/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Repeat className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{t('recurringTx')}</span>
                    {isRecurring && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                        {getFrequencyLabel(recurrenceFrequency, recurrenceFrequency === 'monthly' ? dayOfMonth : undefined)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {t('recurringTxDesc')}
                  </p>
                </div>
              </div>

              {/* Toggle switch */}
              <button
                type="button"
                onClick={() => setIsRecurring(!isRecurring)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isRecurring ? 'bg-indigo-600' : 'bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    isRecurring ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Expanded Recurring Configuration */}
            {isRecurring && (
              <div className="pt-2 border-t border-slate-800/80 space-y-3 animate-in fade-in">
                {/* Frequency selector buttons */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                    Repeat Frequency *
                  </label>
                  <div className="grid grid-cols-5 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-center">
                    {(['daily', 'weekly', 'biweekly', 'monthly', 'yearly'] as RecurrenceFrequency[]).map((freq) => {
                      const isSel = recurrenceFrequency === freq;
                      const labels: Record<RecurrenceFrequency, string> = {
                        daily: 'Daily',
                        weekly: 'Weekly',
                        biweekly: '2 Weeks',
                        monthly: 'Monthly',
                        yearly: 'Yearly',
                      };
                      return (
                        <button
                          key={freq}
                          type="button"
                          onClick={() => setRecurrenceFrequency(freq)}
                          className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
                            isSel
                              ? 'bg-indigo-600 text-white font-bold shadow-sm'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800'
                          }`}
                        >
                          {labels[freq]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Day of Month configuration for Monthly */}
                {recurrenceFrequency === 'monthly' && (
                  <div className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Day of the Month Due / Charged:
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono text-slate-400">Day</span>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={dayOfMonth}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!isNaN(val)) {
                              setDayOfMonth(Math.max(1, Math.min(31, val)));
                            }
                          }}
                          className="w-14 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-white text-center focus:border-indigo-500 outline-none"
                        />
                      </div>
                    </div>
                    {/* Quick day presets */}
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Presets:</span>
                      {[1, 5, 10, 15, 20, 25, 28].map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setDayOfMonth(day)}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all ${
                            dayOfMonth === day
                              ? 'bg-indigo-500 text-white font-bold'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {day}th
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* End Date Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      End Schedule
                    </label>
                    <select
                      value={hasEndDate ? 'until' : 'ongoing'}
                      onChange={(e) => setHasEndDate(e.target.value === 'until')}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:border-indigo-500 outline-none"
                    >
                      <option value="ongoing">Ongoing (No end date)</option>
                      <option value="until">Stop after specific date</option>
                    </select>
                  </div>

                  {hasEndDate && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={endDate}
                        min={date}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:border-indigo-500 outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Status & Auto-Create Settings */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-800/60">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={autoCreate}
                      onChange={(e) => setAutoCreate(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Automatically record transaction when due</span>
                  </label>

                  {initialData?.isRecurring && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">Status:</span>
                      <select
                        value={recurrenceStatus}
                        onChange={(e) => setRecurrenceStatus(e.target.value as RecurrenceStatus)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-0.5 text-xs text-white outline-none focus:border-indigo-500"
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Live Preview Box */}
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-indigo-950/40 border border-indigo-800/40 text-[11px] text-indigo-200">
                  <Clock className="h-4 w-4 shrink-0 text-indigo-400 mt-0.5" />
                  <div>
                    <span className="font-semibold text-white">Next scheduled occurrence: </span>
                    <span className="font-mono font-bold text-indigo-300">
                      {calculateNextDueDate(
                        date,
                        recurrenceFrequency,
                        recurrenceFrequency === 'monthly' ? dayOfMonth : undefined
                      )}
                    </span>
                    <span className="text-indigo-300/80">
                      {' '}
                      • {autoCreate ? 'Will be automatically created on schedule.' : 'Manual trigger only.'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Notes & Tags */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-slate-400" /> {t('notesLabel')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('notesPlaceholder')}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 p-2.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none resize-none"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1">
              <Tag className="h-3.5 w-3.5 text-slate-400" /> {t('tagsLabel')}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag(tagInput);
                  }
                }}
                placeholder="Type tag and press enter (e.g. coffee)"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
              />
              <button
                type="button"
                onClick={() => handleAddTag(tagInput)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700"
              >
                {t('add')}
              </button>
            </div>

            {/* Tag List */}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tags.map((tagItem) => (
                  <span
                    key={tagItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-emerald-400 text-[11px] font-mono border border-slate-700"
                  >
                    #{tagItem}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tagItem)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Suggestions */}
            <div className="flex flex-wrap items-center gap-1 mt-2">
              <span className="text-[10px] text-slate-500">Suggestions:</span>
              {popularTags.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleAddTag(p)}
                  className="text-[10px] text-slate-400 hover:text-emerald-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono"
                >
                  +{p}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {savedCount > 0 && !initialData ? t('close') : t('cancel')}
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
            >
              {initialData ? t('saveChanges') : t('recordTransaction')}
            </button>
          </div>
        </form>
      </div>

      {/* Inline Calculator Modal */}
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
