import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  TrendingDown,
  TrendingUp,
  ArrowRightLeft,
  Camera,
  Receipt,
  X,
  Zap,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from '../i18n';

interface DashboardQuickActionFABProps {
  onAddExpense: () => void;
  onAddIncome: () => void;
  onTransfer?: () => void;
  onScanReceipt: () => void;
}

export const DashboardQuickActionFAB: React.FC<DashboardQuickActionFABProps> = ({
  onAddExpense,
  onAddIncome,
  onTransfer,
  onScanReceipt,
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="fixed bottom-7 right-7 z-40 no-print select-none">
      {/* Subtle Backdrop when open */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs animate-in fade-in transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Speed-Dial Stack Container */}
      <div className="relative z-40 flex flex-col items-end gap-3">
        {/* Expanded Speed-Dial Options */}
        {isOpen && (
          <div className="flex flex-col items-end gap-2.5 mb-1 animate-in fade-in slide-in-from-bottom-4 duration-200">
            {/* 1. Add Income Option */}
            <div className="flex items-center gap-2.5 group">
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold text-emerald-300 bg-slate-900/90 border border-emerald-500/30 shadow-lg backdrop-blur-md pointer-events-none transition-all group-hover:bg-slate-900 group-hover:border-emerald-500/50">
                {t('addIncome')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onAddIncome();
                }}
                className="h-11 w-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/30 flex items-center justify-center transition-all cursor-pointer"
                title={t('addIncome')}
                aria-label={t('addIncome')}
              >
                <TrendingUp className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            {/* 2. Add Expense Option */}
            <div className="flex items-center gap-2.5 group">
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-300 bg-slate-900/90 border border-rose-500/30 shadow-lg backdrop-blur-md pointer-events-none transition-all group-hover:bg-slate-900 group-hover:border-rose-500/50">
                {t('addExpense')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onAddExpense();
                }}
                className="h-11 w-11 rounded-xl bg-rose-500 hover:bg-rose-400 active:scale-95 text-white shadow-lg shadow-rose-500/30 flex items-center justify-center transition-all cursor-pointer"
                title={t('addExpense')}
                aria-label={t('addExpense')}
              >
                <TrendingDown className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            {/* 3. Transfer Option */}
            {onTransfer && (
              <div className="flex items-center gap-2.5 group">
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold text-indigo-300 bg-slate-900/90 border border-indigo-500/30 shadow-lg backdrop-blur-md pointer-events-none transition-all group-hover:bg-slate-900 group-hover:border-indigo-500/50">
                  {t('transferFunds')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onTransfer();
                  }}
                  className="h-11 w-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white shadow-lg shadow-indigo-600/30 flex items-center justify-center transition-all cursor-pointer"
                  title={t('transferFunds')}
                  aria-label={t('transferFunds')}
                >
                  <ArrowRightLeft className="h-5 w-5 stroke-[2.4]" />
                </button>
              </div>
            )}

            {/* 4. Scan Receipt Option */}
            <div className="flex items-center gap-2.5 group">
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold text-purple-300 bg-slate-900/90 border border-purple-500/30 shadow-lg backdrop-blur-md pointer-events-none transition-all group-hover:bg-slate-900 group-hover:border-purple-500/50">
                {t('qaScanReceipt')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onScanReceipt();
                }}
                className="h-11 w-11 rounded-xl bg-purple-600 hover:bg-purple-500 active:scale-95 text-white shadow-lg shadow-purple-600/30 flex items-center justify-center transition-all cursor-pointer"
                title={t('qaScanReceipt')}
                aria-label={t('qaScanReceipt')}
              >
                <Camera className="h-5 w-5 stroke-[2.2]" />
              </button>
            </div>
          </div>
        )}

        {/* Primary FAB Trigger Button */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-2xl transition-all duration-300 active:scale-90 cursor-pointer ${
            isOpen
              ? 'bg-slate-800 text-white border border-slate-700 shadow-slate-950/60 rotate-45 ring-2 ring-emerald-500/50'
              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/35 hover:scale-105'
          }`}
          title={isOpen ? t('close') : t('quickActions')}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label={t('quickActions')}
        >
          <Plus className="h-6 w-6 stroke-[3] transition-transform duration-300" />
        </button>
      </div>
    </div>
  );
};
