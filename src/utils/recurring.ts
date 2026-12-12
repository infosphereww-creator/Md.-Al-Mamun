import { Transaction, BankAccount, RecurrenceFrequency, RecurringConfig } from '../types';

/**
 * Calculates the next due date based on recurrence frequency and reference date.
 * Returns date in 'YYYY-MM-DD' format.
 */
export function calculateNextDueDate(
  fromDate: string,
  frequency: RecurrenceFrequency,
  dayOfMonth?: number
): string {
  if (!fromDate) {
    fromDate = new Date().toISOString().split('T')[0];
  }

  const parts = fromDate.split('-').map(Number);
  const year = parts[0];
  const month = parts[1] - 1; // 0-indexed JavaScript month
  const day = parts[2];

  const dateObj = new Date(year, month, day);

  switch (frequency) {
    case 'daily': {
      dateObj.setDate(dateObj.getDate() + 1);
      break;
    }
    case 'weekly': {
      dateObj.setDate(dateObj.getDate() + 7);
      break;
    }
    case 'biweekly': {
      dateObj.setDate(dateObj.getDate() + 14);
      break;
    }
    case 'monthly': {
      // Advance by 1 month
      const targetMonth = month + 1;
      const targetYear = year + Math.floor(targetMonth / 12);
      const normalizedMonth = targetMonth % 12;

      // Determine day: either configured dayOfMonth or the original day
      const desiredDay = dayOfMonth && dayOfMonth >= 1 && dayOfMonth <= 31 ? dayOfMonth : day;
      const maxDaysInMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
      const finalDay = Math.min(desiredDay, maxDaysInMonth);

      return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(finalDay).padStart(2, '0')}`;
    }
    case 'yearly': {
      const targetYear = year + 1;
      const maxDaysInMonth = new Date(targetYear, month + 1, 0).getDate();
      const finalDay = Math.min(day, maxDaysInMonth);
      return `${targetYear}-${String(month + 1).padStart(2, '0')}-${String(finalDay).padStart(2, '0')}`;
    }
    default: {
      dateObj.setMonth(dateObj.getMonth() + 1);
      break;
    }
  }

  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns human-readable label for frequency and optional day
 */
export function getFrequencyLabel(frequency: RecurrenceFrequency, dayOfMonth?: number): string {
  switch (frequency) {
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'biweekly':
      return 'Every 2 Weeks';
    case 'monthly':
      if (dayOfMonth) {
        const suffix =
          dayOfMonth % 10 === 1 && dayOfMonth !== 11
            ? 'st'
            : dayOfMonth % 10 === 2 && dayOfMonth !== 12
            ? 'nd'
            : dayOfMonth % 10 === 3 && dayOfMonth !== 13
            ? 'rd'
            : 'th';
        return `Monthly (${dayOfMonth}${suffix})`;
      }
      return 'Monthly';
    case 'yearly':
      return 'Yearly';
    default:
      return frequency;
  }
}

/**
 * Calculates monthly equivalent cost of a recurring transaction
 */
export function calculateMonthlyEquivalent(amount: number, frequency: RecurrenceFrequency): number {
  switch (frequency) {
    case 'daily':
      return amount * 30.42;
    case 'weekly':
      return amount * 4.33;
    case 'biweekly':
      return amount * 2.17;
    case 'monthly':
      return amount;
    case 'yearly':
      return amount / 12;
    default:
      return amount;
  }
}

/**
 * Finds all due dates for an active recurring template up to a given date (defaults to today)
 */
export function getPendingRecurringDueDates(
  template: Transaction,
  upToDate = new Date().toISOString().split('T')[0]
): string[] {
  if (!template.isRecurring || !template.recurrence) return [];
  const rec = template.recurrence;
  if (rec.status !== 'active') return [];

  const dueDates: string[] = [];
  const frequency = rec.frequency;
  const dayOfMonth = rec.dayOfMonth;
  const endDate = rec.endDate;

  // Starting point: if lastGeneratedDate exists, start checking next date after that;
  // otherwise, start from startDate or template.date
  let currentCheck: string;
  if (rec.lastGeneratedDate) {
    currentCheck = calculateNextDueDate(rec.lastGeneratedDate, frequency, dayOfMonth);
  } else {
    currentCheck = rec.startDate || template.date;
  }

  const maxCycles = 24; // Safety cap to avoid infinite loops
  let count = 0;

  while (currentCheck <= upToDate && count < maxCycles) {
    if (endDate && currentCheck > endDate) {
      break;
    }
    dueDates.push(currentCheck);
    currentCheck = calculateNextDueDate(currentCheck, frequency, dayOfMonth);
    count++;
  }

  return dueDates;
}

/**
 * Automatic engine: evaluates all recurring transactions and generates any due occurrences.
 * Updates bank account balances accordingly.
 */
export function processDueRecurringTransactions(
  transactions: Transaction[],
  bankAccounts: BankAccount[],
  today = new Date().toISOString().split('T')[0]
): {
  updatedTransactions: Transaction[];
  updatedBankAccounts: BankAccount[];
  createdTransactions: Transaction[];
  newlyCreatedCount: number;
} {
  // Find all recurring templates
  const recurringTemplates = transactions.filter(
    (t) => t.isRecurring && t.recurrence && t.recurrence.status === 'active' && t.recurrence.autoCreate !== false
  );

  if (recurringTemplates.length === 0) {
    return {
      updatedTransactions: transactions,
      updatedBankAccounts: bankAccounts,
      createdTransactions: [],
      newlyCreatedCount: 0,
    };
  }

  const newlyCreated: Transaction[] = [];
  const templateUpdates: Record<string, { lastGeneratedDate: string; nextDueDate: string }> = {};

  // For bank balance updates
  const accountAdjustments: Record<string, number> = {};

  // Existing generated periods / dates map for fast lookup
  const existingGeneratedMap = new Set<string>();
  transactions.forEach((tx) => {
    if (tx.recurringTemplateId && tx.generatedPeriod) {
      existingGeneratedMap.add(`${tx.recurringTemplateId}_${tx.generatedPeriod}`);
    } else if (tx.recurringTemplateId && tx.date) {
      existingGeneratedMap.add(`${tx.recurringTemplateId}_${tx.date}`);
    }
  });

  recurringTemplates.forEach((template) => {
    const rec = template.recurrence!;
    const dueDates = getPendingRecurringDueDates(template, today);

    let latestGeneratedDate = rec.lastGeneratedDate || template.date;

    dueDates.forEach((dueDate) => {
      const key = `${template.id}_${dueDate}`;

      // Check if already exists (either as the template itself if template.date === dueDate, or as child)
      if (template.date === dueDate && !rec.lastGeneratedDate) {
        // Template itself is already recorded for this initial date
        latestGeneratedDate = dueDate;
        return;
      }

      if (existingGeneratedMap.has(key)) {
        latestGeneratedDate = dueDate;
        return;
      }

      // Generate the new transaction instance
      const newTx: Transaction = {
        id: `tx_rec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: template.type,
        amount: template.amount,
        category: template.category,
        subCategory: template.subCategory,
        date: dueDate,
        time: template.time || '09:00',
        paymentMethod: template.paymentMethod,
        account: template.account,
        merchant: template.merchant,
        notes: template.notes
          ? `${template.notes} (Auto-Recurring: ${getFrequencyLabel(rec.frequency)})`
          : `Auto-Recurring: ${getFrequencyLabel(rec.frequency)} ${template.category}`,
        tags: Array.from(
          new Set([...(template.tags || []), 'recurring', 'auto-generated', rec.frequency])
        ),
        isAutoGenerated: true,
        recurringTemplateId: template.id,
        generatedPeriod: dueDate,
        createdAt: Date.now(),
      };

      newlyCreated.push(newTx);
      existingGeneratedMap.add(key);
      latestGeneratedDate = dueDate;

      // Track bank account balance change
      if (template.account) {
        const delta = template.type === 'income' ? template.amount : -template.amount;
        accountAdjustments[template.account] = (accountAdjustments[template.account] || 0) + delta;
      }
    });

    const nextDue = calculateNextDueDate(latestGeneratedDate, rec.frequency, rec.dayOfMonth);
    templateUpdates[template.id] = {
      lastGeneratedDate: latestGeneratedDate,
      nextDueDate: nextDue,
    };
  });

  if (newlyCreated.length === 0) {
    return {
      updatedTransactions: transactions,
      updatedBankAccounts: bankAccounts,
      createdTransactions: [],
      newlyCreatedCount: 0,
    };
  }

  // Update existing templates with new nextDueDate and lastGeneratedDate
  const updatedTransactions = [
    ...newlyCreated,
    ...transactions.map((tx) => {
      const update = templateUpdates[tx.id];
      if (update && tx.recurrence) {
        return {
          ...tx,
          recurrence: {
            ...tx.recurrence,
            lastGeneratedDate: update.lastGeneratedDate,
            nextDueDate: update.nextDueDate,
          },
        };
      }
      return tx;
    }),
  ];

  // Update bank account balances
  const updatedBankAccounts = bankAccounts.map((acc) => {
    const diff = accountAdjustments[acc.accountName];
    if (diff !== undefined && diff !== 0) {
      return {
        ...acc,
        balance: parseFloat((acc.balance + diff).toFixed(2)),
      };
    }
    return acc;
  });

  return {
    updatedTransactions,
    updatedBankAccounts,
    createdTransactions: newlyCreated,
    newlyCreatedCount: newlyCreated.length,
  };
}

/**
 * Returns comprehensive recurring transaction analytics and metrics
 */
export function getRecurringMetrics(transactions: Transaction[]) {
  const recurringTemplates = transactions.filter((t) => t.isRecurring && t.recurrence);
  const activeTemplates = recurringTemplates.filter((t) => t.recurrence?.status === 'active');
  const pausedTemplates = recurringTemplates.filter((t) => t.recurrence?.status === 'paused');

  let monthlyRecurringExpenses = 0;
  let monthlyRecurringIncome = 0;

  activeTemplates.forEach((t) => {
    const equiv = calculateMonthlyEquivalent(t.amount, t.recurrence!.frequency);
    if (t.type === 'expense') {
      monthlyRecurringExpenses += equiv;
    } else {
      monthlyRecurringIncome += equiv;
    }
  });

  const today = new Date().toISOString().split('T')[0];

  // Sorted upcoming recurring items
  const upcomingList = activeTemplates
    .map((t) => {
      const nextDue = t.recurrence?.nextDueDate || calculateNextDueDate(t.date, t.recurrence!.frequency, t.recurrence?.dayOfMonth);
      const dueDateObj = new Date(nextDue + 'T00:00:00');
      const todayObj = new Date(today + 'T00:00:00');
      const diffDays = Math.ceil((dueDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));

      return {
        template: t,
        nextDueDate: nextDue,
        diffDays,
      };
    })
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

  return {
    totalTemplates: recurringTemplates.length,
    activeCount: activeTemplates.length,
    pausedCount: pausedTemplates.length,
    monthlyRecurringExpenses,
    monthlyRecurringIncome,
    netRecurringFlow: monthlyRecurringIncome - monthlyRecurringExpenses,
    upcomingList,
  };
}
