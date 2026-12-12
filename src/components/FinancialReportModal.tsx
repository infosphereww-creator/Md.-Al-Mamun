import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Printer,
  FileText,
  Calendar,
  Layers,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  PieChart as PieIcon,
  BarChart3,
  Clock,
  ArrowRight,
  Wallet,
  Tag,
  Filter,
  Plus,
  Edit2,
  Trash2,
  FolderTree,
  Check,
  Percent,
  Download,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Scale,
  ShieldCheck,
  Coins,
  CreditCard,
  Building,
  Target,
  Sparkles,
  Banknote,
  Info,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Transaction,
  CategoryBudget,
  OverallBudgetSettings,
  ReportPeriodType,
  CategoryMeta,
  SubCategory,
  BankAccount,
  SavingsGoal,
  DebtAccount,
  BalanceSheetSection,
  CustomBalanceSheetItem,
} from '../types';
import { formatCurrency, exportTransactionsToCSV } from '../utils/finance';
import {
  buildBalanceSheetSchedule,
  expandScheduleRowsWithSubItems,
  BalanceSheetScheduleEntry,
  ExpandedBalanceSheetDisplayRow,
  BALANCE_SHEET_SECTION_TITLES,
} from '../utils/balanceSheetSchedule';
import { generateFinancialReportPDF, BalanceSheetPDFData } from '../utils/pdfExport';
import { CategoryIcon } from './CategoryIcon';

export type FinancialReportTab =
  | 'income_expense'
  | 'balance_sheet'
  | 'annexure_assets'
  | 'annexure_liabilities'
  | 'category_breakdown'
  | 'transactions_ledger';

interface FinancialReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: Transaction[];
  bankAccounts?: BankAccount[];
  savingsGoals?: SavingsGoal[];
  debtAccounts?: DebtAccount[];
  customBalanceItems?: CustomBalanceSheetItem[];
  onUpdateCustomBalanceItems?: (items: CustomBalanceSheetItem[]) => void;
  categories: CategoryMeta[];
  onUpdateCategories?: (categories: CategoryMeta[]) => void;
  onUpdateTransactions?: (updater: (prev: Transaction[]) => Transaction[]) => void;
  categoryBudgets: CategoryBudget[];
  overallBudget: OverallBudgetSettings;
  currencySymbol: string;
  onOpenCategoryManager?: () => void;
  initialTab?: FinancialReportTab;
  openNonce?: number;
}

const toLocalDateStr = (d: Date): string => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const STATEMENT_TAB_META: Record<
  FinancialReportTab,
  { title: string; subtitle: string; badge: string }
> = {
  income_expense: {
    title: 'Income & Expense Statement',
    subtitle: 'Operating revenues, categorized expenditures & net accounting surplus',
    badge: 'P&L Statement',
  },
  balance_sheet: {
    title: 'List of Assets & Liabilities (Balance Sheet)',
    subtitle: "Two-column statement of financial position, fixed & intangible assets, liabilities & net worth",
    badge: 'Balance Sheet',
  },
  annexure_assets: {
    title: 'Annexure A: Assets Register',
    subtitle: 'Itemized schedule of cash wallets, bank accounts & earmarked reserves',
    badge: 'Annexure A',
  },
  annexure_liabilities: {
    title: 'Annexure B: Liabilities Schedule',
    subtitle: 'Credit card balances, loan obligations & debt-to-asset solvency ratio',
    badge: 'Annexure B',
  },
  category_breakdown: {
    title: 'Category & Sub-Category Charts',
    subtitle: 'Interactive bar & pie distribution of spending categories',
    badge: 'Visual Charts',
  },
  transactions_ledger: {
    title: 'Audit Transaction Ledger',
    subtitle: 'Complete period transaction log including internal transfers',
    badge: 'Audit Ledger',
  },
};

export const FinancialReportModal: React.FC<FinancialReportModalProps> = ({
  isOpen,
  onClose,
  transactions,
  bankAccounts = [],
  savingsGoals = [],
  debtAccounts = [],
  customBalanceItems,
  onUpdateCustomBalanceItems,
  categories,
  onUpdateCategories,
  onUpdateTransactions,
  categoryBudgets,
  overallBudget,
  currencySymbol,
  onOpenCategoryManager,
  initialTab,
  openNonce,
}) => {
  const now = new Date();
  const todayStr = toLocalDateStr(now);
  const printBodyRef = React.useRef<HTMLDivElement>(null);

  // Fallback local state if customBalanceItems not controlled externally
  const [localCustomItems, setLocalCustomItems] = useState<CustomBalanceSheetItem[]>(() => {
    try {
      const saved = localStorage.getItem('dailyspend_custom_balance_items');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const activeCustomItems = customBalanceItems ?? localCustomItems;
  const saveCustomItems = (next: CustomBalanceSheetItem[]) => {
    if (onUpdateCustomBalanceItems) {
      onUpdateCustomBalanceItems(next);
    } else {
      setLocalCustomItems(next);
      try {
        localStorage.setItem('dailyspend_custom_balance_items', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  // Balance Sheet schedule controls (Full Schedule vs Active Only + inline edit + add custom item)
  const [showFullSchedule, setShowFullSchedule] = useState<boolean>(true);
  const [editingEntryKey, setEditingEntryKey] = useState<string | null>(null);
  const [editingEntryValue, setEditingEntryValue] = useState<string>('');
  const [showAddScheduleForm, setShowAddScheduleForm] = useState<boolean>(false);
  const [newScheduleSection, setNewScheduleSection] = useState<BalanceSheetSection>('non_current_asset');
  const [newScheduleLabel, setNewScheduleLabel] = useState<string>('');
  const [newScheduleAmount, setNewScheduleAmount] = useState<string>('');
  const [newScheduleNote, setNewScheduleNote] = useState<string>('');

  // Primary Active Tab: reliably synced immediately on modal open / openNonce change
  const [activeReportTab, setActiveReportTab] = useState<FinancialReportTab>(
    initialTab || 'income_expense'
  );
  const openSyncKey = isOpen ? `${initialTab || 'income_expense'}:${openNonce ?? 0}` : 'closed';
  const [prevOpenSyncKey, setPrevOpenSyncKey] = useState<string>(openSyncKey);
  if (openSyncKey !== prevOpenSyncKey) {
    setPrevOpenSyncKey(openSyncKey);
    if (isOpen) {
      setActiveReportTab(initialTab || 'income_expense');
    }
  }

  useEffect(() => {
    if (isOpen && printBodyRef.current) {
      printBodyRef.current.scrollTop = 0;
    }
  }, [isOpen, activeReportTab, openNonce]);

  // Report Period Selection
  const [periodType, setPeriodType] = useState<ReportPeriodType>('monthly');
  const [comparisonMode, setComparisonMode] = useState<'prev_period' | 'prev_year'>('prev_period');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [customStartDate, setCustomStartDate] = useState<string>(
    toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [customEndDate, setCustomEndDate] = useState<string>(todayStr);

  // Dynamic years from transaction history + current year window
  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([
      now.getFullYear() - 1,
      now.getFullYear(),
      now.getFullYear() + 1,
    ]);
    transactions.forEach((tx) => {
      const y = parseInt((tx.date || '').slice(0, 4), 10);
      if (!isNaN(y) && y >= 2000 && y <= 2100) {
        yearSet.add(y);
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [transactions]);

  // Sub-category spotlight
  const [selectedCategorySpotlight, setSelectedCategorySpotlight] = useState<string>('all');
  const [chartViewMode, setChartViewMode] = useState<'pie' | 'bar'>('bar');

  // Export states
  const [csvToast, setCsvToast] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);

  // Filter transactions according to selected period
  const { filteredTransactions, periodLabel, periodRangeText } = useMemo(() => {
    const fmtPretty = (d: Date) =>
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const fmtIsoPretty = (iso: string) => {
      const parsed = new Date(`${iso.slice(0, 10)}T12:00:00`);
      return isNaN(parsed.getTime()) ? iso : fmtPretty(parsed);
    };

    let list: Transaction[] = [];
    let label = '';
    let rangeText = '';

    if (periodType === 'daily') {
      list = transactions.filter((t) => (t.date || '').slice(0, 10) === selectedDate);
      const d = new Date(selectedDate + 'T12:00:00');
      const dPretty = fmtPretty(d);
      label = `Daily Statement: ${d.toLocaleDateString('default', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })} (${dPretty} to ${dPretty})`;
      rangeText = `${dPretty} to ${dPretty}`;
    } else if (periodType === 'weekly') {
      const refDate = new Date(selectedDate + 'T12:00:00');
      const dayOfWeek = refDate.getDay();
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(refDate);
      monday.setDate(refDate.getDate() + mondayOffset);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);

      const monStr = toLocalDateStr(monday);
      const sunStr = toLocalDateStr(sunday);

      list = transactions.filter((t) => {
        const dStr = (t.date || '').slice(0, 10);
        return dStr >= monStr && dStr <= sunStr;
      });
      rangeText = `${fmtPretty(monday)} to ${fmtPretty(sunday)}`;
      label = `Weekly Statement: ${rangeText}`;
    } else if (periodType === 'monthly') {
      const prefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
      list = transactions.filter((t) => (t.date || '').startsWith(prefix));
      const monthStart = new Date(selectedYear, selectedMonth, 1);
      const monthEnd = new Date(selectedYear, selectedMonth + 1, 0);
      const monthName = monthStart.toLocaleDateString('default', {
        month: 'long',
        year: 'numeric',
      });
      rangeText = `${fmtPretty(monthStart)} to ${fmtPretty(monthEnd)}`;
      label = `Monthly Statement: ${monthName} (${rangeText})`;
    } else if (periodType === 'yearly') {
      const prefix = `${selectedYear}-`;
      list = transactions.filter((t) => (t.date || '').startsWith(prefix));
      const yrStart = new Date(selectedYear, 0, 1);
      const yrEnd = new Date(selectedYear, 11, 31);
      rangeText = `${fmtPretty(yrStart)} to ${fmtPretty(yrEnd)}`;
      label = `Annual Statement: ${selectedYear} (${rangeText})`;
    } else if (periodType === 'all') {
      list = [...transactions];
      const validDates = transactions
        .map((t) => (t.date || '').slice(0, 10))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();
      const minIso = validDates[0] || todayStr;
      const maxIso = validDates[validDates.length - 1] || todayStr;
      const endIso = maxIso > todayStr ? maxIso : todayStr;
      rangeText = `${fmtIsoPretty(minIso)} to ${fmtIsoPretty(endIso)}`;
      label = `All-Time Cumulative (${rangeText} • ${transactions.length} entries)`;
    } else {
      const fromIso = customStartDate <= customEndDate ? customStartDate : customEndDate;
      const toIso = customStartDate <= customEndDate ? customEndDate : customStartDate;
      list = transactions.filter((t) => {
        const dStr = (t.date || '').slice(0, 10);
        return dStr >= fromIso && dStr <= toIso;
      });
      rangeText = `${fmtIsoPretty(fromIso)} to ${fmtIsoPretty(toIso)}`;
      label = `Custom Range: ${rangeText}`;
    }

    // Sort descending by date & time
    list.sort(
      (a, b) =>
        new Date(b.date + 'T' + (b.time || '00:00')).getTime() -
        new Date(a.date + 'T' + (a.time || '00:00')).getTime()
    );

    return { filteredTransactions: list, periodLabel: label, periodRangeText: rangeText };
  }, [
    transactions,
    periodType,
    selectedDate,
    selectedMonth,
    selectedYear,
    customStartDate,
    customEndDate,
    todayStr,
  ]);

  // Comparative Baseline Period (Previous Month/Period vs Previous Year)
  const { comparisonTransactions, comparisonShortLabel, comparisonFullLabel, hasComparison } =
    useMemo(() => {
      if (periodType === 'all') {
        return {
          comparisonTransactions: [] as Transaction[],
          comparisonShortLabel: '',
          comparisonFullLabel: '',
          hasComparison: false,
        };
      }

      const fmtPretty = (d: Date) =>
        d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const fmtMonthYear = (d: Date) =>
        d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

      let compStartIso = '';
      let compEndIso = '';
      let shortLabel = '';
      let fullLabel = '';

      if (periodType === 'daily') {
        const base = new Date(`${selectedDate}T12:00:00`);
        const compDate = new Date(base);
        if (comparisonMode === 'prev_year') {
          compDate.setFullYear(base.getFullYear() - 1);
          shortLabel = fmtPretty(compDate);
        } else {
          compDate.setDate(base.getDate() - 1);
          shortLabel = 'Prev Day';
        }
        compStartIso = toLocalDateStr(compDate);
        compEndIso = compStartIso;
        fullLabel = fmtPretty(compDate);
      } else if (periodType === 'weekly') {
        const refDate = new Date(`${selectedDate}T12:00:00`);
        const dayOfWeek = refDate.getDay();
        const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const monday = new Date(refDate);
        monday.setDate(refDate.getDate() + mondayOffset);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);

        const compMon = new Date(monday);
        const compSun = new Date(sunday);
        if (comparisonMode === 'prev_year') {
          compMon.setFullYear(monday.getFullYear() - 1);
          compSun.setFullYear(sunday.getFullYear() - 1);
          shortLabel = `${compMon.getFullYear()} Wk`;
        } else {
          compMon.setDate(monday.getDate() - 7);
          compSun.setDate(sunday.getDate() - 7);
          shortLabel = 'Prev Wk';
        }
        compStartIso = toLocalDateStr(compMon);
        compEndIso = toLocalDateStr(compSun);
        fullLabel = `${fmtPretty(compMon)} to ${fmtPretty(compSun)}`;
      } else if (periodType === 'monthly') {
        let compMonth = selectedMonth;
        let compYear = selectedYear;
        if (comparisonMode === 'prev_year') {
          compYear = selectedYear - 1;
        } else {
          if (selectedMonth === 0) {
            compMonth = 11;
            compYear = selectedYear - 1;
          } else {
            compMonth = selectedMonth - 1;
          }
        }
        const compStart = new Date(compYear, compMonth, 1);
        const compEnd = new Date(compYear, compMonth + 1, 0);
        compStartIso = toLocalDateStr(compStart);
        compEndIso = toLocalDateStr(compEnd);
        shortLabel = fmtMonthYear(compStart);
        fullLabel = compStart.toLocaleDateString('default', { month: 'long', year: 'numeric' });
      } else if (periodType === 'yearly') {
        const compYear = selectedYear - 1;
        compStartIso = `${compYear}-01-01`;
        compEndIso = `${compYear}-12-31`;
        shortLabel = String(compYear);
        fullLabel = `Year ${compYear}`;
      } else {
        const fromIso = customStartDate <= customEndDate ? customStartDate : customEndDate;
        const toIso = customStartDate <= customEndDate ? customEndDate : customStartDate;
        const fromD = new Date(`${fromIso}T12:00:00`);
        const toD = new Date(`${toIso}T12:00:00`);
        if (comparisonMode === 'prev_year') {
          const cFrom = new Date(fromD);
          const cTo = new Date(toD);
          cFrom.setFullYear(fromD.getFullYear() - 1);
          cTo.setFullYear(toD.getFullYear() - 1);
          compStartIso = toLocalDateStr(cFrom);
          compEndIso = toLocalDateStr(cTo);
          shortLabel = 'Prev Year';
          fullLabel = `${fmtPretty(cFrom)} to ${fmtPretty(cTo)}`;
        } else {
          const spanDays = Math.max(
            1,
            Math.round((toD.getTime() - fromD.getTime()) / 86400000) + 1
          );
          const cTo = new Date(fromD);
          cTo.setDate(fromD.getDate() - 1);
          const cFrom = new Date(cTo);
          cFrom.setDate(cTo.getDate() - (spanDays - 1));
          compStartIso = toLocalDateStr(cFrom);
          compEndIso = toLocalDateStr(cTo);
          shortLabel = 'Prev Period';
          fullLabel = `${fmtPretty(cFrom)} to ${fmtPretty(cTo)}`;
        }
      }

      const compTxs = transactions.filter((t) => {
        const dStr = (t.date || '').slice(0, 10);
        return dStr >= compStartIso && dStr <= compEndIso;
      });

      return {
        comparisonTransactions: compTxs,
        comparisonShortLabel: shortLabel,
        comparisonFullLabel: fullLabel,
        hasComparison: true,
      };
    }, [
      transactions,
      periodType,
      comparisonMode,
      selectedDate,
      selectedMonth,
      selectedYear,
      customStartDate,
      customEndDate,
    ]);

  // Aggregate Income and Expense Statement metrics + Comparative Variances
  const {
    totalIncome,
    totalExpenses,
    netSavings,
    savingsRate,
    prevTotalIncome,
    prevTotalExpenses,
    prevNetSavings,
    prevSavingsRate,
    incomeVariance,
    expenseVariance,
    netSavingsVariance,
    savingsRateDiff,
    incomeBreakdown,
    categoryBreakdown,
    incomeVariancesMap,
    internalTransferCount,
    internalTransferVolume,
  } = useMemo(() => {
    type VarianceInfo = {
      pct: number | null;
      status: 'up' | 'down' | 'flat' | 'new' | 'na';
      label: string;
    };

    const computeVariance = (curr: number, prev: number): VarianceInfo => {
      if (!hasComparison) {
        return { pct: null, status: 'na', label: '—' };
      }
      if (Math.abs(prev) < 0.005 && Math.abs(curr) < 0.005) {
        return { pct: 0, status: 'flat', label: '0.0%' };
      }
      if (Math.abs(prev) < 0.005 && Math.abs(curr) >= 0.005) {
        return { pct: null, status: 'new', label: 'New' };
      }
      const pct = ((curr - prev) / Math.abs(prev)) * 100;
      if (Math.abs(pct) < 0.05) {
        return { pct: 0, status: 'flat', label: '0.0%' };
      }
      return {
        pct,
        status: pct > 0 ? 'up' : 'down',
        label: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`,
      };
    };

    let inc = 0;
    let exp = 0;
    let transferCount = 0;
    let transferVolume = 0;
    const catMap: Record<
      string,
      {
        total: number;
        subCats: Record<string, number>;
        count: number;
      }
    > = {};
    const incMap: Record<string, { total: number; count: number }> = {};

    filteredTransactions.forEach((tx) => {
      if (tx.category === 'Transfer & Adjustments') {
        transferCount += 1;
        if (tx.type === 'expense') {
          transferVolume += tx.amount;
        }
        return;
      }

      if (tx.type === 'income') {
        inc += tx.amount;
        if (!incMap[tx.category]) {
          incMap[tx.category] = { total: 0, count: 0 };
        }
        incMap[tx.category].total += tx.amount;
        incMap[tx.category].count += 1;
      } else {
        exp += tx.amount;
        if (!catMap[tx.category]) {
          catMap[tx.category] = { total: 0, subCats: {}, count: 0 };
        }
        catMap[tx.category].total += tx.amount;
        catMap[tx.category].count += 1;

        const subName = tx.subCategory || 'General / Direct';
        catMap[tx.category].subCats[subName] =
          (catMap[tx.category].subCats[subName] || 0) + tx.amount;
      }
    });

    // Aggregate comparison baseline transactions using the exact same rules
    let prevInc = 0;
    let prevExp = 0;
    const prevIncMap: Record<string, number> = {};
    const prevCatMap: Record<string, { total: number; subCats: Record<string, number> }> = {};

    if (hasComparison) {
      comparisonTransactions.forEach((tx) => {
        if (tx.category === 'Transfer & Adjustments') return;
        if (tx.type === 'income') {
          prevInc += tx.amount;
          prevIncMap[tx.category] = (prevIncMap[tx.category] || 0) + tx.amount;
        } else {
          prevExp += tx.amount;
          if (!prevCatMap[tx.category]) {
            prevCatMap[tx.category] = { total: 0, subCats: {} };
          }
          prevCatMap[tx.category].total += tx.amount;
          const subName = tx.subCategory || 'General / Direct';
          prevCatMap[tx.category].subCats[subName] =
            (prevCatMap[tx.category].subCats[subName] || 0) + tx.amount;
        }
      });
    }

    const net = inc - exp;
    const rate = inc > 0 ? Math.max(0, (net / inc) * 100) : 0;
    const prevNet = prevInc - prevExp;
    const prevRate = prevInc > 0 ? Math.max(0, (prevNet / prevInc) * 100) : 0;

    const COLORS = [
      '#10B981', // emerald
      '#6366F1', // indigo
      '#3B82F6', // blue
      '#F59E0B', // amber
      '#8B5CF6', // purple
      '#EC4899', // pink
      '#06B6D4', // cyan
      '#EF4444', // red
      '#14B8A6', // teal
      '#F97316', // orange
    ];

    const incVariancesRecord: Record<
      string,
      { prevAmount: number; varianceLabel: string; status: 'up' | 'down' | 'flat' | 'new' | 'na' }
    > = {};

    const incList = Object.entries(incMap)
      .sort(([, a], [, b]) => b.total - a.total)
      .map(([name, data]) => {
        const prevAmt = parseFloat((prevIncMap[name] || 0).toFixed(2));
        const currAmt = parseFloat(data.total.toFixed(2));
        const variance = computeVariance(currAmt, prevAmt);
        incVariancesRecord[name] = {
          prevAmount: prevAmt,
          varianceLabel: variance.label,
          status: variance.status,
        };
        return {
          name,
          total: currAmt,
          prevAmount: prevAmt,
          variance,
          percentOfTotal: inc > 0 ? parseFloat(((data.total / inc) * 100).toFixed(1)) : 0,
          count: data.count,
        };
      });

    const catList = Object.entries(catMap)
      .sort(([, a], [, b]) => b.total - a.total)
      .map(([name, data], idx) => {
        const percentOfTotal = exp > 0 ? (data.total / exp) * 100 : 0;
        const budget = categoryBudgets.find((b) => b.category === name);
        const prevCatEntry = prevCatMap[name];
        const prevCatAmt = parseFloat((prevCatEntry?.total || 0).toFixed(2));
        const currCatAmt = parseFloat(data.total.toFixed(2));
        const catVariance = computeVariance(currCatAmt, prevCatAmt);

        const subList = Object.entries(data.subCats)
          .sort(([, a], [, b]) => b - a)
          .map(([subName, subAmount], sIdx) => {
            const percentOfCat = data.total > 0 ? (subAmount / data.total) * 100 : 0;
            const percentOfOverall = exp > 0 ? (subAmount / exp) * 100 : 0;
            const prevSubAmt = parseFloat((prevCatEntry?.subCats[subName] || 0).toFixed(2));
            const currSubAmt = parseFloat(subAmount.toFixed(2));
            const subVariance = computeVariance(currSubAmt, prevSubAmt);
            return {
              parentCategory: name,
              subName,
              letterIndex: String.fromCharCode(97 + (sIdx % 26)), // (a), (b), (c)...
              amount: currSubAmt,
              prevAmount: prevSubAmt,
              variance: subVariance,
              varianceLabel: subVariance.label,
              varianceStatus: subVariance.status,
              percentOfCategory: parseFloat(percentOfCat.toFixed(1)),
              percentOfTotal: parseFloat(percentOfOverall.toFixed(1)),
              color: COLORS[(idx * 3 + sIdx) % COLORS.length],
            };
          });

        return {
          name,
          total: currCatAmt,
          prevAmount: prevCatAmt,
          variance: catVariance,
          varianceLabel: catVariance.label,
          varianceStatus: catVariance.status,
          percentOfTotal: parseFloat(percentOfTotal.toFixed(1)),
          budgetLimit: budget?.monthlyLimit || 0,
          color: COLORS[idx % COLORS.length],
          subCategories: subList,
          count: data.count,
        };
      });

    return {
      totalIncome: inc,
      totalExpenses: exp,
      netSavings: net,
      savingsRate: rate,
      prevTotalIncome: prevInc,
      prevTotalExpenses: prevExp,
      prevNetSavings: prevNet,
      prevSavingsRate: prevRate,
      incomeVariance: computeVariance(inc, prevInc),
      expenseVariance: computeVariance(exp, prevExp),
      netSavingsVariance: computeVariance(net, prevNet),
      savingsRateDiff: rate - prevRate,
      incomeBreakdown: incList,
      categoryBreakdown: catList,
      incomeVariancesMap: incVariancesRecord,
      internalTransferCount: transferCount,
      internalTransferVolume: transferVolume,
    };
  }, [filteredTransactions, comparisonTransactions, hasComparison, categoryBudgets]);

  // Aggregate formal Balance Sheet Schedule (2-column List of Assets & Liabilities) + Annexures
  const balanceSheetData = useMemo(
    () =>
      buildBalanceSheetSchedule({
        bankAccounts,
        savingsGoals,
        debtAccounts,
        customItems: activeCustomItems,
      }),
    [bankAccounts, savingsGoals, debtAccounts, activeCustomItems]
  );

  // Handlers to add/edit/delete Balance Sheet line items cleanly
  const handleStartEditScheduleEntry = (entry: BalanceSheetScheduleEntry) => {
    setEditingEntryKey(entry.key);
    setEditingEntryValue(entry.customAmount > 0 ? String(entry.customAmount) : '');
  };

  const handleSaveScheduleEntry = (entry: BalanceSheetScheduleEntry) => {
    const parsed = parseFloat(editingEntryValue);
    const cleanVal = !isNaN(parsed) && parsed > 0 ? parseFloat(parsed.toFixed(2)) : 0;

    let next = [...activeCustomItems];
    if (entry.customItemId) {
      if (cleanVal <= 0) {
        next = next.filter((ci) => ci.id !== entry.customItemId);
      } else {
        next = next.map((ci) =>
          ci.id === entry.customItemId
            ? { ...ci, amount: cleanVal, updatedAt: Date.now() }
            : ci
        );
      }
    } else if (cleanVal > 0) {
      next.push({
        id: `bs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        section: entry.section,
        label: entry.label,
        amount: cleanVal,
        updatedAt: Date.now(),
      });
    }

    saveCustomItems(next);
    setEditingEntryKey(null);
    setEditingEntryValue('');
  };

  const handleDeleteCustomScheduleEntry = (customItemId?: string) => {
    if (!customItemId) return;
    saveCustomItems(activeCustomItems.filter((ci) => ci.id !== customItemId));
  };

  const handleAddCustomScheduleItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = newScheduleLabel.trim();
    const parsedAmt = parseFloat(newScheduleAmount);
    if (!trimmedLabel || isNaN(parsedAmt) || parsedAmt < 0) return;

    const existing = activeCustomItems.find(
      (ci) =>
        ci.section === newScheduleSection &&
        ci.label.trim().toUpperCase() === trimmedLabel.toUpperCase()
    );

    let next: CustomBalanceSheetItem[];
    if (existing) {
      next = activeCustomItems.map((ci) =>
        ci.id === existing.id
          ? {
              ...ci,
              amount: parseFloat(parsedAmt.toFixed(2)),
              notes: newScheduleNote.trim() || ci.notes,
              updatedAt: Date.now(),
            }
          : ci
      );
    } else {
      next = [
        ...activeCustomItems,
        {
          id: `bs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          section: newScheduleSection,
          label: trimmedLabel.toUpperCase(),
          amount: parseFloat(parsedAmt.toFixed(2)),
          notes: newScheduleNote.trim() || undefined,
          updatedAt: Date.now(),
        },
      ];
    }

    saveCustomItems(next);
    setNewScheduleLabel('');
    setNewScheduleAmount('');
    setNewScheduleNote('');
    setShowAddScheduleForm(false);
    setCsvToast(`Added "${trimmedLabel.toUpperCase()}" to Balance Sheet.`);
    setTimeout(() => setCsvToast(null), 3000);
  };

  // Spotlight category for chart (keep synced with available categories)
  useEffect(() => {
    if (
      selectedCategorySpotlight !== 'all' &&
      !categoryBreakdown.some((c) => c.name === selectedCategorySpotlight)
    ) {
      setSelectedCategorySpotlight('all');
    }
  }, [categoryBreakdown, selectedCategorySpotlight]);

  const spotlightCategory = useMemo(() => {
    if (selectedCategorySpotlight === 'all') {
      return null;
    }
    return categoryBreakdown.find((c) => c.name === selectedCategorySpotlight) || null;
  }, [categoryBreakdown, selectedCategorySpotlight]);

  // Sub-categories list to display in the chart
  const subCategoryChartData = useMemo(() => {
    if (spotlightCategory) {
      return spotlightCategory.subCategories.map((s) => ({
        name: `(${s.letterIndex}) ${s.subName}`,
        rawName: s.subName,
        letterIndex: s.letterIndex,
        amount: s.amount,
        percentage: s.percentOfCategory,
        parent: spotlightCategory.name,
        color: s.color,
      }));
    }

    const all: any[] = [];
    categoryBreakdown.forEach((cat) => {
      cat.subCategories.forEach((s) => {
        all.push({
          name: `${cat.name}: ${s.subName}`,
          rawName: s.subName,
          letterIndex: s.letterIndex,
          amount: s.amount,
          percentage: s.percentOfTotal,
          parent: cat.name,
          color: s.color,
        });
      });
    });
    return all.slice(0, 10);
  }, [spotlightCategory, categoryBreakdown]);

  // Quick preset shortcuts
  const handleSelectPreset = (
    range: 'today' | 'past7' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'allTime' | 'last30'
  ) => {
    const today = new Date();
    const localToday = toLocalDateStr(today);
    if (range === 'today') {
      setPeriodType('daily');
      setSelectedDate(localToday);
    } else if (range === 'past7') {
      setPeriodType('weekly');
      setSelectedDate(localToday);
    } else if (range === 'thisMonth') {
      setPeriodType('monthly');
      setSelectedMonth(today.getMonth());
      setSelectedYear(today.getFullYear());
    } else if (range === 'lastMonth') {
      setPeriodType('monthly');
      if (today.getMonth() === 0) {
        setSelectedMonth(11);
        setSelectedYear(today.getFullYear() - 1);
      } else {
        setSelectedMonth(today.getMonth() - 1);
        setSelectedYear(today.getFullYear());
      }
    } else if (range === 'thisYear') {
      setPeriodType('yearly');
      setSelectedYear(today.getFullYear());
    } else if (range === 'allTime') {
      setPeriodType('all');
    } else if (range === 'last30') {
      setPeriodType('custom');
      const start = new Date(today.getTime() - 29 * 86400000);
      setCustomStartDate(toLocalDateStr(start));
      setCustomEndDate(localToday);
    }
  };

  // Download filtered transactions to CSV
  const handleDownloadCSV = () => {
    if (filteredTransactions.length === 0) {
      setCsvToast('No transactions found in this period to download.');
      setTimeout(() => setCsvToast(null), 3000);
      return;
    }
    setIsExporting(true);
    try {
      exportTransactionsToCSV(filteredTransactions, {
        filename: `Personal_Accounts_${periodType}_Statement_${selectedDate || todayStr}.csv`,
      });
      setCsvToast(`Exported ${filteredTransactions.length} transactions to CSV.`);
      setTimeout(() => {
        setIsExporting(false);
        setCsvToast(null);
      }, 3500);
    } catch {
      setCsvToast('Error downloading CSV file.');
      setIsExporting(false);
      setTimeout(() => setCsvToast(null), 3000);
    }
  };

  // Download formal PDF package
  const handleDownloadPDF = () => {
    setIsExportingPDF(true);
    try {
      const balanceSheetPDFData: BalanceSheetPDFData = {
        totalAssets: balanceSheetData.totalAssets,
        totalLiquidAssets: balanceSheetData.totalLiquidAssets,
        totalCash: balanceSheetData.totalCash,
        totalChecking: balanceSheetData.totalChecking,
        totalSavings: balanceSheetData.totalSavings,
        totalGoals: balanceSheetData.totalGoals,
        totalOtherAssets: balanceSheetData.totalOtherBankAssets,
        totalCurrentAssets: balanceSheetData.totalCurrentAssets,
        totalNonCurrentAssets: balanceSheetData.totalNonCurrentAssets,
        totalIntangibleAssets: balanceSheetData.totalIntangibleAssets,
        totalCurrentLiabilities: balanceSheetData.totalCurrentLiabilities,
        totalLongTermLiabilities: balanceSheetData.totalNonCurrentLiabilities,
        totalLiabilities: balanceSheetData.totalLiabilities,
        netWorth: balanceSheetData.netWorth,
        debtToAssetRatio: balanceSheetData.debtToAssetRatio,
        showFullSchedule,
        currentAssetRows: balanceSheetData.currentAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        nonCurrentAssetRows: balanceSheetData.nonCurrentAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        intangibleAssetRows: balanceSheetData.intangibleAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        currentLiabilityRows: balanceSheetData.currentLiabilityRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        nonCurrentLiabilityRows: balanceSheetData.nonCurrentLiabilityRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        assetsAnnexure: balanceSheetData.assetsAnnexure.map((a) => ({
          name: a.name,
          type: a.type,
          institution: a.institution,
          ref: a.ref,
          amount: a.amount,
          weight: a.weight,
        })),
        liabilitiesAnnexure: balanceSheetData.liabilitiesAnnexure.map((l) => ({
          name: l.name,
          type: l.type,
          institution: l.institution,
          ref: l.ref,
          amount: l.amount,
          weight: l.weight,
        })),
      };

      const result = generateFinancialReportPDF(filteredTransactions, {
        focusTab: activeReportTab,
        periodLabel,
        periodRangeText,
        comparisonLabel: hasComparison ? comparisonFullLabel : undefined,
        totalIncome,
        totalExpenses,
        netSavings,
        savingsRate,
        prevTotalIncome: hasComparison ? prevTotalIncome : undefined,
        prevTotalExpenses: hasComparison ? prevTotalExpenses : undefined,
        prevNetSavings: hasComparison ? prevNetSavings : undefined,
        incomeVariance: hasComparison
          ? {
              prevAmount: prevTotalIncome,
              varianceLabel: incomeVariance.label,
              status: incomeVariance.status,
            }
          : undefined,
        expenseVariance: hasComparison
          ? {
              prevAmount: prevTotalExpenses,
              varianceLabel: expenseVariance.label,
              status: expenseVariance.status,
            }
          : undefined,
        netSavingsVariance: hasComparison
          ? {
              prevAmount: prevNetSavings,
              varianceLabel: netSavingsVariance.label,
              status: netSavingsVariance.status,
            }
          : undefined,
        incomeVariances: hasComparison ? incomeVariancesMap : undefined,
        categoryBreakdown,
        overallBudget,
        currencySymbol,
        balanceSheet: balanceSheetPDFData,
      });

      const docLabel =
        activeReportTab === 'balance_sheet'
          ? 'Balance Sheet PDF'
          : activeReportTab === 'annexure_assets'
          ? 'Assets Register PDF'
          : activeReportTab === 'annexure_liabilities'
          ? 'Liabilities Schedule PDF'
          : 'Financial Statements PDF';

      setCsvToast(`${docLabel} Generated (${result.pageCount} Pages).`);
      setTimeout(() => {
        setIsExportingPDF(false);
        setCsvToast(null);
      }, 4500);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      setCsvToast('Error generating PDF report. Please try again.');
      setIsExportingPDF(false);
      setTimeout(() => setCsvToast(null), 3000);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div
      id="financial-report-print-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in"
    >
      <div
        id="financial-report-print-card"
        className="relative w-full max-w-5xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl my-6 overflow-hidden flex flex-col max-h-[94vh]"
      >
        {/* Floating CSV Toast Notification */}
        {csvToast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900 border border-emerald-500/60 text-emerald-300 text-xs shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{csvToast}</span>
            <button
              type="button"
              onClick={() => setCsvToast(null)}
              className="ml-2 text-emerald-400/70 hover:text-emerald-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Controls Header (Excluded from Print) */}
        <div className="print:hidden shrink-0 flex flex-col gap-3 border-b border-slate-800 px-5 sm:px-6 py-4 bg-slate-950/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white font-extrabold shadow-lg shadow-emerald-500/20">
                <span className="font-mono text-sm font-black">PA</span>
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex flex-wrap items-center gap-2">
                  <span>{STATEMENT_TAB_META[activeReportTab].title}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold uppercase tracking-wider">
                    {STATEMENT_TAB_META[activeReportTab].badge}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  {STATEMENT_TAB_META[activeReportTab].subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Download PDF Button (jsPDF) */}
              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={isExportingPDF}
                title="Download formatted PDF starting with the active statement on Page 1"
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/25 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isExportingPDF ? (
                  <Check className="h-4 w-4 text-white animate-spin" />
                ) : (
                  <FileText className="h-4 w-4 text-white" />
                )}
                <span>Export PDF</span>
              </button>

              {/* Download CSV Button */}
              <button
                type="button"
                onClick={handleDownloadCSV}
                disabled={filteredTransactions.length === 0}
                title="Download filtered transactions to CSV"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs border border-slate-700 shadow-sm transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">CSV</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                title="Print current statement using browser dialog"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs border border-slate-700 active:scale-95 transition-all cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-slate-400" />
                <span className="hidden sm:inline">Print</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-1 cursor-pointer"
                aria-label="Close statements modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Statement View Navigation Tabs (Wrapped for full visibility without horizontal clipping) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setActiveReportTab('income_expense')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'income_expense'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Income &amp; Expense Statement</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveReportTab('balance_sheet')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'balance_sheet'
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>Assets &amp; Liabilities (Balance Sheet)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveReportTab('annexure_assets')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'annexure_assets'
                  ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Annexure: Assets Register</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveReportTab('annexure_liabilities')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'annexure_liabilities'
                  ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Annexure: Liabilities Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveReportTab('category_breakdown')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'category_breakdown'
                  ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Category Charts</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveReportTab('transactions_ledger')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeReportTab === 'transactions_ledger'
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-900 border border-slate-800'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Audit Ledger ({filteredTransactions.length})</span>
            </button>
          </div>

          {/* Timeframe Selector & Quick Preset Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            {/* Period Mode Selector */}
            <div className="flex items-center bg-slate-900 rounded-xl p-1 border border-slate-800 text-xs flex-wrap">
              {(['daily', 'weekly', 'monthly', 'yearly', 'all', 'custom'] as ReportPeriodType[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodType(mode)}
                  className={`capitalize px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    periodType === mode
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === 'all' ? 'All Time' : mode}
                </button>
              ))}
            </div>

            {/* Granular Period Pickers */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              {periodType === 'daily' && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Date:</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {periodType === 'weekly' && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Week of:</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {periodType === 'monthly' && (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-emerald-500"
                  >
                    {[
                      'January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'
                    ].map((m, idx) => (
                      <option key={m} value={idx}>{m}</option>
                    ))}
                  </select>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-emerald-500"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              )}

              {periodType === 'yearly' && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Year:</span>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-emerald-500"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              )}

              {periodType === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none"
                  />
                  <span className="text-slate-500">to</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs outline-none"
                  />
                </div>
              )}
            </div>

            {/* Quick Preset Buttons */}
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => handleSelectPreset('today')}
                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset('past7')}
                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
              >
                Past 7D
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset('thisMonth')}
                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset('thisYear')}
                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
              >
                This Year
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset('allTime')}
                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
              >
                All Time
              </button>
            </div>
          </div>

          {/* Comparative Variance Baseline Bar */}
          {periodType !== 'all' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60 text-xs">
              <div className="flex items-center gap-2 text-slate-400">
                <span className="font-semibold text-slate-300">Compare Variance Against:</span>
                <span className="font-mono text-emerald-300">{comparisonFullLabel}</span>
              </div>
              {periodType !== 'yearly' && (
                <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setComparisonMode('prev_period')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      comparisonMode === 'prev_period'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {periodType === 'monthly' ? 'Previous Month' : 'Previous Period'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setComparisonMode('prev_year')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      comparisonMode === 'prev_year'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Same Period Last Year
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Statement Body */}
        <div
          ref={printBodyRef}
          id="financial-report-print-body"
          className="p-6 overflow-y-auto space-y-6 flex-1 print:p-0 print:space-y-4"
        >
          {/* Printable Report Header */}
          <div className="border-b border-slate-800 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h1 className="text-xl font-black text-white tracking-tight flex flex-wrap items-center gap-2">
                  <span>Personal Accounts</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold uppercase tracking-wider border border-emerald-500/30">
                    {STATEMENT_TAB_META[activeReportTab].badge}
                  </span>
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeReportTab === 'balance_sheet' ||
                  activeReportTab === 'annexure_assets' ||
                  activeReportTab === 'annexure_liabilities'
                    ? `Period: ${periodRangeText} • As of ${now.toLocaleDateString('default', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })} • Live Account, Reserve & Debt Balances`
                    : periodLabel}
                </p>
              </div>
              <div className="text-right text-xs text-slate-400">
                <div className="font-semibold text-emerald-300">
                  Period: {periodRangeText}
                </div>
                <div>Generated: {now.toLocaleDateString()} at {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                <div className="font-mono text-emerald-400 text-[11px] font-bold mt-0.5">
                  Currencies: {overallBudget.currency || 'BDT'} ({currencySymbol})
                </div>
              </div>
            </div>
          </div>

          {/* TAB 1: INCOME AND EXPENSE STATEMENT */}
          {activeReportTab === 'income_expense' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Executive Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Total Inflows / Revenues</span>
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <div className="text-xl font-black text-emerald-400 font-mono tabular-nums mt-1">
                    {formatCurrency(totalIncome, currencySymbol)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span>{incomeBreakdown.length} stream(s)</span>
                    {hasComparison && (
                      <span
                        className={`font-bold ${
                          incomeVariance.status === 'up' || incomeVariance.status === 'new'
                            ? 'text-emerald-400'
                            : incomeVariance.status === 'down'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {incomeVariance.status === 'up'
                          ? '▲ '
                          : incomeVariance.status === 'down'
                          ? '▼ '
                          : ''}
                        {incomeVariance.label}
                      </span>
                    )}
                  </div>
                  {hasComparison && (
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {comparisonShortLabel}: {formatCurrency(prevTotalIncome, currencySymbol)}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Total Operating Outflows</span>
                    <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                  </div>
                  <div className="text-xl font-black text-rose-400 font-mono tabular-nums mt-1">
                    {formatCurrency(totalExpenses, currencySymbol)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span>{categoryBreakdown.length} categories</span>
                    {hasComparison && (
                      <span
                        className={`font-bold ${
                          expenseVariance.status === 'down'
                            ? 'text-emerald-400'
                            : expenseVariance.status === 'up' || expenseVariance.status === 'new'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {expenseVariance.status === 'up'
                          ? '▲ '
                          : expenseVariance.status === 'down'
                          ? '▼ '
                          : ''}
                        {expenseVariance.label}
                      </span>
                    )}
                  </div>
                  {hasComparison && (
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {comparisonShortLabel}: {formatCurrency(prevTotalExpenses, currencySymbol)}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Net Accounting Surplus</span>
                    <Coins className="h-3.5 w-3.5 text-indigo-400" />
                  </div>
                  <div
                    className={`text-xl font-black font-mono tabular-nums mt-1 ${
                      netSavings >= 0 ? 'text-indigo-400' : 'text-rose-400'
                    }`}
                  >
                    {netSavings >= 0 ? '+' : ''}
                    {formatCurrency(netSavings, currencySymbol)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span>{netSavings >= 0 ? 'Surplus retained' : 'Deficit burn'}</span>
                    {hasComparison && (
                      <span
                        className={`font-bold ${
                          netSavingsVariance.status === 'up' || netSavingsVariance.status === 'new'
                            ? 'text-emerald-400'
                            : netSavingsVariance.status === 'down'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {netSavingsVariance.status === 'up'
                          ? '▲ '
                          : netSavingsVariance.status === 'down'
                          ? '▼ '
                          : ''}
                        {netSavingsVariance.label}
                      </span>
                    )}
                  </div>
                  {hasComparison && (
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {comparisonShortLabel}: {prevNetSavings >= 0 ? '+' : ''}
                      {formatCurrency(prevNetSavings, currencySymbol)}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Operating Savings Margin</span>
                    <Percent className="h-3.5 w-3.5 text-amber-400" />
                  </div>
                  <div className="text-xl font-black text-amber-400 font-mono tabular-nums mt-1">
                    {savingsRate.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span>Revenue retained</span>
                    {hasComparison && (
                      <span
                        className={`font-bold ${
                          savingsRateDiff > 0.05
                            ? 'text-emerald-400'
                            : savingsRateDiff < -0.05
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {savingsRateDiff > 0.05 ? '▲ +' : savingsRateDiff < -0.05 ? '▼ ' : ''}
                        {savingsRateDiff.toFixed(1)} pts
                      </span>
                    )}
                  </div>
                  {hasComparison && (
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {comparisonShortLabel}: {prevSavingsRate.toFixed(1)}%
                    </div>
                  )}
                </div>
              </div>

              {/* Statement Part 1: Revenues */}
              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden">
                <div className="px-5 py-3 bg-emerald-950/20 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-400" />
                    <span>Part I: Operating Revenues &amp; Inflows</span>
                  </h3>
                  <span className="font-mono tabular-nums text-xs font-bold text-emerald-400">
                    Subtotal: {formatCurrency(totalIncome, currencySymbol)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900/80 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Revenue Classification</th>
                        <th className="px-4 py-2.5 font-bold">Receipts</th>
                        <th className="px-4 py-2.5 font-bold text-right">Current Amount</th>
                        {hasComparison && (
                          <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">
                            Prev ({comparisonShortLabel})
                          </th>
                        )}
                        <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">
                          Variance %
                        </th>
                        <th className="px-4 py-2.5 font-bold text-right">% of Inflow</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {incomeBreakdown.length === 0 ? (
                        <tr>
                          <td
                            colSpan={hasComparison ? 6 : 5}
                            className="px-4 py-4 text-center text-slate-500"
                          >
                            No income recorded in this timeframe.
                          </td>
                        </tr>
                      ) : (
                        incomeBreakdown.map((item) => (
                          <tr key={item.name} className="hover:bg-slate-900/40">
                            <td className="px-4 py-3 font-semibold text-white">{item.name}</td>
                            <td className="px-4 py-3 text-slate-400">{item.count} receipts</td>
                            <td className="px-4 py-3 font-mono tabular-nums font-bold text-emerald-400 text-right">
                              {formatCurrency(item.total, currencySymbol)}
                            </td>
                            {hasComparison && (
                              <td className="px-4 py-3 font-mono tabular-nums text-slate-400 text-right">
                                {formatCurrency(item.prevAmount, currencySymbol)}
                              </td>
                            )}
                            <td
                              className={`px-4 py-3 font-mono tabular-nums font-bold text-right whitespace-nowrap ${
                                !hasComparison ||
                                item.variance.status === 'flat' ||
                                item.variance.status === 'na'
                                  ? 'text-slate-400'
                                  : item.variance.status === 'up' || item.variance.status === 'new'
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {item.variance.status === 'up'
                                ? '▲ '
                                : item.variance.status === 'down'
                                ? '▼ '
                                : ''}
                              {item.variance.label}
                            </td>
                            <td className="px-4 py-3 text-slate-400 text-right font-mono tabular-nums">
                              {item.percentOfTotal}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {incomeBreakdown.length > 0 && (
                      <tfoot className="bg-slate-900/80 border-t border-slate-800 font-bold text-xs">
                        <tr>
                          <td colSpan={2} className="px-4 py-2.5 text-slate-200 uppercase">
                            Total Revenues
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-emerald-400 text-right">
                            {formatCurrency(totalIncome, currencySymbol)}
                          </td>
                          {hasComparison && (
                            <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 text-right">
                              {formatCurrency(prevTotalIncome, currencySymbol)}
                            </td>
                          )}
                          <td
                            className={`px-4 py-2.5 font-mono tabular-nums text-right whitespace-nowrap ${
                              !hasComparison ||
                              incomeVariance.status === 'flat' ||
                              incomeVariance.status === 'na'
                                ? 'text-slate-400'
                                : incomeVariance.status === 'up' || incomeVariance.status === 'new'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {incomeVariance.status === 'up'
                              ? '▲ '
                              : incomeVariance.status === 'down'
                              ? '▼ '
                              : ''}
                            {incomeVariance.label}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 text-right">
                            100.0%
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Statement Part 2: Operating Expenditures */}
              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden">
                <div className="px-5 py-3 bg-rose-950/20 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-rose-300 uppercase tracking-wider flex items-center gap-2">
                    <TrendingDown className="h-4 w-4 text-rose-400" />
                    <span>Part II: Operating Expenditures &amp; Disbursements</span>
                  </h3>
                  <span className="font-mono tabular-nums text-xs font-bold text-rose-400">
                    Subtotal: {formatCurrency(totalExpenses, currencySymbol)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900/80 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Category &amp; Sub-Category Items</th>
                        <th className="px-4 py-2.5 font-bold">Frequency</th>
                        <th className="px-4 py-2.5 font-bold text-right">Current Amount</th>
                        {hasComparison && (
                          <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">
                            Prev ({comparisonShortLabel})
                          </th>
                        )}
                        <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">
                          Variance %
                        </th>
                        <th className="px-4 py-2.5 font-bold text-right">% of Outflow</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {categoryBreakdown.length === 0 ? (
                        <tr>
                          <td
                            colSpan={hasComparison ? 6 : 5}
                            className="px-4 py-4 text-center text-slate-500"
                          >
                            No expenditures recorded in this timeframe.
                          </td>
                        </tr>
                      ) : (
                        categoryBreakdown.map((cat) => (
                          <React.Fragment key={cat.name}>
                            <tr className="bg-slate-900/60 font-bold">
                              <td className="px-4 py-2.5 text-white flex items-center gap-2">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                />
                                <span>{cat.name}</span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-400">{cat.count} txs</td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-300">
                                {formatCurrency(cat.total, currencySymbol)}
                              </td>
                              {hasComparison && (
                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400 font-normal">
                                  {formatCurrency(cat.prevAmount, currencySymbol)}
                                </td>
                              )}
                              <td
                                className={`px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                  !hasComparison ||
                                  cat.variance.status === 'flat' ||
                                  cat.variance.status === 'na'
                                    ? 'text-slate-400'
                                    : cat.variance.status === 'down'
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {cat.variance.status === 'up'
                                  ? '▲ '
                                  : cat.variance.status === 'down'
                                  ? '▼ '
                                  : ''}
                                {cat.variance.label}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                                {cat.percentOfTotal}%
                              </td>
                            </tr>
                            {cat.subCategories.map((sub) => (
                              <tr key={sub.subName} className="hover:bg-slate-900/30 text-[11px]">
                                <td className="px-6 py-2 text-slate-300 pl-8">
                                  <span className="font-mono text-indigo-400 mr-1.5">
                                    ({sub.letterIndex})
                                  </span>
                                  <span>{sub.subName}</span>
                                </td>
                                <td className="px-4 py-2 text-slate-500 italic">sub-item</td>
                                <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-200">
                                  {formatCurrency(sub.amount, currencySymbol)}
                                </td>
                                {hasComparison && (
                                  <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-500">
                                    {formatCurrency(sub.prevAmount, currencySymbol)}
                                  </td>
                                )}
                                <td
                                  className={`px-4 py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                    !hasComparison ||
                                    sub.variance.status === 'flat' ||
                                    sub.variance.status === 'na'
                                      ? 'text-slate-500'
                                      : sub.variance.status === 'down'
                                      ? 'text-emerald-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {sub.variance.status === 'up'
                                    ? '▲ '
                                    : sub.variance.status === 'down'
                                    ? '▼ '
                                    : ''}
                                  {sub.variance.label}
                                </td>
                                <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-400">
                                  {sub.percentOfTotal}%
                                </td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))
                      )}
                    </tbody>
                    {categoryBreakdown.length > 0 && (
                      <tfoot className="bg-slate-900/80 border-t border-slate-800 font-bold text-xs">
                        <tr>
                          <td colSpan={2} className="px-4 py-2.5 text-slate-200 uppercase">
                            Total Operating Expenditures
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-rose-400 text-right">
                            {formatCurrency(totalExpenses, currencySymbol)}
                          </td>
                          {hasComparison && (
                            <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 text-right">
                              {formatCurrency(prevTotalExpenses, currencySymbol)}
                            </td>
                          )}
                          <td
                            className={`px-4 py-2.5 font-mono tabular-nums text-right whitespace-nowrap ${
                              !hasComparison ||
                              expenseVariance.status === 'flat' ||
                              expenseVariance.status === 'na'
                                ? 'text-slate-400'
                                : expenseVariance.status === 'down'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {expenseVariance.status === 'up'
                              ? '▲ '
                              : expenseVariance.status === 'down'
                              ? '▼ '
                              : ''}
                            {expenseVariance.label}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 text-right">
                            100.0%
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Empty Period Helper Banner */}
              {incomeBreakdown.length === 0 &&
                categoryBreakdown.length === 0 &&
                transactions.length > 0 &&
                periodType !== 'all' && (
                  <div className="print:hidden rounded-xl bg-amber-950/30 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-amber-200">
                      <Info className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>
                        No operating income or expenses recorded for this period ({periodLabel}).
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPeriodType('all')}
                      className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold border border-amber-500/40 transition-colors cursor-pointer"
                    >
                      View All Time ({transactions.length} entries)
                    </button>
                  </div>
                )}

              {/* Statement Bottom Line Certification */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <span>Statement Reconciliation Status: Balanced</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Revenues ({formatCurrency(totalIncome, currencySymbol)}) - Expenses ({formatCurrency(totalExpenses, currencySymbol)}) = Net Surplus ({formatCurrency(netSavings, currencySymbol)})
                  </div>
                  {internalTransferCount > 0 && (
                    <div className="text-[11px] text-indigo-300/90 mt-1">
                      Note: {internalTransferCount} internal account transfer entries ({formatCurrency(internalTransferVolume, currencySymbol)} moved) are excluded from P&amp;L revenues/expenses and logged in Audit Ledger.
                    </div>
                  )}
                </div>
                <div
                  className={`font-mono text-base font-extrabold ${
                    netSavings >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {netSavings >= 0 ? '+' : ''}{formatCurrency(netSavings, currencySymbol)}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TWO-COLUMN LIST OF ASSETS AND LIABILITIES (BALANCE SHEET) */}
          {activeReportTab === 'balance_sheet' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Header Bar & Controls */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-950/40 via-slate-900 to-slate-900 border border-indigo-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Landmark className="h-5 w-5 text-indigo-400" />
                    <h3 className="text-base font-extrabold text-white tracking-wide uppercase">
                      List of Assets and Liabilities
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Click any line item amount to enter or adjust custom balances • Assets = Liabilities + Owner&apos;s Equity
                  </p>
                </div>

                <div className="print:hidden flex flex-wrap items-center gap-2">
                  {/* Toggle Full Schedule vs Active Items */}
                  <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowFullSchedule(true)}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        showFullSchedule
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Full Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFullSchedule(false)}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        !showFullSchedule
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Active Only
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddScheduleForm((prev) => !prev)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Asset / Liability</span>
                  </button>

                  <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Balanced</span>
                  </div>
                </div>
              </div>

              {/* Add Custom Asset / Liability Line Form */}
              {showAddScheduleForm && (
                <form
                  onSubmit={handleAddCustomScheduleItem}
                  className="print:hidden p-4 rounded-2xl bg-slate-950/90 border border-emerald-500/30 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Classification
                    </label>
                    <select
                      value={newScheduleSection}
                      onChange={(e) => setNewScheduleSection(e.target.value as BalanceSheetSection)}
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                    >
                      <option value="current_asset">Current Assets</option>
                      <option value="non_current_asset">Non-Current / Fixed Assets</option>
                      <option value="intangible_asset">Intangible Assets</option>
                      <option value="current_liability">Current Liabilities</option>
                      <option value="non_current_liability">Non-Current Liabilities</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Item Name (e.g., Land, Creditors)
                    </label>
                    <input
                      type="text"
                      value={newScheduleLabel}
                      onChange={(e) => setNewScheduleLabel(e.target.value)}
                      placeholder="Enter asset or liability name"
                      required
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Amount ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newScheduleAmount}
                      onChange={(e) => setNewScheduleAmount(e.target.value)}
                      placeholder="0.00"
                      required
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <button
                      type="submit"
                      className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Save Item
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddScheduleForm(false)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Executive Balance Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-emerald-500/30 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Total Financial Assets
                    </div>
                    <div className="text-lg font-black font-mono text-emerald-400 mt-0.5">
                      {formatCurrency(balanceSheetData.totalAssets, currencySymbol)}
                    </div>
                  </div>
                  <Coins className="h-5 w-5 text-emerald-400/80" />
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-rose-500/30 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Total Liabilities
                    </div>
                    <div className="text-lg font-black font-mono text-rose-400 mt-0.5">
                      {formatCurrency(balanceSheetData.totalLiabilities, currencySymbol)}
                    </div>
                  </div>
                  <CreditCard className="h-5 w-5 text-rose-400/80" />
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-indigo-500/30 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Owner&apos;s Equity / Net Worth
                    </div>
                    <div className="text-lg font-black font-mono text-indigo-300 mt-0.5">
                      {formatCurrency(balanceSheetData.netWorth, currencySymbol)}
                    </div>
                  </div>
                  <Scale className="h-5 w-5 text-indigo-400/80" />
                </div>
              </div>

              {/* CLASSIC TWO-COLUMN T-STATEMENT: LIST OF ASSETS AND LIABILITIES */}
              {(() => {
                const curAssets = expandScheduleRowsWithSubItems(balanceSheetData.currentAssetRows, showFullSchedule);
                const curLiabs = expandScheduleRowsWithSubItems(balanceSheetData.currentLiabilityRows, showFullSchedule);
                const block1Count = Math.max(curAssets.length, curLiabs.length, 1);

                const nonCurAssets = expandScheduleRowsWithSubItems(balanceSheetData.nonCurrentAssetRows, showFullSchedule);
                const nonCurLiabs = expandScheduleRowsWithSubItems(balanceSheetData.nonCurrentLiabilityRows, showFullSchedule);
                const block2Count = Math.max(nonCurAssets.length, nonCurLiabs.length, 1);

                const intAssets = expandScheduleRowsWithSubItems(balanceSheetData.intangibleAssetRows, showFullSchedule);
                const equityRows: Array<{ label: string; value: string; tone: 'indigo' | 'muted' }> = [
                  {
                    label: "OWNER'S EQUITY / NET WORTH (A - L)",
                    value: formatCurrency(balanceSheetData.netWorth, currencySymbol),
                    tone: 'indigo',
                  },
                  {
                    label: `DEBT-TO-ASSET RATIO (${
                      balanceSheetData.debtToAssetRatio <= 30
                        ? 'Healthy'
                        : balanceSheetData.debtToAssetRatio <= 60
                        ? 'Moderate'
                        : 'High Leverage'
                    })`,
                    value: `${balanceSheetData.debtToAssetRatio.toFixed(1)}%`,
                    tone: 'muted',
                  },
                ];
                const block3Count = Math.max(intAssets.length, equityRows.length);

                const renderScheduleCell = (
                  displayRow: ExpandedBalanceSheetDisplayRow | undefined,
                  side: 'asset' | 'liability'
                ) => {
                  if (!displayRow) {
                    return (
                      <>
                        <td className="px-3 py-2 border-r border-slate-800/80 text-slate-600">&nbsp;</td>
                        <td className="px-3 py-2 border-r border-slate-800/80 text-right font-mono">
                          &nbsp;
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono ${
                            side === 'asset' ? 'border-r-2 border-slate-700' : ''
                          }`}
                        >
                          &nbsp;
                        </td>
                      </>
                    );
                  }

                  if (displayRow.kind === 'subitem') {
                    const { subItem, index } = displayRow;
                    return (
                      <>
                        <td className="pl-7 pr-3 py-1.5 border-r border-slate-800/80 align-middle bg-slate-950/35">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-baseline gap-1.5 text-[10.5px]">
                              <span className="font-mono text-slate-500 shrink-0">{index}.</span>
                              <span className="font-medium text-slate-200 truncate">{subItem.name}</span>
                              {subItem.detail && (
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  · {subItem.detail}
                                </span>
                              )}
                            </div>
                            {subItem.customItemId && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomScheduleEntry(subItem.customItemId)}
                                className="print:hidden p-0.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                                title="Remove custom item"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td
                          className={`px-3 py-1.5 border-r border-slate-800/80 text-right font-mono tabular-nums align-middle whitespace-nowrap bg-slate-950/35 text-[10.5px] font-medium ${
                            side === 'asset' ? 'text-emerald-300/90' : 'text-rose-300/90'
                          }`}
                        >
                          {formatCurrency(subItem.amount, currencySymbol)}
                        </td>
                        <td
                          className={`px-3 py-1.5 text-right font-mono tabular-nums align-middle bg-slate-950/35 ${
                            side === 'asset' ? 'border-r-2 border-slate-700' : ''
                          }`}
                        >
                          &nbsp;
                        </td>
                      </>
                    );
                  }

                  const entry = displayRow.entry;
                  const isEditing = editingEntryKey === entry.key;
                  const hasValue = entry.amount > 0;

                  return (
                    <>
                      <td className="px-3 py-2 border-r border-slate-800/80 align-middle">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`text-[11px] tracking-wide ${
                                hasValue ? 'font-bold text-white' : 'font-medium text-slate-300'
                              }`}
                            >
                              {entry.label}
                            </span>
                            {entry.sourceNote && (
                              <span className="ml-1.5 text-[10px] text-slate-400 font-normal">
                                ({entry.sourceNote})
                              </span>
                            )}
                          </div>
                          {entry.isCustomOnly && entry.customItemId && entry.subItems.length === 0 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomScheduleEntry(entry.customItemId)}
                              className="print:hidden p-1 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                              title="Remove custom item"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 border-r border-slate-800/80 text-right font-mono align-middle">
                        &nbsp;
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono align-middle whitespace-nowrap ${
                          side === 'asset' ? 'border-r-2 border-slate-700' : ''
                        }`}
                      >
                        {isEditing ? (
                          <div className="print:hidden flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              autoFocus
                              value={editingEntryValue}
                              onChange={(e) => setEditingEntryValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveScheduleEntry(entry);
                                } else if (e.key === 'Escape') {
                                  setEditingEntryKey(null);
                                }
                              }}
                              placeholder="0.00"
                              className="w-24 rounded-md bg-slate-900 border border-emerald-500 px-2 py-0.5 text-right text-xs font-mono text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveScheduleEntry(entry)}
                              className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                              title="Save"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEntryKey(null)}
                              className="p-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartEditScheduleEntry(entry)}
                            className={`group inline-flex items-center gap-1.5 text-[11px] rounded px-1.5 py-0.5 hover:bg-slate-800/80 transition-colors cursor-pointer ${
                              hasValue
                                ? side === 'asset'
                                  ? 'font-bold text-emerald-400'
                                  : 'font-bold text-rose-400'
                                : 'text-slate-500'
                            }`}
                            title={
                              entry.liveAmount > 0
                                ? 'Click to add manual adjustment on top of live balance'
                                : 'Click to enter value'
                            }
                          >
                            <span>{formatCurrency(entry.amount, currencySymbol)}</span>
                            <Edit2 className="print:hidden h-2.5 w-2.5 opacity-0 group-hover:opacity-80 text-slate-400" />
                          </button>
                        )}
                      </td>
                    </>
                  );
                };

                return (
                  <div className="rounded-2xl bg-slate-950/80 border-2 border-slate-700 overflow-hidden shadow-xl">
                    {/* Sheet Title Bar */}
                    <div className="px-4 py-3 bg-slate-900 border-b-2 border-slate-700 text-center">
                      <h4 className="text-sm sm:text-base font-black tracking-widest text-white uppercase">
                        LIST OF ASSETS AND LIABILITIES
                      </h4>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Reporting Period: {periodRangeText} • As of{' '}
                        {now.toLocaleDateString('default', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}{' '}
                        • Denominated in {overallBudget.currency || 'BDT'} ({currencySymbol})
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-900/95 border-b-2 border-slate-700 text-[11px] uppercase tracking-wider">
                            <th className="px-3 py-2.5 text-left font-extrabold text-emerald-300 border-r border-slate-800 w-[26%]">
                              ASSETS
                            </th>
                            <th className="px-3 py-2.5 text-right font-bold text-emerald-200/80 border-r border-slate-800 w-[12%] whitespace-nowrap">
                              Sub-Amount
                            </th>
                            <th className="px-3 py-2.5 text-right font-extrabold text-emerald-300 border-r-2 border-slate-700 w-[12%] whitespace-nowrap">
                              Amount
                            </th>
                            <th className="px-3 py-2.5 text-left font-extrabold text-rose-300 border-r border-slate-800 w-[26%]">
                              LIABILITIES
                            </th>
                            <th className="px-3 py-2.5 text-right font-bold text-rose-200/80 border-r border-slate-800 w-[12%] whitespace-nowrap">
                              Sub-Amount
                            </th>
                            <th className="px-3 py-2.5 text-right font-extrabold text-rose-300 w-[12%] whitespace-nowrap">
                              Amount
                            </th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-800/70">
                          {/* BLOCK 1 HEADER: CURRENT ASSETS | CURRENT LIABILITIES */}
                          <tr className="bg-slate-900/70 border-y border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                            <td className="px-3 py-2 text-emerald-300 border-r border-slate-800">
                              {BALANCE_SHEET_SECTION_TITLES.current_asset}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-emerald-300 border-r-2 border-slate-700">
                              {formatCurrency(balanceSheetData.totalCurrentAssets, currencySymbol)}
                            </td>
                            <td className="px-3 py-2 text-rose-300 border-r border-slate-800">
                              {BALANCE_SHEET_SECTION_TITLES.current_liability}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-rose-300">
                              {formatCurrency(balanceSheetData.totalCurrentLiabilities, currencySymbol)}
                            </td>
                          </tr>

                          {/* BLOCK 1 ROWS */}
                          {Array.from({ length: block1Count }).map((_, idx) => (
                            <tr key={`b1_${idx}`} className="hover:bg-slate-900/40">
                              {renderScheduleCell(curAssets[idx], 'asset')}
                              {renderScheduleCell(curLiabs[idx], 'liability')}
                            </tr>
                          ))}

                          {/* BLOCK 2 HEADER: NON-CURRENT / FIXED ASSETS | NON-CURRENT LIABILITIES */}
                          <tr className="bg-slate-900/70 border-y-2 border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                            <td className="px-3 py-2 text-teal-300 border-r border-slate-800">
                              {BALANCE_SHEET_SECTION_TITLES.non_current_asset}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-teal-300 border-r-2 border-slate-700">
                              {formatCurrency(balanceSheetData.totalNonCurrentAssets, currencySymbol)}
                            </td>
                            <td className="px-3 py-2 text-amber-300 border-r border-slate-800">
                              {BALANCE_SHEET_SECTION_TITLES.non_current_liability}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-amber-300">
                              {formatCurrency(balanceSheetData.totalNonCurrentLiabilities, currencySymbol)}
                            </td>
                          </tr>

                          {/* BLOCK 2 ROWS */}
                          {Array.from({ length: block2Count }).map((_, idx) => (
                            <tr key={`b2_${idx}`} className="hover:bg-slate-900/40">
                              {renderScheduleCell(nonCurAssets[idx], 'asset')}
                              {renderScheduleCell(nonCurLiabs[idx], 'liability')}
                            </tr>
                          ))}

                          {/* BLOCK 3 HEADER: INTANGIBLE ASSETS | OWNER'S EQUITY */}
                          <tr className="bg-slate-900/70 border-y-2 border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                            <td className="px-3 py-2 text-indigo-300 border-r border-slate-800">
                              {BALANCE_SHEET_SECTION_TITLES.intangible_asset}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-indigo-300 border-r-2 border-slate-700">
                              {formatCurrency(balanceSheetData.totalIntangibleAssets, currencySymbol)}
                            </td>
                            <td className="px-3 py-2 text-indigo-300 border-r border-slate-800">
                              OWNER&apos;S EQUITY &amp; SOLVENCY
                            </td>
                            <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-2 text-right font-mono text-indigo-300">
                              {formatCurrency(balanceSheetData.netWorth, currencySymbol)}
                            </td>
                          </tr>

                          {/* BLOCK 3 ROWS */}
                          {Array.from({ length: block3Count }).map((_, idx) => {
                            const rightRow = equityRows[idx];
                            return (
                              <tr key={`b3_${idx}`} className="hover:bg-slate-900/40">
                                {renderScheduleCell(intAssets[idx], 'asset')}
                                {rightRow ? (
                                  <>
                                    <td className="px-3 py-2 border-r border-slate-800/80 text-[11px] font-bold text-slate-200">
                                      {rightRow.label}
                                    </td>
                                    <td className="px-3 py-2 border-r border-slate-800/80">&nbsp;</td>
                                    <td
                                      className={`px-3 py-2 text-right font-mono text-[11px] font-bold ${
                                        rightRow.tone === 'indigo' ? 'text-indigo-300' : 'text-slate-400'
                                      }`}
                                    >
                                      {rightRow.value}
                                    </td>
                                  </>
                                ) : (
                                  <>
                                    <td className="px-3 py-2 border-r border-slate-800/80">&nbsp;</td>
                                    <td className="px-3 py-2 border-r border-slate-800/80">&nbsp;</td>
                                    <td className="px-3 py-2">&nbsp;</td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>

                        {/* GRAND TOTAL FOOTER */}
                        <tfoot>
                          <tr className="bg-slate-900 border-t-2 border-slate-600 font-black text-xs uppercase tracking-wide">
                            <td className="px-3 py-3 text-emerald-300 border-r border-slate-800">
                              TOTAL ASSETS
                            </td>
                            <td className="px-3 py-3 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-3 text-right font-mono text-sm text-emerald-300 border-r-2 border-slate-700">
                              {formatCurrency(balanceSheetData.totalAssets, currencySymbol)}
                            </td>
                            <td className="px-3 py-3 text-indigo-300 border-r border-slate-800">
                              TOTAL LIABILITIES &amp; OWNER&apos;S EQUITY
                            </td>
                            <td className="px-3 py-3 border-r border-slate-800">&nbsp;</td>
                            <td className="px-3 py-3 text-right font-mono text-sm text-indigo-300">
                              {formatCurrency(
                                balanceSheetData.totalLiabilities + balanceSheetData.netWorth,
                                currencySymbol
                              )}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: ANNEXURE A (SCHEDULE OF ASSETS) */}
          {activeReportTab === 'annexure_assets' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-teal-950/40 via-slate-900 to-slate-900 border border-teal-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                    <Layers className="h-5 w-5 text-teal-400" />
                    <span>ANNEXURE A — Detailed Schedule & Register of Assets</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Itemized portfolio breakdown across cash wallets, checking, savings accounts, and earmarked vaults
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Gross Asset Value</span>
                  <div className="font-mono text-lg font-black text-teal-300">
                    {formatCurrency(balanceSheetData.totalAssets, currencySymbol)}
                  </div>
                </div>
              </div>

              {/* Assets Schedule Table */}
              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-3 font-bold">#</th>
                        <th className="px-4 py-3 font-bold">Asset Description</th>
                        <th className="px-4 py-3 font-bold">Classification</th>
                        <th className="px-4 py-3 font-bold">Custodian / Bank</th>
                        <th className="px-4 py-3 font-bold">Ref / ID</th>
                        <th className="px-4 py-3 font-bold">Liquidity Speed</th>
                        <th className="px-4 py-3 font-bold text-right">Carrying Balance</th>
                        <th className="px-4 py-3 font-bold text-right">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {balanceSheetData.assetsAnnexure.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                            No assets registered in system.
                          </td>
                        </tr>
                      ) : (
                        balanceSheetData.assetsAnnexure.map((asset, index) => (
                          <tr key={asset.id} className="hover:bg-slate-900/40">
                            <td className="px-4 py-3 font-mono text-slate-500">{index + 1}</td>
                            <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                              {asset.type.includes('Cash') ? (
                                <Coins className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              ) : asset.type.includes('Checking') ? (
                                <Landmark className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                              ) : asset.type.includes('Savings') ? (
                                <TrendingUp className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                              ) : (
                                <Target className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                              )}
                              <span>{asset.name}</span>
                            </td>
                            <td className="px-4 py-3 text-slate-300">{asset.type}</td>
                            <td className="px-4 py-3 text-slate-400">{asset.institution}</td>
                            <td className="px-4 py-3 font-mono text-slate-400">{asset.ref}</td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300">
                                {asset.liquiditySpeed}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-emerald-400 text-right">
                              {formatCurrency(asset.amount, currencySymbol)}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-400 text-right">
                              {asset.weight.toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="bg-slate-900 font-extrabold border-t border-slate-800">
                      <tr>
                        <td colSpan={6} className="px-4 py-3 text-slate-300 uppercase tracking-wide">
                          Total Financial Assets (Annexure A Total)
                        </td>
                        <td className="px-4 py-3 font-mono text-teal-300 text-right text-sm">
                          {formatCurrency(balanceSheetData.totalAssets, currencySymbol)}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400 text-right">100.0%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ANNEXURE B (SCHEDULE OF LIABILITIES) */}
          {activeReportTab === 'annexure_liabilities' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-rose-950/40 via-slate-900 to-slate-900 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                    <Scale className="h-5 w-5 text-rose-400" />
                    <span>ANNEXURE B — Detailed Schedule of Liabilities & Obligations</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Credit card balances, revolving borrowings, and debt solvency assessments
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Obligations</span>
                  <div className="font-mono text-lg font-black text-rose-300">
                    {formatCurrency(balanceSheetData.totalLiabilities, currencySymbol)}
                  </div>
                </div>
              </div>

              {/* Liabilities Schedule Table */}
              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-3 font-bold">#</th>
                        <th className="px-4 py-3 font-bold">Liability Description</th>
                        <th className="px-4 py-3 font-bold">Obligation Type</th>
                        <th className="px-4 py-3 font-bold">Creditor / Bank</th>
                        <th className="px-4 py-3 font-bold">Account Ref</th>
                        <th className="px-4 py-3 font-bold text-right">Balance Owed</th>
                        <th className="px-4 py-3 font-bold text-right">Credit Limit</th>
                        <th className="px-4 py-3 font-bold text-right">Utilization %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {balanceSheetData.liabilitiesAnnexure.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                            No active debt obligations or credit card liabilities found.
                          </td>
                        </tr>
                      ) : (
                        balanceSheetData.liabilitiesAnnexure.map((liab, index) => (
                          <tr key={liab.id} className="hover:bg-slate-900/40">
                            <td className="px-4 py-3 font-mono text-slate-500">{index + 1}</td>
                            <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                              <CreditCard className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                              <span>{liab.name}</span>
                            </td>
                            <td className="px-4 py-3 text-slate-300">{liab.type}</td>
                            <td className="px-4 py-3 text-slate-400">{liab.institution}</td>
                            <td className="px-4 py-3 font-mono text-slate-400">{liab.ref}</td>
                            <td className="px-4 py-3 font-mono font-bold text-rose-400 text-right">
                              {formatCurrency(liab.amount, currencySymbol)}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-400 text-right">
                              {formatCurrency(liab.creditLimit, currencySymbol)}
                            </td>
                            <td className="px-4 py-3 font-mono text-right font-bold text-amber-400">
                              {liab.utilizationRate.toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="bg-slate-900 font-extrabold border-t border-slate-800">
                      <tr>
                        <td colSpan={5} className="px-4 py-3 text-slate-300 uppercase tracking-wide">
                          Total Debt Liabilities (Annexure B Total)
                        </td>
                        <td className="px-4 py-3 font-mono text-rose-300 text-right text-sm">
                          {formatCurrency(balanceSheetData.totalLiabilities, currencySymbol)}
                        </td>
                        <td colSpan={2} className="px-4 py-3 font-mono text-slate-400 text-right">
                          Debt/Asset: {balanceSheetData.debtToAssetRatio.toFixed(1)}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: CATEGORY BREAKDOWN & CHARTS */}
          {activeReportTab === 'category_breakdown' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-purple-400" />
                    <span>Sub-Category Spending Breakdown & Charts</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Detailed distribution of expenditures by sub-category
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-900 rounded-xl p-1 border border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setChartViewMode('bar')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        chartViewMode === 'bar'
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      <span>Bar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartViewMode('pie')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        chartViewMode === 'pie'
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <PieIcon className="h-3.5 w-3.5" />
                      <span>Pie</span>
                    </button>
                  </div>
                  <select
                    value={selectedCategorySpotlight}
                    onChange={(e) => setSelectedCategorySpotlight(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-purple-500"
                  >
                    <option value="all">All Top Sub-Categories</option>
                    {categoryBreakdown.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.subCategories.length} sub-items)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Chart Container */}
              <div className="h-80 w-full p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
                {subCategoryChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No sub-category data available for the selected timeframe.
                  </div>
                ) : chartViewMode === 'bar' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subCategoryChartData} margin={{ top: 10, right: 20, left: 10, bottom: 45 }}>
                      <XAxis dataKey="name" angle={-28} textAnchor="end" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          color: '#fff',
                        }}
                        formatter={(val: any) => [formatCurrency(Number(val), currencySymbol), 'Amount']}
                      />
                      <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                        {subCategoryChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color || '#6366f1'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={subCategoryChartData}
                        dataKey="amount"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={95}
                        paddingAngle={3}
                      >
                        {subCategoryChartData.map((entry, index) => (
                          <Cell key={`pie-cell-${index}`} fill={entry.color || '#6366f1'} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          color: '#fff',
                        }}
                        formatter={(val: any) => [formatCurrency(Number(val), currencySymbol), 'Amount']}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: AUDIT LEDGER */}
          {activeReportTab === 'transactions_ledger' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-blue-400" />
                  <span>Itemized Audit Transaction Ledger</span>
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  {filteredTransactions.length} entries matching current period
                </span>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden">
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 sticky top-0 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Date & Time</th>
                        <th className="px-4 py-2.5 font-bold">Type</th>
                        <th className="px-4 py-2.5 font-bold">Category</th>
                        <th className="px-4 py-2.5 font-bold">Sub-Category</th>
                        <th className="px-4 py-2.5 font-bold">Account / Wallet</th>
                        <th className="px-4 py-2.5 font-bold">Merchant / Memo</th>
                        <th className="px-4 py-2.5 font-bold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                            No transactions in this period.
                          </td>
                        </tr>
                      ) : (
                        filteredTransactions.map((tx) => {
                          const isTransfer = tx.category === 'Transfer & Adjustments';
                          return (
                            <tr key={tx.id} className="hover:bg-slate-900/40">
                              <td className="px-4 py-2.5 font-mono text-slate-300">
                                {tx.date} {tx.time || ''}
                              </td>
                              <td className="px-4 py-2.5 font-bold uppercase text-[10px]">
                                <span
                                  className={`px-1.5 py-0.5 rounded ${
                                    isTransfer
                                      ? 'bg-indigo-500/15 text-indigo-300'
                                      : tx.type === 'income'
                                      ? 'bg-emerald-500/10 text-emerald-400'
                                      : 'bg-rose-500/10 text-rose-400'
                                  }`}
                                >
                                  {isTransfer ? 'transfer' : tx.type}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-white font-semibold">{tx.category}</td>
                              <td className="px-4 py-2.5 text-slate-400">{tx.subCategory || '—'}</td>
                              <td className="px-4 py-2.5 text-slate-300">{tx.account}</td>
                              <td className="px-4 py-2.5 text-slate-400 truncate max-w-[180px]">
                                {tx.merchant || tx.notes || '—'}
                              </td>
                              <td
                                className={`px-4 py-2.5 font-mono font-bold text-right ${
                                  isTransfer
                                    ? 'text-indigo-300'
                                    : tx.type === 'income'
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {tx.type === 'income'
                                  ? `+${formatCurrency(tx.amount, currencySymbol)}`
                                  : formatCurrency(-Math.abs(tx.amount), currencySymbol)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="print:hidden shrink-0 p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs">
          <div className="text-slate-400 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Personal Accounts • {STATEMENT_TAB_META[activeReportTab].title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors cursor-pointer"
          >
            Close Statement
          </button>
        </div>
      </div>
    </div>
  );
};
