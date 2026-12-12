import { DebtAccount, DebtCategory, PayoffStrategy } from '../types';

export interface DebtPayoffMilestone {
  id: string;
  name: string;
  lender: string;
  category: DebtCategory;
  startingBalance: number;
  apr: number;
  minimumPayment: number;
  payoffMonth: number;
  payoffDateLabel: string;
  totalInterestPaid: number;
  isPaidOffWithinCap: boolean;
}

export interface PayoffTimelinePoint {
  month: number;
  label: string;
  remainingBalance: number;
  baselineBalance: number;
  cumulativeInterest: number;
  monthlyPaymentApplied: number;
}

export interface DebtSimulationResult {
  strategy: PayoffStrategy;
  monthsToPayoff: number;
  payoffDateLabel: string;
  totalStartingBalance: number;
  totalMinimumPayment: number;
  totalMonthlyCommitment: number;
  totalInterestPaid: number;
  totalAmountPaid: number;
  baselineMonths: number;
  baselineInterest: number;
  interestSavedWithExtra: number;
  monthsSavedWithExtra: number;
  cappedAtMaxMonths: boolean;
  milestones: DebtPayoffMilestone[];
  timeline: PayoffTimelinePoint[];
  priorityQueueIds: string[];
}

export interface StrategyComparison {
  avalanche: DebtSimulationResult;
  snowball: DebtSimulationResult;
  avalancheInterestAdvantage: number; // positive means avalanche saves more interest
  snowballFasterFirstWinMonths: number; // difference in first debt elimination month
}

const MAX_SIMULATION_MONTHS = 360; // 30 years cap to prevent infinite loops if payment < interest

function formatMonthOffsetLabel(monthsFromNow: number, refDate = new Date()): string {
  const target = new Date(refDate.getFullYear(), refDate.getMonth() + monthsFromNow, 1);
  return target.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function sortDebtsByStrategy(
  debts: DebtAccount[],
  strategy: PayoffStrategy
): DebtAccount[] {
  return [...debts].sort((a, b) => {
    if (strategy === 'avalanche') {
      // Highest APR first; tie-breaker: lowest balance first
      if (b.apr !== a.apr) return b.apr - a.apr;
      return a.balance - b.balance;
    }
    // Snowball: Lowest balance first; tie-breaker: highest APR first
    if (a.balance !== b.balance) return a.balance - b.balance;
    return b.apr - a.apr;
  });
}

function runMonthByMonthPass(
  debts: DebtAccount[],
  strategy: PayoffStrategy,
  extraMonthlyPayment: number,
  refDate = new Date()
) {
  const activeDebts = sortDebtsByStrategy(
    debts.filter((d) => d.balance > 0.005),
    strategy
  );

  const totalStartingBalance = activeDebts.reduce((sum, d) => sum + d.balance, 0);
  const totalMinimumPayment = activeDebts.reduce((sum, d) => sum + Math.max(0, d.minimumPayment), 0);
  const safeExtra = Math.max(0, extraMonthlyPayment);

  if (activeDebts.length === 0 || totalStartingBalance <= 0) {
    return {
      monthsToPayoff: 0,
      payoffDateLabel: 'Debt-Free Now',
      totalStartingBalance: 0,
      totalMinimumPayment: 0,
      totalMonthlyCommitment: safeExtra,
      totalInterestPaid: 0,
      totalAmountPaid: 0,
      cappedAtMaxMonths: false,
      milestones: [] as DebtPayoffMilestone[],
      monthlyBalances: [0],
      monthlyCumulativeInterest: [0],
      monthlyPayments: [0],
      priorityQueueIds: [] as string[],
    };
  }

  const state = activeDebts.map((d) => ({
    debt: d,
    remaining: d.balance,
    interestAccrued: 0,
    paidOffMonth: null as number | null,
  }));

  const monthlyBalances: number[] = [parseFloat(totalStartingBalance.toFixed(2))];
  const monthlyCumulativeInterest: number[] = [0];
  const monthlyPayments: number[] = [0];

  let month = 0;
  let totalInterestPaid = 0;
  let totalAmountPaid = 0;

  // Total monthly pool stays constant as individual debts are eliminated (rollover effect)
  const monthlyBudgetPool = totalMinimumPayment + safeExtra;

  while (state.some((s) => s.remaining > 0.005) && month < MAX_SIMULATION_MONTHS) {
    month += 1;

    // 1. Accrue monthly interest on remaining balances
    for (const item of state) {
      if (item.remaining <= 0.005) continue;
      const monthlyRate = Math.max(0, item.debt.apr) / 100 / 12;
      const interest = item.remaining * monthlyRate;
      item.remaining += interest;
      item.interestAccrued += interest;
      totalInterestPaid += interest;
    }

    // 2. Pay minimum required payment for each still-active debt first
    let budgetUsedThisMonth = 0;
    for (const item of state) {
      if (item.remaining <= 0.005) continue;
      const minDue = Math.min(item.remaining, Math.max(0, item.debt.minimumPayment));
      item.remaining -= minDue;
      budgetUsedThisMonth += minDue;
      totalAmountPaid += minDue;

      if (item.remaining <= 0.005) {
        item.remaining = 0;
        if (item.paidOffMonth === null) {
          item.paidOffMonth = month;
        }
      }
    }

    // 3. Apply remaining pool (extra payment + freed minimums from paid-off debts) in priority order
    let extraPool = Math.max(0, monthlyBudgetPool - budgetUsedThisMonth);
    if (extraPool > 0.005) {
      for (const item of state) {
        if (item.remaining <= 0.005 || extraPool <= 0.005) continue;
        const applyAmt = Math.min(item.remaining, extraPool);
        item.remaining -= applyAmt;
        extraPool -= applyAmt;
        budgetUsedThisMonth += applyAmt;
        totalAmountPaid += applyAmt;

        if (item.remaining <= 0.005) {
          item.remaining = 0;
          if (item.paidOffMonth === null) {
            item.paidOffMonth = month;
          }
        }
      }
    }

    const remainingTotal = state.reduce((sum, s) => sum + s.remaining, 0);
    monthlyBalances.push(parseFloat(remainingTotal.toFixed(2)));
    monthlyCumulativeInterest.push(parseFloat(totalInterestPaid.toFixed(2)));
    monthlyPayments.push(parseFloat(budgetUsedThisMonth.toFixed(2)));
  }

  const cappedAtMaxMonths = state.some((s) => s.remaining > 0.005);

  const milestones: DebtPayoffMilestone[] = state.map((item) => {
    const payoffM = item.paidOffMonth ?? month;
    return {
      id: item.debt.id,
      name: item.debt.name,
      lender: item.debt.lender,
      category: item.debt.category,
      startingBalance: item.debt.balance,
      apr: item.debt.apr,
      minimumPayment: item.debt.minimumPayment,
      payoffMonth: payoffM,
      payoffDateLabel: item.paidOffMonth
        ? formatMonthOffsetLabel(payoffM, refDate)
        : `>${MAX_SIMULATION_MONTHS} mo`,
      totalInterestPaid: parseFloat(item.interestAccrued.toFixed(2)),
      isPaidOffWithinCap: item.paidOffMonth !== null,
    };
  });

  return {
    monthsToPayoff: month,
    payoffDateLabel: cappedAtMaxMonths ? '30+ Years' : formatMonthOffsetLabel(month, refDate),
    totalStartingBalance: parseFloat(totalStartingBalance.toFixed(2)),
    totalMinimumPayment: parseFloat(totalMinimumPayment.toFixed(2)),
    totalMonthlyCommitment: parseFloat(monthlyBudgetPool.toFixed(2)),
    totalInterestPaid: parseFloat(totalInterestPaid.toFixed(2)),
    totalAmountPaid: parseFloat(totalAmountPaid.toFixed(2)),
    cappedAtMaxMonths,
    milestones,
    monthlyBalances,
    monthlyCumulativeInterest,
    monthlyPayments,
    priorityQueueIds: activeDebts.map((d) => d.id),
  };
}

export function simulateDebtPayoff(
  debts: DebtAccount[],
  strategy: PayoffStrategy,
  extraMonthlyPayment = 0,
  refDate = new Date()
): DebtSimulationResult {
  const activeRun = runMonthByMonthPass(debts, strategy, extraMonthlyPayment, refDate);
  const baselineRun =
    extraMonthlyPayment > 0
      ? runMonthByMonthPass(debts, strategy, 0, refDate)
      : activeRun;

  const maxChartMonths = Math.max(
    activeRun.monthlyBalances.length,
    baselineRun.monthlyBalances.length
  );

  // Downsample only if extremely long (>60 months) to keep charts responsive while keeping exact start/end
  const step = maxChartMonths > 72 ? Math.ceil(maxChartMonths / 48) : 1;
  const timeline: PayoffTimelinePoint[] = [];

  for (let m = 0; m < maxChartMonths; m += step) {
    const activeBal =
      m < activeRun.monthlyBalances.length ? activeRun.monthlyBalances[m] : 0;
    const baseBal =
      m < baselineRun.monthlyBalances.length ? baselineRun.monthlyBalances[m] : 0;
    const cumInt =
      m < activeRun.monthlyCumulativeInterest.length
        ? activeRun.monthlyCumulativeInterest[m]
        : activeRun.totalInterestPaid;
    const pmt =
      m < activeRun.monthlyPayments.length ? activeRun.monthlyPayments[m] : 0;

    timeline.push({
      month: m,
      label: m === 0 ? 'Now' : formatMonthOffsetLabel(m, refDate),
      remainingBalance: activeBal,
      baselineBalance: baseBal,
      cumulativeInterest: cumInt,
      monthlyPaymentApplied: pmt,
    });
  }

  // Always include final month point
  const lastIdx = maxChartMonths - 1;
  if (lastIdx > 0 && timeline[timeline.length - 1]?.month !== lastIdx) {
    timeline.push({
      month: lastIdx,
      label: formatMonthOffsetLabel(lastIdx, refDate),
      remainingBalance:
        lastIdx < activeRun.monthlyBalances.length ? activeRun.monthlyBalances[lastIdx] : 0,
      baselineBalance:
        lastIdx < baselineRun.monthlyBalances.length ? baselineRun.monthlyBalances[lastIdx] : 0,
      cumulativeInterest: activeRun.totalInterestPaid,
      monthlyPaymentApplied: 0,
    });
  }

  return {
    strategy,
    monthsToPayoff: activeRun.monthsToPayoff,
    payoffDateLabel: activeRun.payoffDateLabel,
    totalStartingBalance: activeRun.totalStartingBalance,
    totalMinimumPayment: activeRun.totalMinimumPayment,
    totalMonthlyCommitment: activeRun.totalMonthlyCommitment,
    totalInterestPaid: activeRun.totalInterestPaid,
    totalAmountPaid: activeRun.totalAmountPaid,
    baselineMonths: baselineRun.monthsToPayoff,
    baselineInterest: baselineRun.totalInterestPaid,
    interestSavedWithExtra: parseFloat(
      Math.max(0, baselineRun.totalInterestPaid - activeRun.totalInterestPaid).toFixed(2)
    ),
    monthsSavedWithExtra: Math.max(0, baselineRun.monthsToPayoff - activeRun.monthsToPayoff),
    cappedAtMaxMonths: activeRun.cappedAtMaxMonths,
    milestones: activeRun.milestones,
    timeline,
    priorityQueueIds: activeRun.priorityQueueIds,
  };
}

export function compareStrategies(
  debts: DebtAccount[],
  extraMonthlyPayment = 0,
  refDate = new Date()
): StrategyComparison {
  const avalanche = simulateDebtPayoff(debts, 'avalanche', extraMonthlyPayment, refDate);
  const snowball = simulateDebtPayoff(debts, 'snowball', extraMonthlyPayment, refDate);

  const avalancheFirstWin =
    avalanche.milestones.length > 0
      ? Math.min(...avalanche.milestones.map((m) => m.payoffMonth))
      : 0;
  const snowballFirstWin =
    snowball.milestones.length > 0
      ? Math.min(...snowball.milestones.map((m) => m.payoffMonth))
      : 0;

  return {
    avalanche,
    snowball,
    avalancheInterestAdvantage: parseFloat(
      (snowball.totalInterestPaid - avalanche.totalInterestPaid).toFixed(2)
    ),
    snowballFasterFirstWinMonths: Math.max(0, avalancheFirstWin - snowballFirstWin),
  };
}

export const DEBT_CATEGORY_LABELS: Record<DebtCategory, string> = {
  credit_card: 'Credit Card',
  auto_loan: 'Auto Loan',
  student_loan: 'Student Loan',
  personal_loan: 'Personal Loan',
  mortgage: 'Mortgage',
  medical: 'Medical Debt',
  other: 'Other Debt',
};
