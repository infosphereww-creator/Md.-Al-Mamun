import React, { useState } from 'react';
import {
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  Receipt,
  Landmark,
  Target,
  Plus,
  ArrowRight,
  Calendar,
  Sparkles,
  FileText,
  FolderTree,
  Repeat,
  Zap,
  LineChart as LineChartIcon,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  LayoutGrid,
  Store,
  Award,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  Transaction,
  CategoryBudget,
  OverallBudgetSettings,
  SpendingAlert,
  CategoryMeta,
  SavingsGoal,
  BankAccount,
  DebtAccount,
} from '../types';
import { INITIAL_SAVINGS_GOALS } from '../data/initialData';
import {
  formatCurrency,
  calculateMonthlySummary,
  getCategorySpending,
  getMonthlySpendingTrends,
  getMonthlyTransactions,
  getMostFrequentMerchant,
  getHighestSpendingCategory,
} from '../utils/finance';
import { getRecurringMetrics } from '../utils/recurring';
import { CategoryIcon } from './CategoryIcon';
import { FinancialReportModal, FinancialReportTab } from './FinancialReportModal';
import { SpendingHeatmap } from './SpendingHeatmap';
import { DashboardWidgets, DashboardWidgetId, DEFAULT_WIDGET_VISIBILITY } from './DashboardWidgets';
import { DashboardQuickActionFAB } from './DashboardQuickActionFAB';
import {
  DashboardSettingsModal,
  DashboardSectionId,
  QuickActionCardId,
  DashboardSectionVisibility,
  QuickActionVisibility,
  DEFAULT_DASHBOARD_SECTIONS,
  DEFAULT_QUICK_ACTION_CARDS,
} from './DashboardSettingsModal';
import { useTranslation } from '../i18n';

interface DashboardViewProps {
  transactions: Transaction[];
  categoryBudgets: CategoryBudget[];
  overallBudget: OverallBudgetSettings;
  alerts: SpendingAlert[];
  onDismissAlert: (id: string) => void;
  onOpenAddModal: () => void;
  onNavigateTab: (tab: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  categories: CategoryMeta[];
  savingsGoals?: SavingsGoal[];
  bankAccounts?: BankAccount[];
  debtAccounts?: DebtAccount[];
  onOpenCategoryManager?: () => void;
  onOpenReportModal?: (tab?: FinancialReportTab) => void;
  onTriggerRecurringProcessing?: () => { success: boolean; count: number };
  onToggleRecurringStatus?: (txId: string) => void;
  onAddExpense?: () => void;
  onAddIncome?: () => void;
  onTransfer?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  categoryBudgets,
  overallBudget,
  alerts,
  onDismissAlert,
  onOpenAddModal,
  onNavigateTab,
  onEditTransaction,
  categories,
  savingsGoals = INITIAL_SAVINGS_GOALS,
  bankAccounts = [],
  debtAccounts = [],
  onOpenCategoryManager,
  onOpenReportModal,
  onTriggerRecurringProcessing,
  onAddExpense,
  onAddIncome,
  onTransfer,
}) => {
  const { t, lang, isBn } = useTranslation();
  const summary = calculateMonthlySummary(transactions, overallBudget.monthlyLimit);
  const categorySpending = getCategorySpending(transactions);
  const recurringMetrics = React.useMemo(() => getRecurringMetrics(transactions), [transactions]);

  // Overall budget percentage
  const rawBudgetSpentPercent = (summary.expenses / (overallBudget.monthlyLimit || 1)) * 100;
  const budgetSpentPercent = Math.min(100, rawBudgetSpentPercent);
  const isBudgetWarning = rawBudgetSpentPercent >= overallBudget.alertThresholdPercent;
  const isBudgetExceeded = rawBudgetSpentPercent >= 100;

  const activeAlerts = alerts.filter((a) => !a.isRead);
  const [showReportModal, setShowReportModal] = useState(false);
  const [fallbackReportTab, setFallbackReportTab] = useState<FinancialReportTab>('income_expense');
  const [fallbackReportNonce, setFallbackReportNonce] = useState(0);
  const [showWidgetCustomizer, setShowWidgetCustomizer] = useState(false);
  const [showDashboardSettings, setShowDashboardSettings] = useState(false);
  const [insightScope, setInsightScope] = useState<'all' | 'month'>('all');

  // Persisted Dashboard Section Visibility (Tick-Mark Settings)
  const [sectionVisibility, setSectionVisibility] = useState<DashboardSectionVisibility>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_dashboard_sections');
      if (saved) {
        return { ...DEFAULT_DASHBOARD_SECTIONS, ...JSON.parse(saved) };
      }
    } catch {
      // fallback to defaults
    }
    return DEFAULT_DASHBOARD_SECTIONS;
  });

  // Persisted Quick Action Shortcut Card Visibility
  const [quickActionVisibility, setQuickActionVisibility] = useState<QuickActionVisibility>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_dashboard_quick_actions');
      if (saved) {
        return { ...DEFAULT_QUICK_ACTION_CARDS, ...JSON.parse(saved) };
      }
    } catch {
      // fallback to defaults
    }
    return DEFAULT_QUICK_ACTION_CARDS;
  });

  // Persisted Dashboard Panels Visibility (synced two-way with DashboardWidgets)
  const [widgetVisibility, setWidgetVisibility] = useState<Record<DashboardWidgetId, boolean>>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_dashboard_widget_visibility');
      if (saved) {
        return { ...DEFAULT_WIDGET_VISIBILITY, ...JSON.parse(saved) };
      }
    } catch {
      // fallback to defaults
    }
    return DEFAULT_WIDGET_VISIBILITY;
  });

  const saveSectionVisibility = (next: DashboardSectionVisibility) => {
    setSectionVisibility(next);
    try {
      localStorage.setItem('dailyspend_dashboard_sections', JSON.stringify(next));
    } catch {}
  };

  const saveQuickActionVisibility = (next: QuickActionVisibility) => {
    setQuickActionVisibility(next);
    try {
      localStorage.setItem('dailyspend_dashboard_quick_actions', JSON.stringify(next));
    } catch {}
  };

  const saveWidgetVisibility = (next: Record<DashboardWidgetId, boolean>) => {
    setWidgetVisibility(next);
    try {
      localStorage.setItem('dailyspend_dashboard_widget_visibility', JSON.stringify(next));
    } catch {}
  };

  const handleToggleSection = (id: DashboardSectionId) => {
    const nextVal = !sectionVisibility[id];
    saveSectionVisibility({
      ...sectionVisibility,
      [id]: nextVal,
    });
    if (nextVal && id === 'quickActions') {
      const anyQuickOn = Object.values(quickActionVisibility).some(Boolean);
      if (!anyQuickOn) {
        saveQuickActionVisibility({ ...DEFAULT_QUICK_ACTION_CARDS });
      }
    }
    if (nextVal && id === 'widgets') {
      const anyWidgetOn = Object.values(widgetVisibility).some(Boolean);
      if (!anyWidgetOn) {
        saveWidgetVisibility({ ...DEFAULT_WIDGET_VISIBILITY });
      }
    }
  };

  const handleToggleQuickAction = (id: QuickActionCardId) => {
    const currentlyEffective = sectionVisibility.quickActions && quickActionVisibility[id];
    const nextQuick = {
      ...quickActionVisibility,
      [id]: !currentlyEffective,
    };
    saveQuickActionVisibility(nextQuick);
    const anyQuickOn = Object.values(nextQuick).some(Boolean);
    if (!currentlyEffective && !sectionVisibility.quickActions) {
      saveSectionVisibility({ ...sectionVisibility, quickActions: true });
    } else if (!anyQuickOn && sectionVisibility.quickActions) {
      saveSectionVisibility({ ...sectionVisibility, quickActions: false });
    }
  };

  const handleToggleWidgetOption = (id: DashboardWidgetId) => {
    const currentlyEffective = sectionVisibility.widgets && widgetVisibility[id];
    const nextWidgets = {
      ...widgetVisibility,
      [id]: !currentlyEffective,
    };
    saveWidgetVisibility(nextWidgets);
    const anyWidgetOn = Object.values(nextWidgets).some(Boolean);
    if (!currentlyEffective && !sectionVisibility.widgets) {
      saveSectionVisibility({ ...sectionVisibility, widgets: true });
    } else if (!anyWidgetOn && sectionVisibility.widgets) {
      saveSectionVisibility({ ...sectionVisibility, widgets: false });
    }
  };

  const handleSelectAllDashboardOptions = () => {
    saveSectionVisibility({ ...DEFAULT_DASHBOARD_SECTIONS });
    saveQuickActionVisibility({ ...DEFAULT_QUICK_ACTION_CARDS });
    saveWidgetVisibility({ ...DEFAULT_WIDGET_VISIBILITY });
  };

  const handleApplyEssentialPreset = () => {
    saveSectionVisibility({
      quickActions: true,
      alerts: true,
      kpiSummary: true,
      spendingHighlights: true,
      recurringBanner: false,
      widgets: true,
      spendingTrends: false,
      spendingHeatmap: false,
      quickActionFab: true,
    });
    saveQuickActionVisibility({ ...DEFAULT_QUICK_ACTION_CARDS });
    saveWidgetVisibility({
      'budget-status': true,
      'savings-progress': false,
      'recent-transactions': true,
      'top-categories': false,
    });
  };

  const handleResetDashboardOptions = () => {
    handleSelectAllDashboardOptions();
  };

  const scopedInsightTransactions = React.useMemo(() => {
    if (insightScope === 'month') {
      return getMonthlyTransactions(transactions);
    }
    return transactions;
  }, [transactions, insightScope]);

  const mostFrequentMerchant = React.useMemo(
    () => getMostFrequentMerchant(scopedInsightTransactions),
    [scopedInsightTransactions]
  );

  const highestSpendingCategory = React.useMemo(
    () => getHighestSpendingCategory(scopedInsightTransactions),
    [scopedInsightTransactions]
  );

  // 6-Month Monthly Spending Trends Analysis
  const spendingTrends = React.useMemo(() => {
    return getMonthlySpendingTrends(transactions, overallBudget.monthlyLimit, 6);
  }, [transactions, overallBudget.monthlyLimit]);

  const [trendMetric, setTrendMetric] = useState<'expenses' | 'both' | 'savings'>('expenses');
  const [showBudgetLine, setShowBudgetLine] = useState<boolean>(true);
  const [showAverageLine, setShowAverageLine] = useState<boolean>(true);

  // Custom Recharts Tooltip for Spending Trends
  const CustomTrendsTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const point = payload[0]?.payload;
    if (!point) return null;

    const diffBudget = (overallBudget.monthlyLimit || 0) - point.expenses;
    const isOver = point.expenses > (overallBudget.monthlyLimit || 0);

    return (
      <div className="bg-slate-900/95 border border-slate-700/80 p-3.5 rounded-xl shadow-2xl backdrop-blur-md min-w-[230px] text-xs">
        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-800">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-indigo-400" />
            {point.monthName}
          </span>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            {point.transactionCount} txns
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Monthly Expenses</span>
            <span className="font-bold text-rose-300 font-mono tabular-nums">
              {formatCurrency(point.expenses, overallBudget.currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-400">Monthly Income</span>
            <span className="font-semibold text-emerald-400 font-mono tabular-nums">
              {formatCurrency(point.income, overallBudget.currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-400">Net Cash Flow</span>
            <span
              className={`font-semibold font-mono tabular-nums ${
                point.netSavings >= 0 ? 'text-sky-400' : 'text-rose-400'
              }`}
            >
              {point.netSavings >= 0 ? '+' : ''}
              {formatCurrency(point.netSavings, overallBudget.currencySymbol)}
            </span>
          </div>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Budget Variance</span>
          <span
            className={`font-semibold font-mono tabular-nums ${
              isOver ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {isOver
              ? `+${formatCurrency(Math.abs(diffBudget), overallBudget.currencySymbol)} over`
              : `${formatCurrency(diffBudget, overallBudget.currencySymbol)} under`}
          </span>
        </div>

        {point.topCategory && (
          <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 truncate pr-2">Top: {point.topCategory}</span>
            <span className="font-mono tabular-nums text-amber-300 font-semibold shrink-0">
              {formatCurrency(point.topCategoryAmount, overallBudget.currencySymbol)}
            </span>
          </div>
        )}
      </div>
    );
  };

  // Days in month calculation for progress
  const now = new Date();
  const currentDay = now.getDate();
  const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthElapsedPercent = (currentDay / totalDays) * 100;

  const visibleQuickActionsCount = (
    Object.keys(quickActionVisibility) as QuickActionCardId[]
  ).filter((k) => quickActionVisibility[k]).length;

  const quickActionGridClass =
    visibleQuickActionsCount <= 1
      ? 'grid-cols-1'
      : visibleQuickActionsCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleQuickActionsCount === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-4';

  const hasAnyVisibleMainSection =
    (sectionVisibility.quickActions && visibleQuickActionsCount > 0) ||
    sectionVisibility.kpiSummary ||
    sectionVisibility.spendingHighlights ||
    (sectionVisibility.recurringBanner && recurringMetrics.totalTemplates > 0) ||
    sectionVisibility.widgets ||
    sectionVisibility.spendingTrends ||
    sectionVisibility.spendingHeatmap;

  return (
    <div className="space-y-7 pb-14">
      {/* 1. Primary Quick Action Command Hub — Placed at the Start of the Dashboard */}
      {sectionVisibility.quickActions && visibleQuickActionsCount > 0 && (
        <section aria-label="Quick Actions" className={`grid ${quickActionGridClass} gap-2.5 sm:gap-3.5`}>
          {quickActionVisibility.addTransaction && (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="group relative overflow-hidden flex flex-col items-start justify-between p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-900 border border-slate-800/90 hover:border-emerald-500/45 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-h-[104px] sm:min-h-[124px]"
            >
              <div className="flex w-full items-start justify-between">
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 transition-transform duration-200">
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
              </div>
              <div className="mt-3 sm:mt-4 w-full">
                <div className="text-xs sm:text-sm font-semibold tracking-tight leading-snug text-white">
                  {t('qaAddEntry')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">{t('qaAddEntryDesc')}</div>
              </div>
            </button>
          )}

          {quickActionVisibility.scanReceipt && (
            <button
              type="button"
              onClick={() => onNavigateTab('receipts')}
              className="group relative overflow-hidden flex flex-col items-start justify-between p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-950/50 via-slate-900 to-slate-900 border border-slate-800/90 hover:border-blue-500/45 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-h-[104px] sm:min-h-[124px]"
            >
              <div className="flex w-full items-start justify-between">
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-blue-500 text-white shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 transition-transform duration-200">
                  <Receipt className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
              </div>
              <div className="mt-3 sm:mt-4 w-full">
                <div className="text-xs sm:text-sm font-semibold tracking-tight leading-snug text-white">
                  {t('qaScanReceipt')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">{t('qaScanReceiptDesc')}</div>
              </div>
            </button>
          )}

          {quickActionVisibility.syncBanks && (
            <button
              type="button"
              onClick={() => onNavigateTab('banks')}
              className="group relative overflow-hidden flex flex-col items-start justify-between p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-violet-950/50 via-slate-900 to-slate-900 border border-slate-800/90 hover:border-violet-500/45 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-h-[104px] sm:min-h-[124px]"
            >
              <div className="flex w-full items-start justify-between">
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-violet-500 text-white shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 transition-transform duration-200">
                  <Landmark className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-violet-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
              </div>
              <div className="mt-3 sm:mt-4 w-full">
                <div className="text-xs sm:text-sm font-semibold tracking-tight leading-snug text-white">
                  {t('qaAllAccounts')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">{t('qaAllAccountsDesc')}</div>
              </div>
            </button>
          )}

          {quickActionVisibility.savingsProjections && (
            <button
              type="button"
              onClick={() => onNavigateTab('savings')}
              className="group relative overflow-hidden flex flex-col items-start justify-between p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-950/45 via-slate-900 to-slate-900 border border-slate-800/90 hover:border-amber-500/45 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-h-[104px] sm:min-h-[124px]"
            >
              <div className="flex w-full items-start justify-between">
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 transition-transform duration-200">
                  <Target className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
              </div>
              <div className="mt-3 sm:mt-4 w-full">
                <div className="text-xs sm:text-sm font-semibold tracking-tight leading-snug text-white">
                  {t('qaSavings')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">{t('qaSavingsDesc')}</div>
              </div>
            </button>
          )}
        </section>
      )}

      {/* 2. Modern Executive Overview Header & Workspace Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1 border-t border-slate-800/60">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            {t('financialOverview')}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="text-slate-300 font-medium">
              {now.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'default', { month: 'long', year: 'numeric' })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {isBn
                ? `দিন ${currentDay}/${totalDays} (${monthElapsedPercent.toFixed(0)}% সম্পন্ন)`
                : `Day ${currentDay} of ${totalDays} (${monthElapsedPercent.toFixed(0)}% elapsed)`}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t('dailyCashFlowPace')}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowDashboardSettings(true)}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-300 border border-emerald-500/35 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>{t('dashboardView')}</span>
          </button>

          {sectionVisibility.widgets && (
            <button
              type="button"
              onClick={() => setShowWidgetCustomizer((prev) => !prev)}
              className={`hidden md:flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
                showWidgetCustomizer
                  ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-800'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t('customizeWidgets')}</span>
            </button>
          )}

          {onOpenCategoryManager && (
            <button
              type="button"
              onClick={onOpenCategoryManager}
              className="hidden md:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 border border-slate-800 transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderTree className="h-3.5 w-3.5 text-indigo-400" />
              <span>{t('subCategories')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('balance_sheet')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600/20 hover:bg-teal-600/30 text-xs font-semibold text-teal-200 border border-teal-500/40 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
          >
            <Landmark className="h-3.5 w-3.5 text-teal-400 shrink-0" />
            <span>{t('balanceSheet')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenReportModal) {
                onOpenReportModal('income_expense');
              } else {
                setFallbackReportTab('income_expense');
                setFallbackReportNonce((n) => n + 1);
                setShowReportModal(true);
              }
            }}
            className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-all active:scale-95 whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>{t('generateReport')}</span>
          </button>
        </div>
      </div>

      {/* Empty State when all Dashboard sections are turned off */}
      {!hasAnyVisibleMainSection && (
        <div className="rounded-2xl bg-slate-900/80 border border-dashed border-slate-700 p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
            <SlidersHorizontal className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-white">{t('allDashboardOff')}</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            {t('allDashboardOffDesc')}
          </p>
          <button
            type="button"
            onClick={() => setShowDashboardSettings(true)}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{t('openDashboardSettings')}</span>
          </button>
        </div>
      )}

      {/* 3. Active Spending Alerts Banner */}
      {sectionVisibility.alerts && activeAlerts.length > 0 && (
        <div className="space-y-2.5">
          {activeAlerts.slice(0, 2).map((alert) => (
            <div
              key={alert.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                alert.type === 'danger'
                  ? 'bg-rose-950/35 border-rose-800/60 text-rose-200'
                  : 'bg-amber-950/35 border-amber-800/60 text-amber-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    alert.type === 'danger'
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-white text-sm">{alert.title}</h4>
                    {alert.percentUsed !== undefined && (
                      <span className="text-xs font-mono tabular-nums text-slate-300">
                        · {alert.percentUsed.toFixed(0)}% used
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{alert.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateTab('budgets')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('adjustLimit')}
                </button>
                <button
                  type="button"
                  onClick={() => onDismissAlert(alert.id)}
                  className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('dismiss')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. Primary Financial KPI Strip (2x2 on Mobile so all 4 core numbers stay visible on screen) */}
      {sectionVisibility.kpiSummary && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {/* Monthly Income */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-3.5 sm:p-5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-400">{t('monthlyIncome')}</span>
            <div className="p-1.5 sm:p-2 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0">
              <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 min-w-0">
            <span className="text-base sm:text-2xl lg:text-[26px] font-bold tracking-tight text-white font-mono tabular-nums break-words">
              {formatCurrency(summary.income, overallBudget.currencySymbol)}
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-slate-800/70 flex items-center justify-between text-[11px] sm:text-xs gap-1">
            <span className="text-emerald-400 font-medium truncate">{t('inflow')}</span>
            <span className="text-slate-500 font-mono tabular-nums shrink-0">
              {isBn ? `${currentDay} দিন` : `${currentDay}d active`}
            </span>
          </div>
        </div>

        {/* Monthly Expense */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-3.5 sm:p-5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-400">{t('monthlySpent')}</span>
            <div className="p-1.5 sm:p-2 rounded-lg bg-rose-500/10 text-rose-400 shrink-0">
              <TrendingDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 min-w-0">
            <span className="text-base sm:text-2xl lg:text-[26px] font-bold tracking-tight text-white font-mono tabular-nums break-words">
              {formatCurrency(summary.expenses, overallBudget.currencySymbol)}
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 space-y-1.5 sm:space-y-2">
            <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isBudgetExceeded
                    ? 'bg-rose-500'
                    : isBudgetWarning
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${budgetSpentPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] sm:text-xs text-slate-400 font-mono tabular-nums gap-1">
              <span className="truncate">{formatCurrency(summary.dailyAverageExpense, overallBudget.currencySymbol)}/{isBn ? 'দিন' : 'd'}</span>
              <span className={`shrink-0 ${isBudgetExceeded ? 'text-rose-400' : 'text-slate-300'}`}>
                {rawBudgetSpentPercent.toFixed(0)}% {isBn ? 'সীমা' : 'limit'}
              </span>
            </div>
          </div>
        </div>

        {/* Net Savings & Savings Rate */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-3.5 sm:p-5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-400">{t('netCashFlow')}</span>
            <div className="p-1.5 sm:p-2 rounded-lg bg-sky-500/10 text-sky-400 shrink-0">
              <Activity className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 min-w-0">
            <span
              className={`text-base sm:text-2xl lg:text-[26px] font-bold tracking-tight font-mono tabular-nums break-words ${
                summary.netSavings >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {summary.netSavings >= 0 ? '+' : ''}
              {formatCurrency(summary.netSavings, overallBudget.currencySymbol)}
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-slate-800/70 flex items-center justify-between text-[11px] sm:text-xs gap-1">
            <span className="text-sky-400 font-semibold font-mono tabular-nums shrink-0">
              {summary.savingsRate.toFixed(1)}% {isBn ? 'সঞ্চয়' : 'saved'}
            </span>
            <span className="text-slate-400 truncate">{t('ofIncome')}</span>
          </div>
        </div>

        {/* Daily Allowance Remaining */}
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-3.5 sm:p-5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-400">{t('dailySafeSpend')}</span>
            <div className="p-1.5 sm:p-2 rounded-lg bg-violet-500/10 text-violet-400 shrink-0">
              <Calendar className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-1 min-w-0">
            <span className="text-base sm:text-2xl lg:text-[26px] font-bold tracking-tight text-violet-300 font-mono tabular-nums break-words">
              {formatCurrency(summary.dailyAllowanceRemaining, overallBudget.currencySymbol)}
            </span>
            <span className="text-[11px] text-slate-400 shrink-0">/{isBn ? 'দিন' : 'day'}</span>
          </div>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-slate-800/70 flex items-center justify-between text-[11px] sm:text-xs gap-1">
            <span className="text-slate-400 font-mono tabular-nums shrink-0">
              {isBn ? `${summary.daysRemainingInMonth} দিন বাকি` : `${summary.daysRemainingInMonth}d left`}
            </span>
            <span className="text-violet-400 font-medium truncate">{t('onBudget')}</span>
          </div>
        </div>
      </div>
      )}

      {/* 5. Spending Highlights: Most Frequent Merchant & Highest Spending Category */}
      {sectionVisibility.spendingHighlights && (
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-white">{t('spendingHighlights')}</h2>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-xs text-slate-400">
              {insightScope === 'all'
                ? `${t('allTime')} (${scopedInsightTransactions.length})`
                : `${t('thisMonth')} (${scopedInsightTransactions.length})`}
            </span>
          </div>

          <div className="inline-flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setInsightScope('all')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                insightScope === 'all'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('allTime')}
            </button>
            <button
              type="button"
              onClick={() => setInsightScope('month')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                insightScope === 'month'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('thisMonth')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Most Frequent Merchant Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-medium text-slate-400">{t('mostFrequentMerchant')}</span>
                {mostFrequentMerchant ? (
                  <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                    <h3
                      className="text-lg font-bold tracking-tight text-white truncate max-w-[260px]"
                      title={mostFrequentMerchant.merchant}
                    >
                      {mostFrequentMerchant.merchant}
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-amber-400 font-semibold">
                      {mostFrequentMerchant.count}{' '}
                      {isBn ? 'বার' : mostFrequentMerchant.count === 1 ? 'visit' : 'visits'}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm font-semibold text-slate-400">
                    {t('noMerchantRecords')}
                  </p>
                )}
              </div>

              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
                <Store className="h-4 w-4" />
              </div>
            </div>

            {mostFrequentMerchant ? (
              <div className="mt-4 pt-3.5 border-t border-slate-800/70 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block">{t('totalSpent')}</span>
                    <span className="text-lg font-bold text-amber-300 font-mono tabular-nums">
                      {formatCurrency(mostFrequentMerchant.totalAmount, overallBudget.currencySymbol)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">{t('avgPerTx')}</span>
                    <span className="text-sm font-semibold text-slate-200 font-mono tabular-nums">
                      {formatCurrency(mostFrequentMerchant.averageAmount, overallBudget.currencySymbol)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                  <span className="flex items-center gap-1.5 truncate">
                    <CategoryIcon category={mostFrequentMerchant.primaryCategory} size={13} />
                    <span className="text-slate-300 font-medium truncate">
                      {mostFrequentMerchant.primaryCategory}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {mostFrequentMerchant.lastDate} · {mostFrequentMerchant.uniqueMerchantsCount}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-4 pt-3.5 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-500">
                <span>{t('noMerchantRecords')}</span>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="text-emerald-400 hover:text-emerald-300 font-semibold shrink-0 ml-2 cursor-pointer"
                >
                  {t('logExpense')}
                </button>
              </div>
            )}
          </div>

          {/* Highest Spending Category Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-medium text-slate-400">{t('highestSpendingCat')}</span>
                {highestSpendingCategory ? (
                  <div className="mt-1.5 flex items-center gap-2.5 flex-wrap">
                    <CategoryIcon category={highestSpendingCategory.category} size={15} showBg />
                    <h3
                      className="text-lg font-bold tracking-tight text-white truncate max-w-[230px]"
                      title={highestSpendingCategory.category}
                    >
                      {highestSpendingCategory.category}
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-rose-400 font-semibold">
                      {highestSpendingCategory.percentageOfTotal.toFixed(1)}%
                    </span>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm font-semibold text-slate-400">
                    {t('noExpensesYet')}
                  </p>
                )}
              </div>

              <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 shrink-0">
                <Award className="h-4 w-4" />
              </div>
            </div>

            {highestSpendingCategory ? (
              <div className="mt-4 pt-3.5 border-t border-slate-800/70 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block">{t('totalCategorySpend')}</span>
                    <span className="text-lg font-bold text-rose-300 font-mono tabular-nums">
                      {formatCurrency(
                        highestSpendingCategory.totalAmount,
                        overallBudget.currencySymbol
                      )}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">
                      {highestSpendingCategory.count}{' '}
                      {isBn ? 'টি লেনদেন' : highestSpendingCategory.count === 1 ? 'expense' : 'expenses'}
                    </span>
                    <span className="text-sm font-semibold text-slate-200 font-mono tabular-nums">
                      {formatCurrency(
                        highestSpendingCategory.averageAmount,
                        overallBudget.currencySymbol
                      )}
                      /{isBn ? 'গড়' : 'avg'}
                    </span>
                  </div>
                </div>

                {/* Share of total spending bar */}
                <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, highestSpendingCategory.percentageOfTotal)}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="truncate">
                    {highestSpendingCategory.topSubCategory ? (
                      <>
                        {t('subCategories')}:{' '}
                        <span className="text-slate-200 font-medium">
                          {highestSpendingCategory.topSubCategory}
                        </span>
                      </>
                    ) : (
                      <>
                        {formatCurrency(
                          highestSpendingCategory.totalExpenses,
                          overallBudget.currencySymbol
                        )}{' '}
                        {t('totalSpent')}
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('budgets')}
                    className="text-emerald-400 hover:text-emerald-300 font-semibold shrink-0 ml-2 cursor-pointer"
                  >
                    {t('viewBudgets')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 pt-3.5 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-500">
                <span>{t('noExpensesYet')}</span>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="text-emerald-400 hover:text-emerald-300 font-semibold shrink-0 ml-2 cursor-pointer"
                >
                  {t('logExpense')}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {/* 6. Upcoming Recurring Subscriptions & Fixed Bills Strip */}
      {sectionVisibility.recurringBanner && recurringMetrics.totalTemplates > 0 && (
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/90 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 shrink-0">
              <Repeat className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-white">{t('upcomingSubscriptions')}</h4>
                <span className="text-xs text-indigo-400 font-mono tabular-nums">
                  · {recurringMetrics.activeCount} {isBn ? 'টি চালু' : 'active rules'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isBn ? 'মাসিক বিল:' : 'Monthly commitment:'}{' '}
                <span className="font-mono tabular-nums font-semibold text-rose-300">
                  {formatCurrency(-Math.abs(recurringMetrics.monthlyRecurringExpenses), overallBudget.currencySymbol)}
                  /{isBn ? 'মাস' : 'mo'}
                </span>
                {recurringMetrics.upcomingList.length > 0 && (
                  <>
                    {' '}
                    · {isBn ? 'পরবর্তী:' : 'Next:'}{' '}
                    <span className="text-white font-medium">
                      {recurringMetrics.upcomingList[0].template.merchant ||
                        recurringMetrics.upcomingList[0].template.category}
                    </span>{' '}
                    ({recurringMetrics.upcomingList[0].nextDueDate})
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            {onTriggerRecurringProcessing && (
              <button
                type="button"
                onClick={onTriggerRecurringProcessing}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-all active:scale-95 whitespace-nowrap cursor-pointer"
                title={t('processDue')}
              >
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                <span>{t('processDue')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <span>{t('viewSubscriptions')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 7. Draggable & Customizable Dashboard Widgets */}
      {sectionVisibility.widgets && (
        <DashboardWidgets
          transactions={transactions}
          categoryBudgets={categoryBudgets}
          overallBudget={overallBudget}
          summary={summary}
          categorySpending={categorySpending}
          savingsGoals={savingsGoals || INITIAL_SAVINGS_GOALS}
          onNavigateTab={onNavigateTab}
          onEditTransaction={onEditTransaction}
          onOpenAddModal={onOpenAddModal}
          showCustomizer={showWidgetCustomizer}
          onToggleCustomizer={() => setShowWidgetCustomizer((prev) => !prev)}
          externalVisibility={widgetVisibility}
          onExternalVisibilityChange={saveWidgetVisibility}
        />
      )}

      {/* 8. 6-Month Monthly Spending Trends & Pattern Analysis (Recharts Area Chart) */}
      {sectionVisibility.spendingTrends && (
      <section className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
              <LineChartIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold tracking-tight text-white">
                  {t('sixMonthTrends')}
                </h3>
                <span className="text-xs text-slate-400">{t('rollingVelocity')}</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('compareTrendsDesc')}
              </p>
            </div>
          </div>

          {/* Metric View Controls & Reference Toggles */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setTrendMetric('expenses')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  trendMetric === 'expenses'
                    ? 'bg-rose-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <TrendingDown className="h-3.5 w-3.5" />
                <span>{t('spending')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('both')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  trendMetric === 'both'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{t('spendVsIncome')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('savings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  trendMetric === 'savings'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('netSavings')}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowBudgetLine(!showBudgetLine)}
                title={t('budgetLimit')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  showBudgetLine
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                }`}
              >
                {t('budgetLimit')}
              </button>

              <button
                type="button"
                onClick={() => setShowAverageLine(!showAverageLine)}
                title={t('sixMoAvg')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  showAverageLine
                    ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                }`}
              >
                {t('sixMoAvg')}
              </button>
            </div>
          </div>
        </div>

        {/* Unified Hairline 4-Column Pattern Metric Strip (No nested cards) */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-800/80 border border-slate-800/80 rounded-xl bg-slate-950/60">
          <div className="p-4">
            <span className="text-xs font-medium text-slate-400 block">{t('sixMoAvgSpent')}</span>
            <div className="mt-1 text-lg font-bold text-white font-mono tabular-nums">
              {formatCurrency(spendingTrends.averageExpenses, overallBudget.currencySymbol)}
              <span className="text-xs text-slate-400 font-normal">/{isBn ? 'মাস' : 'mo'}</span>
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block truncate font-mono tabular-nums">
              {isBn ? 'মোট' : 'Total'} {formatCurrency(spendingTrends.totalSpent6Months, overallBudget.currencySymbol)}
            </span>
          </div>

          <div className="p-4">
            <span className="text-xs font-medium text-slate-400 block">{t('monthOverMonth')}</span>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  spendingTrends.monthOverMonthChangePercent > 0
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {spendingTrends.monthOverMonthChangePercent > 0 ? '+' : ''}
                {spendingTrends.monthOverMonthChangePercent.toFixed(1)}%
              </span>
              {spendingTrends.monthOverMonthChangePercent > 0 ? (
                <ArrowUpRight className="h-4 w-4 text-rose-400" />
              ) : (
                <ArrowDownRight className="h-4 w-4 text-emerald-400" />
              )}
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block truncate">
              vs {spendingTrends.previousMonth.shortMonth || (isBn ? 'পূর্বের মাস' : 'prior month')} (
              {formatCurrency(
                spendingTrends.previousMonth.expenses || 0,
                overallBudget.currencySymbol
              )}
              )
            </span>
          </div>

          <div className="p-4">
            <span className="text-xs font-medium text-slate-400 block">{t('peakSpendingMonth')}</span>
            <div className="mt-1 text-lg font-bold text-rose-300 font-mono tabular-nums">
              {spendingTrends.highestMonth.shortMonth || '—'}{' '}
              <span className="text-xs font-medium text-slate-300">
                (
                {formatCurrency(
                  spendingTrends.highestMonth.expenses || 0,
                  overallBudget.currencySymbol
                )}
                )
              </span>
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block truncate font-mono tabular-nums">
              {isBn ? 'সর্বনিম্ন:' : 'Low:'} {spendingTrends.lowestMonth.shortMonth} (
              {formatCurrency(
                spendingTrends.lowestMonth.expenses || 0,
                overallBudget.currencySymbol
              )}
              )
            </span>
          </div>

          <div className="p-4">
            <span className="text-xs font-medium text-slate-400 block">{t('budgetAdherence')}</span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                {spendingTrends.monthsWithinBudgetCount}/{spendingTrends.data.length}
              </span>
              <span className="text-xs text-slate-400">{isBn ? 'মাস' : 'months'}</span>
            </div>
            <span className="text-[11px] text-emerald-400/90 mt-0.5 block truncate font-mono tabular-nums">
              {spendingTrends.monthsWithinBudgetCount === spendingTrends.data.length
                ? (isBn ? '১০০% বাজেটের মধ্যে' : '100% under budget limit')
                : `${(
                    (spendingTrends.monthsWithinBudgetCount / (spendingTrends.data.length || 1)) *
                    100
                  ).toFixed(0)}% ${isBn ? 'সীমার মধ্যে' : 'within limit'}`}
            </span>
          </div>
        </div>

        {/* Interactive Area Chart Canvas */}
        <div className="pt-1">
          <div className="w-full h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={spendingTrends.data}
                margin={{ top: 16, right: 20, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="expenseTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>

                  <linearGradient id="incomeTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>

                  <linearGradient id="savingsTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />

                <XAxis
                  dataKey="shortMonth"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={false}
                />

                <YAxis
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) =>
                    `${overallBudget.currencySymbol}${
                      val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val
                    }`
                  }
                />

                <Tooltip content={<CustomTrendsTooltip />} />

                {showBudgetLine && (
                  <ReferenceLine
                    y={overallBudget.monthlyLimit}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Limit: ${overallBudget.currencySymbol}${overallBudget.monthlyLimit}`,
                      fill: '#f59e0b',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                )}

                {showAverageLine && (
                  <ReferenceLine
                    y={spendingTrends.averageExpenses}
                    stroke="#818cf8"
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                    label={{
                      value: `6-Mo Avg: ${
                        overallBudget.currencySymbol
                      }${spendingTrends.averageExpenses.toFixed(0)}`,
                      fill: '#818cf8',
                      fontSize: 10,
                      position: 'insideBottomRight',
                    }}
                  />
                )}

                {trendMetric === 'expenses' && (
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#f43f5e"
                    strokeWidth={2.5}
                    fill="url(#expenseTrendGrad)"
                    dot={{ r: 4, fill: '#f43f5e', strokeWidth: 2, stroke: '#0f172a' }}
                    activeDot={{ r: 6.5, fill: '#f43f5e', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}

                {trendMetric === 'both' && (
                  <>
                    <Area
                      type="monotone"
                      dataKey="income"
                      name="Income"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#incomeTrendGrad)"
                      dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#0f172a' }}
                      activeDot={{ r: 6.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fill="url(#expenseTrendGrad)"
                      dot={{ r: 4, fill: '#f43f5e', strokeWidth: 2, stroke: '#0f172a' }}
                      activeDot={{ r: 6.5, fill: '#f43f5e', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </>
                )}

                {trendMetric === 'savings' && (
                  <Area
                    type="monotone"
                    dataKey="netSavings"
                    name="Net Savings"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    fill="url(#savingsTrendGrad)"
                    dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#0f172a' }}
                    activeDot={{ r: 6.5, fill: '#3b82f6', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pattern Detection Summary Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800/70 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
            <span>
              <strong className="text-white">{t('patternInsight')}</strong>{' '}
              {spendingTrends.currentMonth.expenses <= spendingTrends.averageExpenses ? (
                <>
                  Current month (
                  <span className="font-mono tabular-nums">
                    {formatCurrency(
                      spendingTrends.currentMonth.expenses,
                      overallBudget.currencySymbol
                    )}
                  </span>
                  ) is running{' '}
                  <strong className="text-emerald-400 font-mono tabular-nums">
                    {formatCurrency(
                      spendingTrends.averageExpenses - spendingTrends.currentMonth.expenses,
                      overallBudget.currencySymbol
                    )}{' '}
                    below
                  </strong>{' '}
                  your 6-month historical average.
                </>
              ) : (
                <>
                  Spending peaked in{' '}
                  <strong className="text-rose-300">{spendingTrends.highestMonth.monthName}</strong>{' '}
                  with{' '}
                  <strong className="text-white">
                    {spendingTrends.highestMonth.topCategory || 'Housing'}
                  </strong>{' '}
                  as the leading expense driver.
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0 self-end sm:self-auto text-xs text-slate-400">
            <span>Expenses (Rose)</span>
            {trendMetric === 'both' && <span>Income (Emerald)</span>}
            {trendMetric === 'savings' && <span>Net Saved (Blue)</span>}
          </div>
        </div>
      </section>
      )}

      {/* 9. Calendar-Based Spending Heatmap Visualization */}
      {sectionVisibility.spendingHeatmap && (
        <SpendingHeatmap
          transactions={transactions}
          currencySymbol={overallBudget.currencySymbol}
          monthlyBudgetLimit={overallBudget.monthlyLimit}
          categories={categories}
          onOpenAddModal={onOpenAddModal}
          onEditTransaction={onEditTransaction}
          onNavigateTab={onNavigateTab}
        />
      )}

      {/* Dashboard Display Settings Modal (Tick-Mark Option Selector) */}
      <DashboardSettingsModal
        isOpen={showDashboardSettings}
        onClose={() => setShowDashboardSettings(false)}
        sectionVisibility={sectionVisibility}
        onToggleSection={handleToggleSection}
        quickActionVisibility={quickActionVisibility}
        onToggleQuickAction={handleToggleQuickAction}
        widgetVisibility={widgetVisibility}
        onToggleWidget={handleToggleWidgetOption}
        onSelectAll={handleSelectAllDashboardOptions}
        onApplyEssentialPreset={handleApplyEssentialPreset}
        onResetDefaults={handleResetDashboardOptions}
      />

      {/* Printable Financial & Sub-Category Spending Report Modal */}
      <FinancialReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        transactions={transactions}
        bankAccounts={bankAccounts}
        savingsGoals={savingsGoals}
        debtAccounts={debtAccounts}
        categories={categories}
        categoryBudgets={categoryBudgets}
        overallBudget={overallBudget}
        currencySymbol={overallBudget.currencySymbol}
        initialTab={fallbackReportTab}
        openNonce={fallbackReportNonce}
      />

      {/* 'Quick Actions' Floating Action Button (FAB) Speed-Dial Menu */}
      {sectionVisibility.quickActionFab && (
        <DashboardQuickActionFAB
          onAddExpense={onAddExpense || (() => onOpenAddModal())}
          onAddIncome={onAddIncome || (() => onOpenAddModal())}
          onTransfer={onTransfer}
          onScanReceipt={() => onNavigateTab('receipts')}
        />
      )}
    </div>
  );
};
