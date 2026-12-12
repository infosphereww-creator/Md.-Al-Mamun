import React, { useState, useMemo } from 'react';
import {
  Landmark,
  RefreshCw,
  Plus,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Building2,
  Lock,
  ArrowUpRight,
  TrendingDown,
  Trash2,
  AlertCircle,
  Wallet,
  Coins,
  Edit2,
  X,
  Sparkles,
  DollarSign,
  Check,
  Tag,
  FileText,
  SlidersHorizontal,
  Star,
  Banknote,
  Search,
  Scale,
  ArrowUpRight as ArrowUpRightIcon,
} from 'lucide-react';
import {
  BankAccount,
  AccountType,
  Transaction,
  SavingsGoal,
  DebtAccount,
  BalanceSheetSection,
  CustomBalanceSheetItem,
  SUPPORTED_CURRENCIES,
} from '../types';
import { formatCurrency } from '../utils/finance';
import {
  buildBalanceSheetSchedule,
  BALANCE_SHEET_SECTION_TITLES,
  STANDARD_BALANCE_SHEET_LABELS,
  BalanceSheetScheduleEntry,
} from '../utils/balanceSheetSchedule';
import { useTranslation } from '../i18n';

interface BankSyncViewProps {
  bankAccounts: BankAccount[];
  onAddAccount: (acc: BankAccount, initialTx?: Transaction[]) => void;
  onUpdateAccount?: (acc: BankAccount) => void;
  onDeleteAccount?: (id: string) => void;
  onSetDefaultAccount?: (id: string) => void;
  onRefreshAccount: (id: string) => void;
  onDisconnectAccount: (id: string) => void;
  onImportBankTransactions: (txs: Transaction[]) => void;
  currencySymbol: string;
  savingsGoals?: SavingsGoal[];
  debtAccounts?: DebtAccount[];
  customBalanceItems?: CustomBalanceSheetItem[];
  onUpdateCustomBalanceItems?: (items: CustomBalanceSheetItem[]) => void;
  onNavigateTab?: (tab: string) => void;
}

export const BankSyncView: React.FC<BankSyncViewProps> = ({
  bankAccounts,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onSetDefaultAccount,
  onRefreshAccount,
  onDisconnectAccount,
  onImportBankTransactions,
  currencySymbol,
  savingsGoals = [],
  debtAccounts = [],
  customBalanceItems = [],
  onUpdateCustomBalanceItems,
  onNavigateTab,
}) => {
  const { t } = useTranslation();
  // Tab filters: all | cash | bank | credit | heads
  const [activeFilter, setActiveFilter] = useState<'all' | 'bank' | 'cash' | 'credit' | 'heads'>('all');
  const [headSectionFilter, setHeadSectionFilter] = useState<'all' | BalanceSheetSection>('all');
  const [activeHeadsOnly, setActiveHeadsOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Head Item Add / Edit Modal state (for all Balance Sheet heads)
  const [showHeadModal, setShowHeadModal] = useState(false);
  const [editingHeadCustomItem, setEditingHeadCustomItem] = useState<CustomBalanceSheetItem | null>(null);
  const [headModalSection, setHeadModalSection] = useState<BalanceSheetSection>('non_current_asset');
  const [headModalLabel, setHeadModalLabel] = useState<string>('LAND');
  const [headModalSubLabel, setHeadModalSubLabel] = useState<string>('');
  const [headModalAmount, setHeadModalAmount] = useState<string>('');
  const [headModalNotes, setHeadModalNotes] = useState<string>('');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState<'bank' | 'cash' | 'sync'>('cash');
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<BankAccount | null>(null);
  const [customAdjustAcc, setCustomAdjustAcc] = useState<BankAccount | null>(null);
  const [customAdjustDelta, setCustomAdjustDelta] = useState('');

  // Form states for manual Add
  const [addInstitution, setAddInstitution] = useState('Physical Cash');
  const [addAccountName, setAddAccountName] = useState('Cash Wallet');
  const [addAccountType, setAddAccountType] = useState<AccountType>('cash');
  const [addLast4, setAddLast4] = useState('');
  const [addBalance, setAddBalance] = useState('');
  const [addColor, setAddColor] = useState('#10B981');
  const [addNotes, setAddNotes] = useState('');
  const [addIsDefault, setAddIsDefault] = useState(true);

  // Form states for Modify / Edit
  const [editName, setEditName] = useState('');
  const [editInstitution, setEditInstitution] = useState('');
  const [editType, setEditType] = useState<AccountType>('checking');
  const [editLast4, setEditLast4] = useState('');
  const [editBalance, setEditBalance] = useState('');
  const [editColor, setEditColor] = useState('#117ACA');
  const [editNotes, setEditNotes] = useState('');
  const [editIsDefault, setEditIsDefault] = useState(false);

  // Sync state
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [selectedBank, setSelectedBank] = useState('chase');
  const [syncAccountType, setSyncAccountType] = useState<'checking' | 'savings' | 'credit'>('checking');
  const [statusToast, setStatusToast] = useState<{ msg: string; type: 'success' | 'info' } | null>(null);

  const supportedBanks = [
    { id: 'chase', name: 'Chase Bank', color: '#117ACA', logo: '🏛️' },
    { id: 'bofa', name: 'Bank of America', color: '#E31837', logo: '🏦' },
    { id: 'wells', name: 'Wells Fargo', color: '#D71E28', logo: '🐎' },
    { id: 'citi', name: 'Citibank', color: '#003B70', logo: '🌐' },
    { id: 'capitalone', name: 'Capital One', color: '#004879', logo: '💳' },
    { id: 'revolut', name: 'Revolut', color: '#0075FF', logo: '🚀' },
    { id: 'monzo', name: 'Monzo Bank', color: '#FF365D', logo: '🔶' },
  ];

  const presetColors = [
    '#117ACA', // Chase Blue
    '#10B981', // Emerald
    '#059669', // Forest Green
    '#D03027', // Crimson Red
    '#8B5CF6', // Purple
    '#F59E0B', // Amber
    '#06B6D4', // Cyan
    '#3B82F6', // Royal Blue
  ];

  // Helper check for cash accounts
  const isCash = (acc: BankAccount) =>
    acc.accountType === 'cash' || acc.isCash || acc.accountName.toLowerCase().includes('cash');

  // Filtered account counts
  const cashAccounts = useMemo(() => bankAccounts.filter((a) => isCash(a)), [bankAccounts]);
  const regularBankAccounts = useMemo(
    () => bankAccounts.filter((a) => !isCash(a) && a.accountType !== 'credit'),
    [bankAccounts]
  );
  const creditAccounts = useMemo(() => bankAccounts.filter((a) => a.accountType === 'credit'), [bankAccounts]);

  const filteredAccounts = useMemo(() => {
    let result = bankAccounts;
    if (activeFilter === 'bank') result = bankAccounts.filter((a) => !isCash(a) && a.accountType !== 'credit');
    else if (activeFilter === 'cash') result = bankAccounts.filter((a) => isCash(a));
    else if (activeFilter === 'credit') result = bankAccounts.filter((a) => a.accountType === 'credit');

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (a) =>
          a.accountName.toLowerCase().includes(q) ||
          a.institutionName.toLowerCase().includes(q) ||
          a.accountType.toLowerCase().includes(q) ||
          (a.notes && a.notes.toLowerCase().includes(q))
      );
    }
    return result;
  }, [bankAccounts, activeFilter, searchQuery]);

  // Aggregated financial metrics
  const totalDepository = useMemo(
    () => regularBankAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0),
    [regularBankAccounts]
  );

  const totalCashOnHand = useMemo(
    () => cashAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0),
    [cashAccounts]
  );

  const totalCreditLiabilities = useMemo(
    () => creditAccounts.reduce((sum, a) => sum + Math.abs(a.balance), 0),
    [creditAccounts]
  );

  const netLiquidity = totalDepository + totalCashOnHand - totalCreditLiabilities;

  // All Balance Sheet Account Heads computed live
  const balanceSheetSchedule = useMemo(
    () =>
      buildBalanceSheetSchedule({
        bankAccounts,
        savingsGoals,
        debtAccounts,
        customItems: customBalanceItems,
      }),
    [bankAccounts, savingsGoals, debtAccounts, customBalanceItems]
  );

  const allBalanceSheetHeads = useMemo<BalanceSheetScheduleEntry[]>(
    () => [
      ...balanceSheetSchedule.currentAssetRows,
      ...balanceSheetSchedule.nonCurrentAssetRows,
      ...balanceSheetSchedule.intangibleAssetRows,
      ...balanceSheetSchedule.currentLiabilityRows,
      ...balanceSheetSchedule.nonCurrentLiabilityRows,
    ],
    [balanceSheetSchedule]
  );

  const filteredHeads = useMemo(() => {
    let list = allBalanceSheetHeads;
    if (headSectionFilter !== 'all') {
      list = list.filter((h) => h.section === headSectionFilter);
    }
    if (activeHeadsOnly) {
      list = list.filter((h) => h.amount > 0);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (h) =>
          h.label.toLowerCase().includes(q) ||
          BALANCE_SHEET_SECTION_TITLES[h.section].toLowerCase().includes(q) ||
          (h.sourceNote && h.sourceNote.toLowerCase().includes(q)) ||
          h.subItems.some(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              (s.detail && s.detail.toLowerCase().includes(q))
          )
      );
    }
    return list;
  }, [allBalanceSheetHeads, headSectionFilter, activeHeadsOnly, searchQuery]);

  const populatedHeadCount = useMemo(
    () => allBalanceSheetHeads.filter((h) => h.amount > 0).length,
    [allBalanceSheetHeads]
  );

  const getBankAccountHeadLabel = (acc: BankAccount): string => {
    if (acc.accountType === 'credit') return 'SHORT-TERM DEBT';
    if (acc.balance < 0) return 'BANK OVERDRAFT';
    if (isCash(acc)) return 'CASH';
    if (acc.accountType === 'investment') return 'MARKETABLE SECURITIES';
    return 'CASH AT BANK';
  };

  const handleOpenAddForHead = (section: BalanceSheetSection, label: string) => {
    setEditingHeadCustomItem(null);
    setHeadModalSection(section);
    setHeadModalLabel(label);
    setHeadModalSubLabel('');
    setHeadModalAmount('');
    setHeadModalNotes('');
    setShowHeadModal(true);
  };

  const handleOpenEditHeadCustomItem = (customItemId: string) => {
    const found = customBalanceItems.find((ci) => ci.id === customItemId);
    if (!found) return;
    setEditingHeadCustomItem(found);
    setHeadModalSection(found.section);
    setHeadModalLabel(found.label);
    setHeadModalSubLabel(found.subLabel || '');
    setHeadModalAmount(String(found.amount));
    setHeadModalNotes(found.notes || '');
    setShowHeadModal(true);
  };

  const handleSaveHeadCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateCustomBalanceItems) return;
    const cleanLabel = headModalLabel.trim().toUpperCase();
    const cleanSub = headModalSubLabel.trim();
    const parsedAmt = parseFloat(headModalAmount);
    if (!cleanLabel || isNaN(parsedAmt) || parsedAmt < 0) return;

    const cleanVal = parseFloat(parsedAmt.toFixed(2));
    let next: CustomBalanceSheetItem[];

    if (editingHeadCustomItem) {
      next = customBalanceItems.map((ci) =>
        ci.id === editingHeadCustomItem.id
          ? {
              ...ci,
              section: headModalSection,
              label: cleanLabel,
              subLabel: cleanSub || undefined,
              amount: cleanVal,
              notes: headModalNotes.trim() || undefined,
              updatedAt: Date.now(),
            }
          : ci
      );
    } else {
      next = [
        ...customBalanceItems,
        {
          id: `bs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          section: headModalSection,
          label: cleanLabel,
          subLabel: cleanSub || undefined,
          amount: cleanVal,
          notes: headModalNotes.trim() || undefined,
          updatedAt: Date.now(),
        },
      ];
    }

    onUpdateCustomBalanceItems(next);
    setShowHeadModal(false);
    setEditingHeadCustomItem(null);
    setStatusToast({
      msg: cleanSub
        ? `Saved "${cleanSub}" under ${cleanLabel} (${formatCurrency(cleanVal, currencySymbol)}).`
        : `Saved ${cleanLabel} (${formatCurrency(cleanVal, currencySymbol)}).`,
      type: 'success',
    });
    setTimeout(() => setStatusToast(null), 4000);
  };

  const handleDeleteHeadCustomItem = (customItemId: string) => {
    if (!onUpdateCustomBalanceItems) return;
    onUpdateCustomBalanceItems(customBalanceItems.filter((ci) => ci.id !== customItemId));
    setStatusToast({
      msg: 'Removed entry from account head.',
      type: 'info',
    });
    setTimeout(() => setStatusToast(null), 3500);
  };

  // Open Edit Modal
  const handleOpenEdit = (acc: BankAccount) => {
    setEditingAccount(acc);
    setEditName(acc.accountName);
    setEditInstitution(acc.institutionName);
    setEditType(acc.accountType);
    setEditLast4(acc.accountNumberLast4 || '');
    setEditBalance(acc.balance.toString());
    setEditColor(acc.logoColor || (isCash(acc) ? '#10B981' : '#117ACA'));
    setEditNotes(acc.notes || '');
    setEditIsDefault(Boolean(acc.isDefault));
  };

  // Submit Edit / Modify
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;

    const parsedBalance = parseFloat(editBalance);
    const updated: BankAccount = {
      ...editingAccount,
      accountName: editName.trim() || editingAccount.accountName,
      institutionName: editInstitution.trim() || editingAccount.institutionName,
      accountType: editType,
      accountNumberLast4: editType === 'cash' ? 'CASH' : editLast4.trim() || '0000',
      balance: isNaN(parsedBalance) ? editingAccount.balance : parsedBalance,
      logoColor: editColor,
      isCash: editType === 'cash',
      notes: editNotes.trim() || undefined,
      isDefault: editIsDefault,
      lastSyncedAt: new Date().toISOString(),
    };

    if (onUpdateAccount) {
      onUpdateAccount(updated);
    } else {
      onDisconnectAccount(editingAccount.id);
      onAddAccount(updated);
    }

    if (editIsDefault && onSetDefaultAccount) {
      onSetDefaultAccount(updated.id);
    }

    setEditingAccount(null);
    setStatusToast({
      msg: `✨ Successfully updated ${updated.accountName}!`,
      type: 'success',
    });
    setTimeout(() => setStatusToast(null), 4000);
  };

  // Submit Add New Account
  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const isCreatingCash = addMode === 'cash' || addAccountType === 'cash';
    const parsedBalance = parseFloat(addBalance) || 0;

    let finalName = addAccountName.trim();
    if (!finalName) {
      finalName = isCreatingCash ? 'Cash Wallet' : `${addInstitution} Account`;
    }

    const newAcc: BankAccount = {
      id: isCreatingCash ? `acc_cash_${Date.now()}` : `acc_bank_${Date.now()}`,
      institutionName: isCreatingCash ? 'Physical Cash' : addInstitution.trim() || 'Bank Account',
      accountName: finalName,
      accountType: isCreatingCash ? 'cash' : addAccountType,
      accountNumberLast4: isCreatingCash ? 'CASH' : addLast4.trim() || '1234',
      balance: parsedBalance,
      currency:
        SUPPORTED_CURRENCIES.find((c) => c.symbol === currencySymbol)?.code ||
        'BDT',
      lastSyncedAt: new Date().toISOString(),
      status: 'connected',
      logoColor: isCreatingCash ? '#10B981' : addColor,
      isCash: isCreatingCash,
      isDefault: addIsDefault,
      notes: addNotes.trim() || undefined,
    };

    onAddAccount(newAcc);
    if (addIsDefault && onSetDefaultAccount) {
      onSetDefaultAccount(newAcc.id);
    }

    setShowAddModal(false);

    // Reset fields
    setAddAccountName('');
    setAddBalance('');
    setAddLast4('');
    setAddNotes('');

    setStatusToast({
      msg: `✨ Added new ${isCreatingCash ? 'Cash Payment' : 'Bank Account'}: "${newAcc.accountName}"${addIsDefault ? ' (Set as Default)' : ''}!`,
      type: 'success',
    });
    setTimeout(() => setStatusToast(null), 4000);
  };

  // Quick helper openers
  const handleOpenAddCash = () => {
    setAddMode('cash');
    setAddAccountName('Cash Wallet');
    setAddInstitution('Physical Cash');
    setAddAccountType('cash');
    setAddColor('#10B981');
    setAddIsDefault(true);
    setShowAddModal(true);
  };

  const handleOpenAddBank = () => {
    setAddMode('bank');
    setAddAccountName('');
    setAddInstitution('Chase Bank');
    setAddAccountType('checking');
    setAddColor('#117ACA');
    setAddIsDefault(false);
    setShowAddModal(true);
  };

  const handleMakeDefault = (acc: BankAccount) => {
    if (onSetDefaultAccount) {
      onSetDefaultAccount(acc.id);
      setStatusToast({
        msg: `⭐ Set "${acc.accountName}" as your Default Payment Method!`,
        type: 'success',
      });
      setTimeout(() => setStatusToast(null), 3500);
    }
  };

  // Submit Delete / Disconnect
  const handleConfirmDelete = () => {
    if (!deletingAccount) return;
    if (onDeleteAccount) {
      onDeleteAccount(deletingAccount.id);
    } else {
      onDisconnectAccount(deletingAccount.id);
    }
    const name = deletingAccount.accountName;
    setDeletingAccount(null);
    setStatusToast({
      msg: `Removed "${name}" from your active accounts.`,
      type: 'info',
    });
    setTimeout(() => setStatusToast(null), 4000);
  };

  // Quick balance adjustment for Cash Wallets (+ / -)
  const handleQuickAdjustBalance = (acc: BankAccount, delta: number) => {
    const updated: BankAccount = {
      ...acc,
      balance: parseFloat((acc.balance + delta).toFixed(2)),
      lastSyncedAt: new Date().toISOString(),
    };
    if (onUpdateAccount) {
      onUpdateAccount(updated);
    } else {
      onDisconnectAccount(acc.id);
      onAddAccount(updated);
    }
    setStatusToast({
      msg: `Adjusted ${acc.accountName} by ${delta > 0 ? '+' : ''}${formatCurrency(delta, currencySymbol)} (New: ${formatCurrency(updated.balance, currencySymbol)})`,
      type: 'success',
    });
    setTimeout(() => setStatusToast(null), 3000);
  };

  const handleApplyCustomCashAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAdjustAcc) return;
    const delta = parseFloat(customAdjustDelta);
    if (isNaN(delta) || delta === 0) return;
    handleQuickAdjustBalance(customAdjustAcc, delta);
    setCustomAdjustAcc(null);
    setCustomAdjustDelta('');
  };

  // Connect via Open Banking Simulation
  const handleConnectBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsConnecting(true);

    try {
      const res = await fetch('/api/bank-sync/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institution: selectedBank, accountType: syncAccountType }),
      });

      const json = await res.json();
      if (json.success && json.account) {
        onAddAccount(json.account, json.transactions || []);
        setShowAddModal(false);
        setStatusToast({
          msg: `Successfully linked ${json.account.accountName}! Synced 2 recent transactions.`,
          type: 'success',
        });
        setTimeout(() => setStatusToast(null), 4000);
      }
    } catch (err) {
      console.error('Failed to link bank account:', err);
    } finally {
      setIsConnecting(false);
    }
  };

  // Sync All Accounts
  const handleSyncAll = () => {
    setIsSyncingAll(true);
    setStatusToast(null);

    setTimeout(() => {
      bankAccounts.forEach((acc) => {
        if (!isCash(acc)) onRefreshAccount(acc.id);
      });
      setIsSyncingAll(false);
      setStatusToast({
        msg: `Synchronized ${bankAccounts.length} payment methods and accounts. Balances up to date.`,
        type: 'success',
      });
      setTimeout(() => setStatusToast(null), 4000);
    }, 1200);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Modern Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/10 text-emerald-400 border border-emerald-500/30 shadow-sm">
              <Landmark className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                {t('banksPageTitle')}
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider">
                  Payment Methods Hub
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('banksPageDesc')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleSyncAll}
            disabled={isSyncingAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold border border-slate-700/80 transition-all cursor-pointer shadow-sm active:scale-95"
            title={t('syncFeeds')}
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${isSyncingAll ? 'animate-spin' : ''}`} />
            <span>{isSyncingAll ? t('updating') : t('syncFeeds')}</span>
          </button>

          <button
            onClick={handleOpenAddCash}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/25 active:scale-95 transition-all cursor-pointer"
            title={t('addCashPaymentBtn')}
          >
            <Coins className="h-4 w-4" />
            <span>{t('addCashPaymentBtn')}</span>
          </button>

          <button
            onClick={handleOpenAddBank}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/25 active:scale-95 transition-all cursor-pointer"
            title={t('addBankAccountBtn')}
          >
            <Landmark className="h-4 w-4" />
            <span>{t('addBankAccountBtn')}</span>
          </button>
        </div>
      </div>

      {/* Status Feedback Toast */}
      {statusToast && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-xl animate-in fade-in ${
            statusToast.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold">{statusToast.msg}</span>
          </div>
          <button
            onClick={() => setStatusToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Aggregated Financial Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Bank Assets */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/80 p-4 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('bankCheckingSavings')}
            </span>
            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-xl sm:text-2xl font-black text-white font-mono">
              {formatCurrency(totalDepository, currencySymbol)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {regularBankAccounts.length} bank account{regularBankAccounts.length === 1 ? '' : 's'} linked
          </p>
        </div>

        {/* Physical Cash on Hand */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950/30 to-slate-900 border border-emerald-500/30 p-4 shadow-sm hover:border-emerald-500/50 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {t('cashOnHand')}
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-xl sm:text-2xl font-black text-emerald-300 font-mono">
              {formatCurrency(totalCashOnHand, currencySymbol)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-400/70">
            {cashAccounts.length} cash payment wallet{cashAccounts.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Credit Liabilities */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/80 p-4 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Credit Card Debts
            </span>
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-xl sm:text-2xl font-black text-rose-400 font-mono">
              {formatCurrency(-Math.abs(totalCreditLiabilities), currencySymbol)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {creditAccounts.length} credit line{creditAccounts.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Net Banking & Cash Position */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/80 p-4 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Net Liquid Position
            </span>
            <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span
              className={`text-xl sm:text-2xl font-black font-mono ${
                netLiquidity >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatCurrency(netLiquidity, currencySymbol)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Assets minus revolving debt
          </p>
        </div>
      </div>

      {/* Filter Tabs & Quick Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-sm">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeFilter === 'all'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            All Accounts ({bankAccounts.length + allBalanceSheetHeads.length})
          </button>
          <button
            onClick={() => setActiveFilter('cash')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFilter === 'cash'
                ? 'bg-emerald-600 text-white font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            <span>Cash Payments ({cashAccounts.length})</span>
          </button>
          <button
            onClick={() => setActiveFilter('bank')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFilter === 'bank'
                ? 'bg-blue-600 text-white font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>Bank Accounts ({regularBankAccounts.length})</span>
          </button>
          <button
            onClick={() => setActiveFilter('credit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFilter === 'credit'
                ? 'bg-rose-600 text-white font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Credit Cards ({creditAccounts.length})</span>
          </button>
          <button
            onClick={() => setActiveFilter('heads')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFilter === 'heads'
                ? 'bg-indigo-600 text-white font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Asset &amp; Liability Heads ({allBalanceSheetHeads.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative min-w-[200px]">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search accounts or wallets..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenAddCash}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>+ Cash Wallet</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddBank}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 transition-colors text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>+ Bank</span>
          </button>
        </div>
      </div>

      {/* Connected Accounts & Cash Wallets Grid */}
      {activeFilter !== 'heads' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAccounts.map((account) => {
            const isCashAcc = isCash(account);
            const isCredit = account.accountType === 'credit';

            return (
              <div
                key={account.id}
                className={`relative rounded-2xl p-5 shadow-sm transition-all flex flex-col justify-between group border ${
                  isCashAcc
                    ? 'bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-950 border-emerald-500/35 hover:border-emerald-500/60 shadow-emerald-950/20'
                    : isCredit
                    ? 'bg-slate-900 border-slate-800 hover:border-rose-500/40'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  {/* Top Bar with Icon & Badges */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="h-11 w-11 rounded-xl flex items-center justify-center font-bold text-white shadow-md shrink-0 ring-1 ring-white/10"
                        style={{ backgroundColor: account.logoColor || (isCashAcc ? '#10B981' : '#117ACA') }}
                      >
                        {isCashAcc ? (
                          <Coins className="h-6 w-6 text-white" />
                        ) : isCredit ? (
                          <CreditCard className="h-5 w-5 text-white" />
                        ) : (
                          <Landmark className="h-5 w-5 text-white" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-white text-sm truncate max-w-[170px]">
                            {account.accountName}
                          </h4>
                          {account.isDefault && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                              Default
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 capitalize flex items-center gap-1.5 mt-0.5">
                          <span>{account.institutionName}</span>
                          {!isCashAcc && account.accountNumberLast4 && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-slate-400">*{account.accountNumberLast4}</span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      {/* Account Type Badge */}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isCashAcc
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : isCredit
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isCashAcc ? 'bg-emerald-400' : isCredit ? 'bg-rose-400' : 'bg-blue-400'
                          }`}
                        ></span>
                        {isCashAcc ? 'Cash Payment' : account.accountType.toUpperCase()}
                      </span>

                      {/* Default Toggle Button if not already default */}
                      {!account.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleMakeDefault(account)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 border border-slate-800 hover:border-amber-500/30 transition-all cursor-pointer"
                          title="Set as Default Payment Method"
                        >
                          <Star className="h-2.5 w-2.5" />
                          <span>Set as Default</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Balance Display */}
                  <div className="mt-5">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      {isCashAcc ? 'Physical Cash on Hand' : isCredit ? 'Current Balance Owed' : 'Available Balance'}
                    </span>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span
                        className={`text-2xl font-black font-mono tracking-tight ${
                          isCashAcc
                            ? 'text-emerald-400'
                            : isCredit
                            ? 'text-rose-400'
                            : 'text-white'
                        }`}
                      >
                        {formatCurrency(account.balance, currencySymbol)}
                      </span>
                    </div>

                    <div className="mt-1.5 text-[10px] text-slate-400 font-medium">
                      Balance Sheet Head:{' '}
                      <span className="text-indigo-300 font-semibold">
                        {getBankAccountHeadLabel(account)}
                      </span>
                    </div>

                    {account.notes && (
                      <p className="mt-1 text-xs text-slate-400 italic line-clamp-1">
                        "{account.notes}"
                      </p>
                    )}
                  </div>

                  {/* Quick Cash Balance Adjustment (+ / - buttons) */}
                  {isCashAcc && (
                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/60">
                      <span className="text-[10px] text-slate-400 mr-1 flex items-center gap-1">
                        <Coins className="h-3 w-3 text-emerald-400" />
                        <span>Quick Cash:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustBalance(account, 10)}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/20 transition-colors cursor-pointer"
                        title={`Add ${currencySymbol}10 cash`}
                      >
                        +{currencySymbol}10
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustBalance(account, 20)}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/20 transition-colors cursor-pointer"
                        title={`Add ${currencySymbol}20 cash`}
                      >
                        +{currencySymbol}20
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustBalance(account, 50)}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/20 transition-colors cursor-pointer"
                        title={`Add ${currencySymbol}50 cash`}
                      >
                        +{currencySymbol}50
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustBalance(account, -20)}
                        className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[10px] font-bold border border-rose-500/20 transition-colors cursor-pointer"
                        title={`Deduct ${currencySymbol}20 cash`}
                      >
                        {currencySymbol}-20
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomAdjustAcc(account);
                          setCustomAdjustDelta('');
                        }}
                        className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-medium border border-slate-700/80 transition-colors cursor-pointer"
                        title="Custom cash amount adjustment"
                      >
                        Custom ±
                      </button>
                    </div>
                  )}
                </div>

                {/* Footer Bar with Add New, Modify, and Delete Actions */}
                <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[10px] text-slate-400">
                    Updated:{' '}
                    {new Date(account.lastSyncedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Sync button for banks */}
                    {!isCashAcc && (
                      <button
                        type="button"
                        onClick={() => onRefreshAccount(account.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Sync live balance"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {/* Add New Option */}
                    <button
                      type="button"
                      onClick={() => (isCashAcc ? handleOpenAddCash() : handleOpenAddBank())}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700/80 transition-colors cursor-pointer"
                      title={isCashAcc ? 'Add new Cash Payment Wallet' : 'Add new Bank Account'}
                    >
                      <Plus className="h-3 w-3 text-emerald-400" />
                      <span>Add New</span>
                    </button>

                    {/* Modify / Edit Option */}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(account)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 text-xs font-bold border border-indigo-500/40 transition-colors cursor-pointer"
                      title="Modify account details and balance"
                    >
                      <Edit2 className="h-3 w-3 text-indigo-400" />
                      <span>Modify</span>
                    </button>

                    {/* Delete Option */}
                    <button
                      type="button"
                      onClick={() => setDeletingAccount(account)}
                      className="flex items-center gap-1 p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                      title="Delete this payment method"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* All Balance Sheet Asset & Liability Account Heads Directory inside All Accounts */}
      {(activeFilter === 'all' || activeFilter === 'heads') && (
        <div className="space-y-4 pt-2 border-t border-slate-800/80">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 shrink-0">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  All Asset &amp; Liability Account Heads ({filteredHeads.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every Balance Sheet head ({populatedHeadCount} active) with itemized sub-accounts synced directly to Assets &amp; Liabilities
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveHeadsOnly((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  activeHeadsOnly
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {activeHeadsOnly ? 'Showing Populated Only' : 'Show All Heads'}
              </button>

              {onUpdateCustomBalanceItems && (
                <button
                  type="button"
                  onClick={() => handleOpenAddForHead('non_current_asset', 'LAND')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Head Entry</span>
                </button>
              )}

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('balance_sheet')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Balance Sheet</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5 text-indigo-400" />
                </button>
              )}
            </div>
          </div>

          {/* Section Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'All Sections' },
                { id: 'current_asset', label: 'Current Assets' },
                { id: 'non_current_asset', label: 'Non-Current / Fixed Assets' },
                { id: 'intangible_asset', label: 'Intangible Assets' },
                { id: 'current_liability', label: 'Current Liabilities' },
                { id: 'non_current_liability', label: 'Non-Current Liabilities' },
              ] as Array<{ id: 'all' | BalanceSheetSection; label: string }>
            ).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setHeadSectionFilter(sec.id)}
                className={`px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  headSectionFilter === sec.id
                    ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200 font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {/* Account Heads Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredHeads.map((head) => {
              const isLiability =
                head.section === 'current_liability' || head.section === 'non_current_liability';
              const hasValue = head.amount > 0;

              return (
                <div
                  key={head.key}
                  className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                    hasValue
                      ? isLiability
                        ? 'bg-slate-900 border-rose-500/30 hover:border-rose-500/50'
                        : 'bg-slate-900 border-emerald-500/30 hover:border-emerald-500/50'
                      : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white tracking-wide">
                          {head.label}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {BALANCE_SHEET_SECTION_TITLES[head.section]}
                          {head.sourceNote ? ` · ${head.sourceNote}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-sm font-black font-mono tabular-nums shrink-0 ${
                          !hasValue
                            ? 'text-slate-500'
                            : isLiability
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {formatCurrency(head.amount, currencySymbol)}
                      </span>
                    </div>

                    {/* Itemized Sub-Entries inside this Head */}
                    {head.subItems.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                        {head.subItems.map((sub, idx) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0 flex items-baseline gap-1.5">
                              <span className="font-mono text-slate-500 shrink-0">{idx + 1}.</span>
                              <span className="text-slate-200 font-medium truncate">
                                {sub.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-mono tabular-nums font-semibold ${
                                  isLiability ? 'text-rose-300' : 'text-emerald-300'
                                }`}
                              >
                                {formatCurrency(sub.amount, currencySymbol)}
                              </span>
                              {sub.customItemId && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditHeadCustomItem(sub.customItemId!)}
                                    className="p-0.5 text-slate-500 hover:text-indigo-300 cursor-pointer"
                                    title="Edit entry"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteHeadCustomItem(sub.customItemId!)}
                                    className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                                    title="Remove entry"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Direct Action Strip */}
                  <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">
                      {head.subItems.length > 0
                        ? `${head.subItems.length} item(s)`
                        : hasValue
                        ? 'Direct balance'
                        : 'No entries yet'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {head.customItemId && head.subItems.length === 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditHeadCustomItem(head.customItemId!)}
                            className="p-1 text-slate-400 hover:text-indigo-300 cursor-pointer"
                            title="Edit balance"
                          >
                            <Edit2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHeadCustomItem(head.customItemId!)}
                            className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                            title="Delete balance"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}

                      {onUpdateCustomBalanceItems && (
                        <button
                          type="button"
                          onClick={() => handleOpenAddForHead(head.section, head.label)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold border border-slate-700/80 transition-colors cursor-pointer"
                        >
                          <Plus className="h-3 w-3 text-emerald-400" />
                          <span>Add Item</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Security Guarantee Notice */}
      <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-5 flex flex-col sm:flex-row items-center gap-4">
        <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 shrink-0">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-white">Full Financial Payment Method Control</h4>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Manage both your physical cash wallets and electronic bank accounts in one place. When recording cash transactions, your cash wallet balances update in real-time, giving you 100% accurate financial oversight.
          </p>
        </div>
      </div>

      {/* ADD ACCOUNT MODAL (Bank Account & Cash Payment) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="h-5 w-5 text-emerald-400" />
                Add Payment Method / Account
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Selector Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAddMode('bank');
                  setAddAccountType('checking');
                }}
                className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                  addMode === 'bank'
                    ? 'bg-blue-600 text-white font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Bank Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMode('cash');
                  setAddAccountType('cash');
                  if (!addAccountName) setAddAccountName('Cash Wallet');
                }}
                className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                  addMode === 'cash'
                    ? 'bg-emerald-600 text-white font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Cash Payment
              </button>
              <button
                type="button"
                onClick={() => setAddMode('sync')}
                className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                  addMode === 'sync'
                    ? 'bg-purple-600 text-white font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Open Banking
              </button>
            </div>

            {/* Form for Bank Account or Cash Payment */}
            {addMode !== 'sync' ? (
              <form onSubmit={handleCreateAccount} className="space-y-3.5">
                {addMode === 'bank' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Financial Institution
                      </label>
                      <input
                        type="text"
                        required
                        value={addInstitution}
                        onChange={(e) => setAddInstitution(e.target.value)}
                        placeholder="e.g. Chase Bank, Wells Fargo, Ally, Citibank..."
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-blue-500 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Account Type
                        </label>
                        <select
                          value={addAccountType}
                          onChange={(e) => setAddAccountType(e.target.value as AccountType)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-blue-500 outline-none"
                        >
                          <option value="checking">Checking</option>
                          <option value="savings">Savings</option>
                          <option value="credit">Credit Card</option>
                          <option value="investment">Investment</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Last 4 Digits
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          value={addLast4}
                          onChange={(e) => setAddLast4(e.target.value.replace(/\D/g, ''))}
                          placeholder="e.g. 5821"
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-blue-500 outline-none font-mono"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Cash Wallet / Pocket Name
                    </label>
                    <input
                      type="text"
                      required
                      value={addAccountName}
                      onChange={(e) => setAddAccountName(e.target.value)}
                      placeholder="e.g. Primary Cash Wallet, Petty Cash, Travel Pocket..."
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                    />
                  </div>
                )}

                {addMode === 'bank' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Account Display Label
                    </label>
                    <input
                      type="text"
                      value={addAccountName}
                      onChange={(e) => setAddAccountName(e.target.value)}
                      placeholder={`e.g. ${addInstitution} ${addAccountType} (*${addLast4 || 'XXXX'})`}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-blue-500 outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Starting Balance ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={addBalance}
                    onChange={(e) => setAddBalance(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Theme Color
                  </label>
                  <div className="flex items-center gap-2">
                    {presetColors.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setAddColor(col)}
                        style={{ backgroundColor: col }}
                        className={`h-7 w-7 rounded-lg border-2 transition-transform cursor-pointer ${
                          addColor === col ? 'scale-110 border-white' : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Notes / Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={addNotes}
                    onChange={(e) => setAddNotes(e.target.value)}
                    placeholder="e.g. Used for daily cash spending, emergency fund, etc."
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                  />
                </div>

                {/* Default Payment Method Checkbox */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Star className={`h-4 w-4 ${addIsDefault ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                    <div>
                      <span className="text-xs font-bold text-white block">Default Payment Method</span>
                      <span className="text-[10px] text-slate-400 block">
                        {addMode === 'cash'
                          ? 'Cash will be pre-selected for new transactions (Recommended)'
                          : 'Pre-select this account when recording new transactions'}
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={addIsDefault}
                    onChange={(e) => setAddIsDefault(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    Save {addMode === 'cash' ? 'Cash Payment' : 'Bank Account'}
                  </button>
                </div>
              </form>
            ) : (
              /* Connect Bank Form */
              <form onSubmit={handleConnectBank} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-2">
                    Select Simulated Financial Institution
                  </label>
                  <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                    {supportedBanks.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBank(b.id)}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedBank === b.id
                            ? 'bg-slate-800 border-emerald-500 text-white shadow-sm'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-800/40'
                        }`}
                      >
                        <span className="text-base">{b.logo}</span>
                        <span className="text-xs font-semibold truncate">{b.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Feed Account Type
                  </label>
                  <select
                    value={syncAccountType}
                    onChange={(e) => setSyncAccountType(e.target.value as any)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                  >
                    <option value="checking">Checking Account</option>
                    <option value="savings">Savings Account</option>
                    <option value="credit">Credit Card Account</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isConnecting}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-purple-600/30 active:scale-95 transition-all cursor-pointer"
                  >
                    {isConnecting ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Connecting API...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Authorize Link</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODIFY / EDIT ACCOUNT MODAL */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
                  <Edit2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Modify Payment Method</h3>
                  <p className="text-xs text-slate-400">Edit account details, type, and balance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Account / Wallet Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Institution / Issuer
                  </label>
                  <input
                    type="text"
                    required
                    value={editInstitution}
                    onChange={(e) => setEditInstitution(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Account Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as AccountType)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                  >
                    <option value="checking">Checking</option>
                    <option value="savings">Savings</option>
                    <option value="cash">Cash Payment</option>
                    <option value="credit">Credit Card</option>
                    <option value="investment">Investment</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Current Balance ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editBalance}
                    onChange={(e) => setEditBalance(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Last 4 Digits
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={editLast4}
                    onChange={(e) => setEditLast4(e.target.value.replace(/\D/g, ''))}
                    disabled={editType === 'cash'}
                    placeholder={editType === 'cash' ? 'CASH' : '4821'}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none font-mono disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Card / Badge Accent Color
                </label>
                <div className="flex items-center gap-2">
                  {presetColors.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setEditColor(col)}
                      style={{ backgroundColor: col }}
                      className={`h-7 w-7 rounded-lg border-2 transition-transform cursor-pointer ${
                        editColor === col ? 'scale-110 border-white' : 'border-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="e.g. Primary expense account, petty cash in desk drawer..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                />
              </div>

              {/* Default Payment Method Checkbox */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Star className={`h-4 w-4 ${editIsDefault ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                  <div>
                    <span className="text-xs font-bold text-white block">Default Payment Method</span>
                    <span className="text-[10px] text-slate-400 block">
                      Use this account by default when recording new transactions
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editIsDefault}
                  onChange={(e) => setEditIsDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 active:scale-95 transition-all cursor-pointer"
                >
                  Save Modifications
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE ACCOUNT CONFIRMATION MODAL */}
      {deletingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-rose-500/30 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete Account?</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Are you sure you want to remove "{deletingAccount.accountName}"?
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Account Type:</span>
                <span className="font-semibold text-white capitalize">{deletingAccount.accountType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Current Balance:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatCurrency(deletingAccount.balance, currencySymbol)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Deleting this account removes it from your active payment methods and cash balance totals. Past transaction history records will remain in your ledger.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingAccount(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 active:scale-95 cursor-pointer"
              >
                Yes, Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM CASH ADJUSTMENT MODAL */}
      {customAdjustAcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-emerald-500/40 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Coins className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Adjust Cash Balance</h3>
                  <p className="text-[11px] text-slate-400">{customAdjustAcc.accountName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomAdjustAcc(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleApplyCustomCashAdjust} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Current Balance: <span className="font-mono text-emerald-400">{formatCurrency(customAdjustAcc.balance, currencySymbol)}</span>
                </label>
                <label className="block text-[11px] text-slate-400 mb-1.5">
                  Amount to add (+) or subtract (-)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={customAdjustDelta}
                  onChange={(e) => setCustomAdjustDelta(e.target.value)}
                  placeholder="e.g. 25.50 or -15.00"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none font-mono"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setCustomAdjustAcc(null)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer"
                >
                  Apply Cash Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ADD / EDIT ACCOUNT HEAD ITEM MODAL */}
      {showHeadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
                  <Scale className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {editingHeadCustomItem ? 'Edit Account Head Item' : 'Add Item to Account Head'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Syncs directly with Assets &amp; Liabilities (Balance Sheet)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowHeadModal(false);
                  setEditingHeadCustomItem(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHeadCustomItem} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Balance Sheet Classification
                </label>
                <select
                  value={headModalSection}
                  onChange={(e) => {
                    const sec = e.target.value as BalanceSheetSection;
                    setHeadModalSection(sec);
                    const firstStd = STANDARD_BALANCE_SHEET_LABELS[sec]?.[0];
                    if (firstStd) setHeadModalLabel(firstStd);
                  }}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                >
                  <option value="current_asset">Current Assets</option>
                  <option value="non_current_asset">Non-Current / Fixed Assets</option>
                  <option value="intangible_asset">Intangible Assets</option>
                  <option value="current_liability">Current Liabilities</option>
                  <option value="non_current_liability">Non-Current Liabilities</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Account Head Name
                </label>
                <input
                  type="text"
                  list="all-balance-sheet-heads-datalist"
                  required
                  value={headModalLabel}
                  onChange={(e) => setHeadModalLabel(e.target.value)}
                  placeholder="e.g., LAND, PROPERTY, CREDITORS, CASH AT BANK"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                />
                <datalist id="all-balance-sheet-heads-datalist">
                  {(STANDARD_BALANCE_SHEET_LABELS[headModalSection] || []).map((lbl) => (
                    <option key={lbl} value={lbl} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Sub-Account / Bank / Party Name
                </label>
                <input
                  type="text"
                  value={headModalSubLabel}
                  onChange={(e) => setHeadModalSubLabel(e.target.value)}
                  placeholder="e.g., 1st Bank Name, Plot A, Supplier XYZ..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={headModalAmount}
                  onChange={(e) => setHeadModalAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-white focus:border-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={headModalNotes}
                  onChange={(e) => setHeadModalNotes(e.target.value)}
                  placeholder="Optional reference details"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowHeadModal(false);
                    setEditingHeadCustomItem(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 active:scale-95 transition-all cursor-pointer"
                >
                  {editingHeadCustomItem ? 'Save Changes' : 'Save Head Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
