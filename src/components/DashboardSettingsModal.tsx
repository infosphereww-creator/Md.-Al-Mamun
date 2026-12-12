import React, { useEffect } from 'react';
import {
  X,
  Check,
  SlidersHorizontal,
  RotateCcw,
  CheckSquare,
  Sparkles,
  Plus,
  Receipt,
  Landmark,
  Target,
  AlertTriangle,
  TrendingUp,
  Store,
  Repeat,
  LayoutGrid,
  LineChart,
  Calendar,
  Zap,
  Sliders,
  PieChart,
} from 'lucide-react';
import { DashboardWidgetId, DASHBOARD_WIDGET_DEFS } from './DashboardWidgets';

export type DashboardSectionId =
  | 'quickActions'
  | 'alerts'
  | 'kpiSummary'
  | 'spendingHighlights'
  | 'recurringBanner'
  | 'widgets'
  | 'spendingTrends'
  | 'spendingHeatmap'
  | 'quickActionFab';

export type QuickActionCardId =
  | 'addTransaction'
  | 'scanReceipt'
  | 'syncBanks'
  | 'savingsProjections';

export type DashboardSectionVisibility = Record<DashboardSectionId, boolean>;
export type QuickActionVisibility = Record<QuickActionCardId, boolean>;

export const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionVisibility = {
  quickActions: true,
  alerts: true,
  kpiSummary: true,
  spendingHighlights: true,
  recurringBanner: true,
  widgets: true,
  spendingTrends: true,
  spendingHeatmap: true,
  quickActionFab: true,
};

export const DEFAULT_QUICK_ACTION_CARDS: QuickActionVisibility = {
  addTransaction: true,
  scanReceipt: true,
  syncBanks: true,
  savingsProjections: true,
};

export const SECTION_DEFS: Array<{
  id: DashboardSectionId;
  label: string;
  description: string;
  icon: React.ElementType;
}> = [
  {
    id: 'quickActions',
    label: 'Quick Action Hub',
    description: 'Top shortcut cards for logging transactions, receipts, banks & savings',
    icon: Zap,
  },
  {
    id: 'alerts',
    label: 'Spending & Budget Alerts',
    description: 'Active threshold and budget limit warning banners',
    icon: AlertTriangle,
  },
  {
    id: 'kpiSummary',
    label: 'Monthly Financial KPIs',
    description: 'Monthly Income, Spent, Net Cash Flow, and Daily Safe Spend cards',
    icon: TrendingUp,
  },
  {
    id: 'spendingHighlights',
    label: 'Spending Highlights',
    description: 'Most Frequent Merchant and Highest Spending Category summaries',
    icon: Store,
  },
  {
    id: 'recurringBanner',
    label: 'Subscriptions & Recurring Bills',
    description: 'Monthly recurring expenses and upcoming scheduled charges',
    icon: Repeat,
  },
  {
    id: 'widgets',
    label: 'Dashboard Panels',
    description: 'Budget Status, Savings Progress, Recent Transactions & Top Categories',
    icon: LayoutGrid,
  },
  {
    id: 'spendingTrends',
    label: '6-Month Spending Trends',
    description: 'Interactive area chart comparing spending, income, and budget limits',
    icon: LineChart,
  },
  {
    id: 'spendingHeatmap',
    label: 'Calendar Spending Heatmap',
    description: 'Daily spending intensity calendar with peak day highlights',
    icon: Calendar,
  },
  {
    id: 'quickActionFab',
    label: 'Floating Quick Button',
    description: 'Bottom-right speed-dial action button for rapid entry',
    icon: Plus,
  },
];

export const QUICK_ACTION_DEFS: Array<{
  id: QuickActionCardId;
  label: string;
  description: string;
  icon: React.ElementType;
}> = [
  {
    id: 'addTransaction',
    label: 'Add Expense / Income',
    description: 'Quick daily log button',
    icon: Plus,
  },
  {
    id: 'scanReceipt',
    label: 'Scan Receipt (AI)',
    description: 'Automated OCR extract shortcut',
    icon: Receipt,
  },
  {
    id: 'syncBanks',
    label: 'Sync Bank Feeds',
    description: 'Open banking live sync shortcut',
    icon: Landmark,
  },
  {
    id: 'savingsProjections',
    label: 'Savings Projections',
    description: 'Compound goal timeline shortcut',
    icon: Target,
  },
];

interface DashboardSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sectionVisibility: DashboardSectionVisibility;
  onToggleSection: (id: DashboardSectionId) => void;
  quickActionVisibility: QuickActionVisibility;
  onToggleQuickAction: (id: QuickActionCardId) => void;
  widgetVisibility: Record<DashboardWidgetId, boolean>;
  onToggleWidget: (id: DashboardWidgetId) => void;
  onSelectAll: () => void;
  onApplyEssentialPreset: () => void;
  onResetDefaults: () => void;
}

export const DashboardSettingsModal: React.FC<DashboardSettingsModalProps> = ({
  isOpen,
  onClose,
  sectionVisibility,
  onToggleSection,
  quickActionVisibility,
  onToggleQuickAction,
  widgetVisibility,
  onToggleWidget,
  onSelectAll,
  onApplyEssentialPreset,
  onResetDefaults,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeSectionsCount = SECTION_DEFS.filter((s) => sectionVisibility[s.id]).length;
  const activeQuickActionsCount = QUICK_ACTION_DEFS.filter(
    (q) => quickActionVisibility[q.id]
  ).length;
  const activeWidgetsCount = DASHBOARD_WIDGET_DEFS.filter((w) => widgetVisibility[w.id]).length;
  const totalEnabled = activeSectionsCount + activeQuickActionsCount + activeWidgetsCount;
  const totalOptions =
    SECTION_DEFS.length + QUICK_ACTION_DEFS.length + DASHBOARD_WIDGET_DEFS.length;

  const getWidgetIcon = (id: DashboardWidgetId) => {
    switch (id) {
      case 'budget-status':
        return Sliders;
      case 'savings-progress':
        return Target;
      case 'recent-transactions':
        return Receipt;
      case 'top-categories':
        return PieChart;
      default:
        return LayoutGrid;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-settings-title"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/70 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="dashboard-settings-title"
                  className="text-base sm:text-lg font-bold tracking-tight text-white"
                >
                  Dashboard Display Settings
                </h2>
                <span className="text-xs font-mono tabular-nums text-emerald-400">
                  · {totalEnabled}/{totalOptions} enabled
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Check or uncheck options below to customize what appears on your Dashboard.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Preset & Bulk Controls Bar */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-800/80 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-slate-400">
            Changes apply immediately and are saved automatically.
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSelectAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Enable All</span>
            </button>

            <button
              type="button"
              onClick={onApplyEssentialPreset}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Essential View</span>
            </button>

            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Scrollable Checklist Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Group 1: Main Dashboard Sections */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300">
                Main Dashboard Sections
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {activeSectionsCount}/{SECTION_DEFS.length} checked
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SECTION_DEFS.map((item) => {
                const checked = sectionVisibility[item.id];
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggleSection(item.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      checked
                        ? 'bg-slate-950/90 border-emerald-500/40 hover:border-emerald-500/65'
                        : 'bg-slate-950/40 border-slate-800/70 hover:border-slate-700 opacity-75'
                    }`}
                  >
                    {/* Tick Mark Checkbox */}
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-900 border-slate-700 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            checked ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {item.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Group 2: Quick Action Shortcuts */}
          <section className="space-y-3 pt-2 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-300">
                  Quick Action Shortcuts
                </h3>
                {!sectionVisibility.quickActions && (
                  <p className="text-[11px] text-amber-400 mt-0.5">
                    Checking any shortcut will automatically enable Quick Action Hub.
                  </p>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {activeQuickActionsCount}/{QUICK_ACTION_DEFS.length} checked
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_ACTION_DEFS.map((item) => {
                const checked =
                  sectionVisibility.quickActions && quickActionVisibility[item.id];
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggleQuickAction(item.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      checked
                        ? 'bg-slate-950/90 border-emerald-500/40 hover:border-emerald-500/65'
                        : 'bg-slate-950/40 border-slate-800/70 hover:border-slate-700 opacity-75'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-900 border-slate-700 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            checked ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {item.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{item.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Group 3: Individual Dashboard Panels */}
          <section className="space-y-3 pt-2 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-300">
                  Dashboard Panels
                </h3>
                {!sectionVisibility.widgets && (
                  <p className="text-[11px] text-amber-400 mt-0.5">
                    Checking any panel will automatically enable Dashboard Panels.
                  </p>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {activeWidgetsCount}/{DASHBOARD_WIDGET_DEFS.length} checked
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DASHBOARD_WIDGET_DEFS.map((panel) => {
                const checked = sectionVisibility.widgets && widgetVisibility[panel.id];
                const Icon = getWidgetIcon(panel.id);
                return (
                  <button
                    key={panel.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggleWidget(panel.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      checked
                        ? 'bg-slate-950/90 border-emerald-500/40 hover:border-emerald-500/65'
                        : 'bg-slate-950/40 border-slate-800/70 hover:border-slate-700 opacity-75'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-900 border-slate-700 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            checked ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {panel.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {panel.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            Showing {activeSectionsCount} sections · {activeWidgetsCount} panels
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
