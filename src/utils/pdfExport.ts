import jsPDF from 'jspdf';
import autoTable, { CellHookData } from 'jspdf-autotable';
import { Transaction, OverallBudgetSettings } from '../types';
import { formatCurrency } from './finance';
import { registerBengaliPdfFonts } from './bengaliPdfFont';
import type { MonthlyBalanceSheetPoint } from './balanceSheetSchedule';

export interface BalanceSheetSchedulePDFRow {
  label: string;
  amount: number;
  sourceNote?: string;
  subItems?: Array<{
    name: string;
    detail?: string;
    amount: number;
  }>;
}

export interface BalanceSheetPDFData {
  totalAssets: number;
  totalLiquidAssets: number;
  totalCash: number;
  totalChecking: number;
  totalSavings: number;
  totalGoals?: number;
  totalOtherAssets?: number;
  totalCurrentAssets?: number;
  totalNonCurrentAssets: number;
  totalIntangibleAssets?: number;
  totalCurrentLiabilities?: number;
  totalLongTermLiabilities?: number;
  totalLiabilities: number;
  netWorth: number;
  debtToAssetRatio: number;
  showFullSchedule?: boolean;
  currentAssetRows?: BalanceSheetSchedulePDFRow[];
  nonCurrentAssetRows?: BalanceSheetSchedulePDFRow[];
  intangibleAssetRows?: BalanceSheetSchedulePDFRow[];
  currentLiabilityRows?: BalanceSheetSchedulePDFRow[];
  nonCurrentLiabilityRows?: BalanceSheetSchedulePDFRow[];
  assetsAnnexure: Array<{
    name: string;
    type: string;
    institution: string;
    ref: string;
    amount: number;
    weight: number;
  }>;
  liabilitiesAnnexure: Array<{
    name: string;
    type: string;
    institution: string;
    ref: string;
    amount: number;
    weight: number;
  }>;
}

export type PDFReportFocusTab =
  | 'income_expense'
  | 'balance_sheet'
  | 'annexure_assets'
  | 'annexure_liabilities'
  | 'category_breakdown'
  | 'transactions_ledger';

export interface VarianceMetricSpec {
  prevAmount: number;
  varianceLabel: string;
  status: 'up' | 'down' | 'flat' | 'new' | 'na';
}

export interface PDFExportOptions {
  filename?: string;
  focusTab?: PDFReportFocusTab;
  periodLabel: string;
  periodRangeText?: string;
  comparisonLabel?: string;
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  prevTotalIncome?: number;
  prevTotalExpenses?: number;
  prevNetSavings?: number;
  incomeVariance?: VarianceMetricSpec;
  expenseVariance?: VarianceMetricSpec;
  netSavingsVariance?: VarianceMetricSpec;
  incomeVariances?: Record<string, VarianceMetricSpec>;
  categoryBreakdown: Array<{
    name: string;
    total: number;
    percentOfTotal: number;
    budgetLimit: number;
    count: number;
    prevAmount?: number;
    varianceLabel?: string;
    varianceStatus?: 'up' | 'down' | 'flat' | 'new' | 'na';
    subCategories: Array<{
      subName: string;
      amount: number;
      percentOfCategory: number;
      prevAmount?: number;
      varianceLabel?: string;
      varianceStatus?: 'up' | 'down' | 'flat' | 'new' | 'na';
    }>;
  }>;
  overallBudget: OverallBudgetSettings;
  currencySymbol: string;
  balanceSheet?: BalanceSheetPDFData;
}

// Non-WinAnsi characters (e.g. ৳ U+09F3, ₹ U+20B9, Bengali script) require NotoSansBengali
const NON_LATIN1_REGEX = /[^\u0000-\u00FF]/;
// Characters not present in NotoSansBengali (Latin letters and Western currency symbols)
const LATIN_ONLY_REGEX = /[A-Za-z$€£¥]/;

interface TextSegment {
  text: string;
  font: 'helvetica' | 'NotoSansBengali';
}

const splitIntoFontSegments = (text: string): TextSegment[] => {
  if (!NON_LATIN1_REGEX.test(text)) {
    return [{ text, font: 'helvetica' }];
  }
  if (!LATIN_ONLY_REGEX.test(text)) {
    return [{ text, font: 'NotoSansBengali' }];
  }

  const segments: TextSegment[] = [];
  let currentText = '';
  let currentFont: 'helvetica' | 'NotoSansBengali' = 'helvetica';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isNonLatin = NON_LATIN1_REGEX.test(ch);
    // Keep digits/punctuation attached to current font except when switching into non-Latin script
    const targetFont: 'helvetica' | 'NotoSansBengali' = isNonLatin
      ? 'NotoSansBengali'
      : LATIN_ONLY_REGEX.test(ch)
      ? 'helvetica'
      : currentFont;

    if (currentText.length === 0) {
      currentFont = targetFont;
      currentText = ch;
    } else if (targetFont === currentFont) {
      currentText += ch;
    } else {
      segments.push({ text: currentText, font: currentFont });
      currentFont = targetFont;
      currentText = ch;
    }
  }
  if (currentText.length > 0) {
    segments.push({ text: currentText, font: currentFont });
  }
  return segments;
};

const measureMixedTextWidth = (
  doc: jsPDF,
  text: string,
  fontStyle: 'normal' | 'bold',
  fontSize: number
): number => {
  const segments = splitIntoFontSegments(text);
  doc.setFontSize(fontSize);
  let total = 0;
  for (const seg of segments) {
    doc.setFont(seg.font, fontStyle);
    total += doc.getTextWidth(seg.text);
  }
  return total;
};

const drawMixedText = (
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  fontStyle: 'normal' | 'bold',
  fontSize: number,
  align: 'left' | 'center' | 'right' = 'left'
): void => {
  const segments = splitIntoFontSegments(text);
  doc.setFontSize(fontSize);

  if (segments.length === 1) {
    doc.setFont(segments[0].font, fontStyle);
    doc.text(segments[0].text, x, y, { align });
    return;
  }

  const totalWidth = measureMixedTextWidth(doc, text, fontStyle, fontSize);
  let cursorX = x;
  if (align === 'right') {
    cursorX = x - totalWidth;
  } else if (align === 'center') {
    cursorX = x - totalWidth / 2;
  }

  for (const seg of segments) {
    doc.setFont(seg.font, fontStyle);
    doc.text(seg.text, cursorX, y);
    cursorX += doc.getTextWidth(seg.text);
  }
};

/**
 * Formats monetary amounts for PDF output with clear spacing before non-Latin symbols like ৳ and ₹
 * so the Taka sign stands out cleanly before the digits.
 */
const formatPdfAmount = (amount: number, symbol: string, forcePlus = false): string => {
  const formatted = formatCurrency(amount, symbol);
  if (forcePlus && amount >= 0 && !formatted.startsWith('+')) {
    return `+${formatted}`;
  }
  return formatted;
};

/**
 * autoTable hooks to render Unicode currency symbols (৳, ₹) and Bengali script seamlessly
 * in any cell without Latin-1 fallback corruption.
 */
const unicodeTableHooks = {
  didParseCell: (data: CellHookData) => {
    const rawLines = Array.isArray(data.cell.text)
      ? data.cell.text.map((t) => String(t))
      : [String(data.cell.text ?? '')];
    const joined = rawLines.join(' ');
    if (!NON_LATIN1_REGEX.test(joined)) return;

    if (!LATIN_ONLY_REGEX.test(joined)) {
      data.cell.styles.font = 'NotoSansBengali';
    } else {
      // Mixed English + Bengali/৳ text: stash lines and draw with segment font switching
      (data.cell as unknown as { __mixedLines?: string[] }).__mixedLines = rawLines;
    }
  },
  willDrawCell: (data: CellHookData) => {
    const mixedLines = (data.cell as unknown as { __mixedLines?: string[] }).__mixedLines;
    if (mixedLines && mixedLines.length > 0) {
      data.cell.text = [];
    }
  },
  didDrawCell: (data: CellHookData) => {
    const mixedLines = (data.cell as unknown as { __mixedLines?: string[] }).__mixedLines;
    if (!mixedLines || mixedLines.length === 0) return;

    const { doc, cell } = data;
    const fontStyle: 'normal' | 'bold' =
      cell.styles.fontStyle === 'bold' || cell.styles.fontStyle === 'bolditalic'
        ? 'bold'
        : 'normal';
    const fontSize = cell.styles.fontSize || 8;
    const rawColor = cell.styles.textColor;
    if (Array.isArray(rawColor) && rawColor.length >= 3) {
      doc.setTextColor(rawColor[0], rawColor[1], rawColor[2]);
    } else if (typeof rawColor === 'number') {
      doc.setTextColor(rawColor);
    } else {
      doc.setTextColor(51, 65, 85);
    }

    const padLeft = cell.padding('left');
    const padRight = cell.padding('right');
    const padTop = cell.padding('top');
    const padBottom = cell.padding('bottom');
    const lineHeight = fontSize * 1.15;
    const totalTextHeight = mixedLines.length * lineHeight;

    let startY = cell.y + padTop + fontSize * 0.85;
    if (cell.styles.valign === 'middle') {
      startY =
        cell.y +
        Math.max(padTop, (cell.height - totalTextHeight) / 2) +
        fontSize * 0.85;
    } else if (cell.styles.valign === 'bottom') {
      startY = cell.y + cell.height - padBottom - totalTextHeight + fontSize * 0.85;
    }

    const align =
      cell.styles.halign === 'right'
        ? 'right'
        : cell.styles.halign === 'center'
        ? 'center'
        : 'left';

    const anchorX =
      align === 'right'
        ? cell.x + cell.width - padRight
        : align === 'center'
        ? cell.x + cell.width / 2
        : cell.x + padLeft;

    mixedLines.forEach((line, idx) => {
      drawMixedText(doc, line, anchorX, startY + idx * lineHeight, fontStyle, fontSize, align);
    });
  },
};

type KpiTone = 'emerald' | 'rose' | 'sky' | 'amber' | 'teal';

interface KpiCardSpec {
  label: string;
  value: string;
  tone: KpiTone;
}

const KPI_PALETTE: Record<
  KpiTone,
  { fill: [number, number, number]; stroke: [number, number, number]; label: [number, number, number]; value: [number, number, number] }
> = {
  emerald: {
    fill: [240, 253, 244],
    stroke: [187, 247, 208],
    label: [22, 101, 52],
    value: [5, 150, 105],
  },
  rose: {
    fill: [255, 241, 242],
    stroke: [254, 205, 211],
    label: [159, 18, 57],
    value: [225, 29, 72],
  },
  sky: {
    fill: [240, 249, 255],
    stroke: [186, 230, 253],
    label: [3, 105, 161],
    value: [2, 132, 199],
  },
  amber: {
    fill: [255, 251, 235],
    stroke: [253, 230, 138],
    label: [146, 64, 14],
    value: [217, 119, 6],
  },
  teal: {
    fill: [240, 253, 250],
    stroke: [153, 246, 228],
    label: [17, 94, 89],
    value: [13, 148, 136],
  },
};

/**
 * Generates a formal, professionally formatted financial statements package PDF using jsPDF and jspdf-autotable:
 * - Income & Expense Statement
 * - Balance Sheet (Statement of Financial Position)
 * - Annexure A: Schedule of Assets
 * - Annexure B: Schedule of Liabilities
 * Supports ordering the active requested statement (focusTab) on Page 1.
 */
export const generateFinancialReportPDF = (
  transactions: Transaction[],
  options: PDFExportOptions
): { filename: string; pageCount: number } => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  // Register Noto Sans Bengali fonts so ৳ / ₹ and Bengali text render crisply
  registerBengaliPdfFonts(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;

  const now = new Date();
  const localDateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const dateFormatted = now.toLocaleDateString('default', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeFormatted = now.toLocaleTimeString('default', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const focusTab: PDFReportFocusTab = options.focusTab || 'income_expense';
  const hasBalanceSheet = Boolean(options.balanceSheet);

  const defaultFilename = (() => {
    if (hasBalanceSheet && focusTab === 'balance_sheet') {
      return `Personal_Accounts_Balance_Sheet_${localDateTag}.pdf`;
    }
    if (hasBalanceSheet && focusTab === 'annexure_assets') {
      return `Personal_Accounts_Assets_Register_${localDateTag}.pdf`;
    }
    if (hasBalanceSheet && focusTab === 'annexure_liabilities') {
      return `Personal_Accounts_Liabilities_Schedule_${localDateTag}.pdf`;
    }
    return `Personal_Accounts_Financial_Statements_${localDateTag}.pdf`;
  })();

  const filename = options.filename || defaultFilename;
  const isSurplus = options.netSavings >= 0;
  const reportingPeriodDisplay = options.periodRangeText || options.periodLabel;

  const drawTopHeader = (
    subtitle: string,
    metaLabel: string,
    metaValue: string,
    generatedLine?: string
  ) => {
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(margin, 36, 12, 12, 'F');
    doc.setFillColor(16, 185, 129); // emerald-500
    doc.rect(margin + 4, 40, 8, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text('Personal Accounts', margin + 18, 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(subtitle, margin + 18, 62);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(metaLabel, pageWidth - margin, 42, { align: 'right' });

    const valueFontSize = metaValue.length > 28 ? 9.0 : 9.8;
    doc.setTextColor(16, 185, 129);
    drawMixedText(doc, metaValue, pageWidth - margin, 54, 'bold', valueFontSize, 'right');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      generatedLine || `Generated: ${dateFormatted} at ${timeFormatted}`,
      pageWidth - margin,
      66,
      { align: 'right' }
    );

    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(1);
    doc.line(margin, 76, pageWidth - margin, 76);
  };

  const drawKpiRow = (cards: [KpiCardSpec, KpiCardSpec, KpiCardSpec], cardY: number): number => {
    const cardWidth = (contentWidth - 24) / 3;
    const cardHeight = 52;

    cards.forEach((card, idx) => {
      const cardX = margin + (cardWidth + 12) * idx;
      const palette = KPI_PALETTE[card.tone];
      doc.setFillColor(...palette.fill);
      doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 6, 6, 'F');
      doc.setDrawColor(...palette.stroke);
      doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 6, 6, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...palette.label);
      doc.text(card.label, cardX + 10, cardY + 16);

      doc.setTextColor(...palette.value);
      drawMixedText(doc, card.value, cardX + 10, cardY + 37, 'bold', 14, 'left');
    });

    return cardY + cardHeight + 14;
  };

  const getPnlKpis = (): [KpiCardSpec, KpiCardSpec, KpiCardSpec] => [
    {
      label: 'TOTAL REVENUES / INCOMES',
      value: formatPdfAmount(options.totalIncome, options.currencySymbol),
      tone: 'emerald',
    },
    {
      label: 'TOTAL EXPENDITURES',
      value: formatPdfAmount(options.totalExpenses, options.currencySymbol),
      tone: 'rose',
    },
    {
      label: isSurplus ? 'NET ACCOUNTING SURPLUS' : 'NET OPERATING DEFICIT',
      value: formatPdfAmount(options.netSavings, options.currencySymbol, isSurplus),
      tone: isSurplus ? 'sky' : 'rose',
    },
  ];

  const getBalanceSheetKpis = (bs: BalanceSheetPDFData): [KpiCardSpec, KpiCardSpec, KpiCardSpec] => [
    {
      label: 'TOTAL FINANCIAL ASSETS',
      value: formatPdfAmount(bs.totalAssets, options.currencySymbol),
      tone: 'emerald',
    },
    {
      label: 'TOTAL DEBT LIABILITIES',
      value: formatPdfAmount(bs.totalLiabilities, options.currencySymbol),
      tone: 'rose',
    },
    {
      label: "OWNER'S EQUITY / NET WORTH",
      value: formatPdfAmount(bs.netWorth, options.currencySymbol, bs.netWorth >= 0),
      tone: bs.netWorth >= 0 ? 'sky' : 'rose',
    },
  ];

  const getAssetsKpis = (bs: BalanceSheetPDFData): [KpiCardSpec, KpiCardSpec, KpiCardSpec] => [
    {
      label: 'GROSS ASSET PORTFOLIO',
      value: formatPdfAmount(bs.totalAssets, options.currencySymbol),
      tone: 'teal',
    },
    {
      label: 'LIQUID CURRENT ASSETS',
      value: formatPdfAmount(bs.totalLiquidAssets, options.currencySymbol),
      tone: 'emerald',
    },
    {
      label: 'EARMARKED & NON-CURRENT',
      value: formatPdfAmount(bs.totalNonCurrentAssets, options.currencySymbol),
      tone: 'amber',
    },
  ];

  const getLiabilitiesKpis = (bs: BalanceSheetPDFData): [KpiCardSpec, KpiCardSpec, KpiCardSpec] => [
    {
      label: 'TOTAL DEBT OBLIGATIONS',
      value: formatPdfAmount(bs.totalLiabilities, options.currencySymbol),
      tone: 'rose',
    },
    {
      label: 'CURRENT (CREDIT CARDS)',
      value: formatPdfAmount(bs.totalCurrentLiabilities ?? bs.totalLiabilities, options.currencySymbol),
      tone: 'amber',
    },
    {
      label: 'LONG-TERM LOANS',
      value: formatPdfAmount(bs.totalLongTermLiabilities ?? 0, options.currencySymbol),
      tone: 'sky',
    },
  ];

  const drawPnlSection = (startY: number, sectionTitle: string, subtitle?: string): number => {
    let currentY = startY;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(sectionTitle, margin, currentY);

    const hasComparison = Boolean(options.comparisonLabel);
    const fullSubtitle =
      subtitle && hasComparison
        ? `${subtitle} • Variance vs ${options.comparisonLabel}`
        : hasComparison
        ? `Comparative Variance vs ${options.comparisonLabel}`
        : subtitle;

    if (fullSubtitle) {
      currentY += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      drawMixedText(doc, fullSubtitle, margin, currentY, 'normal', 8.5, 'left');
    }

    currentY += 8;

    const pnlRows: any[] = [];
    const varianceTones: Array<'emerald' | 'rose' | 'slate'> = [];

    const toneForStatus = (
      kind: 'income' | 'expense' | 'net',
      status?: 'up' | 'down' | 'flat' | 'new' | 'na'
    ): 'emerald' | 'rose' | 'slate' => {
      if (!status || status === 'flat' || status === 'na') return 'slate';
      if (kind === 'expense') {
        return status === 'down' ? 'emerald' : 'rose';
      }
      return status === 'up' || status === 'new' ? 'emerald' : 'rose';
    };

    const incomeTxs = transactions.filter(
      (t) => t.type === 'income' && t.category !== 'Transfer & Adjustments'
    );
    const incomeByCat: Record<string, number> = {};
    incomeTxs.forEach((t) => {
      incomeByCat[t.category] = (incomeByCat[t.category] || 0) + t.amount;
    });

    Object.entries(incomeByCat).forEach(([cat, amt]) => {
      const compSpec = options.incomeVariances?.[cat];
      const baseRow = [
        'Revenue Inflow',
        cat,
        'General / Receipts',
        formatPdfAmount(amt, options.currencySymbol),
        options.totalIncome > 0 ? `${((amt / options.totalIncome) * 100).toFixed(1)}%` : '0%',
      ];
      if (hasComparison) {
        baseRow.push(compSpec?.varianceLabel || '--');
        varianceTones.push(toneForStatus('income', compSpec?.status));
      }
      pnlRows.push(baseRow);
    });

    options.categoryBreakdown.forEach((cat) => {
      if (cat.subCategories && cat.subCategories.length > 0) {
        cat.subCategories.forEach((sub, sIdx) => {
          const baseRow = [
            'Operating Expense',
            cat.name,
            `(${String.fromCharCode(97 + (sIdx % 26))}) ${sub.subName}`,
            formatPdfAmount(sub.amount, options.currencySymbol),
            options.totalExpenses > 0 ? `${((sub.amount / options.totalExpenses) * 100).toFixed(1)}%` : '0%',
          ];
          if (hasComparison) {
            baseRow.push(sub.varianceLabel || '--');
            varianceTones.push(toneForStatus('expense', sub.varianceStatus));
          }
          pnlRows.push(baseRow);
        });
      } else {
        const baseRow = [
          'Operating Expense',
          cat.name,
          'Direct Expenses',
          formatPdfAmount(cat.total, options.currencySymbol),
          options.totalExpenses > 0 ? `${cat.percentOfTotal.toFixed(1)}%` : '0%',
        ];
        if (hasComparison) {
          baseRow.push(cat.varianceLabel || '--');
          varianceTones.push(toneForStatus('expense', cat.varianceStatus));
        }
        pnlRows.push(baseRow);
      }
    });

    if (pnlRows.length === 0) {
      const emptyRow = [
        'No Activity',
        'No Income or Expenses',
        'No operating transactions recorded in selected period',
        formatPdfAmount(0, options.currencySymbol),
        '0%',
      ];
      if (hasComparison) {
        emptyRow.push('--');
        varianceTones.push('slate');
      }
      pnlRows.push(emptyRow);
    } else {
      const revSummary = [
        'SUMMARY',
        'Total Operating Revenues',
        `${incomeTxs.length} income entries`,
        formatPdfAmount(options.totalIncome, options.currencySymbol),
        '100.0%',
      ];
      if (hasComparison) {
        revSummary.push(options.incomeVariance?.varianceLabel || '--');
        varianceTones.push(toneForStatus('income', options.incomeVariance?.status));
      }
      pnlRows.push(revSummary);

      const expSummary = [
        'SUMMARY',
        'Total Operating Expenditures',
        `${options.categoryBreakdown.length} categories`,
        formatPdfAmount(options.totalExpenses, options.currencySymbol),
        '100.0%',
      ];
      if (hasComparison) {
        expSummary.push(options.expenseVariance?.varianceLabel || '--');
        varianceTones.push(toneForStatus('expense', options.expenseVariance?.status));
      }
      pnlRows.push(expSummary);

      const netSummary = [
        'NET RESULT',
        isSurplus ? 'Net Accounting Surplus' : 'Net Operating Deficit',
        `Savings Margin: ${options.savingsRate.toFixed(1)}%`,
        formatPdfAmount(options.netSavings, options.currencySymbol, isSurplus),
        '—',
      ];
      if (hasComparison) {
        netSummary.push(options.netSavingsVariance?.varianceLabel || '--');
        varianceTones.push(toneForStatus('net', options.netSavingsVariance?.status));
      }
      pnlRows.push(netSummary);
    }

    const headRow = hasComparison
      ? [['Section', 'Category', 'Item / Sub-Category', 'Amount', '% Share', 'Variance %']]
      : [['Section', 'Category', 'Item / Sub-Category', 'Amount', '% of Share']];

    const colStyles: Record<number, any> = hasComparison
      ? {
          0: { cellWidth: 84, fontStyle: 'bold' },
          1: { cellWidth: 102 },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 78, halign: 'right', fontStyle: 'bold' },
          4: { cellWidth: 46, halign: 'right' },
          5: { cellWidth: 58, halign: 'right', fontStyle: 'bold' },
        }
      : {
          0: { cellWidth: 92, fontStyle: 'bold' },
          1: { cellWidth: 115 },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 85, halign: 'right', fontStyle: 'bold' },
          4: { cellWidth: 55, halign: 'right' },
        };

    autoTable(doc, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: headRow,
      body: pnlRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [51, 65, 85],
        cellPadding: 4,
      },
      columnStyles: colStyles,
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rawArray = data.row.raw as unknown as any[];
          const rowSec = String(rawArray?.[0] || '');
          if (rowSec === 'SUMMARY' || rowSec === 'NET RESULT') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [241, 245, 249];
            if (rowSec === 'NET RESULT') {
              data.cell.styles.textColor = isSurplus ? [2, 132, 199] : [220, 38, 38];
            }
          }
          if (hasComparison && data.column.index === 5) {
            const tone = varianceTones[data.row.index] || 'slate';
            data.cell.styles.textColor =
              tone === 'emerald'
                ? [5, 150, 105]
                : tone === 'rose'
                ? [225, 29, 72]
                : [100, 116, 139];
          }
        }
        unicodeTableHooks.didParseCell(data);
      },
      willDrawCell: unicodeTableHooks.willDrawCell,
      didDrawCell: unicodeTableHooks.didDrawCell,
    });

    return (doc as any).lastAutoTable.finalY;
  };

  const drawBalanceSheetSection = (
    bs: BalanceSheetPDFData,
    startY: number,
    sectionTitle: string
  ): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(sectionTitle, margin, startY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `LIST OF ASSETS AND LIABILITIES • Period: ${reportingPeriodDisplay} • As of ${dateFormatted} • Debt-to-Asset Ratio: ${bs.debtToAssetRatio.toFixed(1)}%`,
      margin,
      startY + 13
    );

    const includeEmpty = bs.showFullSchedule ?? true;
    const filterSchedule = (rows?: BalanceSheetSchedulePDFRow[]) =>
      (rows || []).filter((r) => includeEmpty || r.amount > 0);

    const fallbackCurAssets: BalanceSheetSchedulePDFRow[] = [
      { label: 'CASH', amount: bs.totalCash },
      { label: 'CASH AT BANK', amount: bs.totalChecking + bs.totalSavings + (bs.totalOtherAssets ?? 0) },
    ];
    const fallbackNonCurAssets: BalanceSheetSchedulePDFRow[] =
      (bs.totalGoals ?? bs.totalNonCurrentAssets) > 0
        ? [{ label: 'SAVINGS GOALS & RESERVES', amount: bs.totalGoals ?? bs.totalNonCurrentAssets }]
        : [];
    const fallbackCurLiabs: BalanceSheetSchedulePDFRow[] = [
      { label: 'SHORT-TERM DEBT', amount: bs.totalCurrentLiabilities ?? bs.totalLiabilities },
    ];
    const fallbackNonCurLiabs: BalanceSheetSchedulePDFRow[] = [
      { label: 'LONG-TERM DEBT', amount: bs.totalLongTermLiabilities ?? 0 },
    ];

    const curAssets = bs.currentAssetRows ? filterSchedule(bs.currentAssetRows) : fallbackCurAssets;
    const nonCurAssets = bs.nonCurrentAssetRows ? filterSchedule(bs.nonCurrentAssetRows) : fallbackNonCurAssets;
    const intAssets = bs.intangibleAssetRows ? filterSchedule(bs.intangibleAssetRows) : [];
    const curLiabs = bs.currentLiabilityRows ? filterSchedule(bs.currentLiabilityRows) : fallbackCurLiabs;
    const nonCurLiabs = bs.nonCurrentLiabilityRows ? filterSchedule(bs.nonCurrentLiabilityRows) : fallbackNonCurLiabs;

    const totalCurAssets = bs.totalCurrentAssets ?? bs.totalLiquidAssets;
    const totalIntAssets = bs.totalIntangibleAssets ?? 0;
    const totalCurLiabs = bs.totalCurrentLiabilities ?? bs.totalLiabilities;
    const totalNonCurLiabs = bs.totalLongTermLiabilities ?? 0;

    type SideRowKind = 'section' | 'item' | 'subitem' | 'total';
    const rowSideKinds: Array<{ left: SideRowKind; right: SideRowKind }> = [];
    const twoColRows: any[] = [];

    const fmtAmt = (val: number) => formatPdfAmount(val, options.currencySymbol);

    type ExpandedPdfCellRow = {
      label: string;
      subValueText: string;
      valueText: string;
      isSubItem?: boolean;
    };
    const expandPdfScheduleRows = (rows: BalanceSheetSchedulePDFRow[]): ExpandedPdfCellRow[] => {
      const expanded: ExpandedPdfCellRow[] = [];
      rows.forEach((r) => {
        expanded.push({
          label: r.sourceNote ? `${r.label} (${r.sourceNote})` : r.label,
          subValueText: '',
          valueText: fmtAmt(r.amount),
          isSubItem: false,
        });
        if (r.subItems && r.subItems.length > 0) {
          r.subItems
            .filter((s) => s.amount > 0 || includeEmpty)
            .forEach((sub, idx) => {
              expanded.push({
                label: `${idx + 1}. ${sub.name}${sub.detail ? ` (${sub.detail})` : ''}`,
                subValueText: fmtAmt(sub.amount),
                valueText: '',
                isSubItem: true,
              });
            });
        }
      });
      return expanded;
    };

    const pushPairedBlock = (
      leftHeading: string,
      leftTotal: number,
      leftRows: ExpandedPdfCellRow[],
      rightHeading: string,
      rightTotalText: string,
      rightRows: ExpandedPdfCellRow[]
    ) => {
      rowSideKinds.push({ left: 'section', right: 'section' });
      twoColRows.push([leftHeading, '', fmtAmt(leftTotal), rightHeading, '', rightTotalText]);

      const count = Math.max(leftRows.length, rightRows.length, 1);
      for (let i = 0; i < count; i++) {
        const l = leftRows[i];
        const r = rightRows[i];
        rowSideKinds.push({
          left: l?.isSubItem ? 'subitem' : 'item',
          right: r?.isSubItem ? 'subitem' : 'item',
        });
        twoColRows.push([
          l ? l.label : '',
          l ? l.subValueText : '',
          l ? l.valueText : '',
          r ? r.label : '',
          r ? r.subValueText : '',
          r ? r.valueText : '',
        ]);
      }
    };

    pushPairedBlock(
      'CURRENT ASSETS',
      totalCurAssets,
      expandPdfScheduleRows(curAssets),
      'CURRENT LIABILITIES',
      fmtAmt(totalCurLiabs),
      expandPdfScheduleRows(curLiabs)
    );

    pushPairedBlock(
      'NON-CURRENT ASSETS / FIXED ASSETS',
      bs.totalNonCurrentAssets,
      expandPdfScheduleRows(nonCurAssets),
      'NON-CURRENT LIABILITIES',
      fmtAmt(totalNonCurLiabs),
      expandPdfScheduleRows(nonCurLiabs)
    );

    pushPairedBlock(
      'INTANGIBLE ASSETS',
      totalIntAssets,
      expandPdfScheduleRows(intAssets),
      "OWNER'S EQUITY & SOLVENCY",
      fmtAmt(bs.netWorth),
      [
        {
          label: "OWNER'S EQUITY / NET WORTH (A - L)",
          subValueText: '',
          valueText: formatPdfAmount(bs.netWorth, options.currencySymbol, bs.netWorth >= 0),
        },
        {
          label: 'DEBT-TO-ASSET RATIO',
          subValueText: '',
          valueText: `${bs.debtToAssetRatio.toFixed(1)}%`,
        },
      ]
    );

    rowSideKinds.push({ left: 'total', right: 'total' });
    twoColRows.push([
      'TOTAL ASSETS',
      '',
      fmtAmt(bs.totalAssets),
      "TOTAL LIABILITIES & OWNER'S EQUITY",
      '',
      fmtAmt(bs.totalLiabilities + bs.netWorth),
    ]);

    autoTable(doc, {
      startY: startY + 22,
      margin: { left: margin, right: margin },
      head: [['ASSETS', 'Sub-Amount', 'Amount', 'LIABILITIES', 'Sub-Amount', 'Amount']],
      body: twoColRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 7.0,
        textColor: [51, 65, 85],
        cellPadding: 3.0,
        lineColor: [203, 213, 225],
        lineWidth: 0.5,
      },
      columnStyles: {
        0: { cellWidth: 124 },
        1: { cellWidth: 64, halign: 'right' },
        2: { cellWidth: 64, halign: 'right' },
        3: { cellWidth: 124 },
        4: { cellWidth: 64, halign: 'right' },
        5: { cellWidth: 64, halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'head') {
          if (data.column.index === 1 || data.column.index === 2 || data.column.index === 4 || data.column.index === 5) {
            data.cell.styles.halign = 'right';
          }
          if (data.column.index === 1 || data.column.index === 4) {
            data.cell.styles.fontSize = 7.2;
          }
        }
        if (data.section === 'body') {
          const sideMeta = rowSideKinds[data.row.index];
          const sideKind = data.column.index <= 2 ? sideMeta?.left : sideMeta?.right;
          if (sideKind === 'section') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.textColor = [15, 23, 42];
            data.cell.styles.fontSize = 7.2;
          } else if (sideKind === 'total') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [226, 232, 240];
            data.cell.styles.textColor = [15, 23, 42];
            data.cell.styles.fontSize = 7.6;
          } else if (sideKind === 'subitem') {
            data.cell.styles.fillColor = [250, 250, 252];
            data.cell.styles.fontSize = 6.5;
            if (data.column.index === 0 || data.column.index === 3) {
              data.cell.styles.cellPadding = { top: 2.2, bottom: 2.2, left: 9, right: 3.0 };
              data.cell.styles.textColor = [100, 116, 139];
              data.cell.styles.fontStyle = 'normal';
            } else {
              data.cell.styles.cellPadding = { top: 2.2, bottom: 2.2, left: 2.5, right: 3.0 };
              const rawArray = data.row.raw as unknown as any[];
              const cellVal = String(rawArray?.[data.column.index] || '');
              const isZero = /\b0\.00$/.test(cellVal.trim()) && !cellVal.includes('%');
              data.cell.styles.fontStyle = 'normal';
              if (isZero || !cellVal.trim()) {
                data.cell.styles.textColor = [148, 163, 184];
              } else if (data.column.index === 1) {
                data.cell.styles.textColor = [16, 185, 129];
              } else if (data.column.index === 4) {
                data.cell.styles.textColor = [244, 63, 94];
              }
            }
          } else if (data.column.index === 2 || data.column.index === 5) {
            const rawArray = data.row.raw as unknown as any[];
            const cellVal = String(rawArray?.[data.column.index] || '');
            const isZero = /\b0\.00$/.test(cellVal.trim()) && !cellVal.includes('0.0%');
            data.cell.styles.fontStyle = isZero ? 'normal' : 'bold';
            if (isZero) {
              data.cell.styles.textColor = [148, 163, 184];
            } else if (data.column.index === 2) {
              data.cell.styles.textColor = [5, 150, 105];
            } else {
              data.cell.styles.textColor = [225, 29, 72];
            }
          }
        }
        unicodeTableHooks.didParseCell(data);
      },
      willDrawCell: unicodeTableHooks.willDrawCell,
      didDrawCell: (data) => {
        unicodeTableHooks.didDrawCell(data);
        if (data.column.index === 2) {
          data.doc.setDrawColor(100, 116, 139);
          data.doc.setLineWidth(1.0);
          const edgeX = data.cell.x + data.cell.width;
          data.doc.line(edgeX, data.cell.y, edgeX, data.cell.y + data.cell.height);
        }
      },
    });

    return (doc as any).lastAutoTable.finalY;
  };

  const drawAnnexureASection = (
    bs: BalanceSheetPDFData,
    startY: number,
    sectionTitle = 'ANNEXURE A — DETAILED SCHEDULE OF ASSETS'
  ): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sectionTitle, margin, startY);

    const assetRows: any[] =
      bs.assetsAnnexure.length > 0
        ? [
            ...bs.assetsAnnexure.map((a, i) => [
              i + 1,
              a.name,
              a.type,
              a.institution,
              a.ref,
              formatPdfAmount(a.amount, options.currencySymbol),
              `${a.weight.toFixed(1)}%`,
            ]),
            [
              '',
              'TOTAL FINANCIAL ASSETS',
              'All Asset Classes',
              'Combined',
              '—',
              formatPdfAmount(bs.totalAssets, options.currencySymbol),
              '100.0%',
            ],
          ]
        : [[1, 'No Active Assets Registered', '—', 'N/A', 'N/A', formatPdfAmount(0, options.currencySymbol), '0.0%']];

    autoTable(doc, {
      startY: startY + 8,
      margin: { left: margin, right: margin },
      head: [['#', 'Asset Item', 'Type', 'Institution', 'Ref', 'Amount', 'Weight']],
      body: assetRows,
      theme: 'grid',
      headStyles: {
        fillColor: [6, 78, 59], // emerald-900
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 7.5,
        cellPadding: 3.5,
      },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold' },
        2: { cellWidth: 82 },
        3: { cellWidth: 80 },
        4: { cellWidth: 52 },
        5: { cellWidth: 82, halign: 'right', fontStyle: 'bold' },
        6: { cellWidth: 44, halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rawArray = data.row.raw as unknown as any[];
          if (String(rawArray?.[1] || '') === 'TOTAL FINANCIAL ASSETS') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.textColor = [5, 150, 105];
          }
        }
        unicodeTableHooks.didParseCell(data);
      },
      willDrawCell: unicodeTableHooks.willDrawCell,
      didDrawCell: unicodeTableHooks.didDrawCell,
    });

    return (doc as any).lastAutoTable.finalY;
  };

  const drawAnnexureBSection = (
    bs: BalanceSheetPDFData,
    startY: number,
    sectionTitle = 'ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES'
  ): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sectionTitle, margin, startY);

    const liabRows: any[] =
      bs.liabilitiesAnnexure.length > 0
        ? [
            ...bs.liabilitiesAnnexure.map((l, i) => [
              i + 1,
              l.name,
              l.type,
              l.institution,
              l.ref,
              formatPdfAmount(l.amount, options.currencySymbol),
              `${l.weight.toFixed(1)}%`,
            ]),
            [
              '',
              'TOTAL DEBT LIABILITIES',
              'All Obligations',
              'Combined',
              '—',
              formatPdfAmount(bs.totalLiabilities, options.currencySymbol),
              '100.0%',
            ],
          ]
        : [[1, 'No Outstanding Debt Liabilities', 'Current', 'N/A', 'N/A', formatPdfAmount(0, options.currencySymbol), '0%']];

    autoTable(doc, {
      startY: startY + 8,
      margin: { left: margin, right: margin },
      head: [['#', 'Liability Obligation', 'Type', 'Creditor', 'Ref', 'Balance Owed', 'Weight']],
      body: liabRows,
      theme: 'grid',
      headStyles: {
        fillColor: [136, 19, 55], // rose-900
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 7.5,
        cellPadding: 3.5,
      },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold' },
        2: { cellWidth: 82 },
        3: { cellWidth: 80 },
        4: { cellWidth: 52 },
        5: { cellWidth: 82, halign: 'right', fontStyle: 'bold' },
        6: { cellWidth: 44, halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rawArray = data.row.raw as unknown as any[];
          if (String(rawArray?.[1] || '') === 'TOTAL DEBT LIABILITIES') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [255, 241, 242];
            data.cell.styles.textColor = [225, 29, 72];
          }
        }
        unicodeTableHooks.didParseCell(data);
      },
      willDrawCell: unicodeTableHooks.willDrawCell,
      didDrawCell: unicodeTableHooks.didDrawCell,
    });

    return (doc as any).lastAutoTable.finalY;
  };

  const nextSectionY = (lastFinalY: number, minRoomNeeded = 120): number => {
    const candidate = lastFinalY + 24;
    if (candidate > pageHeight - minRoomNeeded) {
      doc.addPage();
      return 46;
    }
    return candidate;
  };

  // --- LAYOUT BY ACTIVE STATEMENT FOCUS ---
  if (hasBalanceSheet && options.balanceSheet && focusTab === 'balance_sheet') {
    const bs = options.balanceSheet;
    drawTopHeader(
      'Balance Sheet (Statement of Financial Position) & Annexures Package',
      'REPORTING PERIOD (FROM – TO)',
      reportingPeriodDisplay,
      `As of ${dateFormatted} • Generated at ${timeFormatted}`
    );
    const startY = drawKpiRow(getBalanceSheetKpis(bs), 88);
    let finalY = drawBalanceSheetSection(bs, startY, '1. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)');
    finalY = drawAnnexureASection(bs, nextSectionY(finalY, 130), '2. ANNEXURE A — DETAILED SCHEDULE OF ASSETS');
    drawAnnexureBSection(bs, nextSectionY(finalY, 130), '3. ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES');

    doc.addPage();
    const pnlKpiBottomY = drawKpiRow(getPnlKpis(), 42);
    drawPnlSection(
      pnlKpiBottomY,
      '4. STATEMENT OF INCOME & EXPENDITURES (P&L)',
      reportingPeriodDisplay
    );
  } else if (hasBalanceSheet && options.balanceSheet && focusTab === 'annexure_assets') {
    const bs = options.balanceSheet;
    drawTopHeader(
      'Annexure A: Detailed Schedule of Assets & Balance Sheet Package',
      'REPORTING PERIOD (FROM – TO)',
      reportingPeriodDisplay,
      `As of ${dateFormatted} • Generated at ${timeFormatted}`
    );
    const startY = drawKpiRow(getAssetsKpis(bs), 88);
    let finalY = drawAnnexureASection(bs, startY, '1. ANNEXURE A — DETAILED SCHEDULE OF ASSETS');
    finalY = drawBalanceSheetSection(bs, nextSectionY(finalY, 160), '2. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)');
    drawAnnexureBSection(bs, nextSectionY(finalY, 130), '3. ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES');

    doc.addPage();
    const pnlKpiBottomY = drawKpiRow(getPnlKpis(), 42);
    drawPnlSection(
      pnlKpiBottomY,
      '4. STATEMENT OF INCOME & EXPENDITURES (P&L)',
      reportingPeriodDisplay
    );
  } else if (hasBalanceSheet && options.balanceSheet && focusTab === 'annexure_liabilities') {
    const bs = options.balanceSheet;
    drawTopHeader(
      'Annexure B: Detailed Schedule of Liabilities & Solvency Package',
      'REPORTING PERIOD (FROM – TO)',
      reportingPeriodDisplay,
      `As of ${dateFormatted} • Generated at ${timeFormatted}`
    );
    const startY = drawKpiRow(getLiabilitiesKpis(bs), 88);
    let finalY = drawAnnexureBSection(bs, startY, '1. ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES');
    finalY = drawBalanceSheetSection(bs, nextSectionY(finalY, 160), '2. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)');
    drawAnnexureASection(bs, nextSectionY(finalY, 130), '3. ANNEXURE A — DETAILED SCHEDULE OF ASSETS');

    doc.addPage();
    const pnlKpiBottomY = drawKpiRow(getPnlKpis(), 42);
    drawPnlSection(
      pnlKpiBottomY,
      '4. STATEMENT OF INCOME & EXPENDITURES (P&L)',
      reportingPeriodDisplay
    );
  } else {
    drawTopHeader(
      'Financial Statements, Balance Sheet & Annexures Package',
      'REPORTING PERIOD (FROM – TO)',
      reportingPeriodDisplay,
      `Generated: ${dateFormatted} at ${timeFormatted}`
    );
    const startY = drawKpiRow(getPnlKpis(), 88);
    drawPnlSection(startY, '1. STATEMENT OF INCOME & EXPENDITURES (P&L)', reportingPeriodDisplay);

    if (options.balanceSheet) {
      const bs = options.balanceSheet;
      doc.addPage();
      let finalY = drawBalanceSheetSection(bs, 46, '2. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)');
      finalY = drawAnnexureASection(bs, nextSectionY(finalY, 120), 'ANNEXURE A — DETAILED SCHEDULE OF ASSETS');
      drawAnnexureBSection(bs, nextSectionY(finalY, 120), 'ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES');
    }
  }

  // --- FOOTER AND PAGE NUMBERING ON ALL PAGES ---
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 26, pageWidth - margin, pageHeight - 26);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text('Personal Accounts • Official Financial Statements & Annexures • Confidential', margin, pageHeight - 16);

    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 16, {
      align: 'right',
    });
  }

  // Reliable browser Blob download without popup/window.open issues inside iframes
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const pdfBlob = doc.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      doc.save(filename);
    }
  } else {
    doc.save(filename);
  }

  return { filename, pageCount: totalPages };
};

export interface DedicatedBalanceSheetPDFOptions {
  filename?: string;
  currencyCode?: string;
  currencySymbol: string;
  balanceSheet: BalanceSheetPDFData;
  monthlyHistory: MonthlyBalanceSheetPoint[];
  timeframeLabel?: string;
  periodRangeText?: string;
}

/**
 * Generates a standalone formal Balance Sheet, Net Worth & Asset-Liability Ratio PDF report
 * completely distinct from the Income & Expenditure Statement.
 */
export const generateBalanceSheetPDF = (
  options: DedicatedBalanceSheetPDFOptions
): { filename: string; pageCount: number } => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  registerBengaliPdfFonts(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  const bs = options.balanceSheet;

  const now = new Date();
  const localDateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const dateFormatted = now.toLocaleDateString('default', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const dateShort = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeFormatted = now.toLocaleTimeString('default', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const inferredRangeText = (() => {
    if (options.periodRangeText) return options.periodRangeText;
    const firstKey = options.monthlyHistory[0]?.monthKey;
    if (firstKey && /^\d{4}-\d{2}$/.test(firstKey)) {
      const [yy, mm] = firstKey.split('-').map((n) => parseInt(n, 10));
      const startD = new Date(yy, mm - 1, 1);
      const startShort = startD.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return `${startShort} to ${dateShort}`;
    }
    return dateFormatted;
  })();

  const filename = options.filename || `Personal_Accounts_Balance_Sheet_${localDateTag}.pdf`;
  const ratioValue = bs.totalLiabilities > 0 ? bs.totalAssets / bs.totalLiabilities : 0;

  // Page 1 Header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, 36, 12, 12, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(margin + 4, 40, 8, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('Personal Accounts', margin + 18, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Balance Sheet (Statement of Financial Position) & Net Worth Report${
      options.currencyCode ? ` • ${options.currencyCode}` : ''
    }`,
    margin + 18,
    62
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('REPORTING PERIOD (FROM – TO)', pageWidth - margin, 42, { align: 'right' });

  doc.setTextColor(16, 185, 129);
  drawMixedText(
    doc,
    inferredRangeText,
    pageWidth - margin,
    54,
    'bold',
    inferredRangeText.length > 26 ? 9.0 : 9.8,
    'right'
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text(`As of ${dateFormatted} • Generated at ${timeFormatted}`, pageWidth - margin, 66, {
    align: 'right',
  });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(margin, 76, pageWidth - margin, 76);

  // KPI Strip (Assets, Liabilities, Net Worth)
  const kpiCards: Array<{ label: string; value: string; tone: KpiTone }> = [
    {
      label: 'TOTAL FINANCIAL ASSETS',
      value: formatPdfAmount(bs.totalAssets, options.currencySymbol),
      tone: 'emerald',
    },
    {
      label: 'TOTAL LIABILITIES',
      value: formatPdfAmount(bs.totalLiabilities, options.currencySymbol),
      tone: 'rose',
    },
    {
      label: "NET WORTH (OWNER'S EQUITY)",
      value: formatPdfAmount(bs.netWorth, options.currencySymbol, bs.netWorth >= 0),
      tone: bs.netWorth >= 0 ? 'sky' : 'rose',
    },
  ];

  const cardY = 88;
  const cardWidth = (contentWidth - 24) / 3;
  const cardHeight = 52;
  kpiCards.forEach((card, idx) => {
    const cardX = margin + (cardWidth + 12) * idx;
    const palette = KPI_PALETTE[card.tone];
    doc.setFillColor(...palette.fill);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 6, 6, 'F');
    doc.setDrawColor(...palette.stroke);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 6, 6, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...palette.label);
    doc.text(card.label, cardX + 10, cardY + 16);

    doc.setTextColor(...palette.value);
    drawMixedText(doc, card.value, cardX + 10, cardY + 37, 'bold', 13.5, 'left');
  });

  // Section 1: 2-Column List of Assets and Liabilities
  let currentY = cardY + cardHeight + 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. LIST OF ASSETS AND LIABILITIES', margin, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Period: ${inferredRangeText} • Asset-to-Liability Ratio: ${
      bs.totalLiabilities > 0 ? `${ratioValue.toFixed(2)}x` : 'Debt-Free'
    } • Debt-to-Asset Ratio: ${bs.debtToAssetRatio.toFixed(1)}%`,
    margin,
    currentY + 13
  );

  const includeEmpty = bs.showFullSchedule ?? true;
  const filterSchedule = (rows?: BalanceSheetSchedulePDFRow[]) =>
    (rows || []).filter((r) => includeEmpty || r.amount > 0);

  const curAssets = bs.currentAssetRows ? filterSchedule(bs.currentAssetRows) : [];
  const nonCurAssets = bs.nonCurrentAssetRows ? filterSchedule(bs.nonCurrentAssetRows) : [];
  const intAssets = bs.intangibleAssetRows ? filterSchedule(bs.intangibleAssetRows) : [];
  const curLiabs = bs.currentLiabilityRows ? filterSchedule(bs.currentLiabilityRows) : [];
  const nonCurLiabs = bs.nonCurrentLiabilityRows ? filterSchedule(bs.nonCurrentLiabilityRows) : [];

  const totalCurAssets = bs.totalCurrentAssets ?? bs.totalLiquidAssets;
  const totalIntAssets = bs.totalIntangibleAssets ?? 0;
  const totalCurLiabs = bs.totalCurrentLiabilities ?? bs.totalLiabilities;
  const totalNonCurLiabs = bs.totalLongTermLiabilities ?? 0;

  type SideRowKind = 'section' | 'item' | 'subitem' | 'total';
  const rowSideKinds: Array<{ left: SideRowKind; right: SideRowKind }> = [];
  const twoColRows: any[] = [];
  const fmtAmt = (val: number) => formatPdfAmount(val, options.currencySymbol);

  type ExpandedPdfCellRow = {
    label: string;
    subValueText: string;
    valueText: string;
    isSubItem?: boolean;
  };
  const expandPdfScheduleRows = (rows: BalanceSheetSchedulePDFRow[]): ExpandedPdfCellRow[] => {
    const expanded: ExpandedPdfCellRow[] = [];
    rows.forEach((r) => {
      expanded.push({
        label: r.sourceNote ? `${r.label} (${r.sourceNote})` : r.label,
        subValueText: '',
        valueText: fmtAmt(r.amount),
        isSubItem: false,
      });
      if (r.subItems && r.subItems.length > 0) {
        r.subItems
          .filter((s) => s.amount > 0 || includeEmpty)
          .forEach((sub, idx) => {
            expanded.push({
              label: `${idx + 1}. ${sub.name}${sub.detail ? ` (${sub.detail})` : ''}`,
              subValueText: fmtAmt(sub.amount),
              valueText: '',
              isSubItem: true,
            });
          });
      }
    });
    return expanded;
  };

  const pushPairedBlock = (
    leftHeading: string,
    leftTotal: number,
    leftRows: ExpandedPdfCellRow[],
    rightHeading: string,
    rightTotalText: string,
    rightRows: ExpandedPdfCellRow[]
  ) => {
    rowSideKinds.push({ left: 'section', right: 'section' });
    twoColRows.push([leftHeading, '', fmtAmt(leftTotal), rightHeading, '', rightTotalText]);
    const count = Math.max(leftRows.length, rightRows.length, 1);
    for (let i = 0; i < count; i++) {
      const l = leftRows[i];
      const r = rightRows[i];
      rowSideKinds.push({
        left: l?.isSubItem ? 'subitem' : 'item',
        right: r?.isSubItem ? 'subitem' : 'item',
      });
      twoColRows.push([
        l ? l.label : '',
        l ? l.subValueText : '',
        l ? l.valueText : '',
        r ? r.label : '',
        r ? r.subValueText : '',
        r ? r.valueText : '',
      ]);
    }
  };

  pushPairedBlock(
    'CURRENT ASSETS',
    totalCurAssets,
    expandPdfScheduleRows(curAssets),
    'CURRENT LIABILITIES',
    fmtAmt(totalCurLiabs),
    expandPdfScheduleRows(curLiabs)
  );

  pushPairedBlock(
    'NON-CURRENT ASSETS / FIXED ASSETS',
    bs.totalNonCurrentAssets,
    expandPdfScheduleRows(nonCurAssets),
    'NON-CURRENT LIABILITIES',
    fmtAmt(totalNonCurLiabs),
    expandPdfScheduleRows(nonCurLiabs)
  );

  pushPairedBlock(
    'INTANGIBLE ASSETS',
    totalIntAssets,
    expandPdfScheduleRows(intAssets),
    "OWNER'S EQUITY & SOLVENCY",
    fmtAmt(bs.netWorth),
    [
      {
        label: "OWNER'S EQUITY / NET WORTH (A - L)",
        subValueText: '',
        valueText: formatPdfAmount(bs.netWorth, options.currencySymbol, bs.netWorth >= 0),
      },
      {
        label: 'ASSET-TO-LIABILITY RATIO',
        subValueText: '',
        valueText: bs.totalLiabilities > 0 ? `${ratioValue.toFixed(2)}x` : 'Debt-Free',
      },
    ]
  );

  rowSideKinds.push({ left: 'total', right: 'total' });
  twoColRows.push([
    'TOTAL ASSETS',
    '',
    fmtAmt(bs.totalAssets),
    "TOTAL LIABILITIES & OWNER'S EQUITY",
    '',
    fmtAmt(bs.totalLiabilities + bs.netWorth),
  ]);

  autoTable(doc, {
    startY: currentY + 22,
    margin: { left: margin, right: margin },
    head: [['ASSETS', 'Sub-Amount', 'Amount', 'LIABILITIES', 'Sub-Amount', 'Amount']],
    body: twoColRows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 7.0,
      textColor: [51, 65, 85],
      cellPadding: 3.0,
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
    },
    columnStyles: {
      0: { cellWidth: 124 },
      1: { cellWidth: 64, halign: 'right' },
      2: { cellWidth: 64, halign: 'right' },
      3: { cellWidth: 124 },
      4: { cellWidth: 64, halign: 'right' },
      5: { cellWidth: 64, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 1 || data.column.index === 2 || data.column.index === 4 || data.column.index === 5) {
          data.cell.styles.halign = 'right';
        }
        if (data.column.index === 1 || data.column.index === 4) {
          data.cell.styles.fontSize = 7.2;
        }
      }
      if (data.section === 'body') {
        const sideMeta = rowSideKinds[data.row.index];
        const sideKind = data.column.index <= 2 ? sideMeta?.left : sideMeta?.right;
        if (sideKind === 'section') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontSize = 7.2;
        } else if (sideKind === 'total') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontSize = 7.6;
        } else if (sideKind === 'subitem') {
          data.cell.styles.fillColor = [250, 250, 252];
          data.cell.styles.fontSize = 6.5;
          if (data.column.index === 0 || data.column.index === 3) {
            data.cell.styles.cellPadding = { top: 2.2, bottom: 2.2, left: 9, right: 3.0 };
            data.cell.styles.textColor = [100, 116, 139];
            data.cell.styles.fontStyle = 'normal';
          } else {
            data.cell.styles.cellPadding = { top: 2.2, bottom: 2.2, left: 2.5, right: 3.0 };
            const rawArray = data.row.raw as unknown as any[];
            const cellVal = String(rawArray?.[data.column.index] || '');
            const isZero = /\b0\.00$/.test(cellVal.trim()) && !cellVal.includes('%');
            data.cell.styles.fontStyle = 'normal';
            if (isZero || !cellVal.trim()) {
              data.cell.styles.textColor = [148, 163, 184];
            } else if (data.column.index === 1) {
              data.cell.styles.textColor = [16, 185, 129];
            } else if (data.column.index === 4) {
              data.cell.styles.textColor = [244, 63, 94];
            }
          }
        } else if (data.column.index === 2 || data.column.index === 5) {
          const rawArray = data.row.raw as unknown as any[];
          const cellVal = String(rawArray?.[data.column.index] || '');
          const isZero = /\b0\.00$/.test(cellVal.trim()) && !cellVal.includes('%');
          data.cell.styles.fontStyle = isZero ? 'normal' : 'bold';
          if (isZero) {
            data.cell.styles.textColor = [148, 163, 184];
          } else if (data.column.index === 2) {
            data.cell.styles.textColor = [5, 150, 105];
          } else {
            data.cell.styles.textColor = [225, 29, 72];
          }
        }
      }
      unicodeTableHooks.didParseCell(data);
    },
    willDrawCell: unicodeTableHooks.willDrawCell,
    didDrawCell: (data) => {
      unicodeTableHooks.didDrawCell(data);
      if (data.column.index === 2) {
        data.doc.setDrawColor(100, 116, 139);
        data.doc.setLineWidth(1.0);
        const edgeX = data.cell.x + data.cell.width;
        data.doc.line(edgeX, data.cell.y, edgeX, data.cell.y + data.cell.height);
      }
    },
  });

  // Page 2: Net Worth & Asset-to-Liability Ratio Over Time (Vector Chart + Monthly Table)
  doc.addPage();
  let trendY = 46;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. NET WORTH & ASSET-TO-LIABILITY RATIO TREND', margin, trendY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Monthly Interval Tracking (${options.timeframeLabel || `${options.monthlyHistory.length} Months`}) • Reconstructed from Cashflow & Debt Paydown`,
    margin,
    trendY + 13
  );

  const history = options.monthlyHistory;
  if (history.length >= 2) {
    const chartX = margin;
    const chartY = trendY + 24;
    const chartW = contentWidth;
    const chartH = 148;
    const plotLeft = chartX + 58;
    const plotRight = chartX + chartW - 42;
    const plotTop = chartY + 24;
    const plotBottom = chartY + chartH - 22;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    // Chart Card Background
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(chartX, chartY, chartW, chartH, 6, 6, 'FD');

    // Legend
    doc.setFillColor(5, 150, 105);
    doc.rect(chartX + 12, chartY + 9, 8, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Net Worth (Left Axis)', chartX + 24, chartY + 16);

    doc.setFillColor(79, 70, 229);
    doc.rect(chartX + 135, chartY + 9, 8, 8, 'F');
    doc.text('Asset-to-Liability Ratio (Right Axis)', chartX + 147, chartY + 16);

    // Axis Ranges
    const nwVals = history.map((h) => h.netWorth);
    const minNW = Math.min(0, ...nwVals);
    const maxNW = Math.max(100, ...nwVals);
    const nwSpan = Math.max(1, maxNW - minNW);

    const ratioVals = history.map((h) => (h.hasLiabilities ? h.assetToLiabilityRatio : 0));
    const maxRatio = Math.max(1, ...ratioVals) * 1.15;

    // Horizontal grid lines + left/right ticks
    for (let step = 0; step <= 4; step++) {
      const frac = step / 4;
      const gy = plotBottom - frac * plotH;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(plotLeft, gy, plotRight, gy);

      const nwTickVal = minNW + frac * nwSpan;
      const ratioTickVal = frac * maxRatio;
      const tickPrefix =
        options.currencySymbol === '৳' || options.currencySymbol === '₹' || options.currencySymbol === 'AED'
          ? `${options.currencySymbol} `
          : options.currencySymbol;
      const nwLabel =
        Math.abs(nwTickVal) >= 1000
          ? `${tickPrefix}${(nwTickVal / 1000).toFixed(1)}k`
          : `${tickPrefix}${nwTickVal.toFixed(0)}`;

      doc.setTextColor(100, 116, 139);
      drawMixedText(doc, nwLabel, plotLeft - 5, gy + 2.5, 'normal', 6.8, 'right');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text(`${ratioTickVal.toFixed(1)}x`, plotRight + 5, gy + 2.5, { align: 'left' });
    }

    // Plot points
    const coords = history.map((pt, idx) => {
      const px = plotLeft + (idx / (history.length - 1)) * plotW;
      const nwY = plotBottom - ((pt.netWorth - minNW) / nwSpan) * plotH;
      const rY = plotBottom - ((pt.hasLiabilities ? pt.assetToLiabilityRatio : 0) / maxRatio) * plotH;
      return { px, nwY, rY, pt };
    });

    // Draw Net Worth Line (Emerald)
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(1.8);
    for (let i = 0; i < coords.length - 1; i++) {
      doc.line(coords[i].px, coords[i].nwY, coords[i + 1].px, coords[i + 1].nwY);
    }

    // Draw Ratio Line (Indigo)
    doc.setDrawColor(79, 70, 229);
    doc.setLineWidth(1.5);
    for (let i = 0; i < coords.length - 1; i++) {
      doc.line(coords[i].px, coords[i].rY, coords[i + 1].px, coords[i + 1].rY);
    }

    // Dots & X labels
    coords.forEach(({ px, nwY, rY, pt }) => {
      doc.setFillColor(5, 150, 105);
      doc.circle(px, nwY, 2.5, 'F');
      doc.setFillColor(79, 70, 229);
      doc.circle(px, rY, 2.3, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(pt.monthLabel, px, plotBottom + 12, { align: 'center' });
    });

    trendY = chartY + chartH + 14;
  } else {
    trendY += 22;
  }

  // Monthly History Table
  const historyRows = history.map((h, idx) => [
    h.monthLabel,
    fmtAmt(h.totalAssets),
    fmtAmt(h.totalLiabilities),
    formatPdfAmount(h.netWorth, options.currencySymbol, h.netWorth >= 0),
    h.hasLiabilities ? `${h.assetToLiabilityRatio.toFixed(2)}x` : 'Debt-Free',
    `${h.debtToAssetPercent.toFixed(1)}%`,
    idx === 0 ? 'Baseline' : formatPdfAmount(h.monthlyNetWorthChange, options.currencySymbol, h.monthlyNetWorthChange >= 0),
  ]);

  autoTable(doc, {
    startY: trendY,
    margin: { left: margin, right: margin },
    head: [['Month', 'Total Assets', 'Total Liabilities', 'Net Worth', 'A/L Ratio', 'Debt/Asset', 'MoM Change']],
    body: historyRows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    bodyStyles: {
      fontSize: 7.4,
      textColor: [51, 65, 85],
      cellPadding: 3.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 64, fontStyle: 'bold' },
      1: { cellWidth: 82, halign: 'right' },
      2: { cellWidth: 82, halign: 'right' },
      3: { cellWidth: 84, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 62, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 60, halign: 'right' },
      6: { cellWidth: 79, halign: 'right' },
    },
    didParseCell: unicodeTableHooks.didParseCell,
    willDrawCell: unicodeTableHooks.willDrawCell,
    didDrawCell: unicodeTableHooks.didDrawCell,
  });

  // Section 3 & 4: Detailed Annexures A & B
  let nextY = ((doc as any).lastAutoTable?.finalY || trendY) + 22;
  if (nextY > pageHeight - 140) {
    doc.addPage();
    nextY = 46;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('3. ANNEXURE A — DETAILED SCHEDULE OF ASSETS', margin, nextY);

  const assetRows: any[] =
    bs.assetsAnnexure.length > 0
      ? [
          ...bs.assetsAnnexure.map((a, i) => [
            i + 1,
            a.name,
            a.type,
            a.institution,
            a.ref,
            fmtAmt(a.amount),
            `${a.weight.toFixed(1)}%`,
          ]),
          ['', 'TOTAL FINANCIAL ASSETS', 'All Asset Classes', 'Combined', '—', fmtAmt(bs.totalAssets), '100.0%'],
        ]
      : [[1, 'No Active Assets Registered', '—', 'N/A', 'N/A', fmtAmt(0), '0.0%']];

  autoTable(doc, {
    startY: nextY + 8,
    margin: { left: margin, right: margin },
    head: [['#', 'Asset Item', 'Classification', 'Institution / Source', 'Ref', 'Amount', 'Weight']],
    body: assetRows,
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.8 },
    bodyStyles: { fontSize: 7.3, cellPadding: 3.3 },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 84 },
      3: { cellWidth: 80 },
      4: { cellWidth: 50 },
      5: { cellWidth: 82, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 44, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const rawArray = data.row.raw as unknown as any[];
        if (String(rawArray?.[1] || '') === 'TOTAL FINANCIAL ASSETS') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
      unicodeTableHooks.didParseCell(data);
    },
    willDrawCell: unicodeTableHooks.willDrawCell,
    didDrawCell: unicodeTableHooks.didDrawCell,
  });

  nextY = ((doc as any).lastAutoTable?.finalY || nextY) + 22;
  if (nextY > pageHeight - 130) {
    doc.addPage();
    nextY = 46;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('4. ANNEXURE B — DETAILED SCHEDULE OF LIABILITIES', margin, nextY);

  const liabRows: any[] =
    bs.liabilitiesAnnexure.length > 0
      ? [
          ...bs.liabilitiesAnnexure.map((l, i) => [
            i + 1,
            l.name,
            l.type,
            l.institution,
            l.ref,
            fmtAmt(l.amount),
            `${l.weight.toFixed(1)}%`,
          ]),
          ['', 'TOTAL DEBT LIABILITIES', 'All Obligations', 'Combined', '—', fmtAmt(bs.totalLiabilities), '100.0%'],
        ]
      : [[1, 'No Outstanding Debt Liabilities', 'Current', 'N/A', 'N/A', fmtAmt(0), '0.0%']];

  autoTable(doc, {
    startY: nextY + 8,
    margin: { left: margin, right: margin },
    head: [['#', 'Liability Obligation', 'Classification', 'Creditor / Source', 'Ref', 'Balance Owed', 'Weight']],
    body: liabRows,
    theme: 'grid',
    headStyles: { fillColor: [136, 19, 55], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.8 },
    bodyStyles: { fontSize: 7.3, cellPadding: 3.3 },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 84 },
      3: { cellWidth: 80 },
      4: { cellWidth: 50 },
      5: { cellWidth: 82, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 44, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const rawArray = data.row.raw as unknown as any[];
        if (String(rawArray?.[1] || '') === 'TOTAL DEBT LIABILITIES') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [255, 241, 242];
          data.cell.styles.textColor = [225, 29, 72];
        }
      }
      unicodeTableHooks.didParseCell(data);
    },
    willDrawCell: unicodeTableHooks.willDrawCell,
    didDrawCell: unicodeTableHooks.didDrawCell,
  });

  // Footer & Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 26, pageWidth - margin, pageHeight - 26);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Personal Accounts • Formal Balance Sheet & Net Worth Statement • Confidential', margin, pageHeight - 16);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 16, { align: 'right' });
  }

  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const pdfBlob = doc.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      doc.save(filename);
    }
  } else {
    doc.save(filename);
  }

  return { filename, pageCount: totalPages };
};
