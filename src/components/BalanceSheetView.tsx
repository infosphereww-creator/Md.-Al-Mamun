import React, { useMemo, useState } from 'react';
import {
  Scale,
  Landmark,
  CreditCard,
  Coins,
  Plus,
  Printer,
  Download,
  CheckCircle2,
  Edit2,
  Check,
  X,
  Trash2,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  Calendar,
  Building2,
  MapPin,
  Car,
  Sparkles,
  Flag,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ReferenceDot,
} from 'recharts';
import {
  BankAccount,
  SavingsGoal,
  DebtAccount,
  Transaction,
  OverallBudgetSettings,
  BalanceSheetSection,
  CustomBalanceSheetItem,
} from '../types';
import { formatCurrency } from '../utils/finance';
import {
  buildBalanceSheetSchedule,
  buildMonthlyBalanceSheetHistory,
  expandScheduleRowsWithSubItems,
  BalanceSheetScheduleEntry,
  ExpandedBalanceSheetDisplayRow,
  BALANCE_SHEET_SECTION_TITLES,
} from '../utils/balanceSheetSchedule';
import { generateBalanceSheetPDF, BalanceSheetPDFData } from '../utils/pdfExport';
import { useTranslation } from '../i18n';

interface BalanceSheetViewProps {
  bankAccounts: BankAccount[];
  savingsGoals: SavingsGoal[];
  debtAccounts: DebtAccount[];
  transactions: Transaction[];
  overallBudget: OverallBudgetSettings;
  currencySymbol: string;
  customBalanceItems: CustomBalanceSheetItem[];
  onUpdateCustomBalanceItems: (items: CustomBalanceSheetItem[]) => void;
  onNavigateTab?: (tab: string) => void;
}

export const BalanceSheetView: React.FC<BalanceSheetViewProps> = ({
  bankAccounts,
  savingsGoals,
  debtAccounts,
  transactions,
  overallBudget,
  currencySymbol,
  customBalanceItems,
  onUpdateCustomBalanceItems,
  onNavigateTab,
}) => {
  const { t, isBn } = useTranslation();
  const now = new Date();
  const toLocalIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const formatDisplayDate = (isoDate: string) => {
    const d = new Date(`${isoDate}T12:00:00`);
    if (isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const todayIso = toLocalIso(now);
  const [rangeMode, setRangeMode] = useState<'6m' | '12m' | 'custom'>('6m');
  const [customFromDate, setCustomFromDate] = useState<string>(() =>
    toLocalIso(new Date(now.getFullYear(), now.getMonth() - 5, 1))
  );
  const [customToDate, setCustomToDate] = useState<string>(todayIso);
  const [showFullSchedule, setShowFullSchedule] = useState<boolean>(true);
  const [showAssetsLine, setShowAssetsLine] = useState<boolean>(false);
  const [showLiabilitiesLine, setShowLiabilitiesLine] = useState<boolean>(false);
  const [showRatioLine, setShowRatioLine] = useState<boolean>(true);
  const [showMilestones, setShowMilestones] = useState<boolean>(true);
  const [activeMilestoneMonth, setActiveMilestoneMonth] = useState<string | null>(null);

  // Quick-action presets for valuable assets & custom Balance Sheet entries
  type AssetPresetId = 'real_estate' | 'land' | 'gold' | 'vehicle' | 'custom';
  const assetPresets: Array<{
    id: AssetPresetId;
    title: string;
    section: BalanceSheetSection;
    headLabel: string;
    namePlaceholder: string;
    notePlaceholder: string;
  }> = [
    {
      id: 'real_estate',
      title: 'Real Estate',
      section: 'non_current_asset',
      headLabel: 'PROPERTY',
      namePlaceholder: 'e.g., Gulshan Apartment, Home Equity',
      notePlaceholder: 'e.g., Deed ref / market appraisal',
    },
    {
      id: 'land',
      title: 'Land / Plot',
      section: 'non_current_asset',
      headLabel: 'LAND',
      namePlaceholder: 'e.g., Residential Plot (5 Katha)',
      notePlaceholder: 'e.g., Mouza / sector / registry ref',
    },
    {
      id: 'gold',
      title: 'Gold & Metals',
      section: 'non_current_asset',
      headLabel: 'GOLD & PRECIOUS METALS',
      namePlaceholder: 'e.g., 22K Gold Jewelry (40g), Gold Bar',
      notePlaceholder: 'e.g., Weight, karat, or bullion rate',
    },
    {
      id: 'vehicle',
      title: 'Vehicle',
      section: 'non_current_asset',
      headLabel: 'VEHICLES',
      namePlaceholder: 'e.g., Toyota Corolla 2022, Motorcycle',
      notePlaceholder: 'e.g., Resale valuation / reg no.',
    },
    {
      id: 'custom',
      title: 'Custom Entry',
      section: 'non_current_asset',
      headLabel: '',
      namePlaceholder: 'e.g., Collectibles, Art, Equipment',
      notePlaceholder: 'e.g., Valuation source or party name',
    },
  ];

  // Add / Inline Edit custom balance sheet line state
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [selectedPreset, setSelectedPreset] = useState<AssetPresetId>('real_estate');
  const [newSection, setNewSection] = useState<BalanceSheetSection>('non_current_asset');
  const [newLabel, setNewLabel] = useState<string>('PROPERTY');
  const [newSubLabel, setNewSubLabel] = useState<string>('');
  const [newAmount, setNewAmount] = useState<string>('');
  const [newNote, setNewNote] = useState<string>('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');

  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);

  const handleSelectAssetPreset = (presetId: AssetPresetId, openForm = true) => {
    const preset = assetPresets.find((p) => p.id === presetId) || assetPresets[0];
    setSelectedPreset(preset.id);
    setNewSection(preset.section);
    setNewLabel(preset.headLabel);
    if (openForm) {
      setShowAddForm(true);
    }
  };

  const reportDateFormatted = now.toLocaleDateString('default', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const { effectiveFromIso, effectiveToIso, effectiveMonthsCount, periodRangeText } = useMemo(() => {
    let fromIso: string;
    let toIso: string;
    if (rangeMode === '6m') {
      fromIso = toLocalIso(new Date(now.getFullYear(), now.getMonth() - 5, 1));
      toIso = todayIso;
    } else if (rangeMode === '12m') {
      fromIso = toLocalIso(new Date(now.getFullYear(), now.getMonth() - 11, 1));
      toIso = todayIso;
    } else {
      const a = customFromDate || todayIso;
      const b = customToDate || todayIso;
      fromIso = a <= b ? a : b;
      toIso = a <= b ? b : a;
    }

    const startD = new Date(`${fromIso}T12:00:00`);
    const endD = new Date(`${toIso}T12:00:00`);
    const spanMonths =
      (endD.getFullYear() - startD.getFullYear()) * 12 + (endD.getMonth() - startD.getMonth()) + 1;

    return {
      effectiveFromIso: fromIso,
      effectiveToIso: toIso,
      effectiveMonthsCount: Math.max(2, Math.min(24, spanMonths)),
      periodRangeText: `${formatDisplayDate(fromIso)} to ${formatDisplayDate(toIso)}`,
    };
  }, [rangeMode, customFromDate, customToDate, todayIso]);

  const notify = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 4000);
  };

  // Current Balance Sheet computation (strictly Assets vs Liabilities, distinct from P&L)
  const schedule = useMemo(
    () =>
      buildBalanceSheetSchedule({
        bankAccounts,
        savingsGoals,
        debtAccounts,
        customItems: customBalanceItems,
      }),
    [bankAccounts, savingsGoals, debtAccounts, customBalanceItems]
  );

  // Historical Monthly Net Worth & Asset-to-Liability Ratio reconstruction
  const monthlyHistory = useMemo(
    () =>
      buildMonthlyBalanceSheetHistory({
        schedule,
        transactions,
        debtAccounts,
        monthsCount: effectiveMonthsCount,
        refDate: new Date(`${effectiveToIso}T12:00:00`),
      }),
    [schedule, transactions, debtAccounts, effectiveMonthsCount, effectiveToIso]
  );

  const currentRatio =
    schedule.totalLiabilities > 0 ? schedule.totalAssets / schedule.totalLiabilities : null;

  const firstMonthPoint = monthlyHistory[0];
  const latestMonthPoint = monthlyHistory[monthlyHistory.length - 1];
  const netWorthDeltaOverPeriod =
    firstMonthPoint && latestMonthPoint
      ? latestMonthPoint.netWorth - firstMonthPoint.netWorth
      : 0;
  const ratioDeltaOverPeriod =
    firstMonthPoint?.hasLiabilities && latestMonthPoint?.hasLiabilities
      ? latestMonthPoint.assetToLiabilityRatio - firstMonthPoint.assetToLiabilityRatio
      : 0;

  // Historical Milestone Markers derived strictly from real monthly snapshots & recorded valuable assets
  interface ChartMilestone {
    id: string;
    monthKey: string;
    monthLabel: string;
    netWorth: number;
    title: string;
    detail: string;
    tone: 'emerald' | 'amber' | 'sky' | 'indigo';
    colorHex: string;
  }

  const { enrichedMonthlyHistory, historicalMilestones, milestoneMarkersByMonth } = useMemo(() => {
    const rawMilestones: ChartMilestone[] = [];
    if (monthlyHistory.length >= 2) {
      // 1. Positive Net Worth Crossover
      for (let i = 1; i < monthlyHistory.length; i++) {
        if (monthlyHistory[i - 1].netWorth < 0 && monthlyHistory[i].netWorth >= 0) {
          const pt = monthlyHistory[i];
          rawMilestones.push({
            id: `ms_pos_${pt.monthKey}`,
            monthKey: pt.monthKey,
            monthLabel: pt.monthLabel,
            netWorth: pt.netWorth,
            title: 'Crossed Net Positive',
            detail: `Net worth turned positive at ${formatCurrency(pt.netWorth, currencySymbol)}`,
            tone: 'emerald',
            colorHex: '#10b981',
          });
          break;
        }
      }

      // 2. Debt-Free Milestone or Peak Monthly Debt Reduction
      let foundDebtFree = false;
      for (let i = 1; i < monthlyHistory.length; i++) {
        if (
          monthlyHistory[i - 1].totalLiabilities > 0.01 &&
          monthlyHistory[i].totalLiabilities <= 0.01
        ) {
          const pt = monthlyHistory[i];
          rawMilestones.push({
            id: `ms_df_${pt.monthKey}`,
            monthKey: pt.monthKey,
            monthLabel: pt.monthLabel,
            netWorth: pt.netWorth,
            title: 'Debt-Free Achieved',
            detail: 'Zero remaining debt obligations',
            tone: 'sky',
            colorHex: '#38bdf8',
          });
          foundDebtFree = true;
          break;
        }
      }
      if (!foundDebtFree) {
        let bestDebtDropIdx = -1;
        let maxDrop = 0;
        for (let i = 1; i < monthlyHistory.length; i++) {
          const drop = -monthlyHistory[i].monthlyLiabilityChange;
          if (drop > maxDrop) {
            maxDrop = drop;
            bestDebtDropIdx = i;
          }
        }
        if (bestDebtDropIdx > 0 && maxDrop > 1) {
          const pt = monthlyHistory[bestDebtDropIdx];
          rawMilestones.push({
            id: `ms_debt_${pt.monthKey}`,
            monthKey: pt.monthKey,
            monthLabel: pt.monthLabel,
            netWorth: pt.netWorth,
            title: 'Top Debt Paydown',
            detail: `Reduced debt by ${formatCurrency(maxDrop, currencySymbol)}`,
            tone: 'sky',
            colorHex: '#38bdf8',
          });
        }
      }

      // 3. Peak Net Worth
      let peakIdx = 0;
      for (let i = 1; i < monthlyHistory.length; i++) {
        if (monthlyHistory[i].netWorth >= monthlyHistory[peakIdx].netWorth) {
          peakIdx = i;
        }
      }
      const peakPt = monthlyHistory[peakIdx];
      rawMilestones.push({
        id: `ms_peak_${peakPt.monthKey}`,
        monthKey: peakPt.monthKey,
        monthLabel: peakPt.monthLabel,
        netWorth: peakPt.netWorth,
        title: 'Peak Net Worth',
        detail: `Highest balance in period: ${formatCurrency(peakPt.netWorth, currencySymbol)}`,
        tone: 'amber',
        colorHex: '#f59e0b',
      });

      // 4. Strongest Monthly Growth (if distinct from peak or significant positive change)
      let bestGainIdx = -1;
      let maxGain = 0;
      for (let i = 1; i < monthlyHistory.length; i++) {
        if (monthlyHistory[i].monthlyNetWorthChange > maxGain) {
          maxGain = monthlyHistory[i].monthlyNetWorthChange;
          bestGainIdx = i;
        }
      }
      if (bestGainIdx > 0 && maxGain > 0 && bestGainIdx !== peakIdx) {
        const pt = monthlyHistory[bestGainIdx];
        rawMilestones.push({
          id: `ms_surge_${pt.monthKey}`,
          monthKey: pt.monthKey,
          monthLabel: pt.monthLabel,
          netWorth: pt.netWorth,
          title: 'Strongest Monthly Gain',
          detail: `+${formatCurrency(maxGain, currencySymbol)} net worth surge`,
          tone: 'indigo',
          colorHex: '#818cf8',
        });
      }

      // 5. Custom Valuable Assets Added inside the displayed months
      const monthMap = new Map(monthlyHistory.map((m) => [m.monthKey, m]));
      customBalanceItems
        .filter(
          (ci) =>
            (ci.section === 'non_current_asset' ||
              ci.section === 'current_asset' ||
              ci.section === 'intangible_asset') &&
            Number(ci.amount) > 0
        )
        .slice(0, 3)
        .forEach((ci) => {
          const dt = new Date(ci.updatedAt || Date.now());
          const mk = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          const targetPt = monthMap.get(mk) || monthlyHistory[monthlyHistory.length - 1];
          if (targetPt) {
            rawMilestones.push({
              id: `ms_asset_${ci.id}`,
              monthKey: targetPt.monthKey,
              monthLabel: targetPt.monthLabel,
              netWorth: targetPt.netWorth,
              title: ci.subLabel?.trim() || ci.label,
              detail: `Asset recorded: ${formatCurrency(Number(ci.amount), currencySymbol)}`,
              tone: 'emerald',
              colorHex: '#10b981',
            });
          }
        });
    }

    const byMonth = new Map<string, ChartMilestone[]>();
    rawMilestones.forEach((ms) => {
      const list = byMonth.get(ms.monthKey) || [];
      list.push(ms);
      byMonth.set(ms.monthKey, list);
    });

    const enriched = monthlyHistory.map((pt, idx) => {
      const prevNet = idx > 0 ? monthlyHistory[idx - 1].netWorth : pt.netWorth;
      const momPct =
        idx > 0 && Math.abs(prevNet) > 0.01
          ? ((pt.netWorth - prevNet) / Math.abs(prevNet)) * 100
          : null;
      return {
        ...pt,
        momPct,
        milestones: byMonth.get(pt.monthKey) || [],
      };
    });

    const uniqueMarkerList = Array.from(byMonth.entries()).map(([monthKey, items]) => ({
      monthKey,
      monthLabel: items[0].monthLabel,
      netWorth: items[0].netWorth,
      primaryTone: items[0].tone,
      colorHex: items[0].colorHex,
      items,
    }));

    return {
      enrichedMonthlyHistory: enriched,
      historicalMilestones: rawMilestones,
      milestoneMarkersByMonth: uniqueMarkerList,
    };
  }, [monthlyHistory, customBalanceItems, currencySymbol]);

  // Custom entry handlers
  const handleStartEdit = (entry: BalanceSheetScheduleEntry) => {
    setEditingKey(entry.key);
    setEditingValue(entry.customAmount > 0 ? String(entry.customAmount) : '');
  };

  const handleSaveEdit = (entry: BalanceSheetScheduleEntry) => {
    const parsed = parseFloat(editingValue);
    const cleanVal = !isNaN(parsed) && parsed > 0 ? parseFloat(parsed.toFixed(2)) : 0;

    let next = [...customBalanceItems];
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

    onUpdateCustomBalanceItems(next);
    setEditingKey(null);
    setEditingValue('');
  };

  const handleDeleteCustomItem = (customItemId?: string) => {
    if (!customItemId) return;
    onUpdateCustomBalanceItems(customBalanceItems.filter((ci) => ci.id !== customItemId));
    notify('Removed custom Balance Sheet entry.');
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    const trimmedSub = newSubLabel.trim();
    const parsedAmt = parseFloat(newAmount);
    if (!trimmed || isNaN(parsedAmt) || parsedAmt < 0) return;

    const existing = trimmedSub
      ? null
      : customBalanceItems.find(
          (ci) =>
            !ci.subLabel &&
            ci.section === newSection &&
            ci.label.trim().toUpperCase() === trimmed.toUpperCase()
        );

    let next: CustomBalanceSheetItem[];
    if (existing) {
      next = customBalanceItems.map((ci) =>
        ci.id === existing.id
          ? {
              ...ci,
              amount: parseFloat(parsedAmt.toFixed(2)),
              notes: newNote.trim() || ci.notes,
              updatedAt: Date.now(),
            }
          : ci
      );
    } else {
      next = [
        ...customBalanceItems,
        {
          id: `bs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          section: newSection,
          label: trimmed.toUpperCase(),
          subLabel: trimmedSub || undefined,
          amount: parseFloat(parsedAmt.toFixed(2)),
          notes: newNote.trim() || undefined,
          updatedAt: Date.now(),
        },
      ];
    }

    onUpdateCustomBalanceItems(next);
    const activePreset = assetPresets.find((p) => p.id === selectedPreset);
    setNewLabel(activePreset ? activePreset.headLabel : '');
    setNewSubLabel('');
    setNewAmount('');
    setNewNote('');
    setShowAddForm(false);
    notify(
      trimmedSub
        ? `Added "${trimmedSub}" (${formatCurrency(parseFloat(parsedAmt.toFixed(2)), currencySymbol)}) under ${trimmed.toUpperCase()}.`
        : `Saved "${trimmed.toUpperCase()}" (${formatCurrency(parseFloat(parsedAmt.toFixed(2)), currencySymbol)}) to Balance Sheet.`
    );
  };

  // Dedicated PDF Export (Formal Balance Sheet & Net Worth Report)
  const handleExportBalanceSheetPDF = () => {
    setIsExportingPDF(true);
    try {
      const pdfBalanceData: BalanceSheetPDFData = {
        totalAssets: schedule.totalAssets,
        totalLiquidAssets: schedule.totalLiquidAssets,
        totalCash: schedule.totalCash,
        totalChecking: schedule.totalChecking,
        totalSavings: schedule.totalSavings,
        totalGoals: schedule.totalGoals,
        totalOtherAssets: schedule.totalOtherBankAssets,
        totalCurrentAssets: schedule.totalCurrentAssets,
        totalNonCurrentAssets: schedule.totalNonCurrentAssets,
        totalIntangibleAssets: schedule.totalIntangibleAssets,
        totalCurrentLiabilities: schedule.totalCurrentLiabilities,
        totalLongTermLiabilities: schedule.totalNonCurrentLiabilities,
        totalLiabilities: schedule.totalLiabilities,
        netWorth: schedule.netWorth,
        debtToAssetRatio: schedule.debtToAssetRatio,
        showFullSchedule,
        currentAssetRows: schedule.currentAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        nonCurrentAssetRows: schedule.nonCurrentAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        intangibleAssetRows: schedule.intangibleAssetRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        currentLiabilityRows: schedule.currentLiabilityRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        nonCurrentLiabilityRows: schedule.nonCurrentLiabilityRows.map((r) => ({
          label: r.label,
          amount: r.amount,
          sourceNote: r.sourceNote,
          subItems: r.subItems.map((s) => ({
            name: s.name,
            detail: s.detail,
            amount: s.amount,
          })),
        })),
        assetsAnnexure: schedule.assetsAnnexure.map((a) => ({
          name: a.name,
          type: a.type,
          institution: a.institution,
          ref: a.ref,
          amount: a.amount,
          weight: a.weight,
        })),
        liabilitiesAnnexure: schedule.liabilitiesAnnexure.map((l) => ({
          name: l.name,
          type: l.type,
          institution: l.institution,
          ref: l.ref,
          amount: l.amount,
          weight: l.weight,
        })),
      };

      const res = generateBalanceSheetPDF({
        currencyCode: overallBudget.currency,
        currencySymbol,
        balanceSheet: pdfBalanceData,
        monthlyHistory,
        timeframeLabel:
          rangeMode === 'custom' ? periodRangeText : `${effectiveMonthsCount} Months`,
        periodRangeText,
      });
      notify(`Exported ${res.filename} (${res.pageCount} pages).`);
    } catch (err) {
      console.error('Balance Sheet PDF export failed:', err);
      notify('Could not export Balance Sheet PDF. Please try again.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Dedicated Print Statement handler
  const handlePrintBalanceSheet = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  // Custom Interactive Recharts Tooltip with MoM Change & Historical Milestones
  const CustomBalanceTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const pt = payload[0]?.payload;
    if (!pt) return null;
    const pointMilestones: ChartMilestone[] = Array.isArray(pt.milestones) ? pt.milestones : [];

    return (
      <div className="bg-slate-900/95 border border-slate-700/80 p-3.5 rounded-xl shadow-2xl backdrop-blur-md min-w-[260px] max-w-[310px] text-xs space-y-2">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-indigo-400" />
            {pt.monthLabel}
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-400">
            {pt.monthKey}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Total Assets</span>
            <span className="font-semibold font-mono tabular-nums text-sky-300">
              {formatCurrency(pt.totalAssets, currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-400">Total Liabilities</span>
            <span className="font-semibold font-mono tabular-nums text-rose-300">
              {formatCurrency(pt.totalLiabilities, currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
            <span className="text-slate-200 font-semibold">Net Worth</span>
            <span
              className={`font-bold font-mono tabular-nums ${
                pt.netWorth >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {pt.netWorth >= 0 ? '+' : ''}
              {formatCurrency(pt.netWorth, currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">MoM Net Worth Change</span>
            <span
              className={`font-semibold font-mono tabular-nums ${
                pt.monthlyNetWorthChange > 0
                  ? 'text-emerald-400'
                  : pt.monthlyNetWorthChange < 0
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {pt.monthlyNetWorthChange >= 0 ? '+' : ''}
              {formatCurrency(pt.monthlyNetWorthChange, currencySymbol)}
              {pt.momPct !== null && (
                <span className="ml-1 opacity-85">
                  ({pt.momPct >= 0 ? '+' : ''}
                  {pt.momPct.toFixed(1)}%)
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="pt-1 border-t border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Asset / Liability Ratio</span>
            <span className="font-bold font-mono tabular-nums text-indigo-300">
              {pt.hasLiabilities ? `${pt.assetToLiabilityRatio.toFixed(2)}x` : 'Debt-Free'}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Debt-to-Asset</span>
            <span className="font-mono tabular-nums text-slate-300">
              {pt.debtToAssetPercent.toFixed(1)}%
            </span>
          </div>
        </div>

        {showMilestones && pointMilestones.length > 0 && (
          <div className="pt-1.5 border-t border-slate-800 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
              <Flag className="h-3 w-3" />
              <span>Historical Milestone{pointMilestones.length > 1 ? 's' : ''}</span>
            </div>
            {pointMilestones.map((ms) => (
              <div
                key={ms.id}
                className="rounded-lg bg-slate-950/80 border border-slate-800 px-2 py-1.5 text-[11px]"
              >
                <div className="font-bold text-white">{ms.title}</div>
                <div className="text-slate-400 leading-snug">{ms.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Filtered + Expanded Schedule rows (Head + Numbered Sub-Items)
  const curAssets = expandScheduleRowsWithSubItems(schedule.currentAssetRows, showFullSchedule);
  const curLiabs = expandScheduleRowsWithSubItems(schedule.currentLiabilityRows, showFullSchedule);
  const block1Count = Math.max(curAssets.length, curLiabs.length, 1);

  const nonCurAssets = expandScheduleRowsWithSubItems(schedule.nonCurrentAssetRows, showFullSchedule);
  const nonCurLiabs = expandScheduleRowsWithSubItems(schedule.nonCurrentLiabilityRows, showFullSchedule);
  const block2Count = Math.max(nonCurAssets.length, nonCurLiabs.length, 1);

  const intAssets = expandScheduleRowsWithSubItems(schedule.intangibleAssetRows, showFullSchedule);
  const equityRows = [
    {
      label: "OWNER'S EQUITY / NET WORTH (A - L)",
      value: formatCurrency(schedule.netWorth, currencySymbol),
      tone: 'indigo' as const,
    },
    {
      label: 'ASSET-TO-LIABILITY COVERAGE RATIO',
      value: currentRatio !== null ? `${currentRatio.toFixed(2)}x` : 'Debt-Free',
      tone: 'emerald' as const,
    },
    {
      label: `DEBT-TO-ASSET RATIO (${
        schedule.debtToAssetRatio <= 30
          ? 'Healthy'
          : schedule.debtToAssetRatio <= 60
          ? 'Moderate'
          : 'High Leverage'
      })`,
      value: `${schedule.debtToAssetRatio.toFixed(1)}%`,
      tone: 'muted' as const,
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
          <td className="px-3 py-2 border-r border-slate-800/80 text-right font-mono tabular-nums">
            &nbsp;
          </td>
          <td
            className={`px-3 py-2 text-right font-mono tabular-nums ${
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
              <div className="min-w-0 flex items-baseline gap-1.5 text-[11px]">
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
                  onClick={() => handleDeleteCustomItem(subItem.customItemId)}
                  className="print:hidden p-0.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                  title="Remove custom sub-entry"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </td>
          <td
            className={`px-3 py-1.5 border-r border-slate-800/80 text-right font-mono tabular-nums align-middle whitespace-nowrap bg-slate-950/35 text-[11px] font-medium ${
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
    const isEditing = editingKey === entry.key;
    const hasValue = entry.amount > 0;

    return (
      <>
        <td className="px-3 py-2 border-r border-slate-800/80 align-middle">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span
                className={`text-xs tracking-wide ${
                  hasValue ? 'font-semibold text-white' : 'font-normal text-slate-400'
                }`}
              >
                {entry.label}
              </span>
              {entry.sourceNote && (
                <span className="ml-1.5 text-[11px] text-slate-400 font-normal">
                  ({entry.sourceNote})
                </span>
              )}
            </div>
            {entry.isCustomOnly && entry.customItemId && entry.subItems.length === 0 && (
              <button
                type="button"
                onClick={() => handleDeleteCustomItem(entry.customItemId)}
                className="print:hidden p-1 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                title="Remove custom item"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </td>
        <td className="px-3 py-2 border-r border-slate-800/80 text-right font-mono tabular-nums align-middle">
          &nbsp;
        </td>
        <td
          className={`px-3 py-2 text-right font-mono tabular-nums align-middle whitespace-nowrap ${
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
                value={editingValue}
                onChange={(e) => setEditingValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveEdit(entry);
                  } else if (e.key === 'Escape') {
                    setEditingKey(null);
                  }
                }}
                placeholder="0.00"
                className="w-24 rounded-md bg-slate-900 border border-emerald-500 px-2 py-0.5 text-right text-xs font-mono text-white outline-none"
              />
              <button
                type="button"
                onClick={() => handleSaveEdit(entry)}
                className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                title="Save"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setEditingKey(null)}
                className="p-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                title="Cancel"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleStartEdit(entry)}
              className={`group inline-flex items-center gap-1.5 text-xs rounded px-1.5 py-0.5 hover:bg-slate-800/80 transition-colors cursor-pointer ${
                hasValue
                  ? side === 'asset'
                    ? 'font-bold text-emerald-400'
                    : 'font-bold text-rose-400'
                  : 'text-slate-500'
              }`}
              title={
                entry.liveAmount > 0
                  ? 'Click to add manual adjustment on top of live account balance'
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
    <div id="balance-sheet-print-root" className="space-y-6 pb-14">
      {/* Formal Print Masthead (Visible only on printed paper) */}
      <div className="print-only pb-4 mb-4 border-b-2 border-slate-800">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-wide text-slate-950">
              Personal Accounts — Balance Sheet
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Formal Statement of Financial Position, Assets, Liabilities &amp; Net Worth
            </p>
          </div>
          <div className="text-right text-xs text-slate-700">
            <div className="font-bold">Reporting Period: {periodRangeText}</div>
            <div>As of {reportDateFormatted}</div>
            <div>
              Currency: {overallBudget.currency} ({currencySymbol})
            </div>
          </div>
        </div>
      </div>

      {/* Screen Header Bar */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 shrink-0">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white tracking-tight">
              {t('balanceSheetTitle')}
            </h2>
            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                <Calendar className="h-3.5 w-3.5" />
                <span>{isBn ? 'সময়কাল:' : 'Period:'} {periodRangeText}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{isBn ? 'তারিখ:' : 'As of'} {reportDateFormatted}</span>
              <span aria-hidden="true">·</span>
              <span>Assets = Liabilities + Owner&apos;s Equity</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => {
              if (!showAddForm) {
                handleSelectAssetPreset(selectedPreset, true);
              } else {
                setShowAddForm(false);
              }
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-400" />
            <span>{showAddForm ? t('hideAssetForm') : t('addValuableAsset')}</span>
          </button>

          <button
            type="button"
            onClick={handlePrintBalanceSheet}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-indigo-400" />
            <span>{isBn ? 'রিপোর্ট প্রিন্ট' : 'Print Report'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportBalanceSheetPDF}
            disabled={isExportingPDF}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExportingPDF ? (isBn ? 'তৈরি হচ্ছে...' : 'Exporting...') : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      {/* Quick-Action Strip for Custom Valuable Assets (Real Estate, Land, Gold, Vehicles, Custom) */}
      <div className="print:hidden rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
              Quick-Add Valuable Assets &amp; Custom Valuations
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Select an asset class to record real estate, gold, vehicles, or custom holdings directly onto your Balance Sheet
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectAssetPreset('real_estate', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAddForm && selectedPreset === 'real_estate'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Real Estate</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectAssetPreset('land', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAddForm && selectedPreset === 'land'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-teal-400" />
              <span>Land / Plot</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectAssetPreset('gold', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAddForm && selectedPreset === 'gold'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Gold &amp; Metals</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectAssetPreset('vehicle', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAddForm && selectedPreset === 'vehicle'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Car className="h-3.5 w-3.5 text-sky-400" />
              <span>Vehicle</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectAssetPreset('custom', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAddForm && selectedPreset === 'custom'
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-indigo-500/50 hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5 text-indigo-400" />
              <span>Custom Entry</span>
            </button>
          </div>
        </div>

        {/* Streamlined Quick-Action Valuable Asset Form */}
        {showAddForm && (() => {
          const activePresetMeta =
            assetPresets.find((p) => p.id === selectedPreset) || assetPresets[0];
          const isCustomMode = selectedPreset === 'custom';
          return (
            <form
              onSubmit={handleAddCustomItem}
              className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              {isCustomMode ? (
                <>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Balance Sheet Section
                    </label>
                    <select
                      value={newSection}
                      onChange={(e) => setNewSection(e.target.value as BalanceSheetSection)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                    >
                      <option value="current_asset">Current Assets</option>
                      <option value="non_current_asset">Non-Current / Fixed Assets</option>
                      <option value="intangible_asset">Intangible Assets</option>
                      <option value="current_liability">Current Liabilities</option>
                      <option value="non_current_liability">Non-Current Liabilities</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Account Head
                    </label>
                    <input
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="e.g., COLLECTIBLES, CREDITORS"
                      required
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Asset Head
                  </label>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    required
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-semibold text-emerald-300 outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              <div className={isCustomMode ? 'sm:col-span-2' : 'sm:col-span-4'}>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Asset Name / Description
                </label>
                <input
                  type="text"
                  value={newSubLabel}
                  onChange={(e) => setNewSubLabel(e.target.value)}
                  placeholder={activePresetMeta.namePlaceholder}
                  required={!isCustomMode}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Valuation ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder={activePresetMeta.notePlaceholder}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className={`${isCustomMode ? 'sm:col-span-12 flex justify-end' : 'sm:col-span-2 flex'} items-center gap-2`}>
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save Asset
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </form>
          );
        })()}
      </div>

      {/* Feedback Banner */}
      {statusToast && (
        <div className="print:hidden p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{statusToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusToast(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top 4 Financial Position KPI Strip (Strictly Balance Sheet Metrics) */}
      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Assets */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Total Assets</span>
            <Coins className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-emerald-400 font-mono tabular-nums">
            {formatCurrency(schedule.totalAssets, currencySymbol)}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums flex items-center justify-between">
            <span>Liquid {formatCurrency(schedule.totalCurrentAssets, currencySymbol)}</span>
            <span>
              Fixed {formatCurrency(schedule.totalNonCurrentAssets + schedule.totalIntangibleAssets, currencySymbol)}
            </span>
          </div>
        </div>

        {/* Total Liabilities */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Total Liabilities</span>
            <CreditCard className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-rose-400 font-mono tabular-nums">
            {formatCurrency(schedule.totalLiabilities, currencySymbol)}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums flex items-center justify-between">
            <span>Current {formatCurrency(schedule.totalCurrentLiabilities, currencySymbol)}</span>
            <span>Long-Term {formatCurrency(schedule.totalNonCurrentLiabilities, currencySymbol)}</span>
          </div>
        </div>

        {/* Net Worth */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Net Worth (Owner&apos;s Equity)</span>
            {schedule.netWorth >= 0 ? (
              <TrendingUp className="h-4 w-4 text-sky-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <div
            className={`mt-2.5 text-2xl font-black font-mono tabular-nums ${
              schedule.netWorth >= 0 ? 'text-white' : 'text-rose-400'
            }`}
          >
            {schedule.netWorth >= 0 ? '' : '-'}
            {formatCurrency(Math.abs(schedule.netWorth), currencySymbol)}
          </div>
          <div className="mt-2 text-xs font-mono tabular-nums flex items-center justify-between">
            <span className={netWorthDeltaOverPeriod >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {netWorthDeltaOverPeriod >= 0 ? '+' : ''}
              {formatCurrency(netWorthDeltaOverPeriod, currencySymbol)} ({effectiveMonthsCount}M)
            </span>
            <span className="text-slate-400">A - L</span>
          </div>
        </div>

        {/* Asset-to-Liability Ratio */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Asset-to-Liability Ratio</span>
            <Scale className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2.5 text-2xl font-black text-indigo-300 font-mono tabular-nums">
            {currentRatio !== null ? `${currentRatio.toFixed(2)}x` : 'Debt-Free'}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums flex items-center justify-between">
            <span>Debt/Asset {schedule.debtToAssetRatio.toFixed(1)}%</span>
            {currentRatio !== null && (
              <span className={ratioDeltaOverPeriod >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {ratioDeltaOverPeriod >= 0 ? '+' : ''}
                {ratioDeltaOverPeriod.toFixed(2)}x ({effectiveMonthsCount}M)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Visual Recharts Line Graph: Net Worth & Asset-to-Liability Ratios Over Monthly Intervals */}
      <div className="print-avoid-break rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white">
              Net Worth &amp; Asset-to-Liability Ratio Over Time
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Monthly position tracking derived from live account balances, debt principal amortization, and cashflow surplus
            </p>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-3">
            {/* Series Toggles */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowRatioLine((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showRatioLine
                    ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                A/L Ratio ({currentRatio !== null ? `${currentRatio.toFixed(2)}x` : '0x'})
              </button>
              <button
                type="button"
                onClick={() => setShowAssetsLine((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showAssetsLine
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Assets
              </button>
              <button
                type="button"
                onClick={() => setShowLiabilitiesLine((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showLiabilitiesLine
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Liabilities
              </button>
              <button
                type="button"
                onClick={() => setShowMilestones((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
                  showMilestones
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Flag className="h-3 w-3" />
                <span>Milestones ({historicalMilestones.length})</span>
              </button>
            </div>

            {/* Interval Selector: 6M / 12M / Custom From–To */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setRangeMode('6m')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    rangeMode === '6m' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  6 Months
                </button>
                <button
                  type="button"
                  onClick={() => setRangeMode('12m')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    rangeMode === '12m' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  12 Months
                </button>
                <button
                  type="button"
                  onClick={() => setRangeMode('custom')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    rangeMode === 'custom' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  From – To
                </button>
              </div>

              {rangeMode === 'custom' && (
                <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800 text-xs">
                  <input
                    type="date"
                    value={customFromDate}
                    onChange={(e) => setCustomFromDate(e.target.value)}
                    aria-label="Report start date"
                    className="bg-transparent text-slate-200 text-xs outline-none"
                  />
                  <span className="text-slate-500">to</span>
                  <input
                    type="date"
                    value={customToDate}
                    onChange={(e) => setCustomToDate(e.target.value)}
                    aria-label="Report end date"
                    className="bg-transparent text-slate-200 text-xs outline-none"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Chart Legend */}
        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            <span>Net Worth ({currencySymbol})</span>
          </span>
          {showRatioLine && (
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
              <span>Asset-to-Liability Ratio (x)</span>
            </span>
          )}
          {showAssetsLine && (
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
              <span>Total Assets ({currencySymbol})</span>
            </span>
          )}
          {showLiabilitiesLine && (
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
              <span>Total Liabilities ({currencySymbol})</span>
            </span>
          )}
          {showMilestones && historicalMilestones.length > 0 && (
            <span className="flex items-center gap-1.5 text-amber-300">
              <Flag className="h-3 w-3" />
              <span>Milestone Marker (click dot or tag to inspect)</span>
            </span>
          )}
        </div>

        {/* Recharts LineChart */}
        <div className="w-full h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={enrichedMonthlyHistory}
              margin={{ top: 14, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="monthLabel"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: '#334155' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="currency"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => {
                  const prefix =
                    currencySymbol === '৳' || currencySymbol === '₹' || currencySymbol === 'AED'
                      ? `${currencySymbol} `
                      : currencySymbol;
                  return `${prefix}${val < 0 ? '-' : ''}${
                    Math.abs(val) >= 1000 ? `${(Math.abs(val) / 1000).toFixed(1)}k` : Math.abs(val)
                  }`;
                }}
              />
              {showRatioLine && (
                <YAxis
                  yAxisId="ratio"
                  orientation="right"
                  stroke="#818cf8"
                  tick={{ fill: '#a5b4fc', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 'auto']}
                  tickFormatter={(val) => `${Number(val).toFixed(1)}x`}
                />
              )}
              <Tooltip
                content={<CustomBalanceTooltip />}
                cursor={{ stroke: '#475569', strokeWidth: 1, strokeDasharray: '4 4' }}
              />
              <ReferenceLine yAxisId="currency" y={0} stroke="#475569" strokeDasharray="3 3" />

              {showAssetsLine && (
                <Line
                  yAxisId="currency"
                  type="monotone"
                  dataKey="totalAssets"
                  name="Total Assets"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#38bdf8' }}
                  activeDot={{ r: 5 }}
                />
              )}

              {showLiabilitiesLine && (
                <Line
                  yAxisId="currency"
                  type="monotone"
                  dataKey="totalLiabilities"
                  name="Total Liabilities"
                  stroke="#fb7185"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#fb7185' }}
                  activeDot={{ r: 5 }}
                />
              )}

              <Line
                yAxisId="currency"
                type="monotone"
                dataKey="netWorth"
                name="Net Worth"
                stroke="#10b981"
                strokeWidth={3}
                dot={{ r: 4, fill: '#10b981', strokeWidth: 1.5, stroke: '#0f172a' }}
                activeDot={{ r: 6.5, stroke: '#ffffff', strokeWidth: 2 }}
              />

              {showRatioLine && (
                <Line
                  yAxisId="ratio"
                  type="monotone"
                  dataKey="assetToLiabilityRatio"
                  name="Asset-to-Liability Ratio"
                  stroke="#818cf8"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#818cf8', strokeWidth: 1.5, stroke: '#0f172a' }}
                  activeDot={{ r: 5.5 }}
                />
              )}

              {showMilestones &&
                milestoneMarkersByMonth.map((marker) => {
                  const isSelected = activeMilestoneMonth === marker.monthKey;
                  return (
                    <ReferenceDot
                      key={marker.monthKey}
                      yAxisId="currency"
                      x={marker.monthLabel}
                      y={marker.netWorth}
                      r={isSelected ? 8 : 6}
                      fill={marker.colorHex}
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        setActiveMilestoneMonth((prev) =>
                          prev === marker.monthKey ? null : marker.monthKey
                        )
                      }
                    />
                  );
                })}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Historical Milestone Markers Interactive Strip */}
        {showMilestones && historicalMilestones.length > 0 && (
          <div className="print:hidden pt-3 border-t border-slate-800/80 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                <Flag className="h-3 w-3 text-amber-400" />
                <span>Milestones:</span>
              </span>
              {historicalMilestones.map((ms) => {
                const isActive = activeMilestoneMonth === ms.monthKey;
                return (
                  <button
                    key={ms.id}
                    type="button"
                    onClick={() =>
                      setActiveMilestoneMonth((prev) =>
                        prev === ms.monthKey ? null : ms.monthKey
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: ms.colorHex }}
                    />
                    <span>{ms.title}</span>
                    <span className="text-slate-400 font-mono">({ms.monthLabel})</span>
                  </button>
                );
              })}
            </div>

            {activeMilestoneMonth && (() => {
              const selectedPt = enrichedMonthlyHistory.find(
                (p) => p.monthKey === activeMilestoneMonth
              );
              if (!selectedPt || !selectedPt.milestones.length) return null;
              return (
                <div className="rounded-xl bg-slate-950/80 border border-amber-500/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Flag className="h-3.5 w-3.5" />
                      <span>
                        {selectedPt.monthLabel} —{' '}
                        {selectedPt.milestones.map((m) => m.title).join(' · ')}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      {selectedPt.milestones.map((m) => m.detail).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 font-mono tabular-nums shrink-0">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Net Worth</span>
                      <span className="font-bold text-emerald-400">
                        {formatCurrency(selectedPt.netWorth, currencySymbol)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">A/L Ratio</span>
                      <span className="font-bold text-indigo-300">
                        {selectedPt.hasLiabilities
                          ? `${selectedPt.assetToLiabilityRatio.toFixed(2)}x`
                          : 'Debt-Free'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Monthly Interval Summary Strip */}
        <div className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="flex items-center justify-between sm:block">
            <span className="text-slate-400 block">Starting ({firstMonthPoint?.monthLabel})</span>
            <span className="font-mono tabular-nums font-bold text-slate-200 mt-0.5 block">
              {formatCurrency(firstMonthPoint?.netWorth || 0, currencySymbol)} ·{' '}
              <span className="text-indigo-300">
                {firstMonthPoint?.hasLiabilities
                  ? `${firstMonthPoint.assetToLiabilityRatio.toFixed(2)}x`
                  : 'Debt-Free'}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between sm:block">
            <span className="text-slate-400 block">Current ({latestMonthPoint?.monthLabel})</span>
            <span className="font-mono tabular-nums font-bold text-emerald-400 mt-0.5 block">
              {formatCurrency(schedule.netWorth, currencySymbol)} ·{' '}
              <span className="text-indigo-300">
                {currentRatio !== null ? `${currentRatio.toFixed(2)}x` : 'Debt-Free'}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between sm:block">
            <span className="text-slate-400 block">{effectiveMonthsCount}-Month Net Worth Change</span>
            <span
              className={`font-mono tabular-nums font-bold mt-0.5 block ${
                netWorthDeltaOverPeriod >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {netWorthDeltaOverPeriod >= 0 ? '+' : ''}
              {formatCurrency(netWorthDeltaOverPeriod, currencySymbol)}
            </span>
          </div>
        </div>
      </div>

      {/* Classic 2-Column Formal T-Statement: LIST OF ASSETS AND LIABILITIES */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 bg-slate-950/60 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold tracking-wide text-white uppercase">
              List of Assets and Liabilities
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Reporting Period: {periodRangeText} · As of {reportDateFormatted} · Click any amount to add or adjust manual Balance Sheet values
            </p>
          </div>

          <div className="print:hidden flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowFullSchedule(true)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                showFullSchedule ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Full Schedule
            </button>
            <button
              type="button"
              onClick={() => setShowFullSchedule(false)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                !showFullSchedule ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Active Only
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950 border-b-2 border-slate-700 text-xs uppercase tracking-wider">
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
              {/* BLOCK 1: CURRENT ASSETS | CURRENT LIABILITIES */}
              <tr className="bg-slate-950/70 border-y border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                <td className="px-3 py-2 text-emerald-300 border-r border-slate-800">
                  {BALANCE_SHEET_SECTION_TITLES.current_asset}
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-300 border-r-2 border-slate-700">
                  {formatCurrency(schedule.totalCurrentAssets, currencySymbol)}
                </td>
                <td className="px-3 py-2 text-rose-300 border-r border-slate-800">
                  {BALANCE_SHEET_SECTION_TITLES.current_liability}
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-rose-300">
                  {formatCurrency(schedule.totalCurrentLiabilities, currencySymbol)}
                </td>
              </tr>
              {Array.from({ length: block1Count }).map((_, idx) => (
                <tr key={`bs_b1_${idx}`} className="hover:bg-slate-800/30">
                  {renderScheduleCell(curAssets[idx], 'asset')}
                  {renderScheduleCell(curLiabs[idx], 'liability')}
                </tr>
              ))}

              {/* BLOCK 2: NON-CURRENT / FIXED ASSETS | NON-CURRENT LIABILITIES */}
              <tr className="bg-slate-950/70 border-y-2 border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                <td className="px-3 py-2 text-teal-300 border-r border-slate-800">
                  {BALANCE_SHEET_SECTION_TITLES.non_current_asset}
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-teal-300 border-r-2 border-slate-700">
                  {formatCurrency(schedule.totalNonCurrentAssets, currencySymbol)}
                </td>
                <td className="px-3 py-2 text-amber-300 border-r border-slate-800">
                  {BALANCE_SHEET_SECTION_TITLES.non_current_liability}
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-300">
                  {formatCurrency(schedule.totalNonCurrentLiabilities, currencySymbol)}
                </td>
              </tr>
              {Array.from({ length: block2Count }).map((_, idx) => (
                <tr key={`bs_b2_${idx}`} className="hover:bg-slate-800/30">
                  {renderScheduleCell(nonCurAssets[idx], 'asset')}
                  {renderScheduleCell(nonCurLiabs[idx], 'liability')}
                </tr>
              ))}

              {/* BLOCK 3: INTANGIBLE ASSETS | OWNER'S EQUITY & SOLVENCY */}
              <tr className="bg-slate-950/70 border-y-2 border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                <td className="px-3 py-2 text-indigo-300 border-r border-slate-800">
                  {BALANCE_SHEET_SECTION_TITLES.intangible_asset}
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-300 border-r-2 border-slate-700">
                  {formatCurrency(schedule.totalIntangibleAssets, currencySymbol)}
                </td>
                <td className="px-3 py-2 text-indigo-300 border-r border-slate-800">
                  OWNER&apos;S EQUITY &amp; SOLVENCY
                </td>
                <td className="px-3 py-2 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-300">
                  {formatCurrency(schedule.netWorth, currencySymbol)}
                </td>
              </tr>
              {Array.from({ length: block3Count }).map((_, idx) => {
                const eq = equityRows[idx];
                return (
                  <tr key={`bs_b3_${idx}`} className="hover:bg-slate-800/30">
                    {renderScheduleCell(intAssets[idx], 'asset')}
                    {eq ? (
                      <>
                        <td className="px-3 py-2 border-r border-slate-800/80 text-xs font-semibold text-slate-200">
                          {eq.label}
                        </td>
                        <td className="px-3 py-2 border-r border-slate-800/80">&nbsp;</td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums text-xs font-bold ${
                            eq.tone === 'indigo'
                              ? 'text-indigo-300'
                              : eq.tone === 'emerald'
                              ? 'text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {eq.value}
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

            <tfoot>
              <tr className="bg-slate-950 border-t-2 border-slate-600 font-black text-xs uppercase tracking-wide">
                <td className="px-3 py-3 text-emerald-300 border-r border-slate-800">
                  TOTAL ASSETS
                </td>
                <td className="px-3 py-3 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-sm text-emerald-300 border-r-2 border-slate-700">
                  {formatCurrency(schedule.totalAssets, currencySymbol)}
                </td>
                <td className="px-3 py-3 text-indigo-300 border-r border-slate-800">
                  TOTAL LIABILITIES &amp; OWNER&apos;S EQUITY
                </td>
                <td className="px-3 py-3 border-r border-slate-800">&nbsp;</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-sm text-indigo-300">
                  {formatCurrency(schedule.totalLiabilities + schedule.netWorth, currencySymbol)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Itemized Source Accounts & Debt Ledgers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Assets Register */}
        <div className="print-avoid-break rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Landmark className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                Assets Breakdown ({schedule.assetsAnnexure.length})
              </h3>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('banks')}
                className="print:hidden text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Banks &amp; Cash</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-950/60 border-b border-slate-800 text-slate-400 text-left">
                  <th className="px-4 py-2.5 font-semibold">Account / Asset</th>
                  <th className="px-4 py-2.5 font-semibold">Class</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Balance</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {schedule.assetsAnnexure.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      No assets recorded yet. Add a bank account, cash wallet, or custom asset above.
                    </td>
                  </tr>
                ) : (
                  schedule.assetsAnnexure.map((item) => {
                    const customId = item.id.startsWith('custom_asset_')
                      ? item.id.replace('custom_asset_', '')
                      : null;
                    return (
                      <tr key={item.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">{item.name}</span>
                            {customId && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomItem(customId)}
                                className="print:hidden p-0.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                                title="Remove custom asset"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {item.institution} · {item.ref}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-300">{item.liquiditySpeed}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-emerald-400 whitespace-nowrap">
                          {formatCurrency(item.amount, currencySymbol)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                          {item.weight.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Liabilities Register */}
        <div className="print-avoid-break rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-4 w-4 text-rose-400" />
              <h3 className="text-sm font-bold text-white">
                Liabilities Breakdown ({schedule.liabilitiesAnnexure.length})
              </h3>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('debt')}
                className="print:hidden text-xs font-semibold text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Debt Payoff</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-950/60 border-b border-slate-800 text-slate-400 text-left">
                  <th className="px-4 py-2.5 font-semibold">Obligation / Card</th>
                  <th className="px-4 py-2.5 font-semibold">Rate / Ref</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Owed</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {schedule.liabilitiesAnnexure.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      Zero liabilities recorded. You are currently debt-free.
                    </td>
                  </tr>
                ) : (
                  schedule.liabilitiesAnnexure.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.institution} · {item.type}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-amber-300">
                        {item.ref}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-rose-400 whitespace-nowrap">
                        {formatCurrency(item.amount, currencySymbol)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {item.weight.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
