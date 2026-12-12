import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Download,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  CreditCard,
  Tag,
  Receipt,
  ArrowUpDown,
  Landmark,
  FileSpreadsheet,
  CheckCircle2,
  X,
  FileCheck,
  Repeat,
  Sparkles,
  Clock,
  Play,
  Pause,
  RefreshCw,
  Zap,
  CalendarClock,
  Upload,
  Printer,
  Check,
  CheckSquare,
  Square,
  Layers,
  FolderEdit,
  AlertCircle,
} from 'lucide-react';
import { Transaction, TransactionType, PaymentMethod, DEFAULT_CATEGORIES, CategoryMeta } from '../types';
import { formatCurrency, exportTransactionsToCSV } from '../utils/finance';
import {
  getFrequencyLabel,
  getRecurringMetrics,
  calculateMonthlyEquivalent,
} from '../utils/recurring';
import { CategoryIcon } from './CategoryIcon';
import { CSVImportModal } from './CSVImportModal';
import { FinancialReportTab } from './FinancialReportModal';
import { useTranslation } from '../i18n';

interface TransactionsViewProps {
  transactions: Transaction[];
  onOpenAddModal: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  currencySymbol: string;
  categories?: CategoryMeta[];
  onOpenReportModal?: (tab?: FinancialReportTab) => void;
  onTriggerRecurringProcessing?: () => { success: boolean; count: number };
  onToggleRecurringStatus?: (txId: string) => void;
  onImportTransactions?: (imported: Transaction[]) => void;
  onBulkDeleteTransactions?: (ids: string[]) => void;
  onBulkChangeCategory?: (ids: string[], category: string, subCategory?: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  onOpenAddModal,
  onEditTransaction,
  onDeleteTransaction,
  currencySymbol,
  categories = DEFAULT_CATEGORIES,
  onOpenReportModal,
  onTriggerRecurringProcessing,
  onToggleRecurringStatus,
  onImportTransactions,
  onBulkDeleteTransactions,
  onBulkChangeCategory,
}) => {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType | 'recurring'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [showRecurringHub, setShowRecurringHub] = useState<boolean>(true);
  const [recurringActionToast, setRecurringActionToast] = useState<string | null>(null);

  // CSV Import Modal state & toast
  const [showImportModal, setShowImportModal] = useState(false);
  const [importToastMsg, setImportToastMsg] = useState<string | null>(null);

  const handleImportSuccess = (imported: Transaction[]) => {
    if (onImportTransactions) {
      onImportTransactions(imported);
    }
    setImportToastMsg(`✨ Successfully imported ${imported.length} transaction${imported.length === 1 ? '' : 's'} into your financial ledger!`);
    setTimeout(() => setImportToastMsg(null), 5000);
  };

  // Compute recurring metrics & upcoming bills
  const recurringMetrics = useMemo(() => {
    return getRecurringMetrics(transactions);
  }, [transactions]);

  // Handle manual recurring scheduler execution
  const handleRunRecurringNow = () => {
    if (onTriggerRecurringProcessing) {
      const res = onTriggerRecurringProcessing();
      if (res.count > 0) {
        setRecurringActionToast(`⚡ Successfully auto-created ${res.count} scheduled transaction${res.count > 1 ? 's' : ''}!`);
      } else {
        setRecurringActionToast('✨ All recurring subscriptions and bills are already completely up to date!');
      }
      setTimeout(() => setRecurringActionToast(null), 4500);
    }
  };

  // CSV Export Modal state & toast
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<'filtered' | 'all' | 'this_month'>('filtered');
  const [customFilename, setCustomFilename] = useState(
    `DailySpend_Transactions_${new Date().toISOString().split('T')[0]}`
  );
  const [exportToastMsg, setExportToastMsg] = useState<string | null>(null);

  // Filtered and sorted transactions
  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        // Real-time search: matches merchant name, category, subcategory, or notes
        const term = searchTerm.trim().toLowerCase();
        const matchesSearch =
          !term ||
          (tx.merchant && tx.merchant.toLowerCase().includes(term)) ||
          tx.category.toLowerCase().includes(term) ||
          (tx.subCategory && tx.subCategory.toLowerCase().includes(term)) ||
          (tx.notes && tx.notes.toLowerCase().includes(term)) ||
          (tx.tags && tx.tags.some((t) => t.toLowerCase().includes(term))) ||
          (tx.account && tx.account.toLowerCase().includes(term));

        // Type / Recurrence check
        const matchesType =
          typeFilter === 'all'
            ? true
            : typeFilter === 'recurring'
            ? Boolean(tx.isRecurring || tx.isAutoGenerated)
            : tx.type === typeFilter;

        // Category check
        const matchesCat = categoryFilter === 'all' || tx.category === categoryFilter;

        // Payment check
        const matchesPayment = paymentFilter === 'all' || tx.paymentMethod === paymentFilter;

        return matchesSearch && matchesType && matchesCat && matchesPayment;
      })
      .sort((a, b) => {
        const timeA = new Date(a.date + 'T' + (a.time || '00:00')).getTime();
        const timeB = new Date(b.date + 'T' + (b.time || '00:00')).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
      });
  }, [transactions, searchTerm, typeFilter, categoryFilter, paymentFilter, sortOrder]);

  // Current month transactions for export scope
  const thisMonthTransactions = useMemo(() => {
    const now = new Date();
    return transactions.filter((t) => {
      const d = new Date(t.date + 'T00:00:00');
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    });
  }, [transactions]);

  // Selected dataset for CSV export based on chosen scope
  const targetExportList = useMemo(() => {
    if (exportScope === 'all') return transactions;
    if (exportScope === 'this_month') return thisMonthTransactions;
    return filteredTransactions;
  }, [exportScope, transactions, thisMonthTransactions, filteredTransactions]);

  // Subtotals of export selection
  const exportSummary = useMemo(() => {
    let inc = 0;
    let exp = 0;
    targetExportList.forEach((t) => {
      if (t.type === 'income') inc += t.amount;
      else exp += t.amount;
    });
    return { inc, exp, count: targetExportList.length };
  }, [targetExportList]);

  // Totals for filtered transactions in the view
  const { totalIncome, totalExpense } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    filteredTransactions.forEach((tx) => {
      if (tx.type === 'income') inc += tx.amount;
      else exp += tx.amount;
    });
    return { totalIncome: inc, totalExpense: exp };
  }, [filteredTransactions]);

  // Execute export
  const handlePerformExport = () => {
    const res = exportTransactionsToCSV(targetExportList, {
      filename: customFilename,
    });
    setShowExportModal(false);
    setExportToastMsg(`Successfully exported ${res.count} transactions to "${res.filename}" for personal record-keeping!`);
    setTimeout(() => setExportToastMsg(null), 5000);
  };

  // Bulk Selection & Actions State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkCategoryModal, setShowBulkCategoryModal] = useState<boolean>(false);
  const [bulkTargetCategory, setBulkTargetCategory] = useState<string>('Personal Expenses');
  const [bulkTargetSubCategory, setBulkTargetSubCategory] = useState<string>('');
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState<boolean>(false);
  const [bulkActionToast, setBulkActionToast] = useState<string | null>(null);

  // Selected transactions summary
  const selectedTransactions = useMemo(() => {
    if (selectedIds.size === 0) return [];
    return transactions.filter((t) => selectedIds.has(t.id));
  }, [transactions, selectedIds]);

  const selectedSummary = useMemo(() => {
    let inc = 0;
    let exp = 0;
    selectedTransactions.forEach((t) => {
      if (t.type === 'income') inc += t.amount;
      else exp += t.amount;
    });
    return { inc, exp, net: inc - exp, count: selectedTransactions.length };
  }, [selectedTransactions]);

  const isAllFilteredSelected =
    filteredTransactions.length > 0 &&
    filteredTransactions.every((tx) => selectedIds.has(tx.id));
  const isSomeFilteredSelected =
    filteredTransactions.some((tx) => selectedIds.has(tx.id)) && !isAllFilteredSelected;

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTransactions.map((tx) => tx.id)));
    }
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleConfirmBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (onBulkDeleteTransactions) {
      onBulkDeleteTransactions(ids);
    } else {
      ids.forEach((id) => onDeleteTransaction(id));
    }
    setSelectedIds(new Set());
    setShowBulkDeleteConfirm(false);
    setBulkActionToast(`Permanently deleted ${ids.length} transaction${ids.length === 1 ? '' : 's'} from your records.`);
    setTimeout(() => setBulkActionToast(null), 4500);
  };

  const handleApplyBulkCategory = () => {
    const ids = Array.from(selectedIds);
    if (onBulkChangeCategory) {
      onBulkChangeCategory(ids, bulkTargetCategory, bulkTargetSubCategory || undefined);
    } else {
      ids.forEach((id) => {
        const tx = transactions.find((t) => t.id === id);
        if (tx) {
          onEditTransaction({
            ...tx,
            category: bulkTargetCategory,
            subCategory: bulkTargetSubCategory || undefined,
          });
        }
      });
    }
    setSelectedIds(new Set());
    setShowBulkCategoryModal(false);
    setBulkActionToast(
      `Updated category for ${ids.length} transaction${ids.length === 1 ? '' : 's'} to "${bulkTargetCategory}"${
        bulkTargetSubCategory ? ` (${bulkTargetSubCategory})` : ''
      }!`
    );
    setTimeout(() => setBulkActionToast(null), 4500);
  };

  const handlePrint = () => {
    window.print();
  };

  // Group by date
  const groupedByDate = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    filteredTransactions.forEach((tx) => {
      if (!groups[tx.date]) groups[tx.date] = [];
      groups[tx.date].push(tx);
    });
    return groups;
  }, [filteredTransactions]);

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
    return sortOrder === 'desc' ? b.localeCompare(a) : a.localeCompare(b);
  });

  const bulkSelectedCategoryMeta = categories.find((c) => c.name === bulkTargetCategory);
  const bulkAvailableSubCategories = bulkSelectedCategoryMeta?.subCategories || [];

  return (
    <div className="space-y-6 pb-12">
      {/* Media-Specific Printable Ledger CSS Style */}
      <style>{`
        @media print {
          nav, header, aside, .no-print, button, input, select, [role="dialog"], .print-hide {
            display: none !important;
          }
          body, html {
            background: #ffffff !important;
            color: #0f172a !important;
            font-size: 9pt !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            padding: 0 !important;
            margin: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #root, main {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }
          .print-paper-report {
            display: block !important;
            padding: 10mm 12mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
          .print-paper-table {
            width: 100% !important;
            border-collapse: collapse !important;
            margin-top: 12px !important;
            font-size: 8.5pt !important;
          }
          .print-paper-table th {
            background-color: #f1f5f9 !important;
            color: #0f172a !important;
            font-weight: 700 !important;
            border-bottom: 2px solid #334155 !important;
            border-top: 1px solid #cbd5e1 !important;
            padding: 6px 8px !important;
            text-align: left !important;
            text-transform: uppercase !important;
            font-size: 7.5pt !important;
            letter-spacing: 0.05em !important;
          }
          .print-paper-table td {
            border-bottom: 1px solid #e2e8f0 !important;
            padding: 5px 8px !important;
            color: #1e293b !important;
            vertical-align: middle !important;
          }
          .print-paper-table tr:nth-child(even) {
            background-color: #f8fafc !important;
          }
          .print-paper-table tr {
            page-break-inside: avoid !important;
          }
          thead {
            display: table-header-group !important;
          }
          tfoot {
            display: table-footer-group !important;
          }
        }
        @media screen {
          .print-paper-report {
            display: none !important;
          }
        }
      `}</style>

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print-hide">
        <div>
          <h2 className="text-xl font-extrabold text-white">{t('dailyTransactionsTitle')}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t('dailyTransactionsDesc')}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {onOpenReportModal && (
            <>
              <button
                type="button"
                onClick={() => onOpenReportModal('balance_sheet')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600/20 hover:bg-teal-600/30 text-xs font-semibold text-teal-200 border border-teal-500/40 shadow-sm transition-all active:scale-95 cursor-pointer"
                title={t('balanceSheet')}
              >
                <Landmark className="h-4 w-4 text-teal-400" />
                <span>{t('balanceSheet')}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenReportModal('income_expense')}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-600 text-xs font-semibold text-white border border-indigo-500/50 shadow-sm transition-all active:scale-95 cursor-pointer"
                title={t('spendingReport')}
              >
                <FileCheck className="h-4 w-4" />
                <span>{t('spendingReport')}</span>
              </button>
            </>
          )}

          {/* Recurring Hub Toggle Button */}
          <button
            onClick={() => setShowRecurringHub(!showRecurringHub)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95 ${
              showRecurringHub
                ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500/50 shadow-sm'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title={t('recurringTx')}
          >
            <Repeat className="h-4 w-4 text-indigo-400" />
            <span>{t('recurringTx')} ({recurringMetrics.totalTemplates})</span>
          </button>

          {/* Print Action Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 border border-slate-700/80 shadow-sm transition-all active:scale-95 no-print"
            title={t('printLedger')}
          >
            <Printer className="h-4 w-4 text-sky-400" />
            <span>{t('printLedger')}</span>
          </button>

          {/* Enhanced CSV Export Button */}
          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 border border-slate-700/80 shadow-sm transition-all active:scale-95 no-print"
            title={t('exportCsv')}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            <span>{t('exportCsv')}</span>
          </button>

          {/* Universal CSV Import Button */}
          <button
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-400 border border-slate-700/80 shadow-sm transition-all active:scale-95 no-print"
            title={t('importCsv')}
          >
            <Upload className="h-4 w-4 text-cyan-400" />
            <span>{t('importCsv')}</span>
          </button>

          <button
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all no-print"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>{t('addTransactionBtn')}</span>
          </button>
        </div>
      </div>

      {/* Recurring Action Feedback Toast */}
      {recurringActionToast && (
        <div className="p-4 rounded-2xl bg-indigo-950/80 border border-indigo-500/50 text-indigo-200 flex items-center justify-between gap-3 shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Zap className="h-5 w-5 text-indigo-400 shrink-0" />
            <span className="text-xs font-semibold">{recurringActionToast}</span>
          </div>
          <button
            onClick={() => setRecurringActionToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Success Export Notification Toast */}
      {exportToastMsg && (
        <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-600/50 text-emerald-200 flex items-center justify-between gap-3 shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold">{exportToastMsg}</span>
          </div>
          <button
            onClick={() => setExportToastMsg(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Success Import Notification Toast */}
      {importToastMsg && (
        <div className="p-4 rounded-2xl bg-cyan-950/70 border border-cyan-500/50 text-cyan-200 flex items-center justify-between gap-3 shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-cyan-400 shrink-0" />
            <span className="text-xs font-semibold">{importToastMsg}</span>
          </div>
          <button
            onClick={() => setImportToastMsg(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Recurring Subscriptions & Bills Management Hub */}
      {showRecurringHub && (
        <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-950 p-5 shadow-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-500/20">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/40">
                <Repeat className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">Recurring Subscriptions & Bills Hub</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Auto-Scheduler Active
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Manage fixed rent, subscriptions, utilities, and scheduled income with automated ledger creation
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRunRecurringNow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 active:scale-95 transition-all"
                title="Evaluate and record any due recurring transactions right now"
              >
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                <span>Run Scheduler Now</span>
              </button>
              <button
                onClick={onOpenAddModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 active:scale-95 transition-all"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" />
                <span>New Recurring</span>
              </button>
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Monthly Recurring Outflow
              </span>
              <span className="text-lg font-black font-mono text-rose-400 mt-0.5 block">
                {formatCurrency(-Math.abs(recurringMetrics.monthlyRecurringExpenses), currencySymbol)}
                <span className="text-xs text-slate-400 font-normal"> /mo</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Rent, streaming & utility subscriptions
              </span>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Active Recurring Rules
              </span>
              <span className="text-lg font-black font-mono text-indigo-300 mt-0.5 block">
                {recurringMetrics.activeCount} Active{' '}
                {recurringMetrics.pausedCount > 0 && (
                  <span className="text-xs text-amber-400 font-normal">
                    ({recurringMetrics.pausedCount} paused)
                  </span>
                )}
              </span>
              <span className="text-[11px] text-slate-500">
                {recurringMetrics.totalTemplates} total recurring configurations
              </span>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Next Scheduled Payment
              </span>
              {recurringMetrics.upcomingList.length > 0 ? (
                <div>
                  <span className="text-sm font-bold text-white mt-0.5 block truncate">
                    {recurringMetrics.upcomingList[0].template.merchant ||
                      recurringMetrics.upcomingList[0].template.category}
                  </span>
                  <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-400 mt-0.5">
                    <span>
                      {formatCurrency(
                        recurringMetrics.upcomingList[0].template.amount,
                        currencySymbol
                      )}
                    </span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-300 text-[11px]">
                      Due: {recurringMetrics.upcomingList[0].nextDueDate}
                    </span>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-500 mt-1 block">No active recurring items</span>
              )}
            </div>
          </div>

          {/* Subscriptions & Scheduled Items Cards Grid */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-indigo-400" />
              Active Subscriptions & Recurring Rules ({recurringMetrics.totalTemplates})
            </span>

            {recurringMetrics.totalTemplates === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-950/50 border border-slate-800">
                <p className="text-xs text-slate-400">
                  No recurring transactions configured yet. When adding an expense or income, toggle
                  "Recurring Transaction" to automatically track subscriptions and rent!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {recurringMetrics.upcomingList.map(({ template: t, nextDueDate, diffDays }, rIdx) => {
                  const isPaused = t.recurrence?.status === 'paused';
                  return (
                    <div
                      key={`${t.id}-${rIdx}`}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                        isPaused
                          ? 'bg-slate-950/40 border-slate-800/60 opacity-75'
                          : 'bg-slate-950/80 border-slate-800 hover:border-indigo-500/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon category={t.category} size={16} showBg />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-xs font-bold text-white truncate">
                              {t.merchant || t.category}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                              {getFrequencyLabel(
                                t.recurrence?.frequency || 'monthly',
                                t.recurrence?.dayOfMonth
                              )}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                            <span className="font-mono font-bold text-slate-200">
                              {t.type === 'income' ? '+' : '-'}
                              {formatCurrency(t.amount, currencySymbol)}
                            </span>
                            <span>•</span>
                            <span className="text-indigo-300">
                              Next: {nextDueDate}{' '}
                              {diffDays === 0
                                ? '(Today)'
                                : diffDays > 0
                                ? `(in ${diffDays}d)`
                                : '(Overdue)'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        {onToggleRecurringStatus && (
                          <button
                            type="button"
                            onClick={() => onToggleRecurringStatus(t.id)}
                            className={`p-1.5 rounded-lg border text-xs transition-colors ${
                              isPaused
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
                            }`}
                            title={isPaused ? 'Resume auto-creation' : 'Pause recurrence'}
                          >
                            {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTransaction(t)}
                          className="p-1.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 hover:text-white hover:bg-slate-700 transition-colors"
                          title="Edit Recurring Settings"
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3.5 shadow-sm">
        {/* Real-Time Search Bar & Type Tabs */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearchTerm('');
              }}
              placeholder="Search by merchant name, category, or notes in real-time..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-10 pr-28 py-2.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  title="Clear search (Esc)"
                  className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[10px] text-slate-400 font-mono">
                {filteredTransactions.length} {filteredTransactions.length === 1 ? 'match' : 'matches'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 self-start">
            <button
              onClick={() => setTypeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                typeFilter === 'all'
                  ? 'bg-slate-800 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({transactions.length})
            </button>
            <button
              onClick={() => setTypeFilter('expense')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                typeFilter === 'expense'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Expenses
            </button>
            <button
              onClick={() => setTypeFilter('income')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                typeFilter === 'income'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Income
            </button>
            <button
              onClick={() => setTypeFilter('recurring')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                typeFilter === 'recurring'
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Repeat className="h-3 w-3 text-indigo-400" />
              <span>Recurring ({recurringMetrics.totalTemplates})</span>
            </button>
          </div>
        </div>

        {/* Quick Search Suggestion Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
          <span className="text-[10px] uppercase font-bold text-slate-500">Quick Filters:</span>
          {["Trader Joe's", "TechCorp", "Housing & Rent", "Groceries", "Food & Dining", "Netflix", "Salary"].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setSearchTerm(chip.toLowerCase() === searchTerm.toLowerCase() ? '' : chip)}
              className={`px-2 py-0.5 rounded-md text-[11px] transition-all cursor-pointer ${
                searchTerm.toLowerCase() === chip.toLowerCase()
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                  : 'bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80'
              }`}
            >
              {chip}
            </button>
          ))}
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="px-2 py-0.5 rounded-md text-[11px] text-rose-400 hover:text-rose-300 bg-rose-500/10 border border-rose-500/20 transition-colors ml-auto cursor-pointer"
            >
              Reset Search
            </button>
          )}
        </div>

        {/* Active Search Real-Time Banner */}
        {searchTerm.trim() && (
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/90 border border-emerald-500/30 text-xs text-slate-300 animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-emerald-500/10 text-emerald-400">
                <Search className="h-3 w-3" />
              </span>
              <span>
                Matching merchant, category, or notes for: <strong className="text-white font-mono">"{searchTerm}"</strong>
              </span>
              <span className="text-slate-500">•</span>
              <span className="font-bold text-emerald-400 font-mono">
                {filteredTransactions.length} {filteredTransactions.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="text-xs text-slate-400 hover:text-white flex items-center gap-1 hover:underline cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          </div>
        )}

        {/* Dropdowns Row: Category, Payment, Sort */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-800/60">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Category
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Payment Mode
            </label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 outline-none"
            >
              <option value="all">All Payment Modes</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Bank Account">Bank Account</option>
              <option value="Cash">Cash</option>
              <option value="UPI / PayPal">UPI / PayPal</option>
              <option value="Digital Wallet">Digital Wallet</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Order
            </label>
            <button
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              className="w-full flex items-center justify-between rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white hover:bg-slate-800/60"
            >
              <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
              <ArrowUpDown className="h-3 w-3 text-slate-400" />
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Active Filter Summary
            </label>
            <div className="flex items-center justify-between text-xs py-1.5 text-slate-400">
              <span>{filteredTransactions.length} records</span>
              {(searchTerm || categoryFilter !== 'all' || paymentFilter !== 'all' || typeFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setTypeFilter('all');
                    setCategoryFilter('all');
                    setPaymentFilter('all');
                  }}
                  className="text-emerald-400 hover:underline text-[11px]"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filtered Financial Subtotal Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800/80">
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400">Filtered Inflow</span>
          <p className="text-base font-bold text-emerald-400 font-mono">
            +{formatCurrency(totalIncome, currencySymbol)}
          </p>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400">Filtered Outflow</span>
          <p className="text-base font-bold text-rose-400 font-mono">
            {formatCurrency(-Math.abs(totalExpense), currencySymbol)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className="text-[10px] uppercase font-bold text-slate-400">Net Balance</span>
          <p
            className={`text-base font-bold font-mono ${
              totalIncome - totalExpense >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(totalIncome - totalExpense, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Bulk Action Toast Feedback */}
      {bulkActionToast && (
        <div className="no-print p-4 rounded-2xl bg-indigo-950/90 border border-indigo-500/50 text-indigo-200 flex items-center justify-between gap-3 shadow-xl animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-indigo-400 shrink-0" />
            <span className="text-xs font-semibold">{bulkActionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkActionToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sticky Bulk Action Control Bar (Visible whenever transactions are selected) */}
      {selectedIds.size > 0 && (
        <div className="no-print sticky top-4 z-30 p-3.5 sm:p-4 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-emerald-500/50 shadow-2xl shadow-slate-950/80 flex flex-col md:flex-row md:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono text-xs font-bold flex items-center gap-1.5 shadow-xs">
              <CheckSquare className="h-4 w-4 text-emerald-400" />
              {selectedIds.size} Selected
            </span>
            <div className="text-xs text-slate-300">
              Net Impact:{' '}
              <strong
                className={`font-mono font-bold ${
                  selectedSummary.net >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {selectedSummary.net >= 0 ? '+' : ''}
                {formatCurrency(selectedSummary.net, currencySymbol)}
              </strong>
            </div>
            <span className="hidden sm:inline-block text-[11px] text-slate-400 font-mono">
              (Out: {formatCurrency(-Math.abs(selectedSummary.exp), currencySymbol)} • In: +
              {formatCurrency(selectedSummary.inc, currencySymbol)})
            </span>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto flex-wrap">
            {/* Change Category Action */}
            <button
              type="button"
              onClick={() => {
                const defaultCat = categories[0]?.name || 'Personal Expenses';
                setBulkTargetCategory(defaultCat);
                const meta = categories.find((c) => c.name === defaultCat);
                setBulkTargetSubCategory(meta?.subCategories?.[0]?.name || '');
                setShowBulkCategoryModal(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition-all active:scale-95 cursor-pointer"
              title="Batch reassign category and sub-category for selected records"
            >
              <FolderEdit className="h-3.5 w-3.5 text-indigo-200" />
              <span>Change Category</span>
            </button>

            {/* Delete Selected Action */}
            <button
              type="button"
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/30 transition-all active:scale-95 cursor-pointer"
              title="Delete all currently selected transactions"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Selected ({selectedIds.size})</span>
            </button>

            {/* Clear Selection Button */}
            <button
              type="button"
              onClick={handleClearSelection}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition-colors cursor-pointer"
              title="Clear selection"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Select All Filtered Toolbar */}
      {filteredTransactions.length > 0 && (
        <div className="no-print flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900/50 border border-slate-800/80 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-2 text-slate-300 hover:text-white cursor-pointer select-none"
            >
              <div
                className={`h-4.5 w-4.5 rounded border flex items-center justify-center transition-all ${
                  isAllFilteredSelected
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-xs'
                    : isSomeFilteredSelected
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-transparent'
                }`}
              >
                <Check
                  className={`h-3 w-3 stroke-[3] ${
                    isAllFilteredSelected || isSomeFilteredSelected ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
              <span className="font-semibold text-slate-200">
                {isAllFilteredSelected ? 'Deselect All Filtered' : 'Select All Filtered'}
              </span>
              <span className="text-slate-500 text-[11px]">
                ({filteredTransactions.length} transaction{filteredTransactions.length === 1 ? '' : 's'})
              </span>
            </button>
          </div>

          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleClearSelection}
              className="text-[11px] text-slate-400 hover:text-rose-400 transition-colors"
            >
              Reset selection
            </button>
          )}
        </div>
      )}

      {/* Transaction Grouped Feed */}
      <div className="space-y-4 print-hide">
        {sortedDates.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-12 text-center animate-in fade-in">
            <div className="h-12 w-12 rounded-2xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center mx-auto mb-3 text-slate-400">
              <Search className="h-6 w-6 text-slate-400" />
            </div>
            <h3 className="text-sm font-bold text-white">
              {searchTerm.trim()
                ? `No transactions found matching "${searchTerm}"`
                : 'No transactions match your criteria'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {searchTerm.trim()
                ? 'Check your spelling or try searching for another merchant name, category, or note.'
                : 'Try adjusting your type, category, or payment filters.'}
            </p>
            {searchTerm.trim() && (
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition-all cursor-pointer"
                >
                  Clear Search & Show All
                </button>
              </div>
            )}
          </div>
        ) : (
          sortedDates.map((dateStr) => {
            const dayTransactions = groupedByDate[dateStr];
            let dayExpense = 0;
            let dayIncome = 0;
            dayTransactions.forEach((t) => {
              if (t.type === 'expense') dayExpense += t.amount;
              else dayIncome += t.amount;
            });

            const isAllDaySelected = dayTransactions.every((t) => selectedIds.has(t.id));
            const isSomeDaySelected = dayTransactions.some((t) => selectedIds.has(t.id)) && !isAllDaySelected;

            // Date label
            const d = new Date(dateStr + 'T00:00:00');
            const isToday = new Date().toISOString().split('T')[0] === dateStr;
            const dateDisplay = isToday
              ? 'Today'
              : d.toLocaleDateString('default', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });

            return (
              <div key={dateStr} className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-sm">
                {/* Date Header */}
                <div className="bg-slate-950/70 px-4 py-2.5 border-b border-slate-800/80 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    {/* Toggle day transactions selection */}
                    <button
                      type="button"
                      onClick={() => {
                        const dayIds = dayTransactions.map((t) => t.id);
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (isAllDaySelected) {
                            dayIds.forEach((id) => next.delete(id));
                          } else {
                            dayIds.forEach((id) => next.add(id));
                          }
                          return next;
                        });
                      }}
                      className="p-0.5 rounded cursor-pointer transition-colors"
                      title={isAllDaySelected ? 'Deselect all for this date' : 'Select all for this date'}
                    >
                      <div
                        className={`h-4 w-4 rounded border flex items-center justify-center transition-all ${
                          isAllDaySelected
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : isSomeDaySelected
                            ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300'
                            : 'bg-slate-950 border-slate-700 text-transparent hover:border-slate-500'
                        }`}
                      >
                        <Check
                          className={`h-2.5 w-2.5 stroke-[3] ${
                            isAllDaySelected || isSomeDaySelected ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      </div>
                    </button>

                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-bold text-slate-200">{dateDisplay}</span>
                    <span className="text-slate-500 text-[11px]">({dayTransactions.length})</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    {dayIncome > 0 && (
                      <span className="text-emerald-400 font-semibold">
                        +{formatCurrency(dayIncome, currencySymbol)}
                      </span>
                    )}
                    {dayExpense > 0 && (
                      <span className="text-slate-300 font-semibold">
                        {formatCurrency(-Math.abs(dayExpense), currencySymbol)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Date Items */}
                <div className="divide-y divide-slate-800/60">
                  {dayTransactions.map((tx, txIdx) => {
                    const isSelected = selectedIds.has(tx.id);
                    return (
                    <div
                      key={`${tx.id}-${txIdx}`}
                      className={`px-4 py-3 flex items-center justify-between transition-colors group ${
                        isSelected
                          ? 'bg-emerald-950/25 border-l-2 border-emerald-400'
                          : 'hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Selection Checkbox */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSelect(tx.id);
                          }}
                          className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center transition-all cursor-pointer no-print shrink-0 ${
                            isSelected
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-sm'
                              : 'bg-slate-950/80 border-slate-700 hover:border-emerald-500/60 text-transparent'
                          }`}
                          title={isSelected ? 'Deselect transaction' : 'Select transaction'}
                          aria-label={isSelected ? 'Deselect transaction' : 'Select transaction'}
                        >
                          <Check
                            className={`h-3 w-3 stroke-[3] ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                          />
                        </button>

                        <CategoryIcon category={tx.category} size={18} showBg />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">
                              {tx.merchant || tx.category}
                            </span>
                            {tx.category && (
                              <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.2 rounded">
                                {tx.category}
                              </span>
                            )}
                            {tx.subCategory && (
                              <span className="text-[10px] text-indigo-300 bg-indigo-950/60 border border-indigo-800/60 px-1.5 py-0.2 rounded font-medium">
                                {tx.subCategory}
                              </span>
                            )}
                            {tx.isBankSynced && (
                              <span className="text-[9px] font-bold bg-blue-500/20 text-blue-400 px-1.5 py-0.2 rounded border border-blue-500/30">
                                Bank Synced
                              </span>
                            )}
                            {tx.isRecurring && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-indigo-300 bg-indigo-950/80 border border-indigo-700/60 px-1.5 py-0.2 rounded font-medium">
                                <Repeat className="h-3 w-3 text-indigo-400" />
                                {getFrequencyLabel(tx.recurrence?.frequency || 'monthly', tx.recurrence?.dayOfMonth)}
                                {tx.recurrence?.status === 'paused' ? (
                                  <span className="text-amber-400 font-bold ml-0.5">• Paused</span>
                                ) : (
                                  <span className="text-emerald-400 font-bold ml-0.5">• Active</span>
                                )}
                              </span>
                            )}
                            {tx.isAutoGenerated && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] text-teal-300 bg-teal-950/80 border border-teal-700/60 px-1.5 py-0.2 rounded font-medium"
                                title={`Auto-generated from recurring schedule for period ${tx.generatedPeriod || tx.date}`}
                              >
                                <Sparkles className="h-3 w-3 text-teal-400" />
                                Auto-Created
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-1">
                            {tx.time && <span>{tx.time}</span>}
                            <span>•</span>
                            <span>{tx.paymentMethod}</span>
                            <span>•</span>
                            <span className="text-slate-500">{tx.account}</span>
                            {tx.isRecurring && tx.recurrence?.nextDueDate && (
                              <>
                                <span>•</span>
                                <span className="text-indigo-400 font-mono text-[10px] flex items-center gap-1">
                                  <CalendarClock className="h-3 w-3" />
                                  Next Due: {tx.recurrence.nextDueDate}
                                </span>
                              </>
                            )}
                          </div>

                          {tx.notes && (
                            <p className="text-xs text-slate-300 mt-1 italic">
                              "{tx.notes}"
                            </p>
                          )}

                          {tx.tags && tx.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {tx.tags.map((tg) => (
                                <span
                                  key={tg}
                                  className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-emerald-400 font-mono border border-slate-700"
                                >
                                  #{tg}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Line items if attached from receipt */}
                          {tx.receiptItems && tx.receiptItems.length > 0 && (
                            <div className="mt-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800/80 max-w-md">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Scanned Receipt Line Items ({tx.receiptItems.length})
                              </span>
                              <div className="space-y-1">
                                {tx.receiptItems.map((item, idx) => (
                                  <div key={idx} className="flex justify-between text-[11px] text-slate-300">
                                    <span>
                                      {item.qty ? `${item.qty}x ` : ''}
                                      {item.name}
                                    </span>
                                    <span className="font-mono text-slate-400">
                                      {formatCurrency(item.price, currencySymbol)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span
                            className={`text-sm font-extrabold font-mono ${
                              tx.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                            }`}
                          >
                            {tx.type === 'income'
                              ? `+${formatCurrency(tx.amount, currencySymbol)}`
                              : formatCurrency(-Math.abs(tx.amount), currencySymbol)}
                          </span>
                        </div>

                        {/* Action buttons on hover */}
                        <div className="flex items-center gap-1 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          {tx.isRecurring && onToggleRecurringStatus && (
                            <button
                              onClick={() => onToggleRecurringStatus(tx.id)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                tx.recurrence?.status === 'paused'
                                  ? 'text-amber-400 hover:text-emerald-400 hover:bg-slate-700'
                                  : 'text-slate-400 hover:text-amber-400 hover:bg-slate-700'
                              }`}
                              title={tx.recurrence?.status === 'paused' ? 'Resume recurrence' : 'Pause recurrence'}
                            >
                              {tx.recurrence?.status === 'paused' ? (
                                <Play className="h-3.5 w-3.5" />
                              ) : (
                                <Pause className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            onClick={() => onEditTransaction(tx)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700 transition-colors"
                            title="Delete"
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
            );
          })
        )}
      </div>

      {/* CSV Export Options Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Export to CSV Spreadsheet</h3>
                  <p className="text-[11px] text-slate-400">Download your personal financial log</p>
                </div>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scope Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                Select Export Scope
              </label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setExportScope('filtered')}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                    exportScope === 'filtered'
                      ? 'bg-slate-800 border-emerald-500 ring-1 ring-emerald-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">Current Filtered Results</span>
                    <span className="text-[11px] text-slate-400">
                      Export active search & filtered criteria ({filteredTransactions.length} records)
                    </span>
                  </div>
                  {exportScope === 'filtered' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setExportScope('this_month')}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                    exportScope === 'this_month'
                      ? 'bg-slate-800 border-emerald-500 ring-1 ring-emerald-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">Current Month Records</span>
                    <span className="text-[11px] text-slate-400">
                      All entries for this calendar month ({thisMonthTransactions.length} records)
                    </span>
                  </div>
                  {exportScope === 'this_month' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setExportScope('all')}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                    exportScope === 'all'
                      ? 'bg-slate-800 border-emerald-500 ring-1 ring-emerald-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">All Transaction History</span>
                    <span className="text-[11px] text-slate-400">
                      Entire database archive ({transactions.length} records)
                    </span>
                  </div>
                  {exportScope === 'all' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </button>
              </div>
            </div>

            {/* Custom Filename */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                File Name (.csv)
              </label>
              <input
                type="text"
                value={customFilename}
                onChange={(e) => setCustomFilename(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white font-mono focus:border-emerald-500 outline-none"
              />
            </div>

            {/* Selection Summary Box */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Selected Items:</span>
                <span className="font-bold text-white font-mono">{exportSummary.count} entries</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Total Inflow:</span>
                <span className="font-bold text-emerald-400 font-mono">+{formatCurrency(exportSummary.inc, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Total Outflow:</span>
                <span className="font-bold text-rose-400 font-mono">{formatCurrency(-Math.abs(exportSummary.exp), currencySymbol)}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePerformExport}
                disabled={targetExportList.length === 0}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <Download className="h-4 w-4" />
                <span>Download CSV File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Universal CSV Import Modal */}
      <CSVImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImportSuccess}
        existingTransactions={transactions}
        currencySymbol={currencySymbol}
        categories={categories}
      />

      {/* Bulk Category Reassignment Modal */}
      {showBulkCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 no-print animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <FolderEdit className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Change Category</h3>
                  <p className="text-xs text-slate-400">
                    Applying new category to {selectedIds.size} selected transaction{selectedIds.size === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkCategoryModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Select Target Category
                </label>
                <select
                  value={bulkTargetCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setBulkTargetCategory(nextCat);
                    const meta = categories.find((c) => c.name === nextCat);
                    setBulkTargetSubCategory(meta?.subCategories?.[0]?.name || '');
                  }}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {bulkAvailableSubCategories.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Select Target Sub-Category (Optional)
                  </label>
                  <select
                    value={bulkTargetSubCategory}
                    onChange={(e) => setBulkTargetSubCategory(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-indigo-500 outline-none"
                  >
                    <option value="">(No Sub-Category)</option>
                    {bulkAvailableSubCategories.map((sub) => (
                      <option key={sub.name} value={sub.name}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowBulkCategoryModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyBulkCategory}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/30 active:scale-95 cursor-pointer"
              >
                Apply Category to {selectedIds.size} Transactions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 no-print animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-rose-500/30 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete {selectedIds.size} Transactions?</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Are you sure you want to permanently delete these transactions? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 space-y-1">
              <div>
                Total Expense Selected:{' '}
                <strong className="text-rose-400 font-mono">
                  {formatCurrency(-Math.abs(selectedSummary.exp), currencySymbol)}
                </strong>
              </div>
              <div>
                Total Income Selected:{' '}
                <strong className="text-emerald-400 font-mono">
                  +{formatCurrency(selectedSummary.inc, currencySymbol)}
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 active:scale-95 cursor-pointer"
              >
                Yes, Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media-Specific Printable Ledger (Formatted Exclusively for Paper / PDF Output) */}
      <div className="print-paper-report">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0f172a', paddingBottom: '12px' }}>
          <div>
            <h1 style={{ fontSize: '18pt', fontWeight: 900, margin: 0, color: '#0f172a', letterSpacing: '-0.02em' }}>
              DailySpend
            </h1>
            <p style={{ fontSize: '10pt', color: '#475569', margin: '2px 0 0 0', fontWeight: 600 }}>
              Transaction Ledger & Financial Record
            </p>
          </div>
          <div style={{ textAlign: 'right', fontSize: '8pt', color: '#64748b' }}>
            <p style={{ margin: 0 }}>Printed on: <strong>{new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</strong></p>
            <p style={{ margin: '2px 0 0 0' }}>Total Records: <strong>{filteredTransactions.length}</strong></p>
            <p style={{ margin: '2px 0 0 0' }}>Scope: {typeFilter.toUpperCase()} • Category: {categoryFilter} • Payment: {paymentFilter}</p>
          </div>
        </div>

        {/* Paper Financial Summary Box */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', margin: '14px 0', padding: '10px 14px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
          <div>
            <span style={{ fontSize: '7.5pt', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Total Inflow</span>
            <span style={{ fontSize: '12pt', fontWeight: 800, color: '#047857', fontFamily: 'monospace' }}>
              +{formatCurrency(totalIncome, currencySymbol)}
            </span>
          </div>
          <div>
            <span style={{ fontSize: '7.5pt', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Total Outflow</span>
            <span style={{ fontSize: '12pt', fontWeight: 800, color: '#b91c1c', fontFamily: 'monospace' }}>
              {formatCurrency(-Math.abs(totalExpense), currencySymbol)}
            </span>
          </div>
          <div>
            <span style={{ fontSize: '7.5pt', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Net Balance</span>
            <span style={{ fontSize: '12pt', fontWeight: 800, color: totalIncome >= totalExpense ? '#047857' : '#b91c1c', fontFamily: 'monospace' }}>
              {formatCurrency(totalIncome - totalExpense, currencySymbol)}
            </span>
          </div>
        </div>

        {/* Paper Table */}
        <table className="print-paper-table">
          <thead>
            <tr>
              <th style={{ width: '13%' }}>Date & Time</th>
              <th style={{ width: '28%' }}>Description / Merchant</th>
              <th style={{ width: '20%' }}>Category & Sub-Category</th>
              <th style={{ width: '15%' }}>Payment Mode</th>
              <th style={{ width: '10%' }}>Account</th>
              <th style={{ width: '14%', textAlign: 'right' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {filteredTransactions.map((tx, idx) => (
              <tr key={`print-${tx.id}-${idx}`}>
                <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                  {tx.date} {tx.time ? <span style={{ color: '#64748b', fontSize: '7.5pt' }}>{tx.time}</span> : ''}
                </td>
                <td>
                  <strong>{tx.merchant || tx.category}</strong>
                  {tx.notes ? <div style={{ fontSize: '7.5pt', color: '#64748b', fontStyle: 'italic' }}>{tx.notes}</div> : null}
                </td>
                <td>
                  <span>{tx.category}</span>
                  {tx.subCategory ? <span style={{ color: '#64748b', fontSize: '7.5pt' }}> / {tx.subCategory}</span> : null}
                </td>
                <td>{tx.paymentMethod}</td>
                <td style={{ fontSize: '7.5pt', color: '#475569' }}>{tx.account || '—'}</td>
                <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'monospace', color: tx.type === 'income' ? '#047857' : '#0f172a' }}>
                  {tx.type === 'income'
                    ? `+${formatCurrency(tx.amount, currencySymbol)}`
                    : formatCurrency(-Math.abs(tx.amount), currencySymbol)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: '2px solid #0f172a', fontWeight: 800 }}>
              <td colSpan={5} style={{ paddingTop: '8px', textTransform: 'uppercase', fontSize: '8pt' }}>
                Total Net Ledger Summary ({filteredTransactions.length} records)
              </td>
              <td style={{ textAlign: 'right', paddingTop: '8px', fontFamily: 'monospace', fontSize: '10pt', color: totalIncome >= totalExpense ? '#047857' : '#b91c1c' }}>
                {formatCurrency(totalIncome - totalExpense, currencySymbol)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Paper Footer */}
        <div style={{ marginTop: '20px', paddingTop: '8px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '7.5pt', color: '#94a3b8' }}>
          <span>DailySpend Personal Finance System • Confidential Record</span>
          <span>Printed Page 1</span>
        </div>
      </div>
    </div>
  );
};
