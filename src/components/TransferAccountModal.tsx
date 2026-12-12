import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  X,
  Landmark,
  Coins,
  ArrowRight,
  Sparkles,
  Calendar,
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Banknote,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { BankAccount } from '../types';
import { formatCurrency } from '../utils/finance';
import { useTranslation } from '../i18n';

export type TransferMode = 'cash' | 'bank' | 'atm' | 'custom';

interface TransferAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  bankAccounts: BankAccount[];
  currencySymbol: string;
  onTransfer: (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    date: string;
    time: string;
    notes: string;
  }) => void;
}

export const TransferAccountModal: React.FC<TransferAccountModalProps> = ({
  isOpen,
  onClose,
  bankAccounts,
  currencySymbol,
  onTransfer,
}) => {
  const { t } = useTranslation();
  const [transferMode, setTransferMode] = useState<TransferMode>('cash');
  const [fromAccountId, setFromAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState<string>(() => new Date().toTimeString().split(' ')[0].substring(0, 5));
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Group accounts
  const cashAccounts = bankAccounts.filter((a) => a.isCash || a.accountType === 'cash' || a.accountName.toLowerCase().includes('cash'));
  const regularBankAccounts = bankAccounts.filter((a) => !a.isCash && a.accountType !== 'cash' && a.accountType !== 'credit');
  const creditAccounts = bankAccounts.filter((a) => a.accountType === 'credit');

  const defaultCash = cashAccounts.find((a) => a.isDefault) || cashAccounts[0];
  const defaultBank = regularBankAccounts.find((a) => a.isDefault) || regularBankAccounts[0];
  const secondaryBank = regularBankAccounts[1] || creditAccounts[0] || cashAccounts[0];

  // Smart mode-based account initializer
  const applyTransferMode = (mode: TransferMode) => {
    setTransferMode(mode);
    setError(null);

    if (mode === 'cash') {
      // In case of cash payment: Cash Wallet is the default From Account!
      if (defaultCash) {
        setFromAccountId(defaultCash.id);
        setToAccountId(defaultBank ? defaultBank.id : bankAccounts.find((a) => a.id !== defaultCash.id)?.id || '');
        setNotes('Cash Payment / Deposit');
      }
    } else if (mode === 'bank') {
      // In case of bank payment: Bank Accounts are selected!
      if (defaultBank) {
        setFromAccountId(defaultBank.id);
        const target = regularBankAccounts.find((a) => a.id !== defaultBank.id) || creditAccounts[0] || defaultCash;
        setToAccountId(target ? target.id : '');
        setNotes('Bank Account Payment / Transfer');
      }
    } else if (mode === 'atm') {
      // ATM Cash withdrawal: From Bank to Cash Wallet
      if (defaultBank && defaultCash) {
        setFromAccountId(defaultBank.id);
        setToAccountId(defaultCash.id);
        setNotes('ATM Cash Withdrawal to Cash Wallet');
      }
    } else {
      // Custom
      setNotes('');
    }
  };

  // Initialize on modal open
  useEffect(() => {
    if (isOpen) {
      applyTransferMode('cash');
      setAmount('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const fromAccount = bankAccounts.find((a) => a.id === fromAccountId);
  const toAccount = bankAccounts.find((a) => a.id === toAccountId);

  const numAmount = parseFloat(amount) || 0;

  const handleSwap = () => {
    const temp = fromAccountId;
    setFromAccountId(toAccountId);
    setToAccountId(temp);
    setError(null);
  };

  const handlePresetAmount = (val: number) => {
    setAmount(val.toString());
    setError(null);
  };

  const handleMaxAmount = () => {
    if (fromAccount && fromAccount.balance > 0) {
      setAmount(fromAccount.balance.toString());
      setError(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAccountId || !toAccountId) {
      setError('Please select both From Account and To Account.');
      return;
    }
    if (fromAccountId === toAccountId) {
      setError('From Account and To Account must be different accounts.');
      return;
    }
    if (numAmount <= 0) {
      setError('Please enter a valid transfer amount greater than 0.');
      return;
    }

    onTransfer({
      fromAccountId,
      toAccountId,
      amount: numAmount,
      date,
      time,
      notes: notes.trim() || `Transfer from ${fromAccount?.accountName} to ${toAccount?.accountName}`,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Glow Header */}
        <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-indigo-500/15 via-blue-500/5 to-transparent pointer-events-none" />

        {/* Modal Header */}
        <div className="relative p-5 sm:p-6 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-500/25">
              <ArrowRightLeft className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-extrabold text-white tracking-tight">
                  {t('transferTitle')}
                </h3>
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-indigo-400 border border-indigo-500/30">
                  Instant
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('transferSubtitle')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-950/50 border border-rose-800/70 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Transfer Mode Segmented Options */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('transferModeLabel')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Cash Payment */}
              <button
                type="button"
                onClick={() => applyTransferMode('cash')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                  transferMode === 'cash'
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300 font-bold shadow-sm shadow-emerald-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850'
                }`}
              >
                <Banknote className="h-4 w-4 mb-1 text-emerald-400" />
                <span className="text-xs leading-tight">{t('cashPayment')}</span>
                <span className="text-[9px] text-emerald-400/80 font-medium mt-0.5">{t('defaultBadge')}</span>
              </button>

              {/* Bank Payment */}
              <button
                type="button"
                onClick={() => applyTransferMode('bank')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                  transferMode === 'bank'
                    ? 'bg-blue-500/20 border-blue-500/60 text-blue-300 font-bold shadow-sm shadow-blue-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850'
                }`}
              >
                <Landmark className="h-4 w-4 mb-1 text-blue-400" />
                <span className="text-xs leading-tight">{t('bankPayment')}</span>
                <span className="text-[9px] text-blue-400/80 font-medium mt-0.5">Bank Selected</span>
              </button>

              {/* ATM Withdrawal */}
              <button
                type="button"
                onClick={() => applyTransferMode('atm')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                  transferMode === 'atm'
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-300 font-bold shadow-sm shadow-amber-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850'
                }`}
              >
                <ArrowDownLeft className="h-4 w-4 mb-1 text-amber-400" />
                <span className="text-xs leading-tight">{t('atmWithdrawal')}</span>
                <span className="text-[9px] text-amber-400/80 font-medium mt-0.5">Bank → Cash</span>
              </button>

              {/* Custom */}
              <button
                type="button"
                onClick={() => applyTransferMode('custom')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                  transferMode === 'custom'
                    ? 'bg-indigo-500/20 border-indigo-500/60 text-indigo-300 font-bold shadow-sm shadow-indigo-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850'
                }`}
              >
                <ArrowRightLeft className="h-4 w-4 mb-1 text-indigo-400" />
                <span className="text-xs leading-tight">{t('customRoute')}</span>
                <span className="text-[9px] text-slate-400 font-medium mt-0.5">Any to Any</span>
              </button>
            </div>
          </div>

          {/* FROM ACCOUNT TO ACCOUNT SELECTION */}
          <div className="relative grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-950/80 border border-slate-800">
            {/* FROM ACCOUNT */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-rose-500/20 text-rose-400 text-[10px] font-mono">
                    1
                  </span>
                  <span>{t('fromAccount')}</span>
                </label>
                {fromAccount && (
                  <span className="font-mono text-emerald-400 text-[11px] font-bold">
                    Bal: {formatCurrency(fromAccount.balance, currencySymbol)}
                  </span>
                )}
              </div>

              <div className="relative">
                <select
                  value={fromAccountId}
                  onChange={(e) => {
                    setFromAccountId(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="" disabled>Select Source Account</option>
                  {cashAccounts.length > 0 && (
                    <optgroup label="💵 Cash Wallets">
                      {cashAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          💵 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {regularBankAccounts.length > 0 && (
                    <optgroup label="🏦 Bank Accounts">
                      {regularBankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          🏦 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {creditAccounts.length > 0 && (
                    <optgroup label="💳 Credit Cards">
                      {creditAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          💳 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {fromAccount && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                  {fromAccount.isCash ? (
                    <Coins className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Landmark className="h-4 w-4 text-blue-400 shrink-0" />
                  )}
                  <span className="truncate">{fromAccount.accountName}</span>
                  <span className="ml-auto text-[10px] uppercase font-bold text-slate-500">
                    {fromAccount.accountType}
                  </span>
                </div>
              )}
            </div>

            {/* SWAP BUTTON IN THE CENTER */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 hidden md:block">
              <button
                type="button"
                onClick={handleSwap}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 border border-slate-700 text-indigo-300 hover:text-white hover:bg-indigo-600 transition-all shadow-md active:scale-90 cursor-pointer"
                title="Swap From Account and To Account"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>
            </div>

            {/* TO ACCOUNT */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-500/20 text-emerald-400 text-[10px] font-mono">
                    2
                  </span>
                  <span>{t('toAccount')}</span>
                </label>
                {toAccount && (
                  <span className="font-mono text-indigo-400 text-[11px] font-bold">
                    Bal: {formatCurrency(toAccount.balance, currencySymbol)}
                  </span>
                )}
              </div>

              <div className="relative">
                <select
                  value={toAccountId}
                  onChange={(e) => {
                    setToAccountId(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="" disabled>Select Destination Account</option>
                  {cashAccounts.length > 0 && (
                    <optgroup label="💵 Cash Wallets">
                      {cashAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          💵 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {regularBankAccounts.length > 0 && (
                    <optgroup label="🏦 Bank Accounts">
                      {regularBankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          🏦 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {creditAccounts.length > 0 && (
                    <optgroup label="💳 Credit Cards">
                      {creditAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          💳 {acc.accountName} ({formatCurrency(acc.balance, currencySymbol)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {toAccount && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                  {toAccount.isCash ? (
                    <Coins className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Landmark className="h-4 w-4 text-blue-400 shrink-0" />
                  )}
                  <span className="truncate">{toAccount.accountName}</span>
                  <span className="ml-auto text-[10px] uppercase font-bold text-slate-500">
                    {toAccount.accountType}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* AMOUNT INPUT & PRESET CHIPS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-white uppercase tracking-wider">
                {t('transferAmount')} ({currencySymbol})
              </label>
              {fromAccount && fromAccount.balance > 0 && (
                <button
                  type="button"
                  onClick={handleMaxAmount}
                  className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                >
                  Max Available ({formatCurrency(fromAccount.balance, currencySymbol)})
                </button>
              )}
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-lg">
                {currencySymbol}
              </div>
              <input
                type="number"
                step="any"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError(null);
                }}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700/80 text-xl font-extrabold text-white placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none font-mono"
                required
                autoFocus
              />
            </div>

            {/* Quick Amount Preset Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[20, 50, 100, 250, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetAmount(preset)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono font-medium border border-slate-700/60 transition-colors cursor-pointer"
                >
                  +{currencySymbol}{preset}
                </button>
              ))}
            </div>
          </div>

          {/* INTERACTIVE LIVE BALANCE PREVIEW */}
          {fromAccount && toAccount && numAmount > 0 && (
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-slate-950/90 to-slate-900 border border-indigo-500/30 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                Live Balance Impact
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {/* From Account Preview */}
                <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-semibold truncate flex items-center gap-1">
                    <span className="text-rose-400 font-bold">FROM:</span>
                    <span>{fromAccount.accountName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 font-mono">
                    <span className="text-slate-400 line-through text-[11px]">
                      {formatCurrency(fromAccount.balance, currencySymbol)}
                    </span>
                    <ArrowRight className="h-3 w-3 text-rose-400" />
                    <span className="font-extrabold text-rose-300">
                      {formatCurrency(fromAccount.balance - numAmount, currencySymbol)}
                    </span>
                  </div>
                </div>

                {/* To Account Preview */}
                <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-semibold truncate flex items-center gap-1">
                    <span className="text-emerald-400 font-bold">TO:</span>
                    <span>{toAccount.accountName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 font-mono">
                    <span className="text-slate-400 line-through text-[11px]">
                      {formatCurrency(toAccount.balance, currencySymbol)}
                    </span>
                    <ArrowRight className="h-3 w-3 text-emerald-400" />
                    <span className="font-extrabold text-emerald-300">
                      {formatCurrency(toAccount.balance + numAmount, currencySymbol)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DATE & TIME */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('dateLabel')}</label>
              <div className="relative mt-1">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 px-3 py-2 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
                  required
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('timeLabel')}</label>
              <div className="relative mt-1">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 px-3 py-2 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* NOTES & QUICK REASON TAGS */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('notesLabel')}
            </label>
            <input
              type="text"
              placeholder={t('notesPlaceholder')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              {[
                'Cash Payment to Wallet',
                'Bank Transfer Out',
                'ATM Cash Withdrawal',
                'Deposit Cash to Bank',
                'Savings Stash Allocation',
                'Credit Card Debt Settlement',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setNotes(chip)}
                  className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-[10px] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* SUBMIT ACTIONS */}
          <div className="pt-2 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:scale-95 text-white font-extrabold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition-all cursor-pointer"
            >
              <ArrowRightLeft className="h-4 w-4 stroke-[2.5]" />
              <span>{t('completeTransfer')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
