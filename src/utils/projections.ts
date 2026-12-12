import { Transaction, CategoryBudget, OverallBudgetSettings } from '../types';
import { getMonthlySpendingTrends, MonthlyTrendPoint } from './finance';

export interface CategoryForecast {
  category: string;
  historicalAverage: number;
  lastMonthActual: number;
  projectedAmount: number;
  projectedLowerBound: number;
  projectedUpperBound: number;
  trendDirection: 'increasing' | 'decreasing' | 'stable';
  trendPercent: number;
  currentBudgetLimit?: number;
  projectedVariance: number; // projected - budget (positive means over budget)
  riskLevel: 'safe' | 'warning' | 'critical';
  suggestedAction: string;
}

export interface MonthlyForecastResult {
  nextMonthName: string;
  nextMonthKey: string;
  projectedTotalSpending: number;
  projectedLowerBound80: number;
  projectedUpperBound80: number;
  projectedLowerBound95: number;
  projectedUpperBound95: number;
  trendVelocityPercent: number; // vs current month
  confidenceScore: number; // 0-100%
  historicalMonthsCount: number;
  historicalMonthlyData: {
    monthKey: string;
    monthName: string;
    actualExpenses: number;
    trendFitted: number;
  }[];
  modelMethod: string;
  categoryForecasts: CategoryForecast[];
  budgetComparison: {
    budgetLimit: number;
    projectedSpending: number;
    projectedDiff: number; // projected - budget
    isOverBudget: boolean;
    overBudgetPercentage: number;
    proactiveAdjustmentAdvice: string;
    suggestedNewBudgetLimit: number;
  };
  keyDrivers: string[];
}

/**
 * Calculates a Machine Learning-inspired projection (Holt-Winters / Damped Linear Regression + Exponential Smoothing)
 * using the last 6 months of historical transaction data.
 */
export function calculateNextMonthForecast(
  transactions: Transaction[],
  overallBudget: OverallBudgetSettings,
  categoryBudgets: CategoryBudget[] = []
): MonthlyForecastResult {
  const trendsAnalysis = getMonthlySpendingTrends(transactions, overallBudget.monthlyLimit, 6);
  const historicalData: MonthlyTrendPoint[] = trendsAnalysis.data || [];

  const now = new Date();
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonthName = nextMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const nextMonthKey = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const expensesHistory: number[] = historicalData.map((d: MonthlyTrendPoint) => d.expenses);
  const n = expensesHistory.length;

  if (n === 0) {
    return {
      nextMonthName,
      nextMonthKey,
      projectedTotalSpending: overallBudget.monthlyLimit || 2500,
      projectedLowerBound80: (overallBudget.monthlyLimit || 2500) * 0.9,
      projectedUpperBound80: (overallBudget.monthlyLimit || 2500) * 1.1,
      projectedLowerBound95: (overallBudget.monthlyLimit || 2500) * 0.82,
      projectedUpperBound95: (overallBudget.monthlyLimit || 2500) * 1.18,
      trendVelocityPercent: 0,
      confidenceScore: 70,
      historicalMonthsCount: 0,
      historicalMonthlyData: [],
      modelMethod: 'Baseline Budget Approximation',
      categoryForecasts: [],
      budgetComparison: {
        budgetLimit: overallBudget.monthlyLimit,
        projectedSpending: overallBudget.monthlyLimit,
        projectedDiff: 0,
        isOverBudget: false,
        overBudgetPercentage: 0,
        proactiveAdjustmentAdvice: 'Begin recording daily transactions to train the predictive model.',
        suggestedNewBudgetLimit: overallBudget.monthlyLimit,
      },
      keyDrivers: ['Awaiting transaction data'],
    };
  }

  // 1. Weighted Exponential Moving Average (WEMA)
  // Weights give exponential precedence to recent months:
  const rawWeights: number[] = expensesHistory.map((_: number, i: number) => Math.pow(1.4, i));
  const sumWeights = rawWeights.reduce((a: number, b: number) => a + b, 0);
  const weights = rawWeights.map((w: number) => w / sumWeights);

  const wema = expensesHistory.reduce((acc: number, val: number, i: number) => acc + val * weights[i], 0);

  // 2. Ordinary Least Squares (OLS) Linear Regression for slope (velocity)
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += expensesHistory[i];
    sumXY += i * expensesHistory[i];
    sumXX += i * i;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX || 1);
  const intercept = meanY - slope * meanX;

  // 3. Fitted historical points & Residual Variance calculation
  const fittedHistory: number[] = expensesHistory.map((_: number, i: number) => intercept + slope * i);
  const residuals: number[] = expensesHistory.map((actual: number, i: number) => actual - fittedHistory[i]);
  const residualVariance =
    residuals.reduce((acc: number, r: number) => acc + r * r, 0) / Math.max(1, n - 2);
  const stdError = Math.sqrt(Math.max(1, residualVariance));

  // 4. Combined Model Prediction with trend damping factor (0.75)
  // Damped trend helps avoid over-extrapolating transient surges
  const dampedOlsNext = meanY + slope * n * 0.75;
  const combinedPrediction = Math.max(100, Math.round(0.6 * wema + 0.4 * dampedOlsNext));

  // 5. Confidence intervals (Z = 1.28 for 80%, Z = 1.96 for 95%)
  const margin80 = Math.round(1.28 * stdError);
  const margin95 = Math.round(1.96 * stdError);

  const projectedLowerBound80 = Math.max(50, combinedPrediction - margin80);
  const projectedUpperBound80 = combinedPrediction + margin80;
  const projectedLowerBound95 = Math.max(50, combinedPrediction - margin95);
  const projectedUpperBound95 = combinedPrediction + margin95;

  const currentMonthActual = expensesHistory[n - 1] || wema;
  const trendVelocityPercent =
    currentMonthActual > 0
      ? Math.round(((combinedPrediction - currentMonthActual) / currentMonthActual) * 100)
      : 0;

  // Model confidence score: scales with number of historical months and low coefficient of variation
  const cv = stdError / (meanY || 1);
  const baseConfidence = Math.min(96, Math.max(65, Math.round(60 + n * 5.5 - cv * 15)));

  // 6. Granular Category-by-Category Forecast
  // Group transactions from the past 6 months by category and month
  const categoryMonthsMap: Record<string, Record<string, number>> = {};

  transactions
    .filter((t: Transaction) => t.type === 'expense')
    .forEach((t: Transaction) => {
      const ym = t.date.slice(0, 7);
      if (!categoryMonthsMap[t.category]) {
        categoryMonthsMap[t.category] = {};
      }
      categoryMonthsMap[t.category][ym] = (categoryMonthsMap[t.category][ym] || 0) + t.amount;
    });

  const allMonthKeys = historicalData.map((d: MonthlyTrendPoint) => d.monthKey);
  const categoryNames = Object.keys(categoryMonthsMap);

  const categoryForecasts: CategoryForecast[] = categoryNames
    .map((catName: string) => {
      const monthAmounts: number[] = allMonthKeys.map((mk: string) => categoryMonthsMap[catName][mk] || 0);
      const catCount = monthAmounts.length;
      const catSum = monthAmounts.reduce((a: number, b: number) => a + b, 0);
      const catAvg = catSum / Math.max(1, catCount);
      const catLast = monthAmounts[catCount - 1] || 0;

      // Category linear trend
      let cSumX = 0,
        cSumY = 0,
        cSumXY = 0,
        cSumXX = 0;
      for (let i = 0; i < catCount; i++) {
        cSumX += i;
        cSumY += monthAmounts[i];
        cSumXY += i * monthAmounts[i];
        cSumXX += i * i;
      }
      const cSlope = (catCount * cSumXY - cSumX * cSumY) / (catCount * cSumXX - cSumX * cSumX || 1);
      const cPred = Math.max(0, Math.round(0.55 * catAvg + 0.45 * (catAvg + cSlope * 0.7)));

      // Trend direction
      const diffPercent = catAvg > 0 ? ((cPred - catAvg) / catAvg) * 100 : 0;
      let trendDirection: 'increasing' | 'decreasing' | 'stable' = 'stable';
      if (diffPercent > 7) trendDirection = 'increasing';
      else if (diffPercent < -7) trendDirection = 'decreasing';

      // Budget limit matching
      const budgetMatch = categoryBudgets.find(
        (b: CategoryBudget) => b.category.toLowerCase() === catName.toLowerCase()
      );
      const currentBudgetLimit = budgetMatch ? budgetMatch.monthlyLimit : undefined;
      const projectedVariance = currentBudgetLimit ? cPred - currentBudgetLimit : 0;

      let riskLevel: 'safe' | 'warning' | 'critical' = 'safe';
      let suggestedAction = 'Spending trajectory aligns with historical targets.';

      if (currentBudgetLimit) {
        if (cPred > currentBudgetLimit * 1.15) {
          riskLevel = 'critical';
          suggestedAction = `Projected to breach budget by $${Math.round(projectedVariance)}. Trim discretionary spend by 15-20%.`;
        } else if (cPred > currentBudgetLimit) {
          riskLevel = 'warning';
          suggestedAction = `Borderline overrun expected. Monitor weekly expenses closely.`;
        } else if (cPred < currentBudgetLimit * 0.75) {
          suggestedAction = `Under-budget cushion available ($${Math.round(-projectedVariance)} surplus). Potential savings reallocation.`;
        }
      } else {
        if (trendDirection === 'increasing') {
          suggestedAction = `Upward acceleration (+${Math.round(diffPercent)}%). Consider establishing a formal monthly envelope.`;
        }
      }

      return {
        category: catName,
        historicalAverage: Math.round(catAvg),
        lastMonthActual: Math.round(catLast),
        projectedAmount: cPred,
        projectedLowerBound: Math.max(0, Math.round(cPred * 0.88)),
        projectedUpperBound: Math.round(cPred * 1.15),
        trendDirection,
        trendPercent: Math.round(diffPercent),
        currentBudgetLimit,
        projectedVariance: Math.round(projectedVariance),
        riskLevel,
        suggestedAction,
      };
    })
    .sort((a: CategoryForecast, b: CategoryForecast) => b.projectedAmount - a.projectedAmount);

  // 7. Overall Budget Comparison & Proactive Action Formulation
  const budgetLimit = overallBudget.monthlyLimit;
  const projectedDiff = combinedPrediction - budgetLimit;
  const isOverBudget = projectedDiff > 0;
  const overBudgetPercentage =
    budgetLimit > 0 ? Math.round((Math.abs(projectedDiff) / budgetLimit) * 100) : 0;

  // Proactive adjustments advice
  let proactiveAdjustmentAdvice = '';
  let suggestedNewBudgetLimit = budgetLimit;

  if (isOverBudget) {
    const topOverCategories = categoryForecasts
      .filter((c: CategoryForecast) => c.projectedVariance > 0)
      .slice(0, 2)
      .map((c: CategoryForecast) => `${c.category} (-$${c.projectedVariance})`);

    const catAdjustText = topOverCategories.length > 0
      ? ` Recommended envelope cuts: ${topOverCategories.join(' and ')}.`
      : '';

    proactiveAdjustmentAdvice = `Projected next month spending ($${combinedPrediction}) exceeds your monthly cap ($${budgetLimit}) by $${projectedDiff} (+${overBudgetPercentage}%).${catAdjustText} Alternatively, adjust overall budget to $${Math.ceil(combinedPrediction / 50) * 50}.`;
    suggestedNewBudgetLimit = Math.ceil(combinedPrediction / 50) * 50;
  } else {
    const surplus = Math.abs(projectedDiff);
    proactiveAdjustmentAdvice = `Excellent trajectory! Projected spend ($${combinedPrediction}) is $${surplus} (${overBudgetPercentage}%) below your cap ($${budgetLimit}). You can safely allocate $${Math.round(surplus * 0.75)} toward your highest-priority savings goals.`;
    suggestedNewBudgetLimit = budgetLimit;
  }

  // Key drivers
  const keyDrivers: string[] = [];
  const topIncreasing = categoryForecasts.filter((c: CategoryForecast) => c.trendDirection === 'increasing').slice(0, 2);
  if (topIncreasing.length > 0) {
    keyDrivers.push(
      `Accelerating outflows in ${topIncreasing.map((c: CategoryForecast) => `${c.category} (+${c.trendPercent}%)`).join(' and ')}`
    );
  }
  if (isOverBudget) {
    keyDrivers.push(`Expected budget overrun of $${projectedDiff} without intervention`);
  } else {
    keyDrivers.push(`Projected surplus buffer of $${Math.abs(projectedDiff)}`);
  }
  if (slope > 15) {
    keyDrivers.push('Upward month-over-month spending momentum');
  } else if (slope < -15) {
    keyDrivers.push('Downward month-over-month expenditure consolidation');
  } else {
    keyDrivers.push('Stable multi-month expenditure equilibrium');
  }

  return {
    nextMonthName,
    nextMonthKey,
    projectedTotalSpending: combinedPrediction,
    projectedLowerBound80,
    projectedUpperBound80,
    projectedLowerBound95,
    projectedUpperBound95,
    trendVelocityPercent,
    confidenceScore: baseConfidence,
    historicalMonthsCount: n,
    historicalMonthlyData: historicalData.map((d: MonthlyTrendPoint, i: number) => ({
      monthKey: d.monthKey,
      monthName: d.shortMonth,
      actualExpenses: Math.round(d.expenses),
      trendFitted: Math.round(fittedHistory[i]),
    })),
    modelMethod: 'Exponential Smoothing (WEMA) + Damped Linear Regression',
    categoryForecasts,
    budgetComparison: {
      budgetLimit,
      projectedSpending: combinedPrediction,
      projectedDiff,
      isOverBudget,
      overBudgetPercentage,
      proactiveAdjustmentAdvice,
      suggestedNewBudgetLimit,
    },
    keyDrivers,
  };
}
