import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as d3 from 'd3';
import {
  Calendar as CalendarIcon,
  Flame,
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Info,
  Clock,
  Layers,
  ArrowRight,
  X,
  Plus,
  Crown,
} from 'lucide-react';
import { Transaction, CategoryMeta } from '../types';
import { formatCurrency } from '../utils/finance';
import { CategoryIcon } from './CategoryIcon';

interface SpendingHeatmapProps {
  transactions: Transaction[];
  currencySymbol: string;
  monthlyBudgetLimit?: number;
  categories?: CategoryMeta[];
  onOpenAddModal?: () => void;
  onEditTransaction?: (tx: Transaction) => void;
  onNavigateTab?: (tab: string) => void;
}

interface DayData {
  dateStr: string; // YYYY-MM-DD
  dateObj: Date;
  dayOfMonth: number;
  dayOfWeek: number; // 0=Sun, 6=Sat
  monthIndex: number;
  year: number;
  totalExpense: number;
  totalIncome: number;
  transactions: Transaction[];
  isHighExpense: boolean;
  isToday: boolean;
  isCurrentMonth: boolean;
}

export const SpendingHeatmap: React.FC<SpendingHeatmapProps> = ({
  transactions,
  currencySymbol,
  monthlyBudgetLimit = 3200,
  categories,
  onOpenAddModal,
  onEditTransaction,
  onNavigateTab,
}) => {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [viewMode, setViewMode] = useState<'month' | 'rolling'>('month');
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<DayData | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Dynamic threshold for "High Expense Day" (default: 1.5x daily budget or $120)
  const daysInSelectedMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const dailyBudgetAvg = monthlyBudgetLimit / daysInSelectedMonth;
  const highExpenseThreshold = Math.max(120, Math.round(dailyBudgetAvg * 1.4));

  // Map of date string (YYYY-MM-DD) -> { expenses, income, transactions }
  const dailyMap = useMemo(() => {
    const map: Record<
      string,
      { expenses: number; income: number; transactions: Transaction[] }
    > = {};

    transactions.forEach((tx) => {
      if (!tx.date) return;
      if (!map[tx.date]) {
        map[tx.date] = { expenses: 0, income: 0, transactions: [] };
      }
      if (tx.type === 'expense') {
        map[tx.date].expenses += tx.amount;
      } else if (tx.type === 'income') {
        map[tx.date].income += tx.amount;
      }
      map[tx.date].transactions.push(tx);
    });

    return map;
  }, [transactions]);

  // Max daily expense for color scaling
  const maxExpense = useMemo(() => {
    let max = 0;
    Object.values(dailyMap).forEach((d) => {
      if (d.expenses > max) max = d.expenses;
    });
    return Math.max(max, 250);
  }, [dailyMap]);

  // D3 Color Scale Generator for Heatmap
  // Maps $0 to dark slate, low expenses to cool indigo/teal, moderate to amber, high to rose/crimson
  const colorScale = useMemo(() => {
    return d3
      .scaleThreshold<number, string>()
      .domain([1, 30, 80, 160, 300])
      .range([
        '#1e293b', // $0: slate-800
        '#312e81', // $1 - $30: indigo-900 (subtle)
        '#4338ca', // $31 - $80: indigo-700
        '#d97706', // $81 - $160: amber-600
        '#ea580c', // $161 - $300: orange-600
        '#e11d48', // > $300: rose-600 (peak expense)
      ]);
  }, []);

  const toLocalDateStr = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Compute calendar grid for Selected Month
  const monthCalendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(selectedYear, selectedMonth, 1);
    const lastDayOfMonth = new Date(selectedYear, selectedMonth + 1, 0);
    const startDayOfWeek = firstDayOfMonth.getDay(); // 0=Sunday
    const totalDays = lastDayOfMonth.getDate();

    const days: DayData[] = [];
    const todayStr = toLocalDateStr(now);

    // Padding days from previous month
    const prevMonthLastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const prevDate = new Date(selectedYear, selectedMonth - 1, prevMonthLastDay - i);
      const dateStr = toLocalDateStr(prevDate);
      const entry = dailyMap[dateStr] || { expenses: 0, income: 0, transactions: [] };
      days.push({
        dateStr,
        dateObj: prevDate,
        dayOfMonth: prevDate.getDate(),
        dayOfWeek: prevDate.getDay(),
        monthIndex: prevDate.getMonth(),
        year: prevDate.getFullYear(),
        totalExpense: entry.expenses,
        totalIncome: entry.income,
        transactions: entry.transactions,
        isHighExpense: entry.expenses >= highExpenseThreshold,
        isToday: dateStr === todayStr,
        isCurrentMonth: false,
      });
    }

    // Days in current selected month
    for (let day = 1; day <= totalDays; day++) {
      const curDate = new Date(selectedYear, selectedMonth, day);
      const y = curDate.getFullYear();
      const m = String(curDate.getMonth() + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const entry = dailyMap[dateStr] || { expenses: 0, income: 0, transactions: [] };

      days.push({
        dateStr,
        dateObj: curDate,
        dayOfMonth: day,
        dayOfWeek: curDate.getDay(),
        monthIndex: selectedMonth,
        year: selectedYear,
        totalExpense: entry.expenses,
        totalIncome: entry.income,
        transactions: entry.transactions,
        isHighExpense: entry.expenses >= highExpenseThreshold,
        isToday: dateStr === todayStr,
        isCurrentMonth: true,
      });
    }

    // Trailing days from next month to complete the grid (up to 35 or 42 cells)
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(selectedYear, selectedMonth + 1, i);
      const y = nextDate.getFullYear();
      const m = String(nextDate.getMonth() + 1).padStart(2, '0');
      const d = String(i).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const entry = dailyMap[dateStr] || { expenses: 0, income: 0, transactions: [] };

      days.push({
        dateStr,
        dateObj: nextDate,
        dayOfMonth: i,
        dayOfWeek: nextDate.getDay(),
        monthIndex: nextDate.getMonth(),
        year: nextDate.getFullYear(),
        totalExpense: entry.expenses,
        totalIncome: entry.income,
        transactions: entry.transactions,
        isHighExpense: entry.expenses >= highExpenseThreshold,
        isToday: dateStr === todayStr,
        isCurrentMonth: false,
      });
    }

    return days;
  }, [selectedYear, selectedMonth, dailyMap, highExpenseThreshold]);

  // Compute 12-week rolling heatmap days (84 days)
  const rollingDays = useMemo(() => {
    const days: DayData[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Calculate start date: 12 weeks ago, aligned to Sunday
    const currentDayOfWeek = today.getDay();
    const totalDaysToSubtract = 12 * 7 + currentDayOfWeek;
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - totalDaysToSubtract);

    const todayStr = today.toISOString().split('T')[0];

    for (let i = 0; i < 13 * 7; i++) {
      const curDate = new Date(startDate);
      curDate.setDate(startDate.getDate() + i);
      if (curDate > today) break;

      const y = curDate.getFullYear();
      const m = String(curDate.getMonth() + 1).padStart(2, '0');
      const d = String(curDate.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const entry = dailyMap[dateStr] || { expenses: 0, income: 0, transactions: [] };

      days.push({
        dateStr,
        dateObj: curDate,
        dayOfMonth: curDate.getDate(),
        dayOfWeek: curDate.getDay(),
        monthIndex: curDate.getMonth(),
        year: curDate.getFullYear(),
        totalExpense: entry.expenses,
        totalIncome: entry.income,
        transactions: entry.transactions,
        isHighExpense: entry.expenses >= highExpenseThreshold,
        isToday: dateStr === todayStr,
        isCurrentMonth: curDate.getMonth() === selectedMonth && curDate.getFullYear() === selectedYear,
      });
    }

    return days;
  }, [dailyMap, highExpenseThreshold, selectedMonth, selectedYear]);

  // Heatmap Summary Statistics for Selected Month
  const monthStats = useMemo<{
    totalSpend: number;
    highExpenseDaysCount: number;
    zeroSpendDaysCount: number;
    peakDay: DayData | null;
    avgActiveDailySpend: number;
    activeDaysCount: number;
    topSpendingDays: DayData[];
  }>(() => {
    const currentDays = monthCalendarDays.filter((d) => d.isCurrentMonth);
    let totalSpend = 0;
    let highExpenseDaysCount = 0;
    let zeroSpendDaysCount = 0;
    let peakDay: DayData | null = null;

    currentDays.forEach((day) => {
      totalSpend += day.totalExpense;
      if (day.totalExpense === 0) {
        zeroSpendDaysCount++;
      }
      if (day.totalExpense >= highExpenseThreshold) {
        highExpenseDaysCount++;
      }
      if (!peakDay || day.totalExpense > peakDay.totalExpense) {
        peakDay = day;
      }
    });

    const activeDays = currentDays.filter((d) => d.totalExpense > 0);
    const activeDaysCount = activeDays.length;
    const avgActiveDailySpend = activeDaysCount > 0 ? totalSpend / activeDaysCount : 0;
    const topSpendingDays = [...activeDays]
      .sort((a, b) => b.totalExpense - a.totalExpense)
      .slice(0, 5);

    return {
      totalSpend,
      highExpenseDaysCount,
      zeroSpendDaysCount,
      peakDay,
      avgActiveDailySpend,
      activeDaysCount,
      topSpendingDays,
    };
  }, [monthCalendarDays, highExpenseThreshold]);

  const peakDateStr =
    monthStats.peakDay && monthStats.peakDay.totalExpense > 0
      ? monthStats.peakDay.dateStr
      : null;

  const topRollingDays = useMemo(() => {
    return [...rollingDays]
      .filter((d) => d.totalExpense > 0)
      .sort((a, b) => b.totalExpense - a.totalExpense)
      .slice(0, 5);
  }, [rollingDays]);

  // Selected Day Details (for interactive Inspector)
  const selectedDayData = useMemo(() => {
    if (!selectedDayStr) return null;
    return (
      monthCalendarDays.find((d) => d.dateStr === selectedDayStr) ||
      rollingDays.find((d) => d.dateStr === selectedDayStr) ||
      null
    );
  }, [selectedDayStr, monthCalendarDays, rollingDays]);

  // Month navigation
  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonth((prev) => prev + 1);
    }
  };

  const handleResetToCurrentMonth = () => {
    setSelectedMonth(now.getMonth());
    setSelectedYear(now.getFullYear());
  };

  const monthLabel = new Date(selectedYear, selectedMonth, 1).toLocaleDateString('default', {
    month: 'long',
    year: 'numeric',
  });

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-sm space-y-5">
      {/* Header and Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500/20 to-rose-500/20 text-amber-400 border border-amber-500/30 shrink-0">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white">Daily Spending Heatmap</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <span>D3.js Intensity Scale</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Visualize daily expenditure density, spot spending spikes, and identify no-spend days
            </p>
          </div>
        </div>

        {/* View Mode & Month Navigator */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View mode toggle */}
          <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('month')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
                viewMode === 'month'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Month Grid</span>
            </button>
            <button
              onClick={() => setViewMode('rolling')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
                viewMode === 'rolling'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Rolling 12-Wk Matrix</span>
            </button>
          </div>

          {/* Month selector controls (active in month view) */}
          {viewMode === 'month' && (
            <div className="flex items-center gap-1 bg-slate-950 rounded-xl p-1 border border-slate-800">
              <button
                onClick={handlePrevMonth}
                title="Previous Month"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                onClick={handleResetToCurrentMonth}
                title="Jump to current month"
                className="px-2.5 py-1 text-xs font-bold text-white hover:text-indigo-300 transition-colors"
              >
                {monthLabel}
              </button>

              <button
                onClick={handleNextMonth}
                title="Next Month"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4 Heatmap KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Total Monthly Spend */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            {monthLabel} Spend
          </span>
          <div className="mt-1 text-lg font-black text-white font-mono">
            {formatCurrency(monthStats.totalSpend, currencySymbol)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block truncate">
            Across {monthStats.activeDaysCount} active spending days
          </span>
        </div>

        {/* High-Expense Days Alert */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              High-Expense Days
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
              &gt;{currencySymbol}{highExpenseThreshold}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-lg font-black text-rose-400 font-mono">
              {monthStats.highExpenseDaysCount}
            </span>
            <span className="text-xs text-slate-400">days</span>
            {monthStats.highExpenseDaysCount > 0 && (
              <Flame className="h-4 w-4 text-rose-400 animate-pulse" />
            )}
          </div>
          <span className="text-[11px] text-rose-300/80 mt-0.5 block truncate">
            {monthStats.highExpenseDaysCount === 0
              ? '✨ No extreme spending spikes'
              : 'Days with unusually high outflow'}
          </span>
        </div>

        {/* Peak Spending Day */}
        {(() => {
          const peak = monthStats.peakDay;
          return (
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Peak Outflow Day
              </span>
              <div className="mt-1 text-lg font-black text-amber-300 font-mono">
                {peak && peak.totalExpense > 0 ? (
                  <>
                    Day {peak.dayOfMonth}{' '}
                    <span className="text-xs font-semibold text-slate-300">
                      ({formatCurrency(peak.totalExpense, currencySymbol)})
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block truncate">
                {peak && peak.transactions[0]
                  ? `${peak.transactions[0].merchant || peak.transactions[0].category}`
                  : 'No expenses recorded yet'}
              </span>
            </div>
          );
        })()}

        {/* Zero-Spend Victory Days */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Zero-Spend Days
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-black text-emerald-400 font-mono">
              {monthStats.zeroSpendDaysCount}
            </span>
            <span className="text-xs text-slate-400">days ($0 spend)</span>
          </div>
          <span className="text-[11px] text-emerald-400/90 mt-0.5 block truncate">
            🛡️ Frugal discipline victories
          </span>
        </div>
      </div>

      {/* Main Heatmap Visualization Canvas */}
      {viewMode === 'month' ? (
        /* Full Monthly Calendar Heatmap Grid */
        <div className="space-y-2">
          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-400">
            {dayNames.map((name, idx) => (
              <div
                key={name}
                className={`py-1 ${idx === 0 || idx === 6 ? 'text-slate-500' : 'text-slate-300'}`}
              >
                {name}
              </div>
            ))}
          </div>

          {/* Calendar Grid Cells */}
          <div className="grid grid-cols-7 gap-2">
            {monthCalendarDays.map((day) => {
              const bgColor = colorScale(day.totalExpense);
              const isSelected = selectedDayStr === day.dateStr;
              const isPeakDay = peakDateStr === day.dateStr && day.isCurrentMonth;

              return (
                <div
                  key={day.dateStr}
                  onClick={() => setSelectedDayStr(isSelected ? null : day.dateStr)}
                  onMouseEnter={(e) => {
                    setHoveredDay(day);
                    const rect = e.currentTarget.getBoundingClientRect();
                    setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top });
                  }}
                  onMouseLeave={() => setHoveredDay(null)}
                  style={{
                    backgroundColor: day.isCurrentMonth
                      ? day.totalExpense === 0
                        ? '#0f172a'
                        : bgColor
                      : '#090d16',
                  }}
                  className={`relative min-h-[74px] sm:min-h-[82px] p-2 rounded-xl border transition-all cursor-pointer flex flex-col justify-between group ${
                    isSelected
                      ? 'border-indigo-400 ring-2 ring-indigo-500/40 shadow-lg scale-[1.02] z-10'
                      : isPeakDay
                      ? 'border-amber-400 ring-2 ring-amber-400/70 shadow-lg shadow-amber-950/50 z-[5]'
                      : day.isToday
                      ? 'border-indigo-500 shadow-md ring-1 ring-indigo-500/30'
                      : day.isHighExpense && day.isCurrentMonth
                      ? 'border-rose-500/80 shadow-md shadow-rose-950/40 ring-1 ring-rose-500/40'
                      : day.isCurrentMonth
                      ? 'border-slate-800 hover:border-slate-600 hover:scale-[1.01]'
                      : 'border-slate-900/60 opacity-40 hover:opacity-75'
                  }`}
                >
                  {/* Top Bar: Date number + Badge / High indicator */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold rounded-md px-1.5 py-0.5 ${
                        day.isToday
                          ? 'bg-indigo-600 text-white font-mono'
                          : day.isCurrentMonth
                          ? 'text-slate-200'
                          : 'text-slate-600'
                      }`}
                    >
                      {day.dayOfMonth}
                    </span>

                    {/* #1 Peak Spending Day or High-Expense Flame Beacon */}
                    {isPeakDay ? (
                      <span
                        title={`Highest Spending Day: ${formatCurrency(day.totalExpense, currencySymbol)}`}
                        className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black shadow-sm"
                      >
                        <Crown className="h-2.5 w-2.5" />
                        <span className="hidden sm:inline">PEAK</span>
                      </span>
                    ) : (
                      day.isHighExpense &&
                      day.isCurrentMonth && (
                        <span
                          title={`High Expense Day: ${formatCurrency(day.totalExpense, currencySymbol)}`}
                          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-black shadow-sm"
                        >
                          <Flame className="h-2.5 w-2.5" />
                          <span className="hidden sm:inline">HIGH</span>
                        </span>
                      )
                    )}

                    {/* Zero-spend checkmark icon */}
                    {day.totalExpense === 0 && day.isCurrentMonth && (
                      <span
                        title="Zero-spend victory day!"
                        className="text-[10px] text-emerald-500/60 group-hover:text-emerald-400"
                      >
                        ✓
                      </span>
                    )}
                  </div>

                  {/* Bottom: Total Spent on this day */}
                  <div className="mt-1">
                    {day.totalExpense > 0 ? (
                      <div>
                        <div
                          className={`text-xs font-mono font-extrabold truncate ${
                            day.isHighExpense ? 'text-white' : 'text-slate-100'
                          }`}
                        >
                          {formatCurrency(day.totalExpense, currencySymbol)}
                        </div>
                        <div className="text-[10px] text-slate-300/80 font-medium truncate">
                          {day.transactions.length} tx{day.transactions.length > 1 ? 's' : ''}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-600 font-mono block">
                        $0
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Rolling 12-Week Contribution Matrix */
        <div className="space-y-3 overflow-x-auto pb-2">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Last 12 Weeks (Past 84 Days Daily Intensity)</span>
            <span className="text-[11px] text-slate-500">Each column represents 1 week (Sun - Sat)</span>
          </div>

          <div className="flex gap-1.5 min-w-[620px] p-2 bg-slate-950/60 rounded-xl border border-slate-800">
            {/* Day of Week Label Column */}
            <div className="flex flex-col justify-between py-1 text-[10px] font-bold text-slate-500 pr-2 border-r border-slate-800/80">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* Weeks columns */}
            {Array.from({ length: 13 }).map((_, weekIdx) => {
              const weekDays = rollingDays.slice(weekIdx * 7, weekIdx * 7 + 7);
              if (weekDays.length === 0) return null;

              return (
                <div key={weekIdx} className="flex flex-col gap-1.5 flex-1">
                  {weekDays.map((day) => {
                    const bgColor = colorScale(day.totalExpense);
                    const isSelected = selectedDayStr === day.dateStr;

                    return (
                      <div
                        key={day.dateStr}
                        onClick={() => setSelectedDayStr(isSelected ? null : day.dateStr)}
                        onMouseEnter={(e) => {
                          setHoveredDay(day);
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top });
                        }}
                        onMouseLeave={() => setHoveredDay(null)}
                        style={{
                          backgroundColor: day.totalExpense === 0 ? '#1e293b' : bgColor,
                        }}
                        title={`${day.dateStr}: ${formatCurrency(day.totalExpense, currencySymbol)} (${day.transactions.length} txs)`}
                        className={`h-7 rounded-md transition-all cursor-pointer relative group flex items-center justify-center ${
                          isSelected
                            ? 'ring-2 ring-indigo-400 scale-110 z-10'
                            : day.isHighExpense
                            ? 'ring-1 ring-rose-400'
                            : 'hover:scale-105 hover:ring-1 hover:ring-slate-400'
                        }`}
                      >
                        {day.isHighExpense && (
                          <Flame className="h-3 w-3 text-white drop-shadow" />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Highest Daily Spending Activity Leaderboard */}
      {(() => {
        const rankedDays = viewMode === 'month' ? monthStats.topSpendingDays : topRollingDays;
        if (rankedDays.length === 0) return null;

        return (
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5 text-amber-400" />
                Highest Daily Spending Activity
              </span>
              <span className="text-[11px] text-slate-400">
                Click any peak day to inspect its transactions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {rankedDays.map((day, idx) => {
                const isSelected = selectedDayStr === day.dateStr;
                const expenseTxs = day.transactions.filter((t) => t.type === 'expense');
                const topTx = [...expenseTxs].sort((a, b) => b.amount - a.amount)[0];

                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => setSelectedDayStr(isSelected ? null : day.dateStr)}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-950/60 border-indigo-400 ring-1 ring-indigo-400/50'
                        : idx === 0
                        ? 'bg-amber-950/25 border-amber-500/40 hover:border-amber-400'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-bold font-mono ${idx === 0 ? 'text-amber-300' : 'text-slate-300'}`}>
                        #{idx + 1} · {day.dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {expenseTxs.length} tx{expenseTxs.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-black text-white font-mono tabular-nums">
                      {formatCurrency(day.totalExpense, currencySymbol)}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {topTx ? topTx.merchant || topTx.category : 'Daily expenses'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* D3 Intensity Scale Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-medium">Spending Intensity:</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-mono">$0</span>
            <div className="flex items-center gap-1">
              <span className="h-3.5 w-5 rounded bg-[#1e293b] border border-slate-700" title="$0 (No spend)" />
              <span className="h-3.5 w-5 rounded bg-[#312e81]" title="$1 - $30 (Minimal)" />
              <span className="h-3.5 w-5 rounded bg-[#4338ca]" title="$31 - $80 (Low)" />
              <span className="h-3.5 w-5 rounded bg-[#d97706]" title="$81 - $160 (Moderate)" />
              <span className="h-3.5 w-5 rounded bg-[#ea580c]" title="$161 - $300 (High)" />
              <span className="h-3.5 w-5 rounded bg-[#e11d48]" title="> $300 (Extreme Peak)" />
            </div>
            <span className="text-[10px] text-rose-400 font-mono font-bold">$300+</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500"></span>
            High-Expense Day (&gt;{currencySymbol}{highExpenseThreshold})
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-indigo-500"></span>
            Today
          </span>
        </div>
      </div>

      {/* Selected Day Inspector Drawer / Card */}
      {selectedDayData && (
        <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/40 shadow-xl space-y-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className={`p-2 rounded-xl text-white ${
                  selectedDayData.isHighExpense ? 'bg-rose-600' : 'bg-indigo-600'
                }`}
              >
                <CalendarIcon className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  {selectedDayData.dateObj.toLocaleDateString('default', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                  {selectedDayData.isHighExpense && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                      <Flame className="h-3 w-3" />
                      High Expense Day
                    </span>
                  )}
                </h4>
                <p className="text-xs text-slate-400">
                  Total spent:{' '}
                  <strong className="text-white font-mono">
                    {formatCurrency(selectedDayData.totalExpense, currencySymbol)}
                  </strong>{' '}
                  across {selectedDayData.transactions.length} transaction
                  {selectedDayData.transactions.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedDayStr(null)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Transactions List for Selected Date */}
          {selectedDayData.transactions.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-400">
              <span className="text-emerald-400 font-bold block mb-1">🛡️ No expenses recorded on this day!</span>
              Zero-spend day. Great job keeping your wallet closed.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
              {selectedDayData.transactions.map((tx) => (
                <div
                  key={tx.id}
                  onClick={() => onEditTransaction && onEditTransaction(tx)}
                  className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <CategoryIcon category={tx.category} size={15} showBg />
                    <div>
                      <div className="text-xs font-bold text-white group-hover:text-indigo-400 transition-colors">
                        {tx.merchant || tx.category}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <span>{tx.category}</span>
                        {tx.subCategory && <span>• {tx.subCategory}</span>}
                        <span>• {tx.paymentMethod}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-xs font-bold font-mono ${
                        tx.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {tx.type === 'income'
                        ? `+${formatCurrency(tx.amount, currencySymbol)}`
                        : formatCurrency(-Math.abs(tx.amount), currencySymbol)}
                    </span>
                    <div className="text-[10px] text-slate-500 capitalize">{tx.account}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick Action Button */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            {onOpenAddModal && (
              <button
                onClick={onOpenAddModal}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Expense</span>
              </button>
            )}
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab('transactions')}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all active:scale-95"
              >
                <span>View Full Ledger</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
