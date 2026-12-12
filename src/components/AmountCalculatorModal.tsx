import React, { useState, useEffect } from 'react';
import { Calculator, Delete, Check, X } from 'lucide-react';
import { useTranslation } from '../i18n';

interface AmountCalculatorModalProps {
  isOpen: boolean;
  initialValue: string;
  currencySymbol: string;
  onApply: (value: string) => void;
  onClose: () => void;
}

/**
 * Safely evaluates basic arithmetic expressions (+, -, *, /, decimals)
 * without using eval() or Function().
 */
export function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!cleaned) return null;

  // Strip trailing operators before evaluation
  const trimmed = cleaned.replace(/[+\-*/.]+$/, '');
  if (!trimmed) return null;

  // Tokenize numbers and operators
  const tokens: (number | string)[] = [];
  let i = 0;

  while (i < trimmed.length) {
    const ch = trimmed[i];
    const prev = tokens[tokens.length - 1];
    const expectsUnarySign =
      (ch === '-' || ch === '+') &&
      (tokens.length === 0 || typeof prev === 'string');

    if ((ch >= '0' && ch <= '9') || ch === '.' || expectsUnarySign) {
      let numStr = ch;
      i++;
      while (i < trimmed.length && ((trimmed[i] >= '0' && trimmed[i] <= '9') || trimmed[i] === '.')) {
        numStr += trimmed[i];
        i++;
      }
      const parsed = parseFloat(numStr);
      if (isNaN(parsed)) return null;
      tokens.push(parsed);
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push(ch);
      i++;
    } else {
      return null;
    }
  }

  if (tokens.length === 0 || typeof tokens[0] !== 'number') return null;

  // First pass: * and /
  const addSubTokens: (number | string)[] = [tokens[0]];
  for (let idx = 1; idx < tokens.length; idx += 2) {
    const op = tokens[idx];
    const rhs = tokens[idx + 1];
    if (typeof op !== 'string' || typeof rhs !== 'number') return null;

    if (op === '*' || op === '/') {
      const lhs = addSubTokens.pop() as number;
      if (op === '/' && rhs === 0) return null;
      addSubTokens.push(op === '*' ? lhs * rhs : lhs / rhs);
    } else {
      addSubTokens.push(op, rhs);
    }
  }

  // Second pass: + and -
  let result = addSubTokens[0] as number;
  for (let idx = 1; idx < addSubTokens.length; idx += 2) {
    const op = addSubTokens[idx];
    const rhs = addSubTokens[idx + 1];
    if (typeof op !== 'string' || typeof rhs !== 'number') return null;
    result = op === '+' ? result + rhs : result - rhs;
  }

  if (!isFinite(result)) return null;
  return parseFloat(result.toFixed(2));
}

function formatCalcResult(num: number): string {
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export const AmountCalculatorModal: React.FC<AmountCalculatorModalProps> = ({
  isOpen,
  initialValue,
  currencySymbol,
  onApply,
  onClose,
}) => {
  const { isBn } = useTranslation();
  const [expression, setExpression] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const trimmed = initialValue.trim();
      const num = parseFloat(trimmed);
      setExpression(!isNaN(num) && num > 0 ? trimmed : '');
      setErrorText(null);
    }
  }, [isOpen, initialValue]);

  const livePreview = evaluateSafeArithmetic(expression);

  const appendChar = (char: string) => {
    setErrorText(null);
    setExpression((prev) => {
      const isOp = char === '+' || char === '-' || char === '*' || char === '/';
      if (isOp) {
        if (!prev) {
          return char === '-' ? '-' : '';
        }
        const last = prev[prev.length - 1];
        if (last === '+' || last === '-' || last === '*' || last === '/') {
          return prev.slice(0, -1) + char;
        }
      }
      if (char === '.') {
        const parts = prev.split(/[+\-*/]/);
        const currentNum = parts[parts.length - 1] || '';
        if (currentNum.includes('.')) return prev;
        return prev === '' || /[+\-*/]$/.test(prev) ? `${prev}0.` : `${prev}.`;
      }
      return prev + char;
    });
  };

  const handleEquals = () => {
    const res = evaluateSafeArithmetic(expression);
    if (res === null) {
      setErrorText(isBn ? 'সঠিক হিসাব লিখুন' : 'Invalid calculation');
      return;
    }
    setExpression(formatCalcResult(res));
    setErrorText(null);
  };

  const handleConfirmOk = () => {
    const res = evaluateSafeArithmetic(expression);
    if (res === null || res <= 0) {
      setErrorText(
        isBn
          ? '০-এর বেশি সঠিক টাকার পরিমাণ বের করুন'
          : 'Result must be greater than 0'
      );
      return;
    }
    onApply(formatCalcResult(res));
    onClose();
  };

  const handleBackspace = () => {
    setErrorText(null);
    setExpression((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setErrorText(null);
    setExpression('');
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (/[+\-*/]/.test(expression)) {
          handleEquals();
        } else {
          handleConfirmOk();
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if ((e.key >= '0' && e.key <= '9') || ['+', '-', '*', '/', '.'].includes(e.key)) {
        e.preventDefault();
        appendChar(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isOpen) return null;

  const displayExpr = expression
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' - ');

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
              <Calculator className="h-4 w-4" />
            </div>
            <span className="text-xs font-bold text-white">
              {isBn ? 'টাকার ক্যালকুলেটর' : 'Amount Calculator'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Display Screen */}
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 text-right space-y-1">
          <div className="min-h-[22px] text-xs font-mono text-slate-400 break-all">
            {displayExpr || (isBn ? 'হিসাব লিখুন...' : '0')}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-slate-500">{currencySymbol}</span>
            <span className="text-2xl font-extrabold font-mono text-emerald-400 truncate">
              {livePreview !== null ? formatCalcResult(livePreview) : '0'}
            </span>
          </div>
          {errorText && (
            <p className="text-[11px] text-rose-400 font-medium">{errorText}</p>
          )}
        </div>

        {/* Keypad */}
        <div className="p-3 space-y-2">
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleClear}
              className="py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold text-sm cursor-pointer active:scale-95 transition-all"
            >
              C
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
              aria-label="Backspace"
            >
              <Delete className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => appendChar('/')}
              className="py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-base cursor-pointer active:scale-95 transition-all"
            >
              ÷
            </button>
            <button
              type="button"
              onClick={() => appendChar('*')}
              className="py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-base cursor-pointer active:scale-95 transition-all"
            >
              ×
            </button>

            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendChar(d)}
                className="py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700/80 font-mono font-bold text-base cursor-pointer active:scale-95 transition-all"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendChar('-')}
              className="py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-lg cursor-pointer active:scale-95 transition-all"
            >
              −
            </button>

            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendChar(d)}
                className="py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700/80 font-mono font-bold text-base cursor-pointer active:scale-95 transition-all"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendChar('+')}
              className="py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-lg cursor-pointer active:scale-95 transition-all"
            >
              +
            </button>

            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendChar(d)}
                className="py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700/80 font-mono font-bold text-base cursor-pointer active:scale-95 transition-all"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={handleEquals}
              className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 font-bold text-lg cursor-pointer active:scale-95 transition-all"
            >
              =
            </button>

            <button
              type="button"
              onClick={() => appendChar('0')}
              className="col-span-2 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700/80 font-mono font-bold text-base cursor-pointer active:scale-95 transition-all"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => appendChar('.')}
              className="py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700/80 font-mono font-bold text-base cursor-pointer active:scale-95 transition-all"
            >
              .
            </button>
            <button
              type="button"
              onClick={handleConfirmOk}
              className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 shadow-md shadow-emerald-500/25 cursor-pointer active:scale-95 transition-all"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>{isBn ? 'ওকে' : 'OK'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
