import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { BudgetAlertsView } from './components/BudgetAlertsView';
import { ReceiptScannerView } from './components/ReceiptScannerView';
import { BankSyncView } from './components/BankSyncView';
import { SavingsProjectionsView } from './components/SavingsProjectionsView';
import { DebtPayoffView } from './components/DebtPayoffView';
import { BalanceSheetView } from './components/BalanceSheetView';
import { AnalyticsView } from './components/AnalyticsView';
import { AddTransactionModal } from './components/AddTransactionModal';
import { TransferAccountModal } from './components/TransferAccountModal';
import { PWAInstallModal } from './components/PWAInstallModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { FinancialReportModal, FinancialReportTab } from './components/FinancialReportModal';
import {
  SecurityLockScreen,
  SecuritySettings,
} from './components/SecurityLockScreen';
import { GoogleDriveSyncModal } from './components/GoogleDriveSyncModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import confetti from 'canvas-confetti';
import { OfflineIndicator } from './components/OfflineIndicator';
import { User } from 'firebase/auth';
import { RefreshCw, X, ArrowLeft, Home } from 'lucide-react';
import { useAppUpdater } from './hooks/useAppUpdater';
import { useTranslation } from './i18n';
import {
  createPinSalt,
  hashPinWithSalt,
  normalizeSecuritySettings,
} from './utils/deviceLock';
import {
  AppBackupData,
  getDriveAccessToken,
  initDriveAuth,
} from './utils/googleDriveBackup';

import {
  Transaction,
  TransactionType,
  CategoryBudget,
  OverallBudgetSettings,
  SavingsGoal,
  BankAccount,
  DebtAccount,
  CustomBalanceSheetItem,
  SpendingAlert,
  CategoryMeta,
  DEFAULT_CATEGORIES,
} from './types';

import {
  INITIAL_TRANSACTIONS,
  INITIAL_CATEGORY_BUDGETS,
  INITIAL_OVERALL_BUDGET,
  INITIAL_SAVINGS_GOALS,
  INITIAL_BANK_ACCOUNTS,
  INITIAL_DEBT_ACCOUNTS,
  INITIAL_SPENDING_ALERTS,
} from './data/initialData';

import { evaluateSpendingAlerts } from './utils/finance';
import { processDueRecurringTransactions } from './utils/recurring';
import { buildBalanceSheetSchedule } from './utils/balanceSheetSchedule';

// Synthesized audio chime via Web Audio API for alert feedback
function playChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch (e) {
    // Audio context may require user interaction
  }
}

/**
 * Ensures all transactions have strictly unique IDs across the application,
 * automatically healing any previously stored collisions in localStorage.
 */
function deduplicateTransactions(list: Transaction[]): Transaction[] {
  const seenIds = new Set<string>();
  const result: Transaction[] = [];

  for (const t of list) {
    if (!t || typeof t !== 'object') continue;
    if (!t.id || seenIds.has(t.id)) {
      const uniqueId = t.id
        ? `${t.id}_dup_${Math.random().toString(36).slice(2, 7)}`
        : `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      seenIds.add(uniqueId);
      result.push({ ...t, id: uniqueId });
    } else {
      seenIds.add(t.id);
      result.push(t);
    }
  }

  return result;
}

export default function App() {
  const { t } = useTranslation();
  // Cross-device PWA & Service Worker auto-updater
  const appUpdate = useAppUpdater();

  // Navigation
  const [activeTab, setActiveTab] = useState('dashboard');

  // Security Lock & Device-Matched Biometric / PIN State
  const initialSecurityNormalized = useMemo(() => {
    try {
      const saved = localStorage.getItem('dailyspend_security_settings');
      return normalizeSecuritySettings(saved ? JSON.parse(saved) : null);
    } catch {
      return normalizeSecuritySettings(null);
    }
  }, []);

  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>(
    initialSecurityNormalized.settings
  );
  const [pendingLegacyPin, setPendingLegacyPin] = useState<string | undefined>(
    initialSecurityNormalized.legacyPinToMigrate
  );
  const [isLocked, setIsLocked] = useState<boolean>(
    initialSecurityNormalized.settings.isLockEnabled
  );
  const [isSecuritySettingsOpen, setIsSecuritySettingsOpen] = useState(false);

  // Automatically migrate any legacy plaintext PIN into salted SHA-256 and strip plaintext
  useEffect(() => {
    if (!pendingLegacyPin) return;
    let cancelled = false;
    const migrate = async () => {
      try {
        const salt = createPinSalt();
        const pinHash = await hashPinWithSalt(pendingLegacyPin, salt);
        if (cancelled) return;
        setSecuritySettings((prev) => {
          const updated: SecuritySettings = {
            ...prev,
            pinHash,
            pinSalt: salt,
            pinLength: pendingLegacyPin.length === 6 ? 6 : 4,
          };
          localStorage.setItem('dailyspend_security_settings', JSON.stringify(updated));
          return updated;
        });
        setPendingLegacyPin(undefined);
      } catch {
        // ignore migration failure
      }
    };
    migrate();
    return () => {
      cancelled = true;
    };
  }, [pendingLegacyPin]);

  const handleUpdateSecuritySettings = useCallback((newSettings: SecuritySettings) => {
    setSecuritySettings(newSettings);
    localStorage.setItem('dailyspend_security_settings', JSON.stringify(newSettings));
  }, []);

  // Inactivity Auto-Lock Timer
  useEffect(() => {
    const hasConfiguredLock = Boolean(
      (securitySettings.pinHash && securitySettings.pinSalt) ||
        pendingLegacyPin ||
        (securitySettings.biometricsEnabled && securitySettings.webAuthnCredentialId)
    );
    if (!securitySettings.isLockEnabled || !hasConfiguredLock || securitySettings.autoLockMinutes === -1) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const timeoutMs = securitySettings.autoLockMinutes * 60 * 1000;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (timeoutMs > 0) {
        timeoutId = setTimeout(() => {
          setIsLocked(true);
        }, timeoutMs);
      }
    };

    const events = ['mousemove', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && securitySettings.autoLockMinutes === 0) {
        setIsLocked(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    resetTimer();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    securitySettings.isLockEnabled,
    securitySettings.autoLockMinutes,
    securitySettings.pinHash,
    securitySettings.pinSalt,
    securitySettings.biometricsEnabled,
    securitySettings.webAuthnCredentialId,
    pendingLegacyPin,
  ]);

  // Google Drive Auth & Sync Modal State
  const [isDriveSyncModalOpen, setIsDriveSyncModalOpen] = useState(false);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [needsDriveAuth, setNeedsDriveAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (user) => {
        setDriveUser(user);
        setNeedsDriveAuth(false);
      },
      (user) => {
        setDriveUser(user);
        setNeedsDriveAuth(!getDriveAccessToken());
      }
    );
    return () => unsubscribe();
  }, []);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalDefaultType, setAddModalDefaultType] = useState<TransactionType>('expense');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportModalInitialTab, setReportModalInitialTab] =
    useState<FinancialReportTab>('income_expense');
  const [reportModalOpenNonce, setReportModalOpenNonce] = useState(0);

  const handleOpenReportModal = useCallback((tab: FinancialReportTab = 'income_expense') => {
    setReportModalInitialTab(tab);
    setReportModalOpenNonce((n) => n + 1);
    setIsReportModalOpen(true);
  }, []);

  // Core Financial State loaded from localStorage or initialized with realistic defaults
  const [categories, setCategories] = useState<CategoryMeta[]>(() => {
    const saved = localStorage.getItem('dailyspend_categories');
    return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
  });

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const saved = localStorage.getItem('dailyspend_transactions');
    if (!saved) return deduplicateTransactions(INITIAL_TRANSACTIONS);
    try {
      const parsed: Transaction[] = JSON.parse(saved);
      const nowMs = Date.now();
      const hasPriorMonths = parsed.some((t) => {
        const d = new Date(t.date + 'T00:00:00').getTime();
        return nowMs - d > 32 * 86400000;
      });
      let baseList = parsed;
      if (!hasPriorMonths) {
        const existingIds = new Set(parsed.map((p) => p.id));
        const missingHist = INITIAL_TRANSACTIONS.filter((t) => !existingIds.has(t.id));
        baseList = [...parsed, ...missingHist];
      }
      const sanitized = deduplicateTransactions(baseList);
      if (sanitized.length !== parsed.length || sanitized.some((t, i) => t.id !== parsed[i]?.id)) {
        try {
          localStorage.setItem('dailyspend_transactions', JSON.stringify(sanitized));
        } catch {
          // ignore storage error
        }
      }
      return sanitized;
    } catch {
      return deduplicateTransactions(INITIAL_TRANSACTIONS);
    }
  });

  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>(() => {
    const saved = localStorage.getItem('dailyspend_category_budgets');
    return saved ? JSON.parse(saved) : INITIAL_CATEGORY_BUDGETS;
  });

  const [overallBudget, setOverallBudget] = useState<OverallBudgetSettings>(() => {
    const saved = localStorage.getItem('dailyspend_overall_budget');
    return saved ? JSON.parse(saved) : INITIAL_OVERALL_BUDGET;
  });

  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(() => {
    const saved = localStorage.getItem('dailyspend_savings_goals');
    return saved ? JSON.parse(saved) : INITIAL_SAVINGS_GOALS;
  });

  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(() => {
    const saved = localStorage.getItem('dailyspend_bank_accounts');
    if (!saved) return INITIAL_BANK_ACCOUNTS;
    try {
      const parsed: BankAccount[] = JSON.parse(saved);
      const hasCash = parsed.some(
        (a) => a.accountType === 'cash' || a.isCash || a.accountName.toLowerCase().includes('cash')
      );
      let list = parsed;
      if (!hasCash) {
        const cashAcc: BankAccount = {
          id: 'acc_cash_wallet',
          institutionName: 'Physical Cash',
          accountName: 'Cash Wallet',
          accountType: 'cash',
          accountNumberLast4: 'CASH',
          balance: 385.0,
          currency: overallBudget.currency || 'BDT',
          lastSyncedAt: new Date().toISOString(),
          status: 'connected',
          logoColor: '#10B981',
          isCash: true,
          isDefault: true,
          notes: 'Physical cash notes & pocket currency',
        };
        list = [...parsed, cashAcc];
      }
      // Sync stale USD currency on accounts when active currency is BDT
      if ((overallBudget.currency || 'BDT') === 'BDT') {
        list = list.map((a) =>
          !a.currency || a.currency === 'USD' ? { ...a, currency: 'BDT' } : a
        );
      }
      // Ensure at least one account is marked default (prefer Cash)
      const hasDefault = list.some((a) => a.isDefault);
      if (!hasDefault) {
        list = list.map((a) =>
          a.accountType === 'cash' || a.isCash || a.accountName.toLowerCase().includes('cash')
            ? { ...a, isDefault: true }
            : a
        );
      }
      return list;
    } catch {
      return INITIAL_BANK_ACCOUNTS;
    }
  });

  const [debtAccounts, setDebtAccounts] = useState<DebtAccount[]>(() => {
    const saved = localStorage.getItem('dailyspend_debt_accounts');
    if (!saved) return INITIAL_DEBT_ACCOUNTS;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : INITIAL_DEBT_ACCOUNTS;
    } catch {
      return INITIAL_DEBT_ACCOUNTS;
    }
  });

  const [alerts, setAlerts] = useState<SpendingAlert[]>(() => {
    const saved = localStorage.getItem('dailyspend_alerts');
    return saved ? JSON.parse(saved) : INITIAL_SPENDING_ALERTS;
  });

  const [customBalanceItems, setCustomBalanceItems] = useState<CustomBalanceSheetItem[]>(() => {
    const saved = localStorage.getItem('dailyspend_custom_balance_items');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // LocalStorage sync
  useEffect(() => {
    localStorage.setItem('dailyspend_categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem('dailyspend_transactions', JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    localStorage.setItem('dailyspend_category_budgets', JSON.stringify(categoryBudgets));
  }, [categoryBudgets]);

  useEffect(() => {
    localStorage.setItem('dailyspend_overall_budget', JSON.stringify(overallBudget));
  }, [overallBudget]);

  useEffect(() => {
    localStorage.setItem('dailyspend_savings_goals', JSON.stringify(savingsGoals));
  }, [savingsGoals]);

  useEffect(() => {
    localStorage.setItem('dailyspend_bank_accounts', JSON.stringify(bankAccounts));
  }, [bankAccounts]);

  useEffect(() => {
    localStorage.setItem('dailyspend_debt_accounts', JSON.stringify(debtAccounts));
  }, [debtAccounts]);

  useEffect(() => {
    localStorage.setItem('dailyspend_alerts', JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    localStorage.setItem('dailyspend_custom_balance_items', JSON.stringify(customBalanceItems));
  }, [customBalanceItems]);

  // Dynamic alert checking engine whenever transactions or budgets update
  useEffect(() => {
    const evaluatedAlerts = evaluateSpendingAlerts(transactions, categoryBudgets, overallBudget);
    if (evaluatedAlerts.length > 0) {
      setAlerts((prev) => {
        // Merge without duplicating by ID
        const existingIds = new Set(prev.map((a) => a.id));
        const newUnseen = evaluatedAlerts.filter((a) => !existingIds.has(a.id));
        if (newUnseen.length > 0) {
          playChime();
          return [...newUnseen, ...prev];
        }
        return prev;
      });
    }
  }, [transactions, categoryBudgets, overallBudget]);

  // Automatic engine: detects and creates due recurring transactions on load
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    const result = processDueRecurringTransactions(transactions, bankAccounts, today);

    if (result.newlyCreatedCount > 0) {
      setTransactions(result.updatedTransactions);
      setBankAccounts(result.updatedBankAccounts);

      const itemsSummary = result.createdTransactions
        .map((t) => t.merchant || t.category)
        .slice(0, 3)
        .join(', ');

      const alertMsg = `Automatically recorded ${result.newlyCreatedCount} due recurring transaction${
        result.newlyCreatedCount > 1 ? 's' : ''
      }: ${itemsSummary}${result.createdTransactions.length > 3 ? ' and more' : ''}.`;

      const recurringAlert: SpendingAlert = {
        id: `alert_recurring_${Date.now()}`,
        type: 'info',
        title: '🔁 Recurring Transactions Processed',
        message: alertMsg,
        timestamp: new Date().toISOString(),
        isRead: false,
      };

      setAlerts((prev) => [recurringAlert, ...prev]);
      playChime();
    }
  }, []);

  // Live Net Worth (Assets minus Liabilities) synchronized with Balance Sheet
  const totalBalance = useMemo(() => {
    return buildBalanceSheetSchedule({
      bankAccounts,
      savingsGoals,
      debtAccounts,
      customItems: customBalanceItems,
    }).netWorth;
  }, [bankAccounts, savingsGoals, debtAccounts, customBalanceItems]);

  // Transaction Handlers
  const handleSaveTransaction = useCallback((txData: Omit<Transaction, 'id' | 'createdAt'>) => {
    if (editingTransaction) {
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === editingTransaction.id
            ? { ...txData, id: editingTransaction.id, createdAt: editingTransaction.createdAt }
            : t
        )
      );
      setEditingTransaction(null);
    } else {
      const newTx: Transaction = {
        ...txData,
        id: `tx_${Date.now()}`,
        createdAt: Date.now(),
      };
      setTransactions((prev) => [newTx, ...prev]);

      // Update associated bank account balance if applicable
      setBankAccounts((prev) =>
        prev.map((acc) => {
          if (acc.accountName === newTx.account) {
            const diff = newTx.type === 'income' ? newTx.amount : -newTx.amount;
            return { ...acc, balance: parseFloat((acc.balance + diff).toFixed(2)) };
          }
          return acc;
        })
      );
    }
  }, [editingTransaction]);

  const handleDeleteTransaction = useCallback((id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleBulkDeleteTransactions = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    setTransactions((prev) => prev.filter((t) => !idSet.has(t.id)));
    playChime();
  }, []);

  const handleBulkChangeCategory = useCallback(
    (ids: string[], newCategory: string, newSubCategory?: string) => {
      const idSet = new Set(ids);
      setTransactions((prev) =>
        prev.map((t) =>
          idSet.has(t.id)
            ? { ...t, category: newCategory, subCategory: newSubCategory || undefined }
            : t
        )
      );
      playChime();
    },
    []
  );

  const handleEditTransaction = useCallback((tx: Transaction) => {
    setEditingTransaction(tx);
    setIsAddModalOpen(true);
  }, []);

  const handleImportTransactions = useCallback((importedTxs: Transaction[]) => {
    setTransactions((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const sanitizedImport = importedTxs.map((t) => {
        if (!t.id || existingIds.has(t.id)) {
          const uniqueId = `${t.id || 'tx_import'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          existingIds.add(uniqueId);
          return { ...t, id: uniqueId };
        }
        existingIds.add(t.id);
        return t;
      });
      return [...sanitizedImport, ...prev];
    });
    // Also update bank account balance if applicable
    importedTxs.forEach((tx) => {
      setBankAccounts((prev) =>
        prev.map((acc) => {
          if (acc.accountName === tx.account) {
            const diff = tx.type === 'income' ? tx.amount : -tx.amount;
            return { ...acc, balance: parseFloat((acc.balance + diff).toFixed(2)) };
          }
          return acc;
        })
      );
    });
    playChime();
  }, []);

  // Primary Action Handlers: Add Income, Add Expense, Transfer Between Accounts
  const handleOpenAddIncome = useCallback(() => {
    setAddModalDefaultType('income');
    setEditingTransaction(null);
    setIsAddModalOpen(true);
  }, []);

  const handleOpenAddExpense = useCallback(() => {
    setAddModalDefaultType('expense');
    setEditingTransaction(null);
    setIsAddModalOpen(true);
  }, []);

  const handleOpenTransfer = useCallback(() => {
    setIsTransferModalOpen(true);
  }, []);

  const handleOpenDownloadPWA = useCallback(() => {
    setIsDownloadModalOpen(true);
  }, []);

  const handleExecuteTransfer = useCallback(
    ({
      fromAccountId,
      toAccountId,
      amount,
      date,
      time,
      notes,
    }: {
      fromAccountId: string;
      toAccountId: string;
      amount: number;
      date: string;
      time: string;
      notes: string;
    }) => {
      const fromAcc = bankAccounts.find((a) => a.id === fromAccountId);
      const toAcc = bankAccounts.find((a) => a.id === toAccountId);
      if (!fromAcc || !toAcc || amount <= 0) return;

      // Update both account balances atomically
      setBankAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id === fromAccountId) {
            return { ...acc, balance: parseFloat((acc.balance - amount).toFixed(2)) };
          }
          if (acc.id === toAccountId) {
            return { ...acc, balance: parseFloat((acc.balance + amount).toFixed(2)) };
          }
          return acc;
        })
      );

      // Record matching transactions for accurate financial audit & history
      const now = Date.now();
      const outTx: Transaction = {
        id: `tx_tr_out_${now}`,
        type: 'expense',
        amount,
        category: 'Transfer & Adjustments',
        subCategory: 'Account Transfer Out',
        date,
        time,
        paymentMethod: fromAcc.isCash ? 'Cash' : 'Bank Account',
        account: fromAcc.accountName,
        merchant: `Transfer to ${toAcc.accountName}`,
        notes: notes || `Transfer to ${toAcc.accountName}`,
        createdAt: now,
      };

      const inTx: Transaction = {
        id: `tx_tr_in_${now}`,
        type: 'income',
        amount,
        category: 'Transfer & Adjustments',
        subCategory: 'Account Transfer In',
        date,
        time,
        paymentMethod: toAcc.isCash ? 'Cash' : 'Bank Account',
        account: toAcc.accountName,
        merchant: `Transfer from ${fromAcc.accountName}`,
        notes: notes || `Transfer from ${fromAcc.accountName}`,
        createdAt: now + 1,
      };

      setTransactions((prev) => [inTx, outTx, ...prev]);

      try {
        confetti({
          particleCount: 50,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#10B981', '#6366F1', '#3B82F6', '#F59E0B'],
        });
      } catch {
        // Confetti fallback
      }

      playChime();
    },
    [bankAccounts]
  );

  // Recurring Transaction Handlers
  const handleTriggerRecurringProcessing = useCallback(() => {
    const today = new Date().toISOString().split('T')[0];
    const result = processDueRecurringTransactions(transactions, bankAccounts, today);

    if (result.newlyCreatedCount > 0) {
      setTransactions(result.updatedTransactions);
      setBankAccounts(result.updatedBankAccounts);
      playChime();
      return { success: true, count: result.newlyCreatedCount };
    }
    return { success: false, count: 0 };
  }, [transactions, bankAccounts]);

  const handleToggleRecurringStatus = useCallback((id: string) => {
    setTransactions((prev) =>
      prev.map((t) => {
        if (t.id === id && t.recurrence) {
          const nextStatus = t.recurrence.status === 'active' ? 'paused' : 'active';
          return {
            ...t,
            recurrence: {
              ...t.recurrence,
              status: nextStatus,
            },
          };
        }
        return t;
      })
    );
  }, []);

  // Budget Handlers
  const handleUpdateOverallBudget = useCallback((settings: OverallBudgetSettings) => {
    setOverallBudget(settings);
  }, []);

  const handleUpdateCategoryBudget = useCallback((updated: CategoryBudget) => {
    setCategoryBudgets((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  const handleAddCategoryBudget = useCallback((newBudget: CategoryBudget) => {
    setCategoryBudgets((prev) => [...prev, newBudget]);
  }, []);

  const handleDeleteCategoryBudget = useCallback((id: string) => {
    setCategoryBudgets((prev) => prev.filter((b) => b.id !== id));
  }, []);

  // Category & Sub-category Handlers
  const handleAddSubCategory = useCallback((categoryName: string, subCategoryName: string) => {
    setCategories((prev) =>
      prev.map((cat) => {
        if (cat.name === categoryName) {
          const existing = cat.subCategories || [];
          if (existing.some((s) => s.name.toLowerCase() === subCategoryName.toLowerCase())) return cat;
          return {
            ...cat,
            subCategories: [...existing, { id: `sub_${Date.now()}`, name: subCategoryName }],
          };
        }
        return cat;
      })
    );
  }, []);

  // Alert Handlers
  const handleDismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleClearAllAlerts = useCallback(() => {
    setAlerts([]);
  }, []);

  const handleTriggerTestAlert = useCallback(() => {
    playChime();
    const testAlert: SpendingAlert = {
      id: `test_${Date.now()}`,
      type: 'warning',
      title: '⚠️ Test Alert: Dining Spending Limit',
      message: 'This is a simulation of your customizable monthly threshold alert. Spending limit is currently at 84%!',
      timestamp: new Date().toISOString(),
      isRead: false,
      category: 'Food & Dining',
      percentUsed: 84,
    };
    setAlerts((prev) => [testAlert, ...prev]);
  }, []);

  // Bank Handlers
  const handleAddBankAccount = useCallback((acc: BankAccount, initialTx: Transaction[] = []) => {
    setBankAccounts((prev) => [acc, ...prev]);
    if (initialTx.length > 0) {
      setTransactions((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const sanitizedNew = initialTx.map((t) => {
          if (!t.id || existingIds.has(t.id)) {
            const uniqueId = `${t.id || 'tx_bank'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            existingIds.add(uniqueId);
            return { ...t, id: uniqueId };
          }
          existingIds.add(t.id);
          return t;
        });
        return [...sanitizedNew, ...prev];
      });
    }
  }, []);

  const handleRefreshAccount = useCallback((id: string) => {
    setBankAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === id) {
          return {
            ...acc,
            lastSyncedAt: new Date().toISOString(),
            balance: parseFloat((acc.balance + (Math.random() > 0.5 ? -15.5 : 24.0)).toFixed(2)),
          };
        }
        return acc;
      })
    );
  }, []);

  const handleDisconnectAccount = useCallback((id: string) => {
    setBankAccounts((prev) => prev.filter((a) => a.id !== id));
    playChime();
  }, []);

  const handleUpdateBankAccount = useCallback((updated: BankAccount) => {
    setBankAccounts((prev) => {
      const oldAcc = prev.find((a) => a.id === updated.id);
      if (oldAcc && oldAcc.accountName !== updated.accountName) {
        setTransactions((txs) =>
          txs.map((t) => (t.account === oldAcc.accountName ? { ...t, account: updated.accountName } : t))
        );
      }
      return prev.map((a) => (a.id === updated.id ? updated : a));
    });
    playChime();
  }, []);

  const handleDeleteBankAccount = useCallback((id: string) => {
    setBankAccounts((prev) => prev.filter((a) => a.id !== id));
    playChime();
  }, []);

  const handleSetDefaultBankAccount = useCallback((id: string) => {
    setBankAccounts((prev) =>
      prev.map((acc) => ({
        ...acc,
        isDefault: acc.id === id,
      }))
    );
    playChime();
  }, []);

  const handleImportBankTransactions = useCallback((txs: Transaction[]) => {
    setTransactions((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const sanitizedNew = txs.map((t) => {
        if (!t.id || existingIds.has(t.id)) {
          const uniqueId = `${t.id || 'tx_bank'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          existingIds.add(uniqueId);
          return { ...t, id: uniqueId };
        }
        existingIds.add(t.id);
        return t;
      });
      return [...sanitizedNew, ...prev];
    });
  }, []);

  // Savings Goal Handlers
  const handleAddGoal = useCallback((goal: SavingsGoal) => {
    setSavingsGoals((prev) => [goal, ...prev]);
  }, []);

  const handleUpdateGoal = useCallback((goal: SavingsGoal) => {
    setSavingsGoals((prev) => prev.map((g) => (g.id === goal.id ? goal : g)));
  }, []);

  const handleDeleteGoal = useCallback((id: string) => {
    setSavingsGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  // Debt Payoff Handlers
  const handleAddDebt = useCallback((debt: DebtAccount) => {
    setDebtAccounts((prev) => [debt, ...prev]);
    playChime();
  }, []);

  const handleUpdateDebt = useCallback((debt: DebtAccount) => {
    setDebtAccounts((prev) => prev.map((d) => (d.id === debt.id ? debt : d)));
  }, []);

  const handleDeleteDebt = useCallback((id: string) => {
    setDebtAccounts((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const handleRecordDebtPayment = useCallback(
    ({
      debtId,
      amount,
      date,
      sourceAccountId,
      logTransaction,
      notes,
    }: {
      debtId: string;
      amount: number;
      date: string;
      sourceAccountId?: string;
      logTransaction: boolean;
      notes?: string;
    }) => {
      if (amount <= 0) return;

      const targetDebt = debtAccounts.find((d) => d.id === debtId);
      if (!targetDebt) return;

      const appliedAmount = Math.min(targetDebt.balance, amount);
      const nextBalance = parseFloat(Math.max(0, targetDebt.balance - appliedAmount).toFixed(2));

      setDebtAccounts((prev) =>
        prev.map((d) => (d.id === debtId ? { ...d, balance: nextBalance } : d))
      );

      const sourceAcc = sourceAccountId
        ? bankAccounts.find((a) => a.id === sourceAccountId)
        : undefined;

      if (targetDebt.linkedBankAccountId || (logTransaction && sourceAcc)) {
        setBankAccounts((prev) =>
          prev.map((acc) => {
            if (targetDebt.linkedBankAccountId && acc.id === targetDebt.linkedBankAccountId) {
              // Credit accounts hold negative balance for owed debt; paying reduces debt toward 0
              const updatedCreditBal =
                acc.accountType === 'credit'
                  ? parseFloat((acc.balance + appliedAmount).toFixed(2))
                  : parseFloat(Math.max(0, acc.balance - appliedAmount).toFixed(2));
              return { ...acc, balance: updatedCreditBal };
            }
            if (logTransaction && sourceAcc && acc.id === sourceAcc.id) {
              return { ...acc, balance: parseFloat((acc.balance - appliedAmount).toFixed(2)) };
            }
            return acc;
          })
        );
      }

      if (logTransaction) {
        const nowTs = Date.now();
        const paymentTx: Transaction = {
          id: `tx_debt_${nowTs}`,
          type: 'expense',
          amount: appliedAmount,
          category: 'Utilities & Bills',
          subCategory: 'Debt Payoff',
          date,
          time: new Date().toTimeString().slice(0, 5),
          paymentMethod: sourceAcc?.isCash ? 'Cash' : 'Bank Account',
          account: sourceAcc ? sourceAcc.accountName : 'Bank Account',
          merchant: targetDebt.name,
          notes: notes || `Debt payment toward ${targetDebt.name}`,
          tags: ['debt-payoff'],
          createdAt: nowTs,
        };
        setTransactions((prev) => [paymentTx, ...prev]);
      }

      playChime();
    },
    [debtAccounts, bankAccounts]
  );

  // Currency Handlers
  const handleChangeCurrency = useCallback((code: string, symbol: string) => {
    setOverallBudget((prev) => ({
      ...prev,
      currency: code,
      currencySymbol: symbol,
    }));
    setBankAccounts((prev) => prev.map((acc) => ({ ...acc, currency: code })));
  }, []);

  // Google Drive & Local Backup Restore/Merge Handler
  const handleApplyBackupData = useCallback(
    (nextData: AppBackupData, _mode: 'merge' | 'replace', _sourceLabel: string) => {
      setTransactions(deduplicateTransactions(nextData.transactions));
      setBankAccounts(nextData.bankAccounts);
      setSavingsGoals(nextData.savingsGoals);
      setDebtAccounts(nextData.debtAccounts);
      setCustomBalanceItems(nextData.customBalanceItems);
      if (nextData.categories.length > 0) {
        setCategories(nextData.categories);
      }
      setCategoryBudgets(nextData.categoryBudgets);
      if (nextData.overallBudget) {
        setOverallBudget(nextData.overallBudget);
      }
      setAlerts(nextData.alerts);
      playChime();
    },
    []
  );

  const currentBackupData: AppBackupData = useMemo(
    () => ({
      transactions,
      bankAccounts,
      savingsGoals,
      debtAccounts,
      customBalanceItems,
      categories,
      categoryBudgets,
      overallBudget,
      alerts,
    }),
    [
      transactions,
      bankAccounts,
      savingsGoals,
      debtAccounts,
      customBalanceItems,
      categories,
      categoryBudgets,
      overallBudget,
      alerts,
    ]
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-300">
      <div className={isReportModalOpen ? 'print:hidden' : ''}>
      {/* Top Application Bar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAddIncome={handleOpenAddIncome}
        onOpenAddExpense={handleOpenAddExpense}
        onOpenTransfer={handleOpenTransfer}
        onOpenDownloadPWA={handleOpenDownloadPWA}
        alerts={alerts}
        onDismissAlert={handleDismissAlert}
        currency={overallBudget.currency}
        currencySymbol={overallBudget.currencySymbol}
        onChangeCurrency={handleChangeCurrency}
        totalBalance={totalBalance}
        onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
        onOpenReportModal={handleOpenReportModal}
        onLockApp={() => setIsLocked(true)}
        onOpenDriveSync={() => setIsDriveSyncModalOpen(true)}
        onOpenSecuritySettings={() => setIsSecuritySettingsOpen(true)}
        isLockEnabled={securitySettings.isLockEnabled}
        isDriveConnected={!needsDriveAuth && Boolean(getDriveAccessToken())}
        appUpdate={appUpdate}
      />

      {/* Cross-Device App Update Ready Banner */}
      {appUpdate.updateAvailable && !appUpdate.bannerDismissed && (
        <div className="bg-emerald-950/85 border-b border-emerald-500/40 px-3 sm:px-6 py-2.5">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={appUpdate.openUpdateModal}
              className="flex items-center gap-2 text-xs text-emerald-100 hover:text-white min-w-0 text-left cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 text-emerald-400 shrink-0 ${appUpdate.isUpdating ? 'animate-spin' : ''}`} />
              <span className="truncate font-medium">
                {t('newVersionReady')} — {t('autoSyncAcrossDevices')}
              </span>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={appUpdate.openUpdateModal}
                className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-emerald-500/30 text-emerald-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                {t('viewUpdateProcess')}
              </button>
              <button
                type="button"
                onClick={appUpdate.applyUpdate}
                disabled={appUpdate.isUpdating}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold whitespace-nowrap cursor-pointer"
              >
                {appUpdate.isUpdating ? t('updating') : t('updateNow')}
              </button>
              <button
                type="button"
                onClick={appUpdate.dismissUpdateBanner}
                className="p-1 text-emerald-300/70 hover:text-white cursor-pointer"
                aria-label={t('dismiss')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main View Container */}
      <main className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        {activeTab !== 'dashboard' && (
          <div className="print:hidden flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/50 text-slate-100 hover:text-emerald-300 text-xs sm:text-sm font-bold transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <ArrowLeft className="h-4 w-4 text-emerald-400 shrink-0" />
              <Home className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{t('home')}</span>
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-400 min-w-0">
              <span className="hidden sm:inline">{t('currentPage')}</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-200 truncate">
                {
                  (
                    {
                      transactions: t('navTransactions'),
                      budgets: t('navBudgets'),
                      receipts: t('navReceipts'),
                      banks: t('navBanks'),
                      savings: t('navSavings'),
                      debt: t('navDebt'),
                      balance_sheet: t('navBalanceSheet'),
                      analytics: t('navAnalytics'),
                    } as Record<string, string>
                  )[activeTab] ?? activeTab
                }
              </span>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            transactions={transactions}
            categoryBudgets={categoryBudgets}
            overallBudget={overallBudget}
            alerts={alerts}
            onDismissAlert={handleDismissAlert}
            onOpenAddModal={() => {
              setEditingTransaction(null);
              setAddModalDefaultType('expense');
              setIsAddModalOpen(true);
            }}
            onAddExpense={() => {
              setEditingTransaction(null);
              setAddModalDefaultType('expense');
              setIsAddModalOpen(true);
            }}
            onAddIncome={() => {
              setEditingTransaction(null);
              setAddModalDefaultType('income');
              setIsAddModalOpen(true);
            }}
            onNavigateTab={setActiveTab}
            onEditTransaction={handleEditTransaction}
            categories={categories}
            savingsGoals={savingsGoals}
            bankAccounts={bankAccounts}
            debtAccounts={debtAccounts}
            onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
            onOpenReportModal={handleOpenReportModal}
            onTriggerRecurringProcessing={handleTriggerRecurringProcessing}
            onToggleRecurringStatus={handleToggleRecurringStatus}
            onTransfer={handleOpenTransfer}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsView
            transactions={transactions}
            onOpenAddModal={() => {
              setEditingTransaction(null);
              setAddModalDefaultType('expense');
              setIsAddModalOpen(true);
            }}
            onEditTransaction={handleEditTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onBulkDeleteTransactions={handleBulkDeleteTransactions}
            onBulkChangeCategory={handleBulkChangeCategory}
            currencySymbol={overallBudget.currencySymbol}
            categories={categories}
            onOpenReportModal={handleOpenReportModal}
            onTriggerRecurringProcessing={handleTriggerRecurringProcessing}
            onToggleRecurringStatus={handleToggleRecurringStatus}
            onImportTransactions={handleImportTransactions}
          />
        )}

        {activeTab === 'budgets' && (
          <BudgetAlertsView
            overallBudget={overallBudget}
            onUpdateOverallBudget={handleUpdateOverallBudget}
            categoryBudgets={categoryBudgets}
            onUpdateCategoryBudget={handleUpdateCategoryBudget}
            onAddCategoryBudget={handleAddCategoryBudget}
            onDeleteCategoryBudget={handleDeleteCategoryBudget}
            transactions={transactions}
            alerts={alerts}
            onDismissAlert={handleDismissAlert}
            onClearAllAlerts={handleClearAllAlerts}
            onTriggerTestAlert={handleTriggerTestAlert}
            currencySymbol={overallBudget.currencySymbol}
            onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
          />
        )}

        {activeTab === 'receipts' && (
          <ReceiptScannerView
            onSaveScannedTransaction={handleSaveTransaction}
            currencySymbol={overallBudget.currencySymbol}
            bankAccounts={bankAccounts}
            categories={categories}
          />
        )}

        {activeTab === 'banks' && (
          <BankSyncView
            bankAccounts={bankAccounts}
            onAddAccount={handleAddBankAccount}
            onUpdateAccount={handleUpdateBankAccount}
            onDeleteAccount={handleDeleteBankAccount}
            onSetDefaultAccount={handleSetDefaultBankAccount}
            onRefreshAccount={handleRefreshAccount}
            onDisconnectAccount={handleDisconnectAccount}
            onImportBankTransactions={handleImportBankTransactions}
            currencySymbol={overallBudget.currencySymbol}
            savingsGoals={savingsGoals}
            debtAccounts={debtAccounts}
            customBalanceItems={customBalanceItems}
            onUpdateCustomBalanceItems={setCustomBalanceItems}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'savings' && (
          <SavingsProjectionsView
            goals={savingsGoals}
            onAddGoal={handleAddGoal}
            onUpdateGoal={handleUpdateGoal}
            onDeleteGoal={handleDeleteGoal}
            transactions={transactions}
            overallBudget={overallBudget}
            currencySymbol={overallBudget.currencySymbol}
          />
        )}

        {activeTab === 'debt' && (
          <DebtPayoffView
            debts={debtAccounts}
            onAddDebt={handleAddDebt}
            onUpdateDebt={handleUpdateDebt}
            onDeleteDebt={handleDeleteDebt}
            onRecordPayment={handleRecordDebtPayment}
            bankAccounts={bankAccounts}
            currencySymbol={overallBudget.currencySymbol}
          />
        )}

        {activeTab === 'balance_sheet' && (
          <BalanceSheetView
            bankAccounts={bankAccounts}
            savingsGoals={savingsGoals}
            debtAccounts={debtAccounts}
            transactions={transactions}
            overallBudget={overallBudget}
            currencySymbol={overallBudget.currencySymbol}
            customBalanceItems={customBalanceItems}
            onUpdateCustomBalanceItems={setCustomBalanceItems}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            transactions={transactions}
            overallBudget={overallBudget}
            categoryBudgets={categoryBudgets}
            categories={categories}
            currencySymbol={overallBudget.currencySymbol}
            onOpenReportModal={handleOpenReportModal}
            onUpdateOverallBudget={handleUpdateOverallBudget}
            onUpdateCategoryBudget={handleUpdateCategoryBudget}
            onOpenAddModal={() => {
              setEditingTransaction(null);
              setAddModalDefaultType('expense');
              setIsAddModalOpen(true);
            }}
            onEditTransaction={handleEditTransaction}
            onNavigateTab={setActiveTab}
          />
        )}
      </main>
      </div>

      {/* Global Add / Edit Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        bankAccounts={bankAccounts}
        onAddAccount={handleAddBankAccount}
        currencySymbol={overallBudget.currencySymbol}
        initialData={editingTransaction}
        defaultType={addModalDefaultType}
        categories={categories}
        onAddSubCategory={handleAddSubCategory}
      />

      {/* Categories & Sub-Categories Manager Modal */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onUpdateCategories={setCategories}
        transactions={transactions}
        onUpdateTransactions={setTransactions}
        categoryBudgets={categoryBudgets}
        onUpdateCategoryBudgets={setCategoryBudgets}
      />

      {/* Financial Statement & Sub-Category Spending Report Modal */}
      <FinancialReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        transactions={transactions}
        bankAccounts={bankAccounts}
        savingsGoals={savingsGoals}
        debtAccounts={debtAccounts}
        customBalanceItems={customBalanceItems}
        onUpdateCustomBalanceItems={setCustomBalanceItems}
        categories={categories}
        onUpdateCategories={setCategories}
        onUpdateTransactions={setTransactions}
        categoryBudgets={categoryBudgets}
        overallBudget={overallBudget}
        currencySymbol={overallBudget.currencySymbol}
        initialTab={reportModalInitialTab}
        openNonce={reportModalOpenNonce}
        onOpenCategoryManager={() => {
          setIsReportModalOpen(false);
          setIsCategoryModalOpen(true);
        }}
      />

      {/* Account to Account Transfer Modal */}
      <TransferAccountModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        bankAccounts={bankAccounts}
        currencySymbol={overallBudget.currencySymbol}
        onTransfer={handleExecuteTransfer}
      />

      {/* Mobile Download & PWA Install Modal */}
      <PWAInstallModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        appUpdate={appUpdate}
      />

      {/* Google Drive Backup, Import & Export Modal */}
      <GoogleDriveSyncModal
        isOpen={isDriveSyncModalOpen}
        onClose={() => setIsDriveSyncModalOpen(false)}
        currentData={currentBackupData}
        onApplyBackupData={handleApplyBackupData}
        driveUser={driveUser}
        needsAuth={needsDriveAuth}
        onAuthUpdated={(user, needsAuthNext) => {
          setDriveUser(user);
          setNeedsDriveAuth(needsAuthNext);
        }}
      />

      {/* Device Biometric / Screen Lock & Salted SHA-256 PIN Security */}
      <SecurityLockScreen
        isLocked={isLocked}
        onUnlock={() => setIsLocked(false)}
        onLock={() => setIsLocked(true)}
        securitySettings={securitySettings}
        onUpdateSecuritySettings={handleUpdateSecuritySettings}
        isSettingsOpen={isSecuritySettingsOpen}
        onOpenSettings={() => setIsSecuritySettingsOpen(true)}
        onCloseSettings={() => setIsSecuritySettingsOpen(false)}
        pendingLegacyPin={pendingLegacyPin}
      />

      {/* App Update Prompt & Full Update Process Modal */}
      <AppUpdateModal
        appUpdate={appUpdate}
        isDriveConnected={!needsDriveAuth && Boolean(getDriveAccessToken())}
        onOpenDriveSync={() => setIsDriveSyncModalOpen(true)}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
