import React, { useState, useEffect } from 'react';
import {
  Menu,
  X,
  Wallet,
  LayoutDashboard,
  Receipt,
  Bell,
  Target,
  Landmark,
  BarChart3,
  PlusCircle,
  MinusCircle,
  ArrowRightLeft,
  Coins,
  ChevronDown,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  FolderTree,
  FileText,
  Lock,
  Smartphone,
  Download,
  Shield,
  Sparkles,
  TrendingDown,
  Scale,
  Layers,
  Cloud,
  Fingerprint,
  RefreshCw,
  Home,
  Languages,
} from 'lucide-react';
import { SpendingAlert, SUPPORTED_CURRENCIES } from '../types';
import { formatCurrency } from '../utils/finance';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { FinancialReportTab } from './FinancialReportModal';
import { AppUpdateState } from '../hooks/useAppUpdater';
import { useTranslation } from '../i18n';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenAddIncome: () => void;
  onOpenAddExpense: () => void;
  onOpenTransfer: () => void;
  onOpenDownloadPWA: () => void;
  alerts: SpendingAlert[];
  onDismissAlert: (id: string) => void;
  currency: string;
  currencySymbol: string;
  onChangeCurrency: (code: string, symbol: string) => void;
  totalBalance: number;
  onOpenCategoryManager?: () => void;
  onOpenReportModal?: (tab?: FinancialReportTab) => void;
  onLockApp?: () => void;
  onOpenDriveSync?: () => void;
  onOpenSecuritySettings?: () => void;
  isLockEnabled?: boolean;
  isDriveConnected?: boolean;
  appUpdate?: AppUpdateState;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenAddIncome,
  onOpenAddExpense,
  onOpenTransfer,
  onOpenDownloadPWA,
  alerts,
  onDismissAlert,
  currency,
  currencySymbol,
  onChangeCurrency,
  totalBalance,
  onOpenCategoryManager,
  onOpenReportModal,
  onLockApp,
  onOpenDriveSync,
  onOpenSecuritySettings,
  isLockEnabled = false,
  isDriveConnected = false,
  appUpdate,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false);
  const [showDrawerCurrencies, setShowDrawerCurrencies] = useState(false);
  const { isInstalled } = usePWAInstall();
  const { lang, setLang, t } = useTranslation();

  const unreadAlerts = alerts.filter((a) => !a.isRead);

  // Close drawer on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
        setShowAlertsDropdown(false);
        setShowCurrencyDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Prevent body scroll when drawer is open on mobile
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  const navItems = [
    { id: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard, desc: t('navDashboardDesc') },
    { id: 'transactions', label: t('navTransactions'), icon: Wallet, desc: t('navTransactionsDesc') },
    { id: 'budgets', label: t('navBudgets'), icon: Bell, badge: unreadAlerts.length > 0 ? unreadAlerts.length : null, desc: t('navBudgetsDesc') },
    { id: 'receipts', label: t('navReceipts'), icon: Receipt, desc: t('navReceiptsDesc') },
    { id: 'banks', label: t('navBanks'), icon: Landmark, desc: t('navBanksDesc') },
    { id: 'savings', label: t('navSavings'), icon: Target, desc: t('navSavingsDesc') },
    { id: 'debt', label: t('navDebt'), icon: TrendingDown, desc: t('navDebtDesc') },
    { id: 'balance_sheet', label: t('navBalanceSheet'), icon: Scale, desc: t('navBalanceSheetDesc') },
    { id: 'analytics', label: t('navAnalytics'), icon: BarChart3, desc: t('navAnalyticsDesc') },
  ];

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setIsDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/92 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          {/* Primary Top Row */}
          <div className="flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3">
            {/* Top Left: 3-Line Menu Bar + Brand + Live Net Worth */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-800 text-slate-200 hover:text-white transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 cursor-pointer group"
                aria-label="Open Navigation Menu"
                title="All Tabs, Tools & Settings (3-Line Bar)"
              >
                <Menu className="h-5 w-5 transition-transform group-hover:scale-110" />
                {(unreadAlerts.length > 0 || appUpdate?.updateAvailable) && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        appUpdate?.updateAvailable ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-3 w-3 ${
                        appUpdate?.updateAvailable ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('dashboard')}
                className="flex items-center gap-2.5 text-left focus:outline-none group min-w-0 cursor-pointer"
              >
                <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 font-black text-white shadow-lg shadow-emerald-500/20 group-hover:shadow-emerald-500/40 transition-shadow">
                  <span className="font-mono text-xs sm:text-sm tracking-tight font-black">PA</span>
                </div>
                <div className="min-w-0">
                  <span className="text-sm sm:text-base font-extrabold tracking-tight text-white block truncate leading-tight">
                    {t('appTitle')}
                  </span>
                  <span className="md:hidden text-[11px] font-mono tabular-nums font-bold text-emerald-400 block truncate leading-tight mt-0.5">
                    {t('netWorth')}: {formatCurrency(totalBalance, currencySymbol)}
                  </span>
                  <span className="hidden md:block text-[11px] text-emerald-400/90 font-medium tracking-wide mt-0.5 truncate">
                    {t('appSubtitle')}
                  </span>
                </div>
              </button>
            </div>

            {/* Desktop Primary Actions (moved to clean 2nd row on < md so mobile never overflows) */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenAddIncome}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                title={t('addIncome')}
              >
                <PlusCircle className="h-4 w-4 text-emerald-400 stroke-[2.4]" />
                <span className="font-semibold">{t('addIncome')}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddExpense}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 border border-rose-500/30 text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                title={t('addExpense')}
              >
                <MinusCircle className="h-4 w-4 text-rose-400 stroke-[2.4]" />
                <span className="font-semibold">{t('addExpense')}</span>
              </button>

              <button
                type="button"
                onClick={onOpenTransfer}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:scale-95 text-white text-xs font-extrabold shadow-md shadow-indigo-600/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                title={t('transfer')}
              >
                <ArrowRightLeft className="h-4 w-4 stroke-[2.4]" />
                <span>{t('transfer')}</span>
              </button>
            </div>

            {/* Right Utility Bar: Clean & minimal on mobile (extra items live inside 3-line drawer) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Quick Home Button when inside any secondary tab */}
              {activeTab !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('dashboard')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 hover:text-emerald-200 text-xs font-bold transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                  title={t('home')}
                >
                  <Home className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>{t('home')}</span>
                </button>
              )}

              {/* Quick Language Toggle Button */}
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-bold border border-slate-800 hover:border-emerald-500/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={t('languageDesc')}
                aria-label={t('languageLabel')}
              >
                <Languages className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>{lang === 'bn' ? t('shortBn') : t('shortEn')}</span>
              </button>

              {/* Update Available Pill Button */}
              {appUpdate?.updateAvailable && (
                <button
                  type="button"
                  onClick={appUpdate.openUpdateModal}
                  disabled={appUpdate.isUpdating}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow-md shadow-emerald-500/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  title={t('updateReadyInstall')}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${appUpdate.isUpdating ? 'animate-spin' : ''}`} />
                  <span>{appUpdate.isUpdating ? t('updating') : t('updateAvailable')}</span>
                </button>
              )}

              {/* Mobile + Desktop Download / Install App Button */}
              <button
                type="button"
                onClick={onOpenDownloadPWA}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isInstalled
                    ? 'hidden xl:flex bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 hover:border-emerald-400 shadow-sm'
                }`}
                title={t('downloadMobileApp')}
              >
                <Download className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">{isInstalled ? t('mobileReady') : t('downloadApp')}</span>
                <span className="sm:hidden">{lang === 'bn' ? 'অ্যাপ' : 'App'}</span>
              </button>

              {/* Desktop Currency Selector (also inside 3-line drawer for mobile) */}
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => {
                    setShowCurrencyDropdown(!showCurrencyDropdown);
                    setShowAlertsDropdown(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium border border-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title={t('selectCurrency')}
                >
                  <Coins className="h-3.5 w-3.5 text-amber-400" />
                  <span className="font-semibold">{currency}</span>
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                {showCurrencyDropdown && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-2 z-50 animate-in fade-in slide-in-from-top-2">
                    <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t('selectCurrency')}
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            onChangeCurrency(c.code, c.symbol);
                            setShowCurrencyDropdown(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-800 transition-colors cursor-pointer ${
                            currency === c.code ? 'text-emerald-400 font-bold bg-slate-800/50' : 'text-slate-300'
                          }`}
                        >
                          <span>{c.label}</span>
                          {currency === c.code && <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop Net Worth Badge (shown inside mobile header on < md) */}
              <button
                type="button"
                onClick={() => handleSelectTab('balance_sheet')}
                className="hidden md:flex flex-col items-end px-3 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={t('navBalanceSheet')}
              >
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">{t('totalNetWorth')}</span>
                <span className="text-xs font-extrabold text-emerald-400 font-mono tabular-nums">
                  {formatCurrency(totalBalance, currencySymbol)}
                </span>
              </button>

              {/* Alerts Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowAlertsDropdown(!showAlertsDropdown);
                    setShowCurrencyDropdown(false);
                  }}
                  className="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer"
                  title={t('spendingAlerts')}
                >
                  <Bell className="h-4 w-4" />
                  {unreadAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-extrabold text-white">
                      {unreadAlerts.length}
                    </span>
                  )}
                </button>

                {showAlertsDropdown && (
                  <div className="absolute right-0 mt-2 w-[calc(100vw-24px)] max-w-sm rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-3 z-50 animate-in fade-in slide-in-from-top-2">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        {t('spendingAlerts')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectTab('budgets');
                          setShowAlertsDropdown(false);
                        }}
                        className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {t('alertSettings')} <ArrowRight className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {alerts.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">
                          {t('noActiveAlerts')}
                        </p>
                      ) : (
                        alerts.map((al) => (
                          <div
                            key={al.id}
                            className={`p-2.5 rounded-xl border text-xs ${
                              al.type === 'danger'
                                ? 'bg-rose-950/40 border-rose-800/60 text-rose-200'
                                : al.type === 'warning'
                                ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                                : 'bg-blue-950/40 border-blue-800/60 text-blue-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-white">{al.title}</span>
                              <button
                                type="button"
                                onClick={() => onDismissAlert(al.id)}
                                className="text-[10px] text-slate-400 hover:text-slate-200 uppercase font-mono cursor-pointer"
                              >
                                {t('dismiss')}
                              </button>
                            </div>
                            <p className="mt-1 text-[11px] opacity-90 leading-relaxed">{al.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop Drive Sync & Device Lock Buttons (accessible inside 3-line drawer on mobile) */}
              {onOpenDriveSync && (
                <button
                  type="button"
                  onClick={onOpenDriveSync}
                  className={`hidden md:flex relative items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isDriveConnected
                      ? 'bg-sky-950/50 hover:bg-sky-900/50 border-sky-500/40 text-sky-300'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-sky-300'
                  }`}
                  title={t('googleDriveSync')}
                >
                  <Cloud className="h-4 w-4 text-sky-400 shrink-0" />
                  <span className="hidden lg:inline">{t('driveSync')}</span>
                  {isDriveConnected && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </button>
              )}

              {onOpenSecuritySettings && (
                <button
                  type="button"
                  onClick={onOpenSecuritySettings}
                  className={`hidden md:flex p-2 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                    isLockEnabled
                      ? 'bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-500/30 text-emerald-300'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-emerald-300'
                  }`}
                  title={t('deviceBiometricPin')}
                >
                  <Fingerprint className="h-4 w-4" />
                </button>
              )}

              {isLockEnabled && onLockApp && (
                <button
                  type="button"
                  onClick={onLockApp}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-400 border border-slate-800 transition-colors shrink-0 cursor-pointer"
                  title={t('lockAppTitle')}
                >
                  <Lock className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Mobile Primary Quick Action Bar (fits 100% cleanly on narrow mobile screens) */}
          <div className="md:hidden grid grid-cols-3 gap-1.5 pb-2.5 pt-0.5">
            <button
              type="button"
              onClick={onOpenAddIncome}
              className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold active:scale-95 transition-all cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="whitespace-nowrap">{t('mobileAddIncome')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddExpense}
              className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold active:scale-95 transition-all cursor-pointer"
            >
              <MinusCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span className="whitespace-nowrap">{t('mobileAddExpense')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenTransfer}
              className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t('transfer')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Three-Line Menu Drawer (Houses All Tabs, Reports, Currency, Sync, Security & App Updates) */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="relative w-[88vw] max-w-sm h-full bg-slate-900 border-r border-slate-800 shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white font-extrabold shadow-lg shadow-emerald-500/20">
                  <span className="font-mono text-base font-black">PA</span>
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-white tracking-tight truncate">
                    {t('appTitle')}
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    {t('netWorth')}:{' '}
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatCurrency(totalBalance, currencySymbol)}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label={t('close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Actions Cluster inside Drawer */}
            <div className="p-4 bg-slate-950/40 border-b border-slate-800/60">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                {t('quickActions')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenAddIncome();
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/30 text-emerald-300 transition-all active:scale-95 text-center cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4 text-emerald-400 mb-1" />
                  <span className="text-[11px] font-bold">{t('mobileAddIncome')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenAddExpense();
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-rose-950/30 hover:bg-rose-900/40 border border-rose-500/30 text-rose-300 transition-all active:scale-95 text-center cursor-pointer"
                >
                  <MinusCircle className="h-4 w-4 text-rose-400 mb-1" />
                  <span className="text-[11px] font-bold">{t('mobileAddExpense')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenTransfer();
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-500/40 text-indigo-300 transition-all active:scale-95 text-center cursor-pointer"
                >
                  <ArrowRightLeft className="h-4 w-4 text-indigo-400 mb-1" />
                  <span className="text-[11px] font-bold">{t('transfer')}</span>
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenDownloadPWA();
                  }}
                  className="w-full mb-2 flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-emerald-600/25 via-emerald-900/30 to-teal-900/20 border border-emerald-500/45 text-emerald-200 hover:border-emerald-400 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                      <Download className="h-4 w-4 stroke-[2.4]" />
                    </div>
                    <div className="min-w-0 text-left">
                      <div className="text-xs font-extrabold text-white truncate">
                        {t('downloadMobileApp')}
                      </div>
                      <div className="text-[10px] text-emerald-200/80 truncate">
                        {t('installIosAndroidDesc')}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-300 shrink-0" />
                </button>
              )}

              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('navigationTabs')}
              </div>

              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/30'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold leading-tight truncate">{item.label}</div>
                        <div className={`text-[10px] mt-0.5 line-clamp-1 ${isActive ? 'text-emerald-100' : 'text-slate-400'}`}>
                          {item.desc}
                        </div>
                      </div>
                    </div>

                    {item.badge && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 text-[10px] font-extrabold text-white">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Statements & Reports */}
              {onOpenReportModal && (
                <>
                  <div className="pt-3 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('statementsReports')}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenReportModal('income_expense');
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t('repIncomeExpense')}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t('repIncomeExpenseDesc')}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenReportModal('balance_sheet');
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                      <Scale className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t('repBalanceSheet')}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t('repBalanceSheetDesc')}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenReportModal('annexure_assets');
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400 shrink-0">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t('repAssets')}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t('repAssetsDesc')}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenReportModal('annexure_liabilities');
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400 shrink-0">
                      <TrendingDown className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t('repLiabilities')}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t('repLiabilitiesDesc')}</div>
                    </div>
                  </button>
                </>
              )}

              {/* Tools, Settings, Sync & App Updates */}
              <div className="pt-3 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('settingsSyncTools')}
              </div>

              {/* Language Switcher inside 3-Line Bar */}
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
                    <Languages className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {t('languageLabel')}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {t('languageDesc')}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lang === 'en'
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <span>{t('englishName')}</span>
                    {lang === 'en' && <CheckCircle className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('bn')}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lang === 'bn'
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <span>{t('bengaliName')}</span>
                    {lang === 'bn' && <CheckCircle className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Currency Switcher inside 3-Line Bar */}
              <div className="rounded-xl bg-slate-950/50 border border-slate-800/80 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDrawerCurrencies((v) => !v)}
                  className="w-full flex items-center justify-between p-2.5 text-left text-slate-300 hover:text-white hover:bg-slate-800/60 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                      <Coins className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">
                        {currency} ({currencySymbol})
                      </div>
                      <div className="text-[10px] text-slate-400">{t('switchCurrencyDesc')}</div>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${
                      showDrawerCurrencies ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showDrawerCurrencies && (
                  <div className="px-2.5 pb-2.5 pt-1 grid grid-cols-2 gap-1.5 border-t border-slate-800/70">
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          onChangeCurrency(c.code, c.symbol);
                          setShowDrawerCurrencies(false);
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                          currency === c.code
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                        }`}
                      >
                        <span className="truncate">{c.code} ({c.symbol})</span>
                        {currency === c.code && <CheckCircle className="h-3 w-3 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {onOpenCategoryManager && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenCategoryManager();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/10 text-teal-400">
                    <FolderTree className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">{t('categoriesSubCategories')}</div>
                    <div className="text-[10px] text-slate-400">{t('categoriesSubCategoriesDesc')}</div>
                  </div>
                </button>
              )}

              {onOpenDriveSync && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenDriveSync();
                  }}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-sky-950/30 hover:bg-sky-900/40 border border-sky-500/30 text-left text-sky-200 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
                      <Cloud className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{t('googleDriveSync')}</div>
                      <div className="text-[10px] text-slate-400">
                        {isDriveConnected ? t('driveConnectedDesc') : t('driveDisconnectedDesc')}
                      </div>
                    </div>
                  </div>
                </button>
              )}

              {onOpenSecuritySettings && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenSecuritySettings();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-white hover:bg-slate-800/70 transition-all cursor-pointer"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <Fingerprint className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">{t('deviceBiometricPin')}</div>
                    <div className="text-[10px] text-slate-400">
                      {isLockEnabled ? t('lockActiveDesc') : t('lockSetupDesc')}
                    </div>
                  </div>
                </button>
              )}

              {isLockEnabled && onLockApp && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onLockApp();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-slate-300 hover:text-rose-400 hover:bg-slate-800/70 transition-all cursor-pointer"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">{t('lockAppTitle')}</div>
                    <div className="text-[10px] text-slate-400">{t('lockAppDesc')}</div>
                  </div>
                </button>
              )}

              {/* Cross-Device App Update Control inside 3-Line Bar */}
              {appUpdate && (
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        appUpdate.openUpdateModal();
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          appUpdate.updateAvailable
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${appUpdate.isChecking || appUpdate.isUpdating ? 'animate-spin' : ''}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {appUpdate.updateAvailable ? t('updateReadyInstall') : t('appUpdatesSync')}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Build {appUpdate.appBuildLabel}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        appUpdate.openUpdateModal();
                        if (!appUpdate.updateAvailable) {
                          appUpdate.checkForUpdates(true, true);
                        }
                      }}
                      disabled={appUpdate.isChecking || appUpdate.isUpdating}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        appUpdate.updateAvailable
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {appUpdate.isUpdating
                        ? t('updating')
                        : appUpdate.updateAvailable
                        ? t('updateNow')
                        : appUpdate.isChecking
                        ? t('checkingUpdate')
                        : t('viewUpdateProcess')}
                    </button>
                  </div>

                  {appUpdate.statusMessage && (
                    <div className="text-[10px] text-emerald-300/90 px-1 leading-relaxed">
                      {appUpdate.statusMessage}
                    </div>
                  )}
                </div>
              )}

              {/* Mobile App Download */}
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onOpenDownloadPWA();
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 text-emerald-300 hover:border-emerald-500/60 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      {isInstalled ? t('mobileAppInfo') : t('downloadMobileApp')}
                      <Sparkles className="h-3 w-3 text-amber-400" />
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {isInstalled ? t('installedPwaDesc') : t('installIosAndroidDesc')}
                    </div>
                  </div>
                </div>
                <Download className="h-4 w-4 text-emerald-400" />
              </button>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t('appTitle')}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                {appUpdate?.lastCheckedAt ? `${appUpdate.lastCheckedAt}` : 'PWA'}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
