import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  Target,
  Sparkles,
  TrendingUp,
  Calendar,
  DollarSign,
  Plus,
  ShieldCheck,
  Plane,
  Car,
  Home,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Clock,
  ArrowRight,
  PiggyBank,
  Percent,
} from 'lucide-react';
import { SavingsGoal, Transaction, OverallBudgetSettings } from '../types';
import { formatCurrency, calculateGoalProjection, calculateMonthlySummary, getCategorySpending } from '../utils/finance';
import { useTranslation } from '../i18n';

interface SavingsProjectionsViewProps {
  goals: SavingsGoal[];
  onAddGoal: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (id: string) => void;
  transactions: Transaction[];
  overallBudget: OverallBudgetSettings;
  currencySymbol: string;
}

export const SavingsProjectionsView: React.FC<SavingsProjectionsViewProps> = ({
  goals,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  transactions,
  overallBudget,
  currencySymbol,
}) => {
  const { t, isBn } = useTranslation();
  const [selectedGoalId, setSelectedGoalId] = useState<string>(goals[0]?.id || '');
  const [showAddGoalModal, setShowAddGoalModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState('200');

  // AI Advisor state
  const [isConsultingAI, setIsConsultingAI] = useState(false);
  const [aiAdvice, setAiAdvice] = useState<any | null>(null);

  // New goal form state
  const [newTitle, setNewTitle] = useState('');
  const [newTargetAmount, setNewTargetAmount] = useState('5000');
  const [newCurrentAmount, setNewCurrentAmount] = useState('500');
  const [newTargetDate, setNewTargetDate] = useState('2027-06-30');
  const [newMonthlyContribution, setNewMonthlyContribution] = useState('300');
  const [newReturnRate, setNewReturnRate] = useState(4.5);
  const [newCategory, setNewCategory] = useState<SavingsGoal['category']>('Emergency Fund');

  const selectedGoal = goals.find((g) => g.id === selectedGoalId) || goals[0];

  // Dynamic simulation overrides for the selected goal
  const [simulatedContribution, setSimulatedContribution] = useState<number>(
    selectedGoal?.monthlyContribution || 300
  );
  const [simulatedReturnRate, setSimulatedReturnRate] = useState<number>(
    selectedGoal?.expectedReturnRate || 4.5
  );

  useEffect(() => {
    if (selectedGoal) {
      setSimulatedContribution(selectedGoal.monthlyContribution);
      setSimulatedReturnRate(selectedGoal.expectedReturnRate);
    }
  }, [selectedGoalId, goals]);

  // Compute projection with current simulation parameters
  const projection = selectedGoal
    ? calculateGoalProjection(
        {
          ...selectedGoal,
          monthlyContribution: simulatedContribution,
          expectedReturnRate: simulatedReturnRate,
        },
        24
      )
    : null;

  // Handle deposit funds into goal
  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(depositAmount);
    if (!selectedGoal || isNaN(val) || val <= 0) return;

    const newAmount = selectedGoal.currentAmount + val;
    onUpdateGoal({
      ...selectedGoal,
      currentAmount: newAmount,
    });

    // Confetti celebration if goal reached or big milestone
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
    });

    setShowDepositModal(false);
    setDepositAmount('200');
  };

  // Add new savings goal
  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(newTargetAmount);
    const current = parseFloat(newCurrentAmount) || 0;
    const monthly = parseFloat(newMonthlyContribution) || 100;
    if (isNaN(target) || target <= 0) return;

    const newGoal: SavingsGoal = {
      id: `goal_${Date.now()}`,
      title: newTitle || 'New Financial Target',
      targetAmount: target,
      currentAmount: current,
      targetDate: newTargetDate,
      monthlyContribution: monthly,
      expectedReturnRate: newReturnRate,
      category: newCategory,
      color: '#10B981',
      icon: 'Target',
    };

    onAddGoal(newGoal);
    setSelectedGoalId(newGoal.id);
    setShowAddGoalModal(false);
    setNewTitle('');
  };

  // Consult Gemini AI Advisor
  const handleConsultAIAdvisor = async () => {
    setIsConsultingAI(true);
    const summary = calculateMonthlySummary(transactions, overallBudget.monthlyLimit);
    const categorySpending = getCategorySpending(transactions);

    try {
      const res = await fetch('/api/savings-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyIncome: summary.income,
          monthlyExpenses: summary.expenses,
          categoriesBreakdown: categorySpending,
          goals,
          currentMonthBudget: overallBudget.monthlyLimit,
        }),
      });

      const json = await res.json();
      if (json.advice) {
        setAiAdvice(json.advice);
      }
    } catch (err) {
      console.error('Advisor error:', err);
    } finally {
      setIsConsultingAI(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                {t('savingsPageTitle')}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">
                  Compound Growth Simulator
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('savingsPageDesc')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleConsultAIAdvisor}
            disabled={isConsultingAI}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isConsultingAI ? (isBn ? 'বিশ্লেষণ হচ্ছে...' : 'Analyzing Finances...') : t('aiSavingsCoach')}</span>
          </button>

          <button
            onClick={() => setShowAddGoalModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 transition-all"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>{t('newGoal')}</span>
          </button>
        </div>
      </div>

      {/* AI Financial Coach Recommendations Banner */}
      {aiAdvice && (
        <div className="rounded-2xl bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/40 p-6 shadow-xl space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">AI Financial Coach Assessment</h3>
                <span className="text-xs text-emerald-300">
                  Status: <strong>{aiAdvice.status}</strong> • Financial Health Score:{' '}
                  <strong className="text-emerald-400 font-mono">{aiAdvice.healthScore}/100</strong>
                </span>
              </div>
            </div>
            <button
              onClick={() => setAiAdvice(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed italic">
            "{aiAdvice.keyObservation}"
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {aiAdvice.actionableRecommendations?.map((rec: string, i: number) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 flex items-start gap-2"
              >
                <Lightbulb className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{rec}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Goals Horizontal Carousel Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {goals.map((g) => {
          const percent = Math.min(100, (g.currentAmount / (g.targetAmount || 1)) * 100);
          const isSelected = selectedGoal?.id === g.id;

          return (
            <div
              key={g.id}
              onClick={() => setSelectedGoalId(g.id)}
              className={`rounded-2xl p-5 border cursor-pointer transition-all ${
                isSelected
                  ? 'bg-slate-900 border-amber-500 ring-1 ring-amber-500 shadow-lg shadow-amber-500/10'
                  : 'bg-slate-900/70 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400">
                    <Target className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white truncate max-w-[150px]">
                      {g.title}
                    </h4>
                    <span className="text-[10px] text-slate-400">{g.category}</span>
                  </div>
                </div>

                <span className="text-xs font-mono font-bold text-amber-400">
                  {percent.toFixed(0)}%
                </span>
              </div>

              {/* Progress and amount */}
              <div className="mt-4">
                <div className="flex items-baseline justify-between text-xs mb-1.5">
                  <span className="font-extrabold text-white font-mono">
                    {formatCurrency(g.currentAmount, currencySymbol)}
                  </span>
                  <span className="text-slate-400">
                    of {formatCurrency(g.targetAmount, currencySymbol)}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span>Target: {new Date(g.targetDate).toLocaleDateString('default', { month: 'short', year: 'numeric' })}</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  +{formatCurrency(g.monthlyContribution, currencySymbol)}/mo
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Projection Simulator for the Selected Goal */}
      {selectedGoal && projection && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-sm space-y-6">
          {/* Goal Header & Quick Deposit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Projection Timeline Simulator
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300">
                  {selectedGoal.category}
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-white mt-1">{selectedGoal.title}</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Current: <strong className="text-white font-mono">{formatCurrency(selectedGoal.currentAmount, currencySymbol)}</strong> • Target:{' '}
                <strong className="text-emerald-400 font-mono">{formatCurrency(selectedGoal.targetAmount, currencySymbol)}</strong>
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                onClick={() => setShowDepositModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <PiggyBank className="h-4 w-4" />
                <span>Deposit to Goal</span>
              </button>
            </div>
          </div>

          {/* Key Simulation Output Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Projected Finish Date
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-white font-mono">
                  {new Date(projection.projectedFinishDate).toLocaleDateString('default', {
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <p className="text-[11px] text-emerald-400 mt-1 font-semibold">
                In approximately {projection.monthsToReachGoal} months
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Required Monthly Allocation
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-amber-400 font-mono">
                  {formatCurrency(projection.monthlyRequiredForTargetDate, currencySymbol)}
                </span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                To reach target by {new Date(selectedGoal.targetDate).toLocaleDateString('default', { month: 'short', year: 'numeric' })}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Compounded Growth Yield
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-emerald-400 font-mono">
                  +{formatCurrency(projection.totalInterestEarned, currencySymbol)}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Estimated earnings at {simulatedReturnRate}% annual APY
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Pace Assessment
              </span>
              <div className="mt-1">
                {simulatedContribution >= projection.monthlyRequiredForTargetDate ? (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Ahead of Target
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-400">
                    <Clock className="h-4 w-4" /> Behind Target
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {simulatedContribution >= projection.monthlyRequiredForTargetDate
                  ? 'Your monthly savings pace ensures goal completion early.'
                  : `Increase by ${formatCurrency(
                      projection.monthlyRequiredForTargetDate - simulatedContribution,
                      currencySymbol
                    )}/mo to stay on target.`}
              </p>
            </div>
          </div>

          {/* Interactive Simulation Sliders */}
          <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Interactive Scenario Modeling
            </h4>

            {/* Slider 1: Monthly Contribution */}
            <div>
              <div className="flex justify-between items-center mb-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Monthly Savings Contribution
                </span>
                <span className="font-mono font-black text-emerald-400 text-sm">
                  {formatCurrency(simulatedContribution, currencySymbol)} / month
                </span>
              </div>
              <input
                type="range"
                min="50"
                max="2000"
                step="25"
                value={simulatedContribution}
                onChange={(e) => setSimulatedContribution(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>$50/mo</span>
                <span>$500/mo</span>
                <span>$1,000/mo</span>
                <span>$2,000/mo</span>
              </div>
            </div>

            {/* Slider 2: Annual Return Rate */}
            <div>
              <div className="flex justify-between items-center mb-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Expected Annual Compound Return (APY)
                </span>
                <span className="font-mono font-black text-amber-400 text-sm">
                  {simulatedReturnRate}% APY
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="12"
                step="0.5"
                value={simulatedReturnRate}
                onChange={(e) => setSimulatedReturnRate(parseFloat(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>0% (Cash mattress)</span>
                <span>4.5% (High Yield Savings)</span>
                <span>7.5% (Balanced Portfolio)</span>
                <span>12% (Aggressive Growth)</span>
              </div>
            </div>
          </div>

          {/* Visual Compound Projection Trajectory Chart */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
              24-Month Projected Growth Trajectory
            </h4>

            <div className="h-44 w-full flex items-end gap-1 sm:gap-2 pt-6 pb-2 px-2 rounded-xl bg-slate-950 border border-slate-800/80 overflow-x-auto">
              {projection.timeline.slice(0, 16).map((point, idx) => {
                const heightPercent = Math.min(
                  100,
                  (point.accumulatedWithInterest / (selectedGoal.targetAmount || 1)) * 100
                );
                const isMilestone = point.accumulatedWithInterest >= selectedGoal.targetAmount;

                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-[32px] group relative"
                  >
                    {/* Tooltip on hover */}
                    <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 border border-slate-700 px-2 py-1 rounded text-[10px] text-white font-mono whitespace-nowrap z-10 pointer-events-none shadow-lg">
                      {point.dateLabel}: {formatCurrency(point.accumulatedWithInterest, currencySymbol)}
                    </div>

                    <div
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        isMilestone
                          ? 'bg-gradient-to-t from-emerald-600 to-teal-400'
                          : 'bg-gradient-to-t from-slate-700 to-amber-500/80 group-hover:to-amber-400'
                      }`}
                      style={{ height: `${Math.max(8, heightPercent)}%` }}
                    />
                    <span className="text-[9px] text-slate-500 mt-1.5 truncate">
                      {point.dateLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Deposit Funds Modal */}
      {showDepositModal && selectedGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <PiggyBank className="h-5 w-5 text-emerald-400" />
              Deposit to {selectedGoal.title}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Add saved money or monthly bonus towards this goal.
            </p>

            <form onSubmit={handleDeposit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Deposit Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="10"
                  min="1"
                  required
                  autoFocus
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-lg font-black text-emerald-400 font-mono focus:border-emerald-500 outline-none"
                />
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex gap-1.5">
                {[50, 100, 250, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDepositAmount(preset.toString())}
                    className="flex-1 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 font-mono hover:bg-slate-700"
                  >
                    +${preset}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDepositModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95"
                >
                  Confirm Deposit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Savings Goal Modal */}
      {showAddGoalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-3">Create New Savings Target</h3>

            <form onSubmit={handleCreateGoal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Goal Name *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Dream House Down Payment"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Target Amount ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="50"
                    min="100"
                    required
                    value={newTargetAmount}
                    onChange={(e) => setNewTargetAmount(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white font-mono focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Initial Saved Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="50"
                    min="0"
                    value={newCurrentAmount}
                    onChange={(e) => setNewCurrentAmount(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white font-mono focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Target Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newTargetDate}
                    onChange={(e) => setNewTargetDate(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Planned Monthly Contribution
                  </label>
                  <input
                    type="number"
                    step="25"
                    min="10"
                    value={newMonthlyContribution}
                    onChange={(e) => setNewMonthlyContribution(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white font-mono focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-emerald-500 outline-none"
                >
                  <option value="Emergency Fund">Emergency Fund</option>
                  <option value="Vacation">Vacation / Travel</option>
                  <option value="Home / Property">Home / Real Estate</option>
                  <option value="Vehicle">Vehicle / Car</option>
                  <option value="Retirement">Retirement Boost</option>
                  <option value="Gadget">Tech & Gadgets</option>
                  <option value="Custom">Custom Target</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddGoalModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20"
                >
                  Create Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
