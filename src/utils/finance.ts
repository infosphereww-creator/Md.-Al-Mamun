import { Transaction, CategoryBudget, SpendingAlert, OverallBudgetSettings, SavingsGoal } from '../types';

export const formatCurrency = (amount: number, symbol = '$'): string => {
  const isNegative = amount < 0;
  const abs = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const displaySymbol =
    symbol === '৳' || symbol === '₹' || symbol === 'AED' ? `${symbol} ` : symbol;
  return `${displaySymbol}${isNegative ? '-' : ''}${abs}`;
};

export const getMonthName = (date = new Date()): string => {
  return date.toLocaleString('default', { month: 'long', year: 'numeric' });
};

// Filter transactions for a given month and year (defaults to current month)
export const getMonthlyTransactions = (
  transactions: Transaction[],
  year = new Date().getFullYear(),
  month = new Date().getMonth()
): Transaction[] => {
  return transactions.filter((tx) => {
    const txDate = new Date(tx.date + 'T00:00:00');
    return txDate.getFullYear() === year && txDate.getMonth() === month;
  });
};

// Calculate monthly stats
export interface MonthlySummary {
  income: number;
  expenses: number;
  netSavings: number;
  savingsRate: number; // percentage
  dailyAverageExpense: number;
  daysRemainingInMonth: number;
  projectedMonthEndExpense: number;
  dailyAllowanceRemaining: number;
  totalTransactionsCount: number;
}

export const calculateMonthlySummary = (
  transactions: Transaction[],
  budgetLimit: number,
  now = new Date()
): MonthlySummary => {
  const currentMonthTx = getMonthlyTransactions(transactions, now.getFullYear(), now.getMonth());

  let income = 0;
  let expenses = 0;

  currentMonthTx.forEach((tx) => {
    if (tx.type === 'income') {
      income += tx.amount;
    } else {
      expenses += tx.amount;
    }
  });

  const netSavings = income - expenses;
  const savingsRate = income > 0 ? Math.max(0, (netSavings / income) * 100) : 0;

  const currentDay = now.getDate();
  const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemainingInMonth = Math.max(1, totalDaysInMonth - currentDay);

  const dailyAverageExpense = currentDay > 0 ? expenses / currentDay : 0;
  const projectedMonthEndExpense = expenses + dailyAverageExpense * daysRemainingInMonth;

  const remainingBudget = Math.max(0, budgetLimit - expenses);
  const dailyAllowanceRemaining = remainingBudget / daysRemainingInMonth;

  return {
    income,
    expenses,
    netSavings,
    savingsRate,
    dailyAverageExpense,
    daysRemainingInMonth,
    projectedMonthEndExpense,
    dailyAllowanceRemaining,
    totalTransactionsCount: currentMonthTx.length,
  };
};

// Calculate category-level spending for the month
export const getCategorySpending = (
  transactions: Transaction[],
  year = new Date().getFullYear(),
  month = new Date().getMonth()
): Record<string, number> => {
  const currentMonthTx = getMonthlyTransactions(transactions, year, month);
  const spending: Record<string, number> = {};

  currentMonthTx
    .filter((tx) => tx.type === 'expense')
    .forEach((tx) => {
      spending[tx.category] = (spending[tx.category] || 0) + tx.amount;
    });

  return spending;
};

export interface MostFrequentMerchantSummary {
  merchant: string;
  count: number;
  totalAmount: number;
  averageAmount: number;
  primaryCategory: string;
  lastDate: string;
  uniqueMerchantsCount: number;
}

export const getMostFrequentMerchant = (
  transactions: Transaction[]
): MostFrequentMerchantSummary | null => {
  const expenseWithMerchant = transactions.filter(
    (tx) => tx.type === 'expense' && tx.merchant && tx.merchant.trim().length > 0
  );
  const pool =
    expenseWithMerchant.length > 0
      ? expenseWithMerchant
      : transactions.filter((tx) => tx.merchant && tx.merchant.trim().length > 0);

  if (pool.length === 0) return null;

  const merchantMap = new Map<
    string,
    {
      displayName: string;
      count: number;
      totalAmount: number;
      lastDate: string;
      categoryCounts: Record<string, number>;
    }
  >();

  pool.forEach((tx) => {
    const rawName = tx.merchant!.trim();
    const key = rawName.toLowerCase();
    const existing = merchantMap.get(key);

    if (!existing) {
      merchantMap.set(key, {
        displayName: rawName,
        count: 1,
        totalAmount: tx.amount,
        lastDate: tx.date,
        categoryCounts: { [tx.category || 'Other']: 1 },
      });
    } else {
      existing.count += 1;
      existing.totalAmount += tx.amount;
      if (tx.date > existing.lastDate) {
        existing.lastDate = tx.date;
        existing.displayName = rawName;
      }
      const cat = tx.category || 'Other';
      existing.categoryCounts[cat] = (existing.categoryCounts[cat] || 0) + 1;
    }
  });

  const sorted = Array.from(merchantMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.totalAmount !== a.totalAmount) return b.totalAmount - a.totalAmount;
    return b.lastDate.localeCompare(a.lastDate);
  });

  const top = sorted[0];
  if (!top) return null;

  const primaryCategory =
    Object.entries(top.categoryCounts).sort(([, a], [, b]) => b - a)[0]?.[0] || 'General';

  return {
    merchant: top.displayName,
    count: top.count,
    totalAmount: parseFloat(top.totalAmount.toFixed(2)),
    averageAmount: parseFloat((top.totalAmount / top.count).toFixed(2)),
    primaryCategory,
    lastDate: top.lastDate,
    uniqueMerchantsCount: merchantMap.size,
  };
};

export interface HighestSpendingCategorySummary {
  category: string;
  totalAmount: number;
  count: number;
  averageAmount: number;
  percentageOfTotal: number;
  topSubCategory?: string;
  topSubCategoryAmount?: number;
  totalExpenses: number;
}

export const getHighestSpendingCategory = (
  transactions: Transaction[]
): HighestSpendingCategorySummary | null => {
  const expenses = transactions.filter((tx) => tx.type === 'expense');
  if (expenses.length === 0) return null;

  let totalExpenses = 0;
  const catMap = new Map<
    string,
    {
      totalAmount: number;
      count: number;
      subCategoryTotals: Record<string, number>;
    }
  >();

  expenses.forEach((tx) => {
    totalExpenses += tx.amount;
    const cat = tx.category || 'Uncategorized';
    const existing = catMap.get(cat);
    if (!existing) {
      catMap.set(cat, {
        totalAmount: tx.amount,
        count: 1,
        subCategoryTotals: tx.subCategory ? { [tx.subCategory]: tx.amount } : {},
      });
    } else {
      existing.totalAmount += tx.amount;
      existing.count += 1;
      if (tx.subCategory) {
        existing.subCategoryTotals[tx.subCategory] =
          (existing.subCategoryTotals[tx.subCategory] || 0) + tx.amount;
      }
    }
  });

  const sorted = Array.from(catMap.entries()).sort(([, a], [, b]) => {
    if (b.totalAmount !== a.totalAmount) return b.totalAmount - a.totalAmount;
    return b.count - a.count;
  });

  const topEntry = sorted[0];
  if (!topEntry) return null;

  const [category, stats] = topEntry;
  const topSub = Object.entries(stats.subCategoryTotals).sort(([, a], [, b]) => b - a)[0];

  return {
    category,
    totalAmount: parseFloat(stats.totalAmount.toFixed(2)),
    count: stats.count,
    averageAmount: parseFloat((stats.totalAmount / stats.count).toFixed(2)),
    percentageOfTotal: totalExpenses > 0 ? (stats.totalAmount / totalExpenses) * 100 : 0,
    topSubCategory: topSub?.[0],
    topSubCategoryAmount: topSub ? parseFloat(topSub[1].toFixed(2)) : undefined,
    totalExpenses: parseFloat(totalExpenses.toFixed(2)),
  };
};

// 6-Month Spending Trends & Pattern Analysis
export interface MonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  monthName: string; // e.g. "May 2026"
  shortMonth: string; // e.g. "May"
  year: number;
  monthIndex: number;
  expenses: number;
  income: number;
  netSavings: number;
  savingsRate: number;
  budget: number;
  isOverBudget: boolean;
  transactionCount: number;
  topCategory?: string;
  topCategoryAmount?: number;
}

export interface SpendingTrendsAnalysis {
  data: MonthlyTrendPoint[];
  averageExpenses: number;
  averageIncome: number;
  averageSavingsRate: number;
  highestMonth: MonthlyTrendPoint;
  lowestMonth: MonthlyTrendPoint;
  currentMonth: MonthlyTrendPoint;
  previousMonth: MonthlyTrendPoint;
  monthOverMonthChangePercent: number;
  monthsWithinBudgetCount: number;
  totalSpent6Months: number;
  totalSaved6Months: number;
}

export const getMonthlySpendingTrends = (
  transactions: Transaction[],
  budgetLimit = 3200,
  monthsCount = 6,
  refDate = new Date()
): SpendingTrendsAnalysis => {
  const points: MonthlyTrendPoint[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const shortMonth = d.toLocaleString('default', { month: 'short' });
    const monthName = d.toLocaleString('default', { month: 'short', year: 'numeric' });

    let exp = 0;
    let inc = 0;
    let txCount = 0;
    const catMap: Record<string, number> = {};

    transactions.forEach((tx) => {
      if (tx.date && tx.date.startsWith(monthKey)) {
        txCount++;
        if (tx.type === 'expense') {
          exp += tx.amount;
          catMap[tx.category] = (catMap[tx.category] || 0) + tx.amount;
        } else {
          inc += tx.amount;
        }
      }
    });

    let topCat = '';
    let topCatAmt = 0;
    Object.entries(catMap).forEach(([cat, amt]) => {
      if (amt > topCatAmt) {
        topCatAmt = amt;
        topCat = cat;
      }
    });

    const netSavings = inc - exp;
    const savingsRate = inc > 0 ? Math.max(0, (netSavings / inc) * 100) : 0;

    points.push({
      monthKey,
      monthName,
      shortMonth,
      year: y,
      monthIndex: m,
      expenses: parseFloat(exp.toFixed(2)),
      income: parseFloat(inc.toFixed(2)),
      netSavings: parseFloat(netSavings.toFixed(2)),
      savingsRate: parseFloat(savingsRate.toFixed(1)),
      budget: budgetLimit,
      isOverBudget: exp > budgetLimit,
      transactionCount: txCount,
      topCategory: topCat || undefined,
      topCategoryAmount: topCatAmt ? parseFloat(topCatAmt.toFixed(2)) : undefined,
    });
  }

  const totalSpent = points.reduce((acc, p) => acc + p.expenses, 0);
  const totalIncome = points.reduce((acc, p) => acc + p.income, 0);
  const totalSaved = points.reduce((acc, p) => acc + p.netSavings, 0);
  const avgExpenses = points.length > 0 ? totalSpent / points.length : 0;
  const avgIncome = points.length > 0 ? totalIncome / points.length : 0;
  const avgSavingsRate = points.length > 0 ? points.reduce((a, b) => a + b.savingsRate, 0) / points.length : 0;

  let highest = points[0] || ({} as MonthlyTrendPoint);
  let lowest = points[0] || ({} as MonthlyTrendPoint);
  points.forEach((p) => {
    if (p.expenses > highest.expenses) highest = p;
    if (p.expenses < lowest.expenses) lowest = p;
  });

  const currentMonth = points[points.length - 1] || ({} as MonthlyTrendPoint);
  const previousMonth = points.length > 1 ? points[points.length - 2] : currentMonth;

  const momChange = previousMonth && previousMonth.expenses > 0
    ? ((currentMonth.expenses - previousMonth.expenses) / previousMonth.expenses) * 100
    : 0;

  const monthsWithinBudget = points.filter((p) => !p.isOverBudget).length;

  return {
    data: points,
    averageExpenses: parseFloat(avgExpenses.toFixed(2)),
    averageIncome: parseFloat(avgIncome.toFixed(2)),
    averageSavingsRate: parseFloat(avgSavingsRate.toFixed(1)),
    highestMonth: highest,
    lowestMonth: lowest,
    currentMonth,
    previousMonth,
    monthOverMonthChangePercent: parseFloat(momChange.toFixed(1)),
    monthsWithinBudgetCount: monthsWithinBudget,
    totalSpent6Months: parseFloat(totalSpent.toFixed(2)),
    totalSaved6Months: parseFloat(totalSaved.toFixed(2)),
  };
};

// Check and trigger spending alerts dynamically
export const evaluateSpendingAlerts = (
  transactions: Transaction[],
  categoryBudgets: CategoryBudget[],
  overallBudget: OverallBudgetSettings
): SpendingAlert[] => {
  const now = new Date();
  const monthlyTx = getMonthlyTransactions(transactions, now.getFullYear(), now.getMonth());
  const categorySpending = getCategorySpending(transactions, now.getFullYear(), now.getMonth());

  let totalExpenses = 0;
  monthlyTx.forEach((tx) => {
    if (tx.type === 'expense') totalExpenses += tx.amount;
  });

  const alerts: SpendingAlert[] = [];

  // 1. Overall monthly budget check
  const overallPercent = (totalExpenses / overallBudget.monthlyLimit) * 100;
  if (overallPercent >= 100) {
    alerts.push({
      id: `alert_overall_exceeded_${now.getMonth()}`,
      type: 'danger',
      title: '🚨 Monthly Budget Exceeded!',
      message: `You have spent ${formatCurrency(totalExpenses, overallBudget.currencySymbol)} which exceeds your limit of ${formatCurrency(overallBudget.monthlyLimit, overallBudget.currencySymbol)} (${overallPercent.toFixed(1)}%).`,
      timestamp: new Date().toISOString(),
      isRead: false,
      percentUsed: overallPercent,
    });
  } else if (overallPercent >= overallBudget.alertThresholdPercent) {
    alerts.push({
      id: `alert_overall_threshold_${now.getMonth()}`,
      type: 'warning',
      title: `⚠️ Overall Spending Alert (${overallPercent.toFixed(0)}%)`,
      message: `You have reached ${overallPercent.toFixed(1)}% of your monthly budget limit (${formatCurrency(totalExpenses, overallBudget.currencySymbol)} of ${formatCurrency(overallBudget.monthlyLimit, overallBudget.currencySymbol)}).`,
      timestamp: new Date().toISOString(),
      isRead: false,
      percentUsed: overallPercent,
    });
  }

  // 2. Category budget threshold check
  categoryBudgets.forEach((b) => {
    if (!b.notifyOnAlert) return;
    const spent = categorySpending[b.category] || 0;
    const percent = (spent / b.monthlyLimit) * 100;

    if (percent >= 100) {
      alerts.push({
        id: `alert_cat_exceeded_${b.category}_${now.getMonth()}`,
        type: 'danger',
        title: `Over Budget: ${b.category}`,
        message: `Spent ${formatCurrency(spent, overallBudget.currencySymbol)} of ${formatCurrency(b.monthlyLimit, overallBudget.currencySymbol)} (${percent.toFixed(1)}%). Consider postponing non-essential purchases.`,
        timestamp: new Date().toISOString(),
        isRead: false,
        category: b.category,
        percentUsed: percent,
      });
    } else if (percent >= b.alertThresholdPercent) {
      alerts.push({
        id: `alert_cat_warn_${b.category}_${now.getMonth()}`,
        type: 'warning',
        title: `Spending Alert: ${b.category}`,
        message: `Spent ${formatCurrency(spent, overallBudget.currencySymbol)} of ${formatCurrency(b.monthlyLimit, overallBudget.currencySymbol)} (${percent.toFixed(1)}%), triggering your ${b.alertThresholdPercent}% threshold alert.`,
        timestamp: new Date().toISOString(),
        isRead: false,
        category: b.category,
        percentUsed: percent,
      });
    }
  });

  return alerts;
};

// Calculate Savings Goal Compound Projection
export interface GoalProjectionPoint {
  monthIndex: number;
  dateLabel: string;
  accumulatedWithoutInterest: number;
  accumulatedWithInterest: number;
  targetAmount: number;
}

export const calculateGoalProjection = (
  goal: SavingsGoal,
  monthsAhead = 24
): {
  timeline: GoalProjectionPoint[];
  monthsToReachGoal: number;
  projectedFinishDate: string;
  monthlyRequiredForTargetDate: number;
  totalInterestEarned: number;
} => {
  const monthlyRate = (goal.expectedReturnRate || 4.5) / 100 / 12;
  const timeline: GoalProjectionPoint[] = [];

  let balanceWithInterest = goal.currentAmount;
  let balanceWithoutInterest = goal.currentAmount;
  let monthsToReach = -1;

  const startDate = new Date();

  // Target date months calculation
  const targetDateObj = new Date(goal.targetDate);
  const diffMonths = Math.max(
    1,
    (targetDateObj.getFullYear() - startDate.getFullYear()) * 12 +
      (targetDateObj.getMonth() - startDate.getMonth())
  );

  for (let i = 0; i <= monthsAhead; i++) {
    const pDate = new Date(startDate.getFullYear(), startDate.getMonth() + i, 1);
    const dateLabel = pDate.toLocaleDateString('default', { month: 'short', year: '2-digit' });

    timeline.push({
      monthIndex: i,
      dateLabel,
      accumulatedWithoutInterest: Math.round(balanceWithoutInterest),
      accumulatedWithInterest: Math.round(balanceWithInterest),
      targetAmount: goal.targetAmount,
    });

    if (monthsToReach === -1 && balanceWithInterest >= goal.targetAmount) {
      monthsToReach = i;
    }

    // Compound monthly
    balanceWithInterest = balanceWithInterest * (1 + monthlyRate) + goal.monthlyContribution;
    balanceWithoutInterest += goal.monthlyContribution;
  }

  const finishMonthCount = monthsToReach !== -1 ? monthsToReach : Math.ceil((goal.targetAmount - goal.currentAmount) / (goal.monthlyContribution || 1));
  const finishDate = new Date(startDate.getFullYear(), startDate.getMonth() + finishMonthCount, 1);
  const projectedFinishDate = finishDate.toISOString().split('T')[0];

  // Required monthly PMT to hit target amount in diffMonths with monthly compounding
  // P * (1+r)^n + PMT * [ ((1+r)^n - 1) / r ] = Target
  let monthlyRequiredForTargetDate = 0;
  if (diffMonths > 0) {
    if (monthlyRate > 0) {
      const compoundFactor = Math.pow(1 + monthlyRate, diffMonths);
      const futureBase = goal.currentAmount * compoundFactor;
      const remainingNeeded = Math.max(0, goal.targetAmount - futureBase);
      const annuityFactor = (compoundFactor - 1) / monthlyRate;
      monthlyRequiredForTargetDate = Math.round(remainingNeeded / annuityFactor);
    } else {
      const remainingNeeded = Math.max(0, goal.targetAmount - goal.currentAmount);
      monthlyRequiredForTargetDate = Math.round(remainingNeeded / diffMonths);
    }
  }

  const totalWithout = goal.currentAmount + goal.monthlyContribution * finishMonthCount;
  const totalWith = goal.targetAmount;
  const totalInterestEarned = Math.max(0, Math.round(totalWith - totalWithout));

  return {
    timeline,
    monthsToReachGoal: finishMonthCount,
    projectedFinishDate,
    monthlyRequiredForTargetDate,
    totalInterestEarned,
  };
};

export interface CSVExportOptions {
  filename?: string;
  includeLineItems?: boolean;
}

// CSV Export generator for personal record-keeping
export const exportTransactionsToCSV = (
  transactions: Transaction[],
  options: CSVExportOptions = {}
): { filename: string; count: number } => {
  const headers = [
    'Transaction ID',
    'Date',
    'Time',
    'Type',
    'Category',
    'Sub-Category',
    'Merchant / Payee',
    'Amount',
    'Payment Method',
    'Account / Wallet',
    'Notes',
    'Tags',
    'Receipt Attached',
    'Receipt Items Summary',
    'Is Recurring',
    'Recurrence Schedule',
    'Auto-Generated',
  ];

  const rows = transactions.map((t) => {
    const itemsSummary = t.receiptItems && t.receiptItems.length > 0
      ? t.receiptItems.map((item) => `${item.qty ? item.qty + 'x ' : ''}${item.name} ($${item.price})`).join('; ')
      : '';

    const recSchedule = t.isRecurring && t.recurrence
      ? `${t.recurrence.frequency.toUpperCase()}${t.recurrence.dayOfMonth ? ` (Day ${t.recurrence.dayOfMonth})` : ''} - Status: ${t.recurrence.status}`
      : 'N/A';

    return [
      `"${t.id}"`,
      `"${t.date}"`,
      `"${t.time || ''}"`,
      `"${t.type.toUpperCase()}"`,
      `"${(t.category || '').replace(/"/g, '""')}"`,
      `"${(t.subCategory || '').replace(/"/g, '""')}"`,
      `"${(t.merchant || '').replace(/"/g, '""')}"`,
      t.amount.toFixed(2),
      `"${(t.paymentMethod || '').replace(/"/g, '""')}"`,
      `"${(t.account || '').replace(/"/g, '""')}"`,
      `"${(t.notes || '').replace(/"/g, '""')}"`,
      `"${(t.tags || []).join(', ')}"`,
      t.receiptImage || (t.receiptItems && t.receiptItems.length > 0) ? 'YES' : 'NO',
      `"${itemsSummary.replace(/"/g, '""')}"`,
      t.isRecurring ? 'YES' : 'NO',
      `"${recSchedule}"`,
      t.isAutoGenerated ? 'YES' : 'NO',
    ];
  });

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  const defaultFilename = `DailySpend_Transactions_${new Date().toISOString().split('T')[0]}.csv`;
  const exportFilename = options.filename?.trim()
    ? (options.filename.endsWith('.csv') ? options.filename : `${options.filename}.csv`)
    : defaultFilename;

  link.setAttribute('href', url);
  link.setAttribute('download', exportFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename: exportFilename, count: transactions.length };
};
