import React, { useState, useEffect } from 'react';
import {
  GripVertical,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  LayoutGrid,
  RotateCcw,
  Sliders,
  Target,
  Receipt,
  PieChart as PieIcon,
  ArrowRight,
  TrendingDown,
  Sparkles,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  X,
  ShieldCheck,
  Plane,
  Car,
  Home,
  PiggyBank,
  Repeat,
  FolderTree,
} from 'lucide-react';
import { Transaction, CategoryBudget, OverallBudgetSettings, SavingsGoal } from '../types';
import { formatCurrency, calculateMonthlySummary } from '../utils/finance';
import { getFrequencyLabel } from '../utils/recurring';
import { CategoryIcon } from './CategoryIcon';

export type DashboardWidgetId =
  | 'budget-status'
  | 'savings-progress'
  | 'recent-transactions'
  | 'top-categories';

export interface DashboardWidgetDef {
  id: DashboardWidgetId;
  title: string;
  shortLabel: string;
  description: string;
  icon: React.ElementType;
}

export const DASHBOARD_WIDGET_DEFS: DashboardWidgetDef[] = [
  {
    id: 'budget-status',
    title: 'Budget Status',
    shortLabel: 'Budget Status',
    description: 'Monthly spending progress, alert threshold indicator, and month-end velocity projection.',
    icon: Sliders,
  },
  {
    id: 'savings-progress',
    title: 'Savings Progress',
    shortLabel: 'Savings Progress',
    description: 'Portfolio savings progress, individual goal milestones, and monthly surplus allocation.',
    icon: Target,
  },
  {
    id: 'recent-transactions',
    title: 'Recent Transactions',
    shortLabel: 'Recent Transactions',
    description: 'Live feed of latest expenses and income with payment methods and category tags.',
    icon: Receipt,
  },
  {
    id: 'top-categories',
    title: 'Top Categories',
    shortLabel: 'Top Categories',
    description: 'Monthly expenditure breakdown across your top spending categories with limit bars.',
    icon: PieIcon,
  },
];

export const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = [
  'budget-status',
  'savings-progress',
  'recent-transactions',
  'top-categories',
];

export const DEFAULT_WIDGET_VISIBILITY: Record<DashboardWidgetId, boolean> = {
  'budget-status': true,
  'savings-progress': true,
  'recent-transactions': true,
  'top-categories': true,
};

interface DashboardWidgetsProps {
  transactions: Transaction[];
  categoryBudgets: CategoryBudget[];
  overallBudget: OverallBudgetSettings;
  summary: ReturnType<typeof calculateMonthlySummary>;
  categorySpending: Record<string, number>;
  savingsGoals: SavingsGoal[];
  onNavigateTab: (tab: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenAddModal: () => void;
  showCustomizer: boolean;
  onToggleCustomizer: () => void;
  externalVisibility?: Record<DashboardWidgetId, boolean>;
  onExternalVisibilityChange?: (next: Record<DashboardWidgetId, boolean>) => void;
}

export const DashboardWidgets: React.FC<DashboardWidgetsProps> = ({
  transactions,
  categoryBudgets,
  overallBudget,
  summary,
  categorySpending,
  savingsGoals,
  onNavigateTab,
  onEditTransaction,
  onOpenAddModal,
  showCustomizer,
  onToggleCustomizer,
  externalVisibility,
  onExternalVisibilityChange,
}) => {
  // Widget order & visibility state with localStorage persistence
  const [widgetOrder, setWidgetOrder] = useState<DashboardWidgetId[]>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_dashboard_widget_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existing = new Set(parsed);
          const valid = parsed.filter((id) => DEFAULT_WIDGET_ORDER.includes(id));
          DEFAULT_WIDGET_ORDER.forEach((id) => {
            if (!existing.has(id)) valid.push(id);
          });
          return valid;
        }
      }
    } catch {
      // fallback
    }
    return DEFAULT_WIDGET_ORDER;
  });

  const [internalVisibility, setInternalVisibility] = useState<Record<DashboardWidgetId, boolean>>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_dashboard_widget_visibility');
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_WIDGET_VISIBILITY, ...parsed };
      }
    } catch {
      // fallback
    }
    return DEFAULT_WIDGET_VISIBILITY;
  });

  const widgetVisibility = externalVisibility ?? internalVisibility;

  const [draggedWidgetId, setDraggedWidgetId] = useState<DashboardWidgetId | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<DashboardWidgetId | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; undoId?: DashboardWidgetId } | null>(null);

  // Sync to localStorage
  const saveWidgetOrder = (order: DashboardWidgetId[]) => {
    setWidgetOrder(order);
    try {
      localStorage.setItem('dailyspend_dashboard_widget_order', JSON.stringify(order));
    } catch {}
  };

  const saveWidgetVisibility = (visibility: Record<DashboardWidgetId, boolean>) => {
    setInternalVisibility(visibility);
    onExternalVisibilityChange?.(visibility);
    try {
      localStorage.setItem('dailyspend_dashboard_widget_visibility', JSON.stringify(visibility));
    } catch {}
  };

  const handleToggleWidget = (id: DashboardWidgetId) => {
    const next = { ...widgetVisibility, [id]: !widgetVisibility[id] };
    saveWidgetVisibility(next);
  };

  const handleHideWidgetWithToast = (id: DashboardWidgetId, title: string) => {
    const next = { ...widgetVisibility, [id]: false };
    saveWidgetVisibility(next);
    setToastMessage({
      text: `"${title}" hidden from dashboard.`,
      undoId: id,
    });
    setTimeout(() => {
      setToastMessage((curr) => (curr?.undoId === id ? null : curr));
    }, 4500);
  };

  const handleMoveWidget = (id: DashboardWidgetId, direction: 'up' | 'down') => {
    const currentOrder = [...widgetOrder];
    const currentIndex = currentOrder.indexOf(id);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= currentOrder.length) return;

    const [item] = currentOrder.splice(currentIndex, 1);
    currentOrder.splice(targetIndex, 0, item);
    saveWidgetOrder(currentOrder);
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, id: DashboardWidgetId) => {
    setDraggedWidgetId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, id: DashboardWidgetId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverWidgetId !== id) {
      setDragOverWidgetId(id);
    }
  };

  const handleDragLeave = (_e: React.DragEvent, id: DashboardWidgetId) => {
    if (dragOverWidgetId === id) {
      setDragOverWidgetId(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: DashboardWidgetId) => {
    e.preventDefault();
    if (!draggedWidgetId || draggedWidgetId === targetId) {
      setDraggedWidgetId(null);
      setDragOverWidgetId(null);
      return;
    }

    const currentOrder = [...widgetOrder];
    const fromIndex = currentOrder.indexOf(draggedWidgetId);
    const toIndex = currentOrder.indexOf(targetId);

    if (fromIndex !== -1 && toIndex !== -1) {
      const [moved] = currentOrder.splice(fromIndex, 1);
      currentOrder.splice(toIndex, 0, moved);
      saveWidgetOrder(currentOrder);
    }

    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
  };

  const handleDragEnd = () => {
    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
  };

  const handleResetLayout = () => {
    saveWidgetOrder(DEFAULT_WIDGET_ORDER);
    saveWidgetVisibility(DEFAULT_WIDGET_VISIBILITY);
    setToastMessage({ text: 'Dashboard widget layout reset to defaults.' });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleShowAllWidgets = () => {
    const allVisible = { ...DEFAULT_WIDGET_VISIBILITY };
    saveWidgetVisibility(allVisible);
    setToastMessage({ text: 'All dashboard widgets are now visible.' });
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Visible widgets list
  const visibleWidgets = widgetOrder.filter((id) => widgetVisibility[id]);
  const visibleCount = visibleWidgets.length;
  const totalCount = DEFAULT_WIDGET_ORDER.length;

  // Helper for Goal Icons
  const getGoalIcon = (iconName: string, category: string) => {
    if (category === 'Emergency Fund' || iconName === 'ShieldCheck') return ShieldCheck;
    if (category === 'Vacation' || iconName === 'Plane') return Plane;
    if (category === 'Vehicle' || iconName === 'Car') return Car;
    if (category === 'Home / Property' || iconName === 'Home') return Home;
    return PiggyBank;
  };

  // Calculations for Budget Status widget
  const budgetSpentPercent = Math.min(
    100,
    (summary.expenses / (overallBudget.monthlyLimit || 1)) * 100
  );
  const rawBudgetSpentPercent = (summary.expenses / (overallBudget.monthlyLimit || 1)) * 100;
  const isBudgetWarning = rawBudgetSpentPercent >= overallBudget.alertThresholdPercent;
  const isBudgetExceeded = rawBudgetSpentPercent >= 100;

  // Calculations for Savings Progress widget
  const totalSavingsTarget = savingsGoals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalSavingsCurrent = savingsGoals.reduce((sum, g) => sum + g.currentAmount, 0);
  const totalMonthlySavingsAllocation = savingsGoals.reduce((sum, g) => sum + g.monthlyContribution, 0);
  const overallSavingsPercent = totalSavingsTarget > 0 ? (totalSavingsCurrent / totalSavingsTarget) * 100 : 0;

  // Calculations for Recent Transactions widget
  const recentTransactions = [...transactions]
    .sort(
      (a, b) =>
        new Date(b.date + 'T' + (b.time || '00:00')).getTime() -
        new Date(a.date + 'T' + (a.time || '00:00')).getTime()
    )
    .slice(0, 6);

  // Calculations for Top Categories widget
  const sortedCategories = Object.entries(categorySpending)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  // Render individual widget card content
  const renderWidgetContent = (id: DashboardWidgetId) => {
    switch (id) {
      case 'budget-status':
        return (
          <div className="space-y-4">
            {/* Progress Bar Container with Alert Marker Pin */}
            <div className="relative pt-6 pb-2">
              <div
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                style={{ left: `${Math.min(96, Math.max(4, overallBudget.alertThresholdPercent))}%` }}
              >
                <span className="text-[10px] font-bold text-amber-400 font-mono bg-slate-950 px-1.5 py-0.5 rounded border border-amber-500/40 shadow">
                  {overallBudget.alertThresholdPercent}% Alert
                </span>
                <div className="w-0.5 h-2 bg-amber-400"></div>
              </div>

              {/* Progress bar background */}
              <div className="h-4 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden relative">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    isBudgetExceeded
                      ? 'bg-gradient-to-r from-amber-500 to-rose-600'
                      : isBudgetWarning
                      ? 'bg-gradient-to-r from-emerald-500 to-amber-500'
                      : 'bg-gradient-to-r from-teal-500 to-emerald-500'
                  }`}
                  style={{ width: `${budgetSpentPercent}%` }}
                />
              </div>

              {/* Progress details footer */}
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                <div>
                  <span className="font-semibold text-white font-mono">
                    {formatCurrency(summary.expenses, overallBudget.currencySymbol)}
                  </span>
                  {' spent ('}
                  <span
                    className={`font-bold font-mono ${
                      isBudgetExceeded
                        ? 'text-rose-400'
                        : isBudgetWarning
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {rawBudgetSpentPercent.toFixed(1)}%
                  </span>
                  {')'}
                </div>
                <div>
                  <span className="font-semibold text-white font-mono">
                    {formatCurrency(
                      Math.max(0, overallBudget.monthlyLimit - summary.expenses),
                      overallBudget.currencySymbol
                    )}
                  </span>
                  {' remaining'}
                </div>
              </div>
            </div>

            {/* Spending Velocity Analysis */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></div>
                <span className="text-slate-300">
                  <strong>Month-End Pace Projection:</strong> At {formatCurrency(summary.dailyAverageExpense, overallBudget.currencySymbol)}/day, your projected monthly outflow is{' '}
                  <strong className="text-white font-mono">
                    {formatCurrency(summary.projectedMonthEndExpense, overallBudget.currencySymbol)}
                  </strong>
                  .
                </span>
              </div>
              <span
                className={`font-semibold shrink-0 ${
                  summary.projectedMonthEndExpense <= overallBudget.monthlyLimit
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {summary.projectedMonthEndExpense <= overallBudget.monthlyLimit
                  ? `+$${(overallBudget.monthlyLimit - summary.projectedMonthEndExpense).toFixed(0)} under limit`
                  : `-$${(summary.projectedMonthEndExpense - overallBudget.monthlyLimit).toFixed(0)} over limit`}
              </span>
            </div>
          </div>
        );

      case 'savings-progress':
        return (
          <div className="space-y-4">
            {/* 3 Metric Ribbon Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Total Saved
                </span>
                <div className="mt-1 text-xl font-black text-emerald-400 font-mono">
                  {formatCurrency(totalSavingsCurrent, overallBudget.currencySymbol)}
                </div>
                <span className="text-[11px] text-slate-500">Across {savingsGoals.length} active goals</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Aggregate Target
                </span>
                <div className="mt-1 text-xl font-black text-white font-mono">
                  {formatCurrency(totalSavingsTarget, overallBudget.currencySymbol)}
                </div>
                <span className="text-[11px] text-slate-500">
                  {overallSavingsPercent.toFixed(1)}% portfolio reached
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Monthly Commitment
                </span>
                <div className="mt-1 text-xl font-black text-indigo-300 font-mono">
                  +{formatCurrency(totalMonthlySavingsAllocation, overallBudget.currencySymbol)}/mo
                </div>
                <span className="text-[11px] text-slate-500">
                  Savings rate: {summary.savingsRate.toFixed(1)}% of income
                </span>
              </div>
            </div>

            {/* Overall Portfolio Fulfillment Bar */}
            <div className="p-3.5 rounded-xl bg-slate-950/50 border border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Target className="h-4 w-4 text-emerald-400" />
                  Portfolio Savings Milestone Progress
                </span>
                <span className="font-bold text-emerald-400 font-mono">
                  {overallSavingsPercent.toFixed(1)}% Completed
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-900 overflow-hidden p-0.5 border border-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-indigo-500 transition-all duration-700"
                  style={{ width: `${Math.min(100, overallSavingsPercent)}%` }}
                />
              </div>
            </div>

            {/* Individual Goal Milestone Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {savingsGoals.map((goal) => {
                const pct = Math.min(100, (goal.currentAmount / (goal.targetAmount || 1)) * 100);
                const Icon = getGoalIcon(goal.icon, goal.category);
                return (
                  <div
                    key={goal.id}
                    onClick={() => onNavigateTab('savings')}
                    className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/60 transition-all cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="p-2 rounded-lg shrink-0"
                          style={{ backgroundColor: `${goal.color}25`, color: goal.color }}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                            {goal.title}
                          </h5>
                          <span className="text-[10px] text-slate-400">{goal.category}</span>
                        </div>
                      </div>
                      <span className="text-xs font-bold font-mono text-white shrink-0">
                        {pct.toFixed(0)}%
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden my-2">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: goal.color }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono text-slate-200">
                        {formatCurrency(goal.currentAmount, overallBudget.currencySymbol)}
                      </span>
                      <span className="text-slate-500 font-mono">
                        target {formatCurrency(goal.targetAmount, overallBudget.currencySymbol)}
                      </span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] text-slate-500">
                      <span>+{formatCurrency(goal.monthlyContribution, overallBudget.currencySymbol)}/mo</span>
                      <span>Due: {goal.targetDate}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'recent-transactions':
        return (
          <div className="divide-y divide-slate-800/80">
            {recentTransactions.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-slate-400">No transactions recorded yet this month.</p>
                <button
                  onClick={onOpenAddModal}
                  className="mt-3 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow transition-all"
                >
                  Log First Transaction
                </button>
              </div>
            ) : (
              recentTransactions.map((tx, txIdx) => (
                <div
                  key={`${tx.id}-${txIdx}`}
                  onClick={() => onEditTransaction(tx)}
                  className="flex items-center justify-between py-3 hover:bg-slate-800/50 px-2 rounded-xl transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon category={tx.category} size={16} showBg />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                          {tx.merchant || tx.category}
                        </span>
                        {tx.isBankSynced && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                            Bank Synced
                          </span>
                        )}
                        {tx.receiptItems && tx.receiptItems.length > 0 && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30">
                            Receipt ({tx.receiptItems.length})
                          </span>
                        )}
                        {tx.isRecurring && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-0.5">
                            <Repeat className="h-2.5 w-2.5 text-indigo-400" />
                            {getFrequencyLabel(tx.recurrence?.frequency || 'monthly', tx.recurrence?.dayOfMonth)}
                          </span>
                        )}
                        {tx.isAutoGenerated && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                            ⚡ Auto
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                        <span>{tx.date}</span>
                        <span>•</span>
                        <span>{tx.paymentMethod}</span>
                        {tx.notes && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[140px] text-slate-500 italic">"{tx.notes}"</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-3">
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        tx.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {tx.type === 'income'
                        ? `+${formatCurrency(tx.amount, overallBudget.currencySymbol)}`
                        : formatCurrency(-Math.abs(tx.amount), overallBudget.currencySymbol)}
                    </span>
                    <div className="text-[10px] text-slate-500 capitalize truncate max-w-[120px]">{tx.account}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        );

      case 'top-categories':
        return (
          <div className="space-y-3.5">
            {sortedCategories.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No expense entries this month yet.</p>
            ) : (
              sortedCategories.map(([catName, amount]) => {
                const percentOfExpenses = summary.expenses > 0 ? (amount / summary.expenses) * 100 : 0;
                const catBudget = categoryBudgets.find((b) => b.category === catName);
                const percentOfBudget = catBudget ? (amount / catBudget.monthlyLimit) * 100 : null;

                return (
                  <div key={catName} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <CategoryIcon category={catName} size={15} showBg />
                        <span className="font-semibold text-slate-200">{catName}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-white font-mono">
                          {formatCurrency(amount, overallBudget.currencySymbol)}
                        </span>
                        <span className="text-slate-400 ml-1.5 text-[11px]">
                          ({percentOfExpenses.toFixed(0)}%)
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${Math.min(100, percentOfExpenses)}%` }}
                      />
                    </div>

                    {catBudget && (
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>
                          Limit: {formatCurrency(catBudget.monthlyLimit, overallBudget.currencySymbol)}
                        </span>
                        <span
                          className={
                            percentOfBudget && percentOfBudget >= 100
                              ? 'text-rose-400 font-bold'
                              : percentOfBudget && percentOfBudget >= catBudget.alertThresholdPercent
                              ? 'text-amber-400 font-bold'
                              : 'text-slate-400'
                          }
                        >
                          {percentOfBudget ? `${percentOfBudget.toFixed(0)}% limit used` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        );

      default:
        return null;
    }
  };

  // Render header action buttons for each widget
  const renderWidgetHeaderActions = (id: DashboardWidgetId) => {
    switch (id) {
      case 'budget-status':
        return (
          <button
            onClick={() => onNavigateTab('budgets')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition-colors"
          >
            <Sliders className="h-3 w-3 text-emerald-400" />
            <span>Configure Limits</span>
          </button>
        );
      case 'savings-progress':
        return (
          <button
            onClick={() => onNavigateTab('savings')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition-colors"
          >
            <Target className="h-3 w-3 text-emerald-400" />
            <span>Manage Goals</span>
          </button>
        );
      case 'recent-transactions':
        return (
          <button
            onClick={() => onNavigateTab('transactions')}
            className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            <span>View Full History</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        );
      case 'top-categories':
        return (
          <button
            onClick={() => onNavigateTab('budgets')}
            className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            All Budgets
          </button>
        );
      default:
        return null;
    }
  };

  // Render badge/status for widget title
  const renderWidgetHeaderBadge = (id: DashboardWidgetId) => {
    switch (id) {
      case 'budget-status':
        return isBudgetExceeded ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40 font-mono">
            OVER BUDGET
          </span>
        ) : isBudgetWarning ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40 font-mono">
            ALERT TRIGGERED
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-mono">
            ON TARGET
          </span>
        );
      case 'savings-progress':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
            {overallSavingsPercent.toFixed(1)}% Reached
          </span>
        );
      case 'recent-transactions':
        return (
          <span className="text-[11px] text-slate-400 font-normal">
            ({recentTransactions.length} latest)
          </span>
        );
      case 'top-categories':
        return (
          <span className="text-[11px] text-slate-400 font-normal">
            ({sortedCategories.length} categories)
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5">
      {/* Draggable Widgets Section Header Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Dashboard Panels
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-emerald-400 font-mono border border-slate-700">
                {visibleCount}/{totalCount} Active
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Drag handles to reorder cards or toggle visibility of Budget Status, Savings Progress, and Recent Transactions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={onToggleCustomizer}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border shadow-sm transition-all active:scale-95 ${
              showCustomizer
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-emerald-400" />
            <span>{showCustomizer ? 'Close Customizer' : 'Customize Widgets'}</span>
          </button>

          {visibleCount < totalCount && (
            <button
              type="button"
              onClick={handleShowAllWidgets}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-all active:scale-95"
              title="Restore all hidden widgets"
            >
              <RotateCcw className="h-3 w-3 text-indigo-400" />
              <span>Restore All</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Customizer Tray */}
      {showCustomizer && (
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-700 shadow-xl space-y-4 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-emerald-400" />
                Customize Dashboard Widgets
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Toggle switches to show or hide panels, or use arrow buttons to adjust card display order.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetLayout}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                title="Reset order and visibility"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                <span>Reset to Default</span>
              </button>
              <button
                type="button"
                onClick={onToggleCustomizer}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DASHBOARD_WIDGET_DEFS.map((def) => {
              const isVisible = widgetVisibility[def.id];
              const orderIndex = widgetOrder.indexOf(def.id);
              const DefIcon = def.icon;

              return (
                <div
                  key={def.id}
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition-all ${
                    isVisible
                      ? 'bg-slate-950/80 border-slate-700/80'
                      : 'bg-slate-950/40 border-slate-800/50 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    {/* Reorder Up/Down arrows in customizer */}
                    <div className="flex flex-col items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveWidget(def.id, 'up')}
                        disabled={orderIndex === 0}
                        className="p-1 rounded hover:bg-slate-800 disabled:opacity-20 text-slate-400 hover:text-white transition-colors"
                        title="Move up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveWidget(def.id, 'down')}
                        disabled={orderIndex === widgetOrder.length - 1}
                        className="p-1 rounded hover:bg-slate-800 disabled:opacity-20 text-slate-400 hover:text-white transition-colors"
                        title="Move down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-800 text-slate-200 shrink-0">
                      <DefIcon className="h-4 w-4 text-emerald-400" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">{def.title}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                            isVisible
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isVisible ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{def.description}</p>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isVisible}
                    onClick={() => handleToggleWidget(def.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      isVisible ? 'bg-emerald-500' : 'bg-slate-800'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        isVisible ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Render All Visible Draggable Widgets */}
      {visibleCount === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-700 p-12 text-center animate-in fade-in">
          <div className="h-12 w-12 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <LayoutGrid className="h-6 w-6 text-emerald-400" />
          </div>
          <h3 className="text-sm font-bold text-white">All Dashboard Panels Are Currently Hidden</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            You've hidden 'Budget Status', 'Savings Progress', 'Recent Transactions', and 'Top Categories'. Toggle them back on anytime.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleShowAllWidgets}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
            >
              Restore All Panels
            </button>
            <button
              type="button"
              onClick={onToggleCustomizer}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all"
            >
              Open Customizer
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleWidgets.map((widgetId, index) => {
            const def = DASHBOARD_WIDGET_DEFS.find((d) => d.id === widgetId);
            if (!def) return null;

            const isDraggingThis = draggedWidgetId === widgetId;
            const isDragOverThis = dragOverWidgetId === widgetId && draggedWidgetId !== widgetId;
            const isFirst = index === 0;
            const isLast = index === visibleWidgets.length - 1;
            const DefIcon = def.icon;

            return (
              <div
                key={widgetId}
                draggable
                onDragStart={(e) => handleDragStart(e, widgetId)}
                onDragOver={(e) => handleDragOver(e, widgetId)}
                onDragLeave={(e) => handleDragLeave(e, widgetId)}
                onDrop={(e) => handleDrop(e, widgetId)}
                onDragEnd={handleDragEnd}
                className={`relative rounded-2xl bg-slate-900 border p-6 shadow-sm transition-all duration-200 ${
                  isDraggingThis
                    ? 'opacity-40 border-emerald-500/50 scale-[0.99] ring-2 ring-emerald-500/30'
                    : isDragOverThis
                    ? 'border-emerald-400 ring-2 ring-emerald-400/40 bg-slate-900/90 shadow-lg shadow-emerald-500/10'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Visual Drop Target Indicator Bar */}
                {isDragOverThis && (
                  <div className="absolute -top-3 left-4 right-4 h-1.5 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/80 animate-pulse pointer-events-none" />
                )}

                {/* Widget Card Header with Tactile Drag Handle & Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-800/80">
                  <div className="flex items-center gap-2.5">
                    {/* Tactile Drag Handle */}
                    <div
                      className="cursor-grab active:cursor-grabbing p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors select-none"
                      title="Drag to reorder card"
                    >
                      <GripVertical className="h-4 w-4" />
                    </div>

                    <div className="p-2 rounded-xl bg-slate-800 text-slate-200">
                      <DefIcon className="h-4 w-4 text-emerald-400" />
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-bold text-white">{def.title}</h4>
                        {renderWidgetHeaderBadge(widgetId)}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{def.description}</p>
                    </div>
                  </div>

                  {/* Header Actions and Reordering Controls */}
                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    {renderWidgetHeaderActions(widgetId)}

                    <div className="h-4 w-px bg-slate-800 mx-1 hidden sm:block" />

                    {/* Move Up Button */}
                    <button
                      type="button"
                      onClick={() => handleMoveWidget(widgetId, 'up')}
                      disabled={isFirst}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition-colors cursor-pointer"
                      title="Move panel up"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>

                    {/* Move Down Button */}
                    <button
                      type="button"
                      onClick={() => handleMoveWidget(widgetId, 'down')}
                      disabled={isLast}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition-colors cursor-pointer"
                      title="Move panel down"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>

                    {/* Hide Button */}
                    <button
                      type="button"
                      onClick={() => handleHideWidgetWithToast(widgetId, def.title)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Hide this panel"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Widget Body Content */}
                <div>{renderWidgetContent(widgetId)}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Undo Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 p-3.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl text-xs text-white animate-in slide-in-from-bottom-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage.text}</span>
          {toastMessage.undoId && (
            <button
              type="button"
              onClick={() => {
                handleToggleWidget(toastMessage.undoId!);
                setToastMessage(null);
              }}
              className="px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 font-bold text-[11px] transition-colors cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
