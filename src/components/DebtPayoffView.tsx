import React, { useState, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  CreditCard,
  Car,
  GraduationCap,
  Home,
  HeartPulse,
  Landmark,
  Wallet,
  Plus,
  Flame,
  Snowflake,
  Calendar,
  TrendingDown,
  DollarSign,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Percent,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  DebtAccount,
  DebtCategory,
  PayoffStrategy,
  BankAccount,
} from '../types';
import { formatCurrency } from '../utils/finance';
import {
  simulateDebtPayoff,
  compareStrategies,
  sortDebtsByStrategy,
  DEBT_CATEGORY_LABELS,
} from '../utils/debt';
import { useTranslation } from '../i18n';

interface DebtPayoffViewProps {
  debts: DebtAccount[];
  onAddDebt: (debt: DebtAccount) => void;
  onUpdateDebt: (debt: DebtAccount) => void;
  onDeleteDebt: (id: string) => void;
  onRecordPayment: (params: {
    debtId: string;
    amount: number;
    date: string;
    sourceAccountId?: string;
    logTransaction: boolean;
    notes?: string;
  }) => void;
  bankAccounts: BankAccount[];
  currencySymbol: string;
}

const getDebtCategoryIcon = (category: DebtCategory) => {
  switch (category) {
    case 'credit_card':
      return CreditCard;
    case 'auto_loan':
      return Car;
    case 'student_loan':
      return GraduationCap;
    case 'mortgage':
      return Home;
    case 'medical':
      return HeartPulse;
    case 'personal_loan':
      return Landmark;
    default:
      return Wallet;
  }
};

export const DebtPayoffView: React.FC<DebtPayoffViewProps> = ({
  debts,
  onAddDebt,
  onUpdateDebt,
  onDeleteDebt,
  onRecordPayment,
  bankAccounts,
  currencySymbol,
}) => {
  const { t } = useTranslation();
  const [strategy, setStrategy] = useState<PayoffStrategy>('avalanche');
  const [extraPayment, setExtraPayment] = useState<number>(150);
  const [filterCategory, setFilterCategory] = useState<'all' | DebtCategory>('all');

  // Add / Edit Modal state
  const [showDebtModal, setShowDebtModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtAccount | null>(null);
  const [formName, setFormName] = useState('');
  const [formLender, setFormLender] = useState('');
  const [formCategory, setFormCategory] = useState<DebtCategory>('credit_card');
  const [formBalance, setFormBalance] = useState('');
  const [formOriginalBalance, setFormOriginalBalance] = useState('');
  const [formApr, setFormApr] = useState('19.99');
  const [formMinPayment, setFormMinPayment] = useState('50');
  const [formCreditLimit, setFormCreditLimit] = useState('');
  const [formDueDay, setFormDueDay] = useState('15');
  const [formNotes, setFormNotes] = useState('');

  // Record Payment Modal state
  const [payingDebt, setPayingDebt] = useState<DebtAccount | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentSourceAccountId, setPaymentSourceAccountId] = useState<string>(() => {
    const checking = bankAccounts.find((a) => a.accountType === 'checking');
    return checking?.id || bankAccounts[0]?.id || '';
  });
  const [logPaymentTransaction, setLogPaymentTransaction] = useState(true);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Syncable credit accounts from BankSyncView
  const creditCardsInBanks = useMemo(
    () => bankAccounts.filter((a) => a.accountType === 'credit' && Math.abs(a.balance) > 0),
    [bankAccounts]
  );

  // Simulation and comparison across all active debts
  const activeDebts = useMemo(() => debts.filter((d) => d.balance > 0.005), [debts]);
  const paidOffDebts = useMemo(() => debts.filter((d) => d.balance <= 0.005), [debts]);

  const simulation = useMemo(
    () => simulateDebtPayoff(debts, strategy, extraPayment),
    [debts, strategy, extraPayment]
  );

  const comparison = useMemo(
    () => compareStrategies(debts, extraPayment),
    [debts, extraPayment]
  );

  const sortedActiveDebts = useMemo(() => {
    const ordered = sortDebtsByStrategy(activeDebts, strategy);
    if (filterCategory === 'all') return ordered;
    return ordered.filter((d) => d.category === filterCategory);
  }, [activeDebts, strategy, filterCategory]);

  // Aggregate summary metrics
  const totalCurrentDebt = useMemo(
    () => activeDebts.reduce((sum, d) => sum + d.balance, 0),
    [activeDebts]
  );
  const totalOriginalDebt = useMemo(
    () => debts.reduce((sum, d) => sum + Math.max(d.originalBalance || d.balance, d.balance), 0),
    [debts]
  );
  const totalPaidPrincipal = Math.max(0, totalOriginalDebt - totalCurrentDebt);
  const overallPaidPercent =
    totalOriginalDebt > 0 ? Math.min(100, (totalPaidPrincipal / totalOriginalDebt) * 100) : 0;

  const weightedAvgApr = useMemo(() => {
    if (totalCurrentDebt <= 0) return 0;
    const weightedSum = activeDebts.reduce((sum, d) => sum + d.balance * d.apr, 0);
    return weightedSum / totalCurrentDebt;
  }, [activeDebts, totalCurrentDebt]);

  const milestoneById = useMemo(() => {
    const map = new Map<string, (typeof simulation.milestones)[number]>();
    simulation.milestones.forEach((m) => map.set(m.id, m));
    return map;
  }, [simulation.milestones]);

  const showToast = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 4500);
  };

  // Open Add Modal
  const handleOpenAddModal = () => {
    setEditingDebt(null);
    setFormName('');
    setFormLender('');
    setFormCategory('credit_card');
    setFormBalance('');
    setFormOriginalBalance('');
    setFormApr('21.99');
    setFormMinPayment('45');
    setFormCreditLimit('');
    setFormDueDay('15');
    setFormNotes('');
    setShowDebtModal(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (debt: DebtAccount) => {
    setEditingDebt(debt);
    setFormName(debt.name);
    setFormLender(debt.lender);
    setFormCategory(debt.category);
    setFormBalance(debt.balance.toString());
    setFormOriginalBalance((debt.originalBalance || debt.balance).toString());
    setFormApr(debt.apr.toString());
    setFormMinPayment(debt.minimumPayment.toString());
    setFormCreditLimit(debt.creditLimit ? debt.creditLimit.toString() : '');
    setFormDueDay(debt.dueDateDay ? debt.dueDateDay.toString() : '15');
    setFormNotes(debt.notes || '');
    setShowDebtModal(true);
  };

  // Save Debt Account (Add or Edit)
  const handleSaveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(formBalance);
    const origBal = parseFloat(formOriginalBalance);
    const apr = parseFloat(formApr);
    const minPmt = parseFloat(formMinPayment);
    const limit = parseFloat(formCreditLimit);
    const due = parseInt(formDueDay, 10);

    if (isNaN(bal) || bal < 0 || !formName.trim()) return;

    const cleanOrig = !isNaN(origBal) && origBal >= bal ? origBal : bal;
    const cleanApr = isNaN(apr) ? 0 : Math.max(0, apr);
    const cleanMin = isNaN(minPmt) ? 0 : Math.max(0, minPmt);

    if (editingDebt) {
      onUpdateDebt({
        ...editingDebt,
        name: formName.trim(),
        lender: formLender.trim() || 'Creditor',
        category: formCategory,
        balance: parseFloat(bal.toFixed(2)),
        originalBalance: parseFloat(cleanOrig.toFixed(2)),
        apr: parseFloat(cleanApr.toFixed(2)),
        minimumPayment: parseFloat(cleanMin.toFixed(2)),
        creditLimit: !isNaN(limit) && limit > 0 ? limit : undefined,
        dueDateDay: !isNaN(due) && due >= 1 && due <= 31 ? due : undefined,
        notes: formNotes.trim() || undefined,
      });
      showToast(`Updated ${formName.trim()}.`);
    } else {
      const newDebt: DebtAccount = {
        id: `debt_${Date.now()}`,
        name: formName.trim(),
        lender: formLender.trim() || 'Creditor',
        category: formCategory,
        balance: parseFloat(bal.toFixed(2)),
        originalBalance: parseFloat(cleanOrig.toFixed(2)),
        apr: parseFloat(cleanApr.toFixed(2)),
        minimumPayment: parseFloat(cleanMin.toFixed(2)),
        creditLimit: !isNaN(limit) && limit > 0 ? limit : undefined,
        dueDateDay: !isNaN(due) && due >= 1 && due <= 31 ? due : undefined,
        notes: formNotes.trim() || undefined,
        createdAt: Date.now(),
      };
      onAddDebt(newDebt);
      showToast(`Added ${newDebt.name} to your payoff plan.`);
    }

    setShowDebtModal(false);
  };

  // Open Record Payment Modal
  const handleOpenPayModal = (debt: DebtAccount) => {
    setPayingDebt(debt);
    const defaultAmt = Math.min(debt.balance, Math.max(debt.minimumPayment, debt.minimumPayment + extraPayment));
    setPaymentAmount(defaultAmt.toFixed(2));
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentNotes(`Payment toward ${debt.name}`);
  };

  // Submit Payment
  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) return;

    const appliedAmt = Math.min(payingDebt.balance, amt);
    const willPayOff = appliedAmt >= payingDebt.balance - 0.005;

    onRecordPayment({
      debtId: payingDebt.id,
      amount: parseFloat(appliedAmt.toFixed(2)),
      date: paymentDate,
      sourceAccountId: logPaymentTransaction ? paymentSourceAccountId : undefined,
      logTransaction: logPaymentTransaction,
      notes: paymentNotes.trim() || undefined,
    });

    if (willPayOff) {
      try {
        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.6 },
          colors: ['#10B981', '#3B82F6', '#F59E0B'],
        });
      } catch {
        // ignore confetti error
      }
      showToast(`Paid off ${payingDebt.name} completely.`);
    } else {
      showToast(`Recorded ${formatCurrency(appliedAmt, currencySymbol)} payment toward ${payingDebt.name}.`);
    }

    setPayingDebt(null);
  };

  // Sync credit card balances from connected bankAccounts
  const handleSyncLinkedCards = () => {
    let updatedCount = 0;
    creditCardsInBanks.forEach((cardAcc) => {
      const cardDebtAmount = parseFloat(Math.abs(cardAcc.balance).toFixed(2));
      const existing = debts.find(
        (d) => d.linkedBankAccountId === cardAcc.id || d.name === cardAcc.accountName
      );
      if (existing) {
        if (Math.abs(existing.balance - cardDebtAmount) > 0.01) {
          onUpdateDebt({
            ...existing,
            balance: cardDebtAmount,
            originalBalance: Math.max(existing.originalBalance, cardDebtAmount),
            linkedBankAccountId: cardAcc.id,
          });
          updatedCount++;
        }
      } else {
        onAddDebt({
          id: `debt_sync_${cardAcc.id}`,
          name: cardAcc.accountName,
          lender: cardAcc.institutionName,
          category: 'credit_card',
          balance: cardDebtAmount,
          originalBalance: cardDebtAmount,
          apr: 21.99,
          minimumPayment: Math.max(25, Math.round(cardDebtAmount * 0.03)),
          dueDateDay: 18,
          linkedBankAccountId: cardAcc.id,
          notes: 'Imported from connected Credit Card account',
          createdAt: Date.now(),
        });
        updatedCount++;
      }
    });

    if (updatedCount > 0) {
      showToast(`Synced ${updatedCount} credit card account${updatedCount > 1 ? 's' : ''} from Banks & Cash.`);
    } else {
      showToast('All linked credit cards are already up to date.');
    }
  };

  // Custom Tooltip for Recharts Trajectory Chart
  const CustomPayoffTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const pt = payload[0]?.payload;
    if (!pt) return null;

    return (
      <div className="bg-slate-900/95 border border-slate-700/80 p-3.5 rounded-xl shadow-2xl backdrop-blur-md min-w-[220px] text-xs space-y-1.5">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
          <span className="font-bold text-white">{pt.label}</span>
          <span className="font-mono text-[11px] text-slate-400">Month {pt.month}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">
            {strategy === 'avalanche' ? 'Avalanche' : 'Snowball'} Balance:
          </span>
          <span className="font-bold font-mono tabular-nums text-emerald-400">
            {formatCurrency(pt.remainingBalance, currencySymbol)}
          </span>
        </div>
        {extraPayment > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Minimum-Only Baseline:</span>
            <span className="font-mono tabular-nums text-slate-300">
              {formatCurrency(pt.baselineBalance, currencySymbol)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
          <span className="text-slate-400">Cumulative Interest:</span>
          <span className="font-mono tabular-nums text-rose-300 font-semibold">
            {formatCurrency(pt.cumulativeInterest, currencySymbol)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-14">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 shrink-0">
            <TrendingDown className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">{t('debtPageTitle')}</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t('debtPageDesc')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          {creditCardsInBanks.length > 0 && (
            <button
              type="button"
              onClick={handleSyncLinkedCards}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-cyan-400" />
              <span>{t('syncCreditCards')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t('addLoanOrCard')}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Debt Balance */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Total Remaining Debt</span>
            <DollarSign className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-white font-mono tabular-nums">
            {formatCurrency(totalCurrentDebt, currencySymbol)}
          </div>
          <div className="mt-2 text-xs text-slate-400 flex items-center justify-between">
            <span>{overallPaidPercent.toFixed(1)}% paid down</span>
            <span className="font-mono tabular-nums text-emerald-400">
              {activeDebts.length} active
            </span>
          </div>
        </div>

        {/* Weighted Average APR */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Weighted Avg APR</span>
            <Percent className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-amber-300 font-mono tabular-nums">
            {weightedAvgApr.toFixed(2)}%
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Highest rate:{' '}
            <span className="text-slate-200 font-mono tabular-nums">
              {activeDebts.length > 0
                ? `${Math.max(...activeDebts.map((d) => d.apr)).toFixed(2)}%`
                : '0.00%'}
            </span>
          </div>
        </div>

        {/* Monthly Payment Pool */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Monthly Payment Plan</span>
            <Calendar className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-white font-mono tabular-nums">
            {formatCurrency(simulation.totalMonthlyCommitment, currencySymbol)}
            <span className="text-xs font-normal text-slate-400">/mo</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            {formatCurrency(simulation.totalMinimumPayment, currencySymbol)} min +{' '}
            <span className="text-emerald-400 font-semibold">
              {formatCurrency(extraPayment, currencySymbol)} extra
            </span>
          </div>
        </div>

        {/* Projected Debt-Free Date */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Debt-Free Target</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-emerald-400 font-mono tabular-nums">
            {simulation.payoffDateLabel}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {simulation.monthsToPayoff} months ·{' '}
            <span className="text-rose-300 font-mono tabular-nums">
              {formatCurrency(simulation.totalInterestPaid, currencySymbol)}
            </span>{' '}
            interest
          </div>
        </div>
      </div>

      {/* Strategy Selector, Extra Payment Simulator & Payoff Chart */}
      {activeDebts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: Strategy & Extra Payment Controls (5 cols) */}
          <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Payoff Strategy & Simulator</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Choose how extra payments roll forward as each debt is eliminated
              </p>
            </div>

            {/* Strategy Segmented Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setStrategy('avalanche')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  strategy === 'avalanche'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Debt Avalanche</span>
              </button>

              <button
                type="button"
                onClick={() => setStrategy('snowball')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  strategy === 'snowball'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Snowflake className="h-3.5 w-3.5" />
                <span>Debt Snowball</span>
              </button>
            </div>

            {/* Strategy Explanation */}
            <div className="text-xs text-slate-300 leading-relaxed pb-4 border-b border-slate-800">
              {strategy === 'avalanche' ? (
                <span>
                  <strong className="text-amber-300">Debt Avalanche:</strong> Targets the highest interest rate (APR) account first to minimize total interest cost.
                </span>
              ) : (
                <span>
                  <strong className="text-cyan-300">Debt Snowball:</strong> Targets the smallest balance first to clear accounts quickly and build momentum.
                </span>
              )}
            </div>

            {/* Extra Monthly Payment Slider */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="extra-payment-input" className="font-semibold text-slate-200">
                  Extra Monthly Payment
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400 font-mono">{currencySymbol}</span>
                  <input
                    id="extra-payment-input"
                    type="number"
                    min={0}
                    max={10000}
                    step={25}
                    value={extraPayment}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setExtraPayment(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-24 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-right font-mono font-bold text-emerald-400 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={1500}
                step={25}
                value={Math.min(1500, extraPayment)}
                onChange={(e) => setExtraPayment(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1.5">
                {[0, 100, 250, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExtraPayment(preset)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                      extraPayment === preset
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    +{currencySymbol}{preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Extra Payment Savings Readout */}
            {extraPayment > 0 && (
              <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Interest Saved</span>
                  <span className="text-base font-black text-emerald-400 font-mono tabular-nums">
                    {formatCurrency(simulation.interestSavedWithExtra, currencySymbol)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Time Shaved Off</span>
                  <span className="text-base font-black text-white font-mono tabular-nums">
                    {simulation.monthsSavedWithExtra}{' '}
                    {simulation.monthsSavedWithExtra === 1 ? 'month' : 'months'}
                  </span>
                </div>
              </div>
            )}

            {/* Side-by-Side Avalanche vs. Snowball Comparison */}
            <div className="pt-4 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Avalanche vs. Snowball Comparison</span>
                {comparison.avalancheInterestAdvantage > 0.5 && (
                  <span className="text-[11px] font-mono text-amber-300">
                    Avalanche saves {formatCurrency(comparison.avalancheInterestAdvantage, currencySymbol)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div
                  className={`p-3 rounded-xl border ${
                    strategy === 'avalanche'
                      ? 'bg-amber-500/10 border-amber-500/40'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Flame className="h-3.5 w-3.5" />
                    <span>Avalanche</span>
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-white font-bold">
                    {comparison.avalanche.monthsToPayoff} mo · {comparison.avalanche.payoffDateLabel}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    Interest: {formatCurrency(comparison.avalanche.totalInterestPaid, currencySymbol)}
                  </div>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    strategy === 'snowball'
                      ? 'bg-cyan-500/10 border-cyan-500/40'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-cyan-300 flex items-center gap-1.5">
                    <Snowflake className="h-3.5 w-3.5" />
                    <span>Snowball</span>
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-white font-bold">
                    {comparison.snowball.monthsToPayoff} mo · {comparison.snowball.payoffDateLabel}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    Interest: {formatCurrency(comparison.snowball.totalInterestPaid, currencySymbol)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Payoff Trajectory Chart (7 cols) */}
          <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col justify-between space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  Projected Balance Paydown Curve
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {strategy === 'avalanche' ? 'Debt Avalanche' : 'Debt Snowball'} path vs. minimum-payments-only baseline
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-400 shrink-0">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Accelerated Plan
                </span>
                {extraPayment > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" />
                    Minimum Only
                  </span>
                )}
              </div>
            </div>

            {simulation.cappedAtMaxMonths && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>
                  Current monthly payments do not fully clear high-interest balances within 30 years. Increase extra payment to accelerate payoff.
                </span>
              </div>
            )}

            <div className="w-full h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={simulation.timeline}
                  margin={{ top: 10, right: 16, left: -5, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="debtPayoffGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="debtBaselineGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#64748b" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#64748b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={{ stroke: '#334155' }}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) =>
                      `${currencySymbol}${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}`
                    }
                  />
                  <Tooltip content={<CustomPayoffTooltip />} />

                  {extraPayment > 0 && (
                    <Area
                      type="monotone"
                      dataKey="baselineBalance"
                      name="Minimum Only"
                      stroke="#64748b"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fill="url(#debtBaselineGrad)"
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="remainingBalance"
                    name="Selected Plan"
                    stroke="#10b981"
                    strokeWidth={3}
                    fill="url(#debtPayoffGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Payoff Order Milestone Summary */}
            {simulation.milestones.length > 0 && (
              <div className="pt-3 border-t border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Target Payoff Sequence ({strategy === 'avalanche' ? 'Highest APR First' : 'Lowest Balance First'})
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {simulation.milestones.map((m, idx) => (
                    <React.Fragment key={m.id}>
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center gap-2">
                        <span className="font-mono font-bold text-emerald-400">#{idx + 1}</span>
                        <span className="text-white font-medium truncate max-w-[150px]">{m.name}</span>
                        <span className="text-slate-400 font-mono text-[11px]">
                          {m.payoffDateLabel}
                        </span>
                      </div>
                      {idx < simulation.milestones.length - 1 && (
                        <ArrowRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Loans & Credit Cards List */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white">
              Loans & Credit Cards ({activeDebts.length} Active{paidOffDebts.length > 0 ? ` · ${paidOffDebts.length} Paid Off` : ''})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Ordered by your selected {strategy === 'avalanche' ? 'Debt Avalanche' : 'Debt Snowball'} payoff priority
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 overflow-x-auto text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'credit_card', label: 'Credit Cards' },
                { id: 'auto_loan', label: 'Auto' },
                { id: 'student_loan', label: 'Student' },
                { id: 'personal_loan', label: 'Personal' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterCategory(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filterCategory === tab.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeDebts.length === 0 && paidOffDebts.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h4 className="text-base font-bold text-white">No Loans or Credit Card Debts Tracked</h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Add credit cards, auto loans, student loans, or personal financing to model Debt Avalanche and Debt Snowball payoff dates.
            </p>
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Loan or Credit Card</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedActiveDebts.map((debt, index) => {
              const Icon = getDebtCategoryIcon(debt.category);
              const milestone = milestoneById.get(debt.id);
              const orig = Math.max(debt.originalBalance || debt.balance, debt.balance);
              const paidPct = orig > 0 ? Math.min(100, ((orig - debt.balance) / orig) * 100) : 0;
              const utilization =
                debt.creditLimit && debt.creditLimit > 0
                  ? Math.min(100, (debt.balance / debt.creditLimit) * 100)
                  : null;
              const isPrimaryTarget =
                simulation.priorityQueueIds[0] === debt.id;

              return (
                <div
                  key={debt.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    isPrimaryTarget
                      ? 'bg-slate-950 border-emerald-500/50'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Account Identity & Metadata */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 ${
                          isPrimaryTarget
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-white truncate">{debt.name}</h4>
                          {isPrimaryTarget && (
                            <span className="text-[11px] font-bold text-emerald-400">
                              Priority #1 Target
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{debt.lender}</span>
                          <span aria-hidden="true">·</span>
                          <span>{DEBT_CATEGORY_LABELS[debt.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-amber-300 font-semibold">
                            {debt.apr.toFixed(2)}% APR
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Min {formatCurrency(debt.minimumPayment, currencySymbol)}/mo
                          </span>
                          {debt.dueDateDay && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Due Day {debt.dueDateDay}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Balance, Forecast & Controls */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 shrink-0">
                      <div className="text-left lg:text-right">
                        <div className="text-lg font-black text-white font-mono tabular-nums">
                          {formatCurrency(debt.balance, currencySymbol)}
                        </div>
                        {milestone && (
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            Payoff: {milestone.payoffDateLabel} ({milestone.payoffMonth} mo) ·{' '}
                            {formatCurrency(milestone.totalInterestPaid, currencySymbol)} int.
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPayModal(debt)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Record Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(debt)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Edit debt details"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDebt(debt.id);
                            showToast(`Removed ${debt.name}.`);
                          }}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete debt account"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Payoff Progress & Optional Credit Utilization Bars */}
                  <div className="mt-3.5 pt-3 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Principal Paid Down</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {paidPct.toFixed(1)}% of {formatCurrency(orig, currencySymbol)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                          style={{ width: `${paidPct}%` }}
                        />
                      </div>
                    </div>

                    {utilization !== null ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Credit Limit Utilization</span>
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              utilization >= 50
                                ? 'text-rose-400'
                                : utilization >= 30
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {utilization.toFixed(1)}% of {formatCurrency(debt.creditLimit!, currencySymbol)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              utilization >= 50
                                ? 'bg-rose-500'
                                : utilization >= 30
                                ? 'bg-amber-500'
                                : 'bg-cyan-500'
                            }`}
                            style={{ width: `${utilization}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-slate-400 md:justify-end">
                        <span className="truncate">
                          {debt.notes || `Target priority rank #${index + 1} in ${strategy} order`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Paid-off Debts Archive */}
            {paidOffDebts.length > 0 && (
              <div className="pt-4 border-t border-slate-800 space-y-2">
                <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                  Paid Off ({paidOffDebts.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {paidOffDebts.map((debt) => (
                    <div
                      key={debt.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{debt.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {debt.lender} · Originally {formatCurrency(debt.originalBalance, currencySymbol)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-emerald-400">
                          {formatCurrency(0, currencySymbol)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteDebt(debt.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Remove paid-off entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Debt Modal */}
      {showDebtModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingDebt ? 'Edit Loan or Credit Card' : 'Add Loan or Credit Card'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDebtModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDebt} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Account / Loan Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chase Freedom Unlimited"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Lender / Bank</label>
                  <input
                    type="text"
                    placeholder="e.g. Chase Bank"
                    value={formLender}
                    onChange={(e) => setFormLender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Debt Type</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as DebtCategory)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  >
                    {Object.entries(DEBT_CATEGORY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Interest Rate (APR %)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    required
                    value={formApr}
                    onChange={(e) => setFormApr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Current Balance ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="1500.00"
                    value={formBalance}
                    onChange={(e) => setFormBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Original Principal ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional (defaults to current)"
                    value={formOriginalBalance}
                    onChange={(e) => setFormOriginalBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Min Monthly Payment *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formMinPayment}
                    onChange={(e) => setFormMinPayment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Credit Limit (Optional)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    placeholder="5000"
                    value={formCreditLimit}
                    onChange={(e) => setFormCreditLimit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Due Day (1–31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={formDueDay}
                    onChange={(e) => setFormDueDay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional payoff notes or terms"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDebtModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  {editingDebt ? 'Save Changes' : 'Add Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Debt Payment Modal */}
      {payingDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Record Debt Payment</h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">{payingDebt.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Current Balance Owed:</span>
                <span className="font-mono font-bold text-white text-sm">
                  {formatCurrency(payingDebt.balance, currencySymbol)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Payment Amount ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={payingDebt.balance}
                    required
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentAmount(payingDebt.minimumPayment.toFixed(2))}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[11px] cursor-pointer"
                >
                  Minimum ({formatCurrency(payingDebt.minimumPayment, currencySymbol)})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentAmount(payingDebt.balance.toFixed(2))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-mono text-[11px] cursor-pointer"
                >
                  Pay Full Balance
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer text-slate-200 font-medium">
                  <input
                    type="checkbox"
                    checked={logPaymentTransaction}
                    onChange={(e) => setLogPaymentTransaction(e.target.checked)}
                    className="rounded border-slate-700 accent-emerald-500"
                  />
                  <span>Also record as expense & deduct from source account</span>
                </label>

                {logPaymentTransaction && (
                  <div>
                    <label className="block font-semibold text-slate-400 mb-1">Paid From Account</label>
                    <select
                      value={paymentSourceAccountId}
                      onChange={(e) => setPaymentSourceAccountId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                    >
                      {bankAccounts
                        .filter((a) => a.accountType !== 'credit')
                        .map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Notes</label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setPayingDebt(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
