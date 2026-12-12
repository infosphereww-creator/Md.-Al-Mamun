import React, { useState } from 'react';
import {
  Bell,
  Sliders,
  AlertTriangle,
  CheckCircle,
  Plus,
  Trash2,
  DollarSign,
  ShieldCheck,
  Zap,
  Info,
  Calendar,
  Volume2,
  FolderTree,
} from 'lucide-react';
import { CategoryBudget, OverallBudgetSettings, SpendingAlert, Transaction, DEFAULT_CATEGORIES } from '../types';
import { formatCurrency, calculateMonthlySummary, getCategorySpending } from '../utils/finance';
import { CategoryIcon } from './CategoryIcon';
import { useTranslation } from '../i18n';

interface BudgetAlertsViewProps {
  overallBudget: OverallBudgetSettings;
  onUpdateOverallBudget: (settings: OverallBudgetSettings) => void;
  categoryBudgets: CategoryBudget[];
  onUpdateCategoryBudget: (updated: CategoryBudget) => void;
  onAddCategoryBudget: (newBudget: CategoryBudget) => void;
  onDeleteCategoryBudget: (id: string) => void;
  transactions: Transaction[];
  alerts: SpendingAlert[];
  onDismissAlert: (id: string) => void;
  onClearAllAlerts: () => void;
  onTriggerTestAlert: () => void;
  currencySymbol: string;
  onOpenCategoryManager?: () => void;
}

export const BudgetAlertsView: React.FC<BudgetAlertsViewProps> = ({
  overallBudget,
  onUpdateOverallBudget,
  categoryBudgets,
  onUpdateCategoryBudget,
  onAddCategoryBudget,
  onDeleteCategoryBudget,
  transactions,
  alerts,
  onDismissAlert,
  onClearAllAlerts,
  onTriggerTestAlert,
  currencySymbol,
  onOpenCategoryManager,
}) => {
  const { t } = useTranslation();
  const [isEditingOverall, setIsEditingOverall] = useState(false);
  const [overallLimitInput, setOverallLimitInput] = useState(overallBudget.monthlyLimit.toString());
  const [overallThresholdInput, setOverallThresholdInput] = useState(overallBudget.alertThresholdPercent);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);

  // New category budget state
  const [newCatName, setNewCatName] = useState('Entertainment');
  const [newCatLimit, setNewCatLimit] = useState('200');
  const [newCatThreshold, setNewCatThreshold] = useState(80);

  const summary = calculateMonthlySummary(transactions, overallBudget.monthlyLimit);
  const categorySpending = getCategorySpending(transactions);

  const handleSaveOverall = () => {
    const val = parseFloat(overallLimitInput);
    if (!isNaN(val) && val > 0) {
      onUpdateOverallBudget({
        ...overallBudget,
        monthlyLimit: val,
        alertThresholdPercent: overallThresholdInput,
      });
      setIsEditingOverall(false);
    }
  };

  const handleCreateCategoryBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(newCatLimit);
    if (isNaN(limit) || limit <= 0) return;

    onAddCategoryBudget({
      id: `b_${Date.now()}`,
      category: newCatName,
      monthlyLimit: limit,
      alertThresholdPercent: newCatThreshold,
      notifyOnAlert: true,
    });

    setShowAddCategoryModal(false);
    setNewCatLimit('200');
  };

  // Find categories that don't have a budget yet
  const availableCategoriesForBudget = DEFAULT_CATEGORIES.filter(
    (c) => c.type === 'expense' && !categoryBudgets.some((b) => b.category === c.name)
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Bell className="h-5 w-5 text-amber-400" />
            {t('budgetPageTitle')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t('budgetPageDesc')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenCategoryManager && (
            <button
              onClick={onOpenCategoryManager}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-indigo-300 border border-slate-700 transition-colors"
              title={t('categoriesSubCategories')}
            >
              <FolderTree className="h-3.5 w-3.5 text-indigo-400" />
              <span>{t('subCategories')}</span>
            </button>
          )}

          <button
            onClick={onTriggerTestAlert}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 border border-slate-700 transition-colors"
            title={t('testAlertDing')}
          >
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            <span>{t('testAlertDing')}</span>
          </button>

          <button
            onClick={() => setShowAddCategoryModal(true)}
            disabled={availableCategoriesForBudget.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>{t('addCategoryBudget')}</span>
          </button>
        </div>
      </div>

      {/* Primary Overall Monthly Budget & Threshold Card */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {t('masterMonthlyBudget')}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Active Cycle
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-black text-white font-mono">
                {formatCurrency(overallBudget.monthlyLimit, currencySymbol)}
              </span>
              <span className="text-xs text-slate-400">/ calendar month</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isEditingOverall ? (
              <button
                onClick={() => {
                  setOverallLimitInput(overallBudget.monthlyLimit.toString());
                  setOverallThresholdInput(overallBudget.alertThresholdPercent);
                  setIsEditingOverall(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700 transition-colors"
              >
                <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                Customize Limits & Alert %
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveOverall}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all"
                >
                  Save Settings
                </button>
                <button
                  onClick={() => setIsEditingOverall(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Overall Limit & Threshold Editor Section */}
        {isEditingOverall && (
          <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4 animate-in fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Overall Monthly Spending Cap ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="50"
                  min="100"
                  value={overallLimitInput}
                  onChange={(e) => setOverallLimitInput(e.target.value)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-sm text-white font-mono focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Warning Alert Trigger Threshold
                  </label>
                  <span className="text-xs font-extrabold text-amber-400 font-mono">
                    {overallThresholdInput}% of budget
                  </span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="5"
                  value={overallThresholdInput}
                  onChange={(e) => setOverallThresholdInput(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                  <span>50% (Early warning)</span>
                  <span>75% (Standard)</span>
                  <span>90% (Strict)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Real-time Status Gauge & Allowance Indicator */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Current Month Consumption
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-extrabold text-white font-mono">
                {formatCurrency(summary.expenses, currencySymbol)}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                ({((summary.expenses / overallBudget.monthlyLimit) * 100).toFixed(1)}%)
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  (summary.expenses / overallBudget.monthlyLimit) * 100 >= 100
                    ? 'bg-rose-500'
                    : (summary.expenses / overallBudget.monthlyLimit) * 100 >= overallBudget.alertThresholdPercent
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{
                  width: `${Math.min(100, (summary.expenses / overallBudget.monthlyLimit) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Alert Trigger Point
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-extrabold text-amber-400 font-mono">
                {formatCurrency(
                  (overallBudget.monthlyLimit * overallBudget.alertThresholdPercent) / 100,
                  currencySymbol
                )}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                at {overallBudget.alertThresholdPercent}%
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {summary.expenses >= (overallBudget.monthlyLimit * overallBudget.alertThresholdPercent) / 100
                ? '⚠️ You have reached or passed the alert threshold!'
                : `Safe buffer of ${formatCurrency(
                    (overallBudget.monthlyLimit * overallBudget.alertThresholdPercent) / 100 - summary.expenses,
                    currencySymbol
                  )} remaining until alert fires.`}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Remaining Daily Safe Allowance
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-extrabold text-emerald-400 font-mono">
                {formatCurrency(summary.dailyAllowanceRemaining, currencySymbol)}
              </span>
              <span className="text-xs text-slate-400">/ day</span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Across the next <strong className="text-white font-mono">{summary.daysRemainingInMonth} days</strong> to stay strictly under budget.
            </p>
          </div>
        </div>
      </div>

      {/* Category Budgets Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span>Category Spending Limits & Custom Alerts</span>
            <span className="text-xs text-slate-400 font-normal">
              ({categoryBudgets.length} monitored categories)
            </span>
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoryBudgets.map((budget) => {
            const spent = categorySpending[budget.category] || 0;
            const percentUsed = (spent / (budget.monthlyLimit || 1)) * 100;
            const isExceeded = percentUsed >= 100;
            const isWarning = percentUsed >= budget.alertThresholdPercent && !isExceeded;

            return (
              <div
                key={budget.id}
                className={`rounded-2xl p-5 border transition-all ${
                  isExceeded
                    ? 'bg-rose-950/20 border-rose-800/70 shadow-sm'
                    : isWarning
                    ? 'bg-amber-950/20 border-amber-800/70 shadow-sm'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                {/* Category Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CategoryIcon category={budget.category} size={18} showBg />
                    <div>
                      <h4 className="font-bold text-white text-sm">{budget.category}</h4>
                      <span className="text-[10px] text-slate-400">
                        Alert at {budget.alertThresholdPercent}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {isExceeded ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        OVER LIMIT
                      </span>
                    ) : isWarning ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        ALERT TRIGGERED
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        OK
                      </span>
                    )}
                    <button
                      onClick={() => onDeleteCategoryBudget(budget.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                      title="Remove budget tracking"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Amount Spend vs Limit */}
                <div className="mt-4 flex items-baseline justify-between">
                  <div>
                    <span className="text-xl font-extrabold text-white font-mono">
                      {formatCurrency(spent, currencySymbol)}
                    </span>
                    <span className="text-xs text-slate-400 ml-1">
                      of {formatCurrency(budget.monthlyLimit, currencySymbol)}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-mono font-bold ${
                      isExceeded ? 'text-rose-400' : isWarning ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {percentUsed.toFixed(0)}%
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mt-2 h-2.5 w-full rounded-full bg-slate-950 overflow-hidden relative">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isExceeded
                        ? 'bg-rose-500'
                        : isWarning
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, percentUsed)}%` }}
                  />
                </div>

                {/* Custom Threshold Adjuster Slider */}
                <div className="mt-4 pt-3 border-t border-slate-800/60 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Alert Threshold:</span>
                    <span className="font-mono font-bold text-amber-400">
                      {budget.alertThresholdPercent}% ({formatCurrency((budget.monthlyLimit * budget.alertThresholdPercent) / 100, currencySymbol)})
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="95"
                    step="5"
                    value={budget.alertThresholdPercent}
                    onChange={(e) =>
                      onUpdateCategoryBudget({
                        ...budget,
                        alertThresholdPercent: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />

                  {/* Monthly Limit Quick Editor */}
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <span className="text-slate-400">Change Limit:</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          onUpdateCategoryBudget({
                            ...budget,
                            monthlyLimit: Math.max(50, budget.monthlyLimit - 50),
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[10px]"
                      >
                        -50
                      </button>
                      <button
                        onClick={() =>
                          onUpdateCategoryBudget({
                            ...budget,
                            monthlyLimit: budget.monthlyLimit + 50,
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[10px]"
                      >
                        +50
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Spending Alerts Notification Log */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Triggered Spending Alerts History</h3>
          </div>
          {alerts.length > 0 && (
            <button
              onClick={onClearAllAlerts}
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Clear All
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {alerts.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle className="h-8 w-8 text-emerald-400 mx-auto mb-2 opacity-80" />
              <p className="text-xs font-semibold text-slate-300">
                All spending limits are within safe boundaries!
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Alerts trigger automatically when any expense reaches your configured threshold.
              </p>
            </div>
          ) : (
            alerts.map((al) => (
              <div
                key={al.id}
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                  al.type === 'danger'
                    ? 'bg-rose-950/30 border-rose-800/60 text-rose-200'
                    : al.type === 'warning'
                    ? 'bg-amber-950/30 border-amber-800/60 text-amber-200'
                    : 'bg-blue-950/30 border-blue-800/60 text-blue-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{al.title}</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(al.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">{al.message}</p>
                </div>
                <button
                  onClick={() => onDismissAlert(al.id)}
                  className="text-slate-400 hover:text-white text-[10px] uppercase font-mono px-2 py-1 rounded hover:bg-slate-800 shrink-0"
                >
                  Dismiss
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Category Budget Modal */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-3">Add Category Monthly Budget</h3>
            <form onSubmit={handleCreateCategoryBudget} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Category
                </label>
                <select
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                >
                  {availableCategoriesForBudget.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Monthly Limit ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="10"
                  min="10"
                  required
                  value={newCatLimit}
                  onChange={(e) => setNewCatLimit(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white font-mono focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-400">
                    Alert Threshold
                  </label>
                  <span className="text-xs font-bold text-amber-400 font-mono">
                    {newCatThreshold}%
                  </span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="5"
                  value={newCatThreshold}
                  onChange={(e) => setNewCatThreshold(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-400"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-md shadow-emerald-500/20"
                >
                  Save Category Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
