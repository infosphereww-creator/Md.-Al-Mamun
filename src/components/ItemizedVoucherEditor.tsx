import React, { useState, useRef } from 'react';
import { Plus, Trash2, Calculator, ListChecks, RefreshCw } from 'lucide-react';
import { ReceiptLineItem } from '../types';
import { formatCurrency } from '../utils/finance';
import { useTranslation } from '../i18n';

interface ItemizedVoucherEditorProps {
  items: ReceiptLineItem[];
  onChange: (items: ReceiptLineItem[], total: number) => void;
  currencySymbol: string;
  currentAmount?: number;
  onSyncAmount?: (total: number) => void;
  autoFocusInput?: boolean;
}

export const calculateItemsTotal = (items: ReceiptLineItem[]): number => {
  const sum = items.reduce((acc, item) => acc + (Number(item.price) || 0), 0);
  return parseFloat(sum.toFixed(2));
};

export const ItemizedVoucherEditor: React.FC<ItemizedVoucherEditorProps> = ({
  items,
  onChange,
  currencySymbol,
  currentAmount,
  onSyncAmount,
  autoFocusInput = false,
}) => {
  const { isBn } = useTranslation();
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const itemsTotal = calculateItemsTotal(items);
  const hasMismatch =
    items.length > 0 &&
    typeof currentAmount === 'number' &&
    !isNaN(currentAmount) &&
    Math.abs(currentAmount - itemsTotal) > 0.009;

  const handleAddItem = () => {
    const parsedPrice = parseFloat(newPrice);
    if (isNaN(parsedPrice) || parsedPrice < 0) return;

    const parsedQty = parseFloat(newQty);
    const cleanName =
      newName.trim() || `${isBn ? 'আইটেম' : 'Item'} #${items.length + 1}`;

    const nextItem: ReceiptLineItem = {
      name: cleanName,
      qty: !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1,
      price: parseFloat(parsedPrice.toFixed(2)),
    };

    const nextItems = [...items, nextItem];
    onChange(nextItems, calculateItemsTotal(nextItems));

    setNewName('');
    setNewQty('1');
    setNewPrice('');
    nameInputRef.current?.focus();
  };

  const handleUpdateItem = (
    idx: number,
    patch: Partial<ReceiptLineItem>
  ) => {
    const nextItems = items.map((item, i) => {
      if (i !== idx) return item;
      return { ...item, ...patch };
    });
    onChange(nextItems, calculateItemsTotal(nextItems));
  };

  const handleRemoveItem = (idx: number) => {
    const nextItems = items.filter((_, i) => i !== idx);
    onChange(nextItems, calculateItemsTotal(nextItems));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddItem();
    }
  };

  return (
    <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3.5 space-y-3">
      {/* Header & Live Total */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
            <ListChecks className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>
                {isBn
                  ? 'আইটেম অনুযায়ী হিসাব (ভাউচার লিস্ট)'
                  : 'Itemized Voucher List'}
              </span>
              {items.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                  {items.length} {isBn ? 'টি' : 'items'}
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-400">
              {isBn
                ? 'প্রতিটি আইটেমের নাম ও টাকা লিখে যোগ করুন — মোট হিসাব স্বয়ংক্রিয়ভাবে বের হবে।'
                : 'Type each item and amount — total automatically sums into the expense.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-mono font-extrabold text-emerald-400 flex items-center gap-1.5">
            <Calculator className="h-3.5 w-3.5" />
            <span>
              {isBn ? 'মোট:' : 'Total:'} {formatCurrency(itemsTotal, currencySymbol)}
            </span>
          </div>
          {hasMismatch && onSyncAmount && (
            <button
              type="button"
              onClick={() => onSyncAmount(itemsTotal)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-semibold cursor-pointer transition-colors"
              title={
                isBn
                  ? 'আইটেমগুলোর মোট টাকা মূল ঘরে বসান'
                  : 'Sync main amount to item sum'
              }
            >
              <RefreshCw className="h-3 w-3" />
              <span>{isBn ? 'হিসাব বসান' : 'Apply'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Fast Add Row */}
      <div className="grid grid-cols-12 gap-2 items-end bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
        <div className="col-span-12 sm:col-span-5">
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            {isBn ? 'আইটেমের নাম / বিবরণ' : 'Item Name / Description'}
          </label>
          <input
            ref={nameInputRef}
            type="text"
            autoFocus={autoFocusInput}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isBn ? 'যেমন: আলু, কলম, চা...' : 'e.g. Milk, Pen, Rice...'}
            className="w-full rounded-lg bg-slate-950 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
          />
        </div>

        <div className="col-span-4 sm:col-span-2">
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            {isBn ? 'সংখ্যা' : 'Qty'}
          </label>
          <input
            type="number"
            min="0.01"
            step="any"
            value={newQty}
            onChange={(e) => setNewQty(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="1"
            className="w-full rounded-lg bg-slate-950 border border-slate-700/80 px-2 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:border-emerald-500 outline-none text-center"
          />
        </div>

        <div className="col-span-5 sm:col-span-3">
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            {isBn ? `দাম (${currencySymbol})` : `Price (${currencySymbol})`}
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="0.00"
            className="w-full rounded-lg bg-slate-950 border border-slate-700/80 px-2.5 py-1.5 text-xs font-mono font-bold text-emerald-400 placeholder-slate-500 focus:border-emerald-500 outline-none"
          />
        </div>

        <div className="col-span-3 sm:col-span-2">
          <button
            type="button"
            onClick={handleAddItem}
            disabled={!newPrice || isNaN(parseFloat(newPrice)) || parseFloat(newPrice) < 0}
            className="w-full flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-bold transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isBn ? 'যোগ' : 'Add'}</span>
          </button>
        </div>
      </div>

      {/* Added Items List */}
      {items.length > 0 ? (
        <div className="rounded-xl bg-slate-900/60 border border-slate-800/80 overflow-hidden divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="px-2.5 py-2 grid grid-cols-12 gap-2 items-center text-xs hover:bg-slate-800/40 transition-colors"
            >
              <span className="col-span-1 text-[11px] font-mono text-slate-500 text-center">
                {idx + 1}.
              </span>

              <input
                type="text"
                value={item.name}
                onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                aria-label={isBn ? 'আইটেমের নাম' : 'Item name'}
                className="col-span-5 rounded-md bg-slate-950/70 border border-slate-800 focus:border-emerald-500 px-2 py-1 text-xs text-slate-100 outline-none"
              />

              <input
                type="number"
                min="0.01"
                step="any"
                value={item.qty ?? 1}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  handleUpdateItem(idx, {
                    qty: !isNaN(val) && val > 0 ? val : 1,
                  });
                }}
                aria-label={isBn ? 'সংখ্যা' : 'Quantity'}
                className="col-span-2 rounded-md bg-slate-950/70 border border-slate-800 focus:border-emerald-500 px-1.5 py-1 text-xs font-mono text-slate-300 text-center outline-none"
              />

              <div className="col-span-3 relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-mono">
                  {currencySymbol}
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.price}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    handleUpdateItem(idx, {
                      price: isNaN(val) || val < 0 ? 0 : val,
                    });
                  }}
                  aria-label={isBn ? 'দাম' : 'Item price'}
                  className="w-full rounded-md bg-slate-950/70 border border-slate-800 focus:border-emerald-500 pl-6 pr-1.5 py-1 text-xs font-mono font-bold text-emerald-400 text-right outline-none"
                />
              </div>

              <div className="col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveItem(idx)}
                  className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  aria-label={isBn ? 'মুছে ফেলুন' : 'Remove item'}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-3 px-4 rounded-xl border border-dashed border-slate-800 text-[11px] text-slate-500">
          {isBn
            ? 'উপরে আইটেমের নাম ও দাম লিখে "যোগ" বা Enter চাপুন (যেমন ৭টি আইটেমে মোট ৳ 64.00)।'
            : 'Type an item name and price above, then press Add or Enter to build your voucher total.'}
        </div>
      )}
    </div>
  );
};
